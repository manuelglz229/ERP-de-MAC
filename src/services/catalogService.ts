import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AuditLog,
  Brand,
  CatalogDataset,
  CatalogDocument,
  CategoryNode,
  Client,
  ClientGroup,
  DigitalCatalog,
  Distributor,
  Manufacturer,
  Product,
  ProductSupplier,
  ProductVariant,
  PublicCatalog,
  PublicCatalogProductSnapshot,
  SavedFilter,
  Seller,
  Store,
  Supplier,
  Tariff,
  WorkspaceConfig,
} from '../types/catalog';
import { generateStructuredEan13 } from '../utils/barcode';
import { slugify } from '../utils/formatters';
import { isValidCatalogSlug } from '../utils/urlSecurity';

export type CatalogStorageMode = 'local' | 'cloud';

let currentStorageMode: CatalogStorageMode = 'local';

export function setCatalogStorageMode(mode: CatalogStorageMode): void {
  currentStorageMode = mode;
}

export function getCatalogStorageMode(): CatalogStorageMode {
  return currentStorageMode;
}

const LOCAL_DATASET_KEY = 'cataloglab_local_dataset_v1';
const LOCAL_PUBLIC_CATALOGS_KEY = 'cataloglab_local_public_catalogs_v1';
const LOCAL_OWNER_ID = 'local_sandbox';
const LOCAL_USER_EMAIL = 'gestor@cataloglab.local';

type CollectionKey =
  | 'products'
  | 'categories'
  | 'brands'
  | 'manufacturers'
  | 'suppliers'
  | 'productSuppliers'
  | 'sellers'
  | 'clientGroups'
  | 'clients'
  | 'stores'
  | 'distributors'
  | 'tariffs'
  | 'documents'
  | 'savedFilters'
  | 'auditLogs'
  | 'digitalCatalogs';

const COLLECTION_MAP: Record<string, CollectionKey> = {
  products: 'products',
  categories: 'categories',
  brands: 'brands',
  manufacturers: 'manufacturers',
  suppliers: 'suppliers',
  productSuppliers: 'productSuppliers',
  sellers: 'sellers',
  clientGroups: 'clientGroups',
  clients: 'clients',
  stores: 'stores',
  distributors: 'distributors',
  tariffs: 'tariffs',
  documents: 'documents',
  savedFilters: 'savedFilters',
  auditLogs: 'auditLogs',
  digitalCatalogs: 'digitalCatalogs',
};

function cleanValue(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || Object.is(val, -0)) return 0;
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => cleanValue(item)).filter((item) => item !== undefined);
  }
  if (val !== null && typeof val === 'object' && !(val instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      const cleaned = cleanValue(v);
      if (cleaned !== undefined) {
        out[k] = cleaned;
      }
    }
    return out;
  }
  return val;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const cleaned = cleanValue(v);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out;
}

function makeId(prefix = 'clb'): string {
  const rand = Math.random().toString(36).substring(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function makeDemoId(prefix = 'clb'): string {
  const rand = Math.random().toString(36).substring(2, 8);
  return `${prefix}_demo_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function isDemoRecordId(id?: string): boolean {
  return Boolean(id && id.includes('_demo_'));
}

export function hasDemoDatasetItems(dataset: CatalogDataset): boolean {
  return (
    dataset.products.some((x) => isDemoRecordId(x.id)) ||
    dataset.categories.some((x) => isDemoRecordId(x.id)) ||
    dataset.brands.some((x) => isDemoRecordId(x.id)) ||
    dataset.manufacturers.some((x) => isDemoRecordId(x.id)) ||
    dataset.suppliers.some((x) => isDemoRecordId(x.id)) ||
    dataset.productSuppliers.some((x) => isDemoRecordId(x.id)) ||
    dataset.sellers.some((x) => isDemoRecordId(x.id)) ||
    dataset.clientGroups.some((x) => isDemoRecordId(x.id)) ||
    dataset.clients.some((x) => isDemoRecordId(x.id)) ||
    dataset.stores.some((x) => isDemoRecordId(x.id)) ||
    dataset.distributors.some((x) => isDemoRecordId(x.id)) ||
    dataset.tariffs.some((x) => isDemoRecordId(x.id)) ||
    dataset.digitalCatalogs.some((x) => isDemoRecordId(x.id))
  );
}

function getUidOrThrow(): { uid: string; email: string } {
  const user = auth.currentUser;
  if (!user) throw new Error('Sesión no iniciada');
  return { uid: user.uid, email: user.email || 'usuario@cataloglab.app' };
}

function createEmptyLocalDataset(): CatalogDataset {
  const now = new Date().toISOString();
  return {
    workspace: {
      id: LOCAL_OWNER_ID,
      ownerId: LOCAL_OWNER_ID,
      companyName: 'Mi Catálogo Local',
      skuPrefix: 'CLB',
      skuPattern: '{PREFIX}-{CAT}-{SEQ}',
      defaultCurrency: 'EUR',
      defaultVat: 21,
      createdAt: now,
      updatedAt: now,
    },
    products: [],
    categories: [],
    brands: [],
    manufacturers: [],
    suppliers: [],
    productSuppliers: [],
    sellers: [],
    clientGroups: [],
    clients: [],
    stores: [],
    distributors: [],
    tariffs: [],
    documents: [],
    savedFilters: [],
    auditLogs: [],
    digitalCatalogs: [],
  };
}

function readStoredDataset(): CatalogDataset | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_DATASET_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogDataset>;
    return {
      ...createEmptyLocalDataset(),
      ...parsed,
    };
  } catch {
    return null;
  }
}

function writeStoredDataset(dataset: CatalogDataset): void {
  try {
    window.localStorage.setItem(LOCAL_DATASET_KEY, JSON.stringify(dataset));
  } catch {
    throw new Error(
      'El almacenamiento local del navegador está lleno. Reduce el tamaño o número de imágenes adjuntas.'
    );
  }
}

function readPublicCatalogsMap(): Record<string, PublicCatalog> {
  try {
    const raw = window.localStorage.getItem(LOCAL_PUBLIC_CATALOGS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, PublicCatalog>;
  } catch {
    return {};
  }
}

function writePublicCatalogsMap(map: Record<string, PublicCatalog>): void {
  try {
    window.localStorage.setItem(LOCAL_PUBLIC_CATALOGS_KEY, JSON.stringify(map));
  } catch {
    throw new Error('No se pudo guardar la vista pública en el almacenamiento local del navegador.');
  }
}

function appendLocalAuditLog(
  dataset: CatalogDataset,
  entityType: string,
  entityName: string,
  action: AuditLog['action'],
  summary: string,
  entityId?: string
): void {
  const entry: AuditLog = {
    id: makeId('aud'),
    ownerId: LOCAL_OWNER_ID,
    entityType,
    ...(entityId ? { entityId } : {}),
    entityName: entityName.slice(0, 200),
    action,
    summary: summary.slice(0, 500),
    userEmail: LOCAL_USER_EMAIL,
    createdAt: new Date().toISOString(),
  };
  dataset.auditLogs = [entry, ...(dataset.auditLogs || [])].slice(0, 150);
}

export async function logAudit(
  entityType: string,
  entityName: string,
  action: AuditLog['action'],
  summary: string,
  entityId?: string
): Promise<void> {
  const safeEntityType = (entityType || 'catalog').trim().slice(0, 64) || 'catalog';
  const safeEntityName = (entityName || 'Registro').trim().slice(0, 200) || 'Registro';
  const safeSummary = (summary || 'Acción registrada').trim().slice(0, 500) || 'Acción registrada';

  if (currentStorageMode === 'local') {
    const dataset = readStoredDataset() || createEmptyLocalDataset();
    appendLocalAuditLog(dataset, safeEntityType, safeEntityName, action, safeSummary, entityId);
    writeStoredDataset(dataset);
    return;
  }

  const { uid, email } = getUidOrThrow();
  const safeEmail = (email || 'usuario@cataloglab.app').trim().slice(0, 160) || 'usuario@cataloglab.app';
  const id = makeId('aud');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      ownerId: uid,
      entityType: safeEntityType,
      ...(entityId ? { entityId: String(entityId).slice(0, 128) } : {}),
      entityName: safeEntityName,
      action,
      summary: safeSummary,
      userEmail: safeEmail,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function safeLogAudit(
  entityType: string,
  entityName: string,
  action: AuditLog['action'],
  summary: string,
  entityId?: string
): Promise<void> {
  try {
    await logAudit(entityType, entityName, action, summary, entityId);
  } catch (err) {
    console.warn('Non-blocking audit log error:', err);
  }
}

async function fetchUserCollection<T>(colName: string, uid: string, maxDocs = 300): Promise<T[]> {
  try {
    const q = query(collection(db, colName), where('ownerId', '==', uid), limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

const OFFLINE_CACHE_KEY = 'cataloglab_offline_store_cache_v1';

export async function loadAllCatalogData(uid = LOCAL_OWNER_ID): Promise<CatalogDataset> {
  if (currentStorageMode === 'local') {
    const existing = readStoredDataset();
    if (existing) return existing;
    const empty = createEmptyLocalDataset();
    writeStoredDataset(empty);
    return empty;
  }

  try {
    const [
      wsSnap,
      products,
      categories,
      brands,
      manufacturers,
      suppliers,
      productSuppliers,
      sellers,
      clientGroups,
      clients,
      stores,
      distributors,
      tariffs,
      documents,
      savedFilters,
      auditLogs,
      digitalCatalogs,
    ] = await Promise.all([
      (async () => {
        try {
          const s = await getDoc(doc(db, 'workspaces', uid));
          return s.exists() ? ({ id: s.id, ...s.data() } as WorkspaceConfig) : null;
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `workspaces/${uid}`);
        }
      })(),
      fetchUserCollection<Product>('products', uid, 300),
      fetchUserCollection<CategoryNode>('categories', uid, 300),
      fetchUserCollection<Brand>('brands', uid, 200),
      fetchUserCollection<Manufacturer>('manufacturers', uid, 200),
      fetchUserCollection<Supplier>('suppliers', uid, 200),
      fetchUserCollection<ProductSupplier>('productSuppliers', uid, 400),
      fetchUserCollection<Seller>('sellers', uid, 150),
      fetchUserCollection<ClientGroup>('clientGroups', uid, 150),
      fetchUserCollection<Client>('clients', uid, 250),
      fetchUserCollection<Store>('stores', uid, 250),
      fetchUserCollection<Distributor>('distributors', uid, 150),
      fetchUserCollection<Tariff>('tariffs', uid, 150),
      fetchUserCollection<CatalogDocument>('documents', uid, 200),
      fetchUserCollection<SavedFilter>('savedFilters', uid, 100),
      fetchUserCollection<AuditLog>('auditLogs', uid, 150),
      fetchUserCollection<DigitalCatalog>('digitalCatalogs', uid, 100),
    ]);

    const dataset: CatalogDataset = {
      workspace: wsSnap,
      products,
      categories,
      brands,
      manufacturers,
      suppliers,
      productSuppliers,
      sellers,
      clientGroups,
      clients,
      stores,
      distributors,
      tariffs,
      documents,
      savedFilters,
      auditLogs,
      digitalCatalogs,
    };

    // Cache to offline storage so scanner works offline
    try {
      window.localStorage.setItem(OFFLINE_CACHE_KEY, JSON.stringify(dataset));
    } catch {
      // ignore quota exceeded for cache
    }

    return dataset;
  } catch (err) {
    // If offline or cloud load fails, fallback to offline cache or local storage dataset
    const cached = window.localStorage.getItem(OFFLINE_CACHE_KEY);
    if (cached) {
      try {
        return JSON.parse(cached) as CatalogDataset;
      } catch {
        // fallback
      }
    }
    const localExisting = readStoredDataset();
    if (localExisting) return localExisting;
    throw err;
  }
}

export async function resetLocalCatalogData(): Promise<CatalogDataset> {
  window.localStorage.removeItem(LOCAL_DATASET_KEY);
  window.localStorage.removeItem(LOCAL_PUBLIC_CATALOGS_KEY);
  const empty = createEmptyLocalDataset();
  writeStoredDataset(empty);
  return empty;
}

export async function saveWorkspaceConfig(
  payload: Omit<WorkspaceConfig, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  exists: boolean
): Promise<WorkspaceConfig> {
  const safeCompany = (payload.companyName || '').trim().slice(0, 160) || 'CatalogLab';
  const safeCurrency = (payload.defaultCurrency || 'EUR').trim().toUpperCase().slice(0, 8) || 'EUR';
  const rawVat = Number(payload.defaultVat);
  const safeVat = Number.isFinite(rawVat) ? Math.max(0, Math.min(100, rawVat)) : 21;
  const sanitizedPayload: Record<string, unknown> = stripUndefined({
    companyName: safeCompany,
    skuPrefix: typeof payload.skuPrefix === 'string' ? payload.skuPrefix.trim().toUpperCase().slice(0, 32) : undefined,
    skuPattern: typeof payload.skuPattern === 'string' ? payload.skuPattern.trim().slice(0, 64) : undefined,
    defaultCurrency: safeCurrency,
    defaultVat: safeVat,
    logoUrl: typeof payload.logoUrl === 'string' ? payload.logoUrl.trim().slice(0, 150000) : undefined,
    contactEmail: typeof payload.contactEmail === 'string' ? payload.contactEmail.trim().slice(0, 160) : undefined,
    contactPhone: typeof payload.contactPhone === 'string' ? payload.contactPhone.trim().slice(0, 64) : undefined,
    address: typeof payload.address === 'string' ? payload.address.trim().slice(0, 300) : undefined,
  });

  if (currentStorageMode === 'local') {
    const dataset = readStoredDataset() || createEmptyLocalDataset();
    const now = new Date().toISOString();
    const updated: WorkspaceConfig = {
      ...(dataset.workspace || {}),
      ...(sanitizedPayload as Partial<WorkspaceConfig>),
      id: LOCAL_OWNER_ID,
      ownerId: LOCAL_OWNER_ID,
      companyName: safeCompany,
      defaultCurrency: safeCurrency,
      defaultVat: safeVat,
      createdAt: dataset.workspace?.createdAt || now,
      updatedAt: now,
    };
    dataset.workspace = updated;
    appendLocalAuditLog(
      dataset,
      'workspace',
      safeCompany,
      exists ? 'update' : 'create',
      'Configuración de empresa y patrón SKU actualizada',
      LOCAL_OWNER_ID
    );
    writeStoredDataset(dataset);
    return updated;
  }

  const { uid } = getUidOrThrow();
  const ref = doc(db, 'workspaces', uid);
  try {
    if (exists) {
      await updateDoc(ref, {
        ...sanitizedPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ...sanitizedPayload,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, `workspaces/${uid}`);
  }
  await safeLogAudit(
    'workspace',
    safeCompany,
    exists ? 'update' : 'create',
    'Configuración de empresa y patrón SKU actualizada',
    uid
  );
  return { id: uid, ownerId: uid, ...(sanitizedPayload as Omit<WorkspaceConfig, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) } as WorkspaceConfig;
}

export async function createRecord<T extends Record<string, unknown>>(
  colName: string,
  prefix: string,
  data: Omit<T, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
  auditEntityName: string,
  auditSummary: string
): Promise<T & { id: string; ownerId: string }> {
  const cleanData = stripUndefined(data as Record<string, unknown>);
  delete cleanData.id;
  delete cleanData.ownerId;
  delete cleanData.createdAt;
  delete cleanData.updatedAt;

  if (currentStorageMode === 'local') {
    const key = COLLECTION_MAP[colName];
    if (!key) throw new Error(`Colección desconocida: ${colName}`);

    const dataset = readStoredDataset() || createEmptyLocalDataset();
    const id = makeId(prefix);
    const now = new Date().toISOString();
    const record = {
      ...cleanData,
      id,
      ownerId: LOCAL_OWNER_ID,
      createdAt: now,
      updatedAt: now,
    };

    (dataset[key] as unknown as Record<string, unknown>[]).unshift(record);
    appendLocalAuditLog(dataset, colName, auditEntityName, 'create', auditSummary, id);
    writeStoredDataset(dataset);

    return record as unknown as T & { id: string; ownerId: string };
  }

  const { uid } = getUidOrThrow();
  const id = makeId(prefix);
  const path = `${colName}/${id}`;
  const docPayload = {
    ...cleanData,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, colName, id), docPayload);
  } catch (error) {
    const shape: Record<string, string> = {};
    for (const [k, v] of Object.entries(docPayload)) {
      if (Array.isArray(v)) shape[k] = `array(${v.length})`;
      else if (typeof v === 'string') shape[k] = `string(${v.length})`;
      else shape[k] = typeof v;
    }
    console.error('Firestore Create Payload Shape:', JSON.stringify({ path, shape }));
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await safeLogAudit(colName, auditEntityName, 'create', auditSummary, id);
  return {
    ...cleanData,
    id,
    ownerId: uid,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as T & { id: string; ownerId: string };
}

export async function updateRecord<T extends Record<string, unknown>>(
  colName: string,
  id: string,
  data: Partial<T>,
  auditEntityName: string,
  auditSummary: string,
  action: AuditLog['action'] = 'update'
): Promise<void> {
  if (currentStorageMode === 'local') {
    const key = COLLECTION_MAP[colName];
    if (!key) throw new Error(`Colección desconocida: ${colName}`);

    const dataset = readStoredDataset() || createEmptyLocalDataset();
    const clean = stripUndefined(data as Record<string, unknown>);
    delete clean.id;
    delete clean.ownerId;
    delete clean.createdAt;

    const list = dataset[key] as unknown as Record<string, unknown>[];
    const idx = list.findIndex((item) => item.id === id);
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        ...clean,
        updatedAt: new Date().toISOString(),
      };
    }

    appendLocalAuditLog(dataset, colName, auditEntityName, action, auditSummary, id);
    writeStoredDataset(dataset);
    return;
  }

  getUidOrThrow();
  const clean = stripUndefined(data as Record<string, unknown>);
  delete clean.id;
  delete clean.ownerId;
  delete clean.createdAt;
  delete clean.updatedAt;
  const path = `${colName}/${id}`;
  try {
    await updateDoc(doc(db, colName, id), {
      ...clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  await safeLogAudit(colName, auditEntityName, action, auditSummary, id);
}

export async function deleteRecord(
  colName: string,
  id: string,
  auditEntityName: string,
  auditSummary = 'Registro eliminado permanentemente'
): Promise<void> {
  if (currentStorageMode === 'local') {
    const key = COLLECTION_MAP[colName];
    if (!key) throw new Error(`Colección desconocida: ${colName}`);

    const dataset = readStoredDataset() || createEmptyLocalDataset();
    const list = dataset[key] as unknown as { id: string }[];
    dataset[key] = list.filter((item) => item.id !== id) as never;

    if (colName === 'products') {
      dataset.productSuppliers = dataset.productSuppliers.filter((ps) => ps.productId !== id);
    }

    appendLocalAuditLog(dataset, colName, auditEntityName, 'delete', auditSummary, id);
    writeStoredDataset(dataset);
    return;
  }

  getUidOrThrow();
  const path = `${colName}/${id}`;
  try {
    await deleteDoc(doc(db, colName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  await safeLogAudit(colName, auditEntityName, 'delete', auditSummary, id);
}

export async function bulkUpdateProducts(
  productIds: string[],
  patch: Partial<Product>,
  summary: string
): Promise<void> {
  if (productIds.length === 0) return;

  if (currentStorageMode === 'local') {
    const dataset = readStoredDataset() || createEmptyLocalDataset();
    const clean = stripUndefined(patch as Record<string, unknown>);
    delete clean.id;
    delete clean.ownerId;
    delete clean.createdAt;

    const targetIds = new Set(productIds);
    const now = new Date().toISOString();
    dataset.products = dataset.products.map((p) =>
      targetIds.has(p.id)
        ? {
            ...p,
            ...(clean as Partial<Product>),
            updatedByEmail: LOCAL_USER_EMAIL,
            updatedAt: now,
          }
        : p
    );

    appendLocalAuditLog(dataset, 'products', `${productIds.length} productos`, 'bulk_update', summary);
    writeStoredDataset(dataset);
    return;
  }

  const { uid, email } = getUidOrThrow();
  const safeEmail = (email || 'usuario@cataloglab.app').trim().slice(0, 160) || 'usuario@cataloglab.app';
  const safeSummary = (summary || 'Actualización masiva').trim().slice(0, 500) || 'Actualización masiva';
  const clean = stripUndefined(patch as Record<string, unknown>);
  delete clean.id;
  delete clean.ownerId;
  delete clean.createdAt;
  delete clean.updatedAt;

  try {
    const batch = writeBatch(db);
    productIds.forEach((pid) => {
      batch.update(doc(db, 'products', pid), {
        ...clean,
        updatedByEmail: safeEmail,
        updatedAt: serverTimestamp(),
      });
    });
    const auditId = makeId('aud');
    batch.set(doc(db, 'auditLogs', auditId), {
      ownerId: uid,
      entityType: 'products',
      entityName: `${productIds.length} productos`.slice(0, 200),
      action: 'bulk_update',
      summary: safeSummary,
      userEmail: safeEmail,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'products/bulk');
  }
}

export interface ResolvedCatalogPricing {
  salePrice: number;
  discountPct: number;
  currency: string;
  tariff?: Tariff;
  client?: Client;
  clientGroup?: ClientGroup;
  variants?: Product['variants'];
}

export function resolveClientTariffContext(
  dataset: CatalogDataset,
  options: { clientId?: string; tariffId?: string } = {}
): { client?: Client; clientGroup?: ClientGroup; tariff?: Tariff } {
  const client = options.clientId
    ? dataset.clients.find((c) => c.id === options.clientId)
    : undefined;
  const clientGroup = client?.groupId
    ? dataset.clientGroups.find((g) => g.id === client.groupId)
    : undefined;

  let tariff: Tariff | undefined;
  if (client) {
    tariff =
      dataset.tariffs.find(
        (t) => t.active && t.tariffType === 'client_specific' && t.targetClientId === client.id
      ) ||
      (client.tariffId ? dataset.tariffs.find((t) => t.id === client.tariffId) : undefined) ||
      (client.groupId
        ? dataset.tariffs.find(
            (t) => t.active && t.tariffType === 'client_group' && t.targetGroupId === client.groupId
          )
        : undefined) ||
      (clientGroup?.tariffId ? dataset.tariffs.find((t) => t.id === clientGroup.tariffId) : undefined);
  }

  if (!tariff && options.tariffId) {
    tariff = dataset.tariffs.find((t) => t.id === options.tariffId);
  }

  return { client, clientGroup, tariff };
}

export function describeClientTariffSummary(
  dataset: CatalogDataset,
  clientId?: string,
  fallbackTariffId?: string
): { tariffName: string; discountPct: number; currency: string; hasPersonalRates: boolean } {
  const { client, clientGroup, tariff } = resolveClientTariffContext(dataset, {
    clientId,
    tariffId: fallbackTariffId,
  });
  const discountPct = Math.min(
    99,
    Math.max(0, tariff?.discountPct || 0, client?.discountPct || 0, clientGroup?.discountPct || 0)
  );
  const currency = tariff?.currency || dataset.workspace?.defaultCurrency || 'EUR';
  const tariffName = tariff?.name || (discountPct > 0 ? `${discountPct}% dto.` : '');
  const hasPersonalRates = Boolean(
    tariff || (client?.discountPct && client.discountPct > 0) || (clientGroup?.discountPct && clientGroup.discountPct > 0)
  );
  return { tariffName, discountPct, currency, hasPersonalRates };
}

export function resolveEffectivePricing(
  product: Product,
  dataset: CatalogDataset,
  options: { clientId?: string; tariffId?: string } = {}
): ResolvedCatalogPricing {
  const { client, clientGroup, tariff } = resolveClientTariffContext(dataset, options);

  const productOverride = tariff?.priceOverrides?.find((o) => o.productId === product.id && !o.variantId);
  let finalPrice = productOverride ? productOverride.customPrice : product.salePrice;
  let appliedDiscount = productOverride
    ? Math.min(99, Math.max(0, client?.discountPct || 0))
    : Math.min(
        99,
        Math.max(0, product.discountPct || 0, tariff?.discountPct || 0, client?.discountPct || 0, clientGroup?.discountPct || 0)
      );

  if (tariff?.minPriceFloor && tariff.minPriceFloor > 0 && finalPrice < tariff.minPriceFloor) {
    finalPrice = tariff.minPriceFloor;
  }

  const activeVariants = (product.variants || [])
    .filter((v) => v.active)
    .map((v) => {
      const varOverride = tariff?.priceOverrides?.find(
        (o) => o.productId === product.id && o.variantId === v.id
      );
      let vPrice = varOverride ? varOverride.customPrice : v.price;
      if (tariff?.minPriceFloor && tariff.minPriceFloor > 0 && vPrice < tariff.minPriceFloor) {
        vPrice = tariff.minPriceFloor;
      }
      return {
        ...v,
        price: vPrice,
      };
    });

  return {
    salePrice: finalPrice,
    discountPct: appliedDiscount,
    currency: tariff?.currency || product.currency || 'EUR',
    tariff,
    client,
    clientGroup,
    variants: activeVariants,
  };
}

export function buildPublicCatalogSnapshot(
  catalog: DigitalCatalog,
  dataset: CatalogDataset,
  overrides?: { clientId?: string; slug?: string; accessCode?: string }
): PublicCatalog {
  const brandMap = new Map(dataset.brands.map((b) => [b.id, b.name]));
  const catMap = new Map(dataset.categories.map((c) => [c.id, c.name]));

  const effectiveClientId =
    overrides && 'clientId' in overrides ? overrides.clientId : catalog.clientId || undefined;
  const { client, clientGroup, tariff } = resolveClientTariffContext(dataset, {
    clientId: effectiveClientId,
    tariffId: catalog.tariffId,
  });

  const selectedIds = new Set<string>();
  catalog.sections.forEach((sec) => sec.productIds.forEach((pid) => selectedIds.add(pid)));

  const items: PublicCatalogProductSnapshot[] = [];
  selectedIds.forEach((pid) => {
    const p = dataset.products.find((prod) => prod.id === pid);
    if (!p || p.status === 'archived') return;

    const priced = resolveEffectivePricing(p, dataset, {
      clientId: effectiveClientId,
      tariffId: catalog.tariffId,
    });

    items.push(
      stripUndefined({
        id: p.id,
        name: p.name,
        shortDescription: p.shortDescription,
        longDescription: p.longDescription,
        brandName: p.brandId ? brandMap.get(p.brandId) : undefined,
        categoryName: p.categoryId ? catMap.get(p.categoryId) : undefined,
        internalRef: p.internalRef,
        sku: p.sku,
        ean13: p.ean13,
        isTestBarcode: p.isTestBarcode,
        salePrice: priced.salePrice,
        vatRate: p.vatRate ?? 21,
        discountPct: priced.discountPct,
        currency: priced.currency,
        salesUnit: p.salesUnit || 'Ud.',
        status: p.status,
        mainImageUrl: p.mainImageUrl,
        galleryUrls: p.galleryUrls,
        specifications: p.specifications,
        technicalFeatures: p.technicalFeatures,
        variants: priced.variants,
        material: p.material,
        dimensions: p.dimensions,
        color: p.color,
      }) as unknown as PublicCatalogProductSnapshot
    );
  });

  const resolvedDiscount = Math.min(
    99,
    Math.max(0, tariff?.discountPct || 0, client?.discountPct || 0, clientGroup?.discountPct || 0)
  );
  const tariffLabel = tariff
    ? tariff.name
    : resolvedDiscount > 0
      ? `Dto. cliente ${resolvedDiscount}%`
      : '';
  const effectiveAccessCode = (
    overrides && 'accessCode' in overrides ? overrides.accessCode : catalog.accessCode
  )
    ?.trim()
    .slice(0, 48);

  return {
    ownerId: catalog.ownerId,
    catalogId: catalog.id,
    slug: (overrides?.slug || catalog.slug).slice(0, 120),
    name: catalog.name.slice(0, 180),
    description: (catalog.description || '').slice(0, 1500),
    catalogType: catalog.catalogType,
    template: catalog.template,
    published: catalog.published,
    coverTitle: (catalog.coverTitle || catalog.name).slice(0, 200),
    coverSubtitle: (catalog.coverSubtitle || catalog.description || '').slice(0, 400),
    coverImageUrl: (catalog.coverImageUrl || '').slice(0, 250000),
    companyPresentation: (catalog.companyPresentation || '').slice(0, 2500),
    contactInfo: (catalog.contactInfo || '').slice(0, 1000),
    commercialTerms: (catalog.commercialTerms || '').slice(0, 1500),
    branding: catalog.branding,
    visibleFields: catalog.visibleFields,
    sections: (catalog.sections || []).slice(0, 20),
    items: items.slice(0, 100),
    clientName: client?.tradeName ? client.tradeName.slice(0, 180) : '',
    clientCode: client?.clientCode ? client.clientCode.slice(0, 48) : '',
    tariffName: tariffLabel.slice(0, 160),
    accessCode: effectiveAccessCode || '',
  };
}

export function buildClientCatalogSlug(baseSlug: string, client: Client): string {
  const cleanBase = (slugify(baseSlug) || 'catalogo').slice(0, 72);
  const rawClientPart = slugify(client.clientCode || client.tradeName) || slugify(client.id) || 'cliente';
  const cleanClient = rawClientPart.slice(0, 38);
  const combined = `${cleanBase}-cli-${cleanClient}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return combined || `cat-cli-${Date.now().toString(36)}`;
}

export async function publishOrSyncDigitalCatalog(
  catalog: DigitalCatalog,
  dataset: CatalogDataset,
  publishState: boolean
): Promise<void> {
  if (currentStorageMode === 'local') {
    const localDataset = readStoredDataset() || dataset;
    const now = new Date().toISOString();
    const updatedCatalog: DigitalCatalog = { ...catalog, published: publishState, updatedAt: now };

    localDataset.digitalCatalogs = localDataset.digitalCatalogs.map((dc) =>
      dc.id === catalog.id ? updatedCatalog : dc
    );

    const snapshot = buildPublicCatalogSnapshot(updatedCatalog, localDataset);
    const pubMap = readPublicCatalogsMap();
    pubMap[catalog.slug] = {
      ...snapshot,
      id: catalog.slug,
      createdAt: pubMap[catalog.slug]?.createdAt || now,
      updatedAt: now,
    };
    writePublicCatalogsMap(pubMap);

    appendLocalAuditLog(
      localDataset,
      'digitalCatalogs',
      catalog.name,
      'publish',
      publishState
        ? `Catálogo digital publicado en modo local /?catalog=${catalog.slug}`
        : `Catálogo digital despublicado (${catalog.slug})`,
      catalog.id
    );
    writeStoredDataset(localDataset);
    return;
  }

  const { uid } = getUidOrThrow();
  const updatedCatalog: DigitalCatalog = { ...catalog, published: publishState };
  const snapshot = buildPublicCatalogSnapshot(updatedCatalog, dataset);

  try {
    await updateDoc(doc(db, 'digitalCatalogs', catalog.id), {
      published: publishState,
      updatedAt: serverTimestamp(),
    });

    const pubRef = doc(db, 'publicCatalogs', catalog.slug);
    const existingPub = await getDoc(pubRef);
    const cleanSnapshot = stripUndefined(snapshot as unknown as Record<string, unknown>);
    delete cleanSnapshot.id;
    delete cleanSnapshot.createdAt;
    delete cleanSnapshot.updatedAt;

    if (existingPub.exists()) {
      await updateDoc(pubRef, {
        ...cleanSnapshot,
        published: publishState,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(pubRef, {
        ...cleanSnapshot,
        ownerId: uid,
        catalogId: catalog.id,
        slug: catalog.slug,
        published: publishState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicCatalogs/${catalog.slug}`);
  }

  await safeLogAudit(
    'digitalCatalogs',
    catalog.name,
    'publish',
    publishState
      ? `Catálogo digital publicado en enlace público /?catalog=${catalog.slug}`
      : `Catálogo digital despublicado (${catalog.slug})`,
    catalog.id
  );
}

export async function publishClientCatalogLink(
  catalog: DigitalCatalog,
  dataset: CatalogDataset,
  client: Client,
  accessCode = ''
): Promise<PublicCatalog> {
  const clientSlug = buildClientCatalogSlug(catalog.slug || catalog.id, client);
  const effectiveCatalog: DigitalCatalog = {
    ...catalog,
    published: true,
    clientId: client.id,
    accessCode: accessCode.trim().slice(0, 48),
  };
  const snapshot = buildPublicCatalogSnapshot(effectiveCatalog, dataset, {
    clientId: client.id,
    slug: clientSlug,
    accessCode: accessCode.trim().slice(0, 48),
  });

  if (currentStorageMode === 'local') {
    const now = new Date().toISOString();
    const pubMap = readPublicCatalogsMap();
    const saved: PublicCatalog = {
      ...snapshot,
      id: clientSlug,
      published: true,
      createdAt: pubMap[clientSlug]?.createdAt || now,
      updatedAt: now,
    };
    pubMap[clientSlug] = saved;
    writePublicCatalogsMap(pubMap);

    const localDataset = readStoredDataset() || dataset;
    appendLocalAuditLog(
      localDataset,
      'digitalCatalogs',
      `${catalog.name} · ${client.tradeName}`,
      'publish',
      `Enlace personalizado generado para ${client.tradeName} (/?catalog=${clientSlug})`,
      catalog.id
    );
    writeStoredDataset(localDataset);
    return saved;
  }

  const { uid } = getUidOrThrow();
  const pubRef = doc(db, 'publicCatalogs', clientSlug);
  const cleanSnapshot = stripUndefined(snapshot as unknown as Record<string, unknown>);
  delete cleanSnapshot.id;
  delete cleanSnapshot.createdAt;
  delete cleanSnapshot.updatedAt;

  try {
    const existingPub = await getDoc(pubRef);
    if (existingPub.exists()) {
      await updateDoc(pubRef, {
        ...cleanSnapshot,
        published: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(pubRef, {
        ...cleanSnapshot,
        ownerId: uid,
        catalogId: catalog.id,
        slug: clientSlug,
        published: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `publicCatalogs/${clientSlug}`);
  }

  await safeLogAudit(
    'digitalCatalogs',
    `${catalog.name} · ${client.tradeName}`,
    'publish',
    `Enlace personalizado generado para cliente ${client.tradeName} (/?catalog=${clientSlug})`,
    catalog.id
  );

  return {
    ...snapshot,
    id: clientSlug,
    published: true,
  };
}

export async function listPublishedCatalogLinks(catalogId: string): Promise<PublicCatalog[]> {
  if (!catalogId) return [];
  if (currentStorageMode === 'local') {
    return Object.values(readPublicCatalogsMap()).filter(
      (p) => p.catalogId === catalogId && p.published
    );
  }
  const { uid } = getUidOrThrow();
  try {
    const q = query(collection(db, 'publicCatalogs'), where('ownerId', '==', uid), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as unknown as PublicCatalog)
      .filter((p) => p.catalogId === catalogId && p.published);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicCatalogs');
  }
}

export async function unpublishCatalogLinkBySlug(slug: string): Promise<void> {
  const cleanSlug = slug.trim();
  if (!isValidCatalogSlug(cleanSlug)) return;

  if (currentStorageMode === 'local') {
    const pubMap = readPublicCatalogsMap();
    if (pubMap[cleanSlug]) {
      delete pubMap[cleanSlug];
      writePublicCatalogsMap(pubMap);
    }
    return;
  }

  getUidOrThrow();
  try {
    await deleteDoc(doc(db, 'publicCatalogs', cleanSlug));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `publicCatalogs/${cleanSlug}`);
  }
}

export async function fetchPublicCatalogBySlug(slug: string): Promise<PublicCatalog | null> {
  const cleanSlug = slug.trim();
  if (!isValidCatalogSlug(cleanSlug)) return null;

  // Check local preview map first if published locally
  const localHit = readPublicCatalogsMap()[cleanSlug];
  if (localHit && localHit.published) {
    return localHit;
  }

  const path = `publicCatalogs/${cleanSlug}`;
  try {
    const snap = await getDoc(doc(db, 'publicCatalogs', cleanSlug));
    if (!snap.exists()) return null;
    const data = snap.data() as PublicCatalog;
    if (!data.published) return null;
    return { id: snap.id, ...data };
  } catch (error) {
    if (!auth.currentUser) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function buildSeedEntities(uid: string, email: string) {
  const catMob = makeDemoId('cat');
  const catIlum = makeDemoId('cat');
  const catAudio = makeDemoId('cat');
  const subMobAsiento = makeDemoId('cat');
  const famLounge = makeDemoId('cat');
  const subfamPiel = makeDemoId('cat');
  const lineNordic = makeDemoId('cat');
  const catVacio = makeDemoId('cat');

  const categories = [
    { id: catMob, name: 'Mobiliario Contract', nodeType: 'category' as const, code: 'MOB', description: 'Asientos y mesas para espacios profesionales' },
    { id: subMobAsiento, name: 'Sillería y Butacas', nodeType: 'subcategory' as const, parentId: catMob, code: 'SIL' },
    { id: famLounge, name: 'Familia Lounge', nodeType: 'family' as const, parentId: subMobAsiento, code: 'LNG' },
    { id: subfamPiel, name: 'Piel y Roble Europeo', nodeType: 'subfamily' as const, parentId: famLounge, code: 'PRB' },
    { id: lineNordic, name: 'Línea Architectural 2026', nodeType: 'line' as const, parentId: subfamPiel, code: 'ARC' },
    { id: catIlum, name: 'Iluminación Técnica', nodeType: 'category' as const, code: 'ILU', description: 'Luminarias de escritorio y arquitectura' },
    { id: catAudio, name: 'Equipamiento Studio & Hostelería', nodeType: 'category' as const, code: 'EQP', description: 'Audio de precisión y maquinaria boutique' },
    { id: catVacio, name: 'Accesorios Temporada Próxima', nodeType: 'category' as const, code: 'ACC', description: 'Categoría preparada para nuevos lanzamientos' },
  ];

  const brdVesper = makeDemoId('brd');
  const brdKlang = makeDemoId('brd');
  const brdAtelier = makeDemoId('brd');
  const brands = [
    { id: brdVesper, name: 'Vesper Studio', country: 'España', website: 'https://vesperstudio.example', contactEmail: 'comercial@vesperstudio.example', description: 'Mobiliario e iluminación arquitectónica en latón y madera maciza.' },
    { id: brdKlang, name: 'Klangwerk Precision', country: 'Alemania', website: 'https://klangwerk.example', contactEmail: 'b2b@klangwerk.example', description: 'Monitores acústicos y hardware profesional de aluminio mecanizado.' },
    { id: brdAtelier, name: 'Atelier Barista & Gres', country: 'Italia', website: 'https://ateliergres.example', contactEmail: 'export@ateliergres.example', description: 'Equipamiento de hostelería boutique y cerámica artesanal.' },
  ];

  const mfgValencia = makeDemoId('mfg');
  const mfgMunich = makeDemoId('mfg');
  const manufacturers = [
    { id: mfgValencia, name: 'Talleres Levante Contract S.A.', country: 'España', contactName: 'Carlos Navarro', contactEmail: 'produccion@levante.example' },
    { id: mfgMunich, name: 'Bavaria Acoustic GmbH', country: 'Alemania', contactName: 'Elena Weber', contactEmail: 'oem@bavaria-acoustic.example' },
  ];

  const sup1 = makeDemoId('sup');
  const sup2 = makeDemoId('sup');
  const sup3 = makeDemoId('sup');
  const suppliers = [
    {
      id: sup1,
      tradeName: 'Maderas y Latón del Turia',
      legalName: 'Maderas y Latón del Turia S.L.',
      taxId: 'B46192834',
      supplierCode: 'PRV-001',
      country: 'España',
      province: 'Valencia',
      city: 'Paterna',
      address: 'Pol. Ind. Fuente del Jarro, Calle 4',
      phone: '+34 961 340 220',
      email: 'pedidos@turiamaderas.example',
      contactName: 'Marta Soler',
      contactRole: 'Directora Comercial',
      supplierType: 'manufacturer' as const,
      purchaseCurrency: 'EUR',
      paymentTerms: '60 días fecha factura',
      deliveryDays: 12,
      minOrderAmount: 800,
      discountPct: 5,
      shippingCost: 45,
      incoterms: 'DAP',
      status: 'active' as const,
    },
    {
      id: sup2,
      tradeName: 'EuroAudio Import Logistics',
      legalName: 'EuroAudio Logistics S.A.',
      taxId: 'A28940122',
      supplierCode: 'PRV-002',
      country: 'España',
      province: 'Madrid',
      city: 'Alcobendas',
      phone: '+34 916 509 112',
      email: 'b2b@euroaudio.example',
      contactName: 'Javier Ruiz',
      contactRole: 'Key Account Manager',
      supplierType: 'importer' as const,
      purchaseCurrency: 'EUR',
      paymentTerms: '30 días',
      deliveryDays: 5,
      minOrderAmount: 500,
      discountPct: 3,
      shippingCost: 25,
      incoterms: 'EXW',
      status: 'active' as const,
    },
    {
      id: sup3,
      tradeName: 'Milano Horeca Supply',
      legalName: 'Milano Horeca Supply S.r.l.',
      taxId: 'IT09283746512',
      supplierCode: 'PRV-003',
      country: 'Italia',
      province: 'Lombardía',
      city: 'Milán',
      phone: '+39 02 8941 200',
      email: 'export@milanohoreca.example',
      contactName: 'Luca Conti',
      contactRole: 'Export Manager',
      supplierType: 'wholesaler' as const,
      purchaseCurrency: 'EUR',
      paymentTerms: 'Transferencia 30 días',
      deliveryDays: 9,
      minOrderAmount: 1200,
      discountPct: 4,
      shippingCost: 75,
      incoterms: 'FCA',
      status: 'active' as const,
    },
  ];

  const pLamp = makeDemoId('prd');
  const pChair = makeDemoId('prd');
  const pSpeaker = makeDemoId('prd');
  const pCarafe = makeDemoId('prd');
  const pEspresso = makeDemoId('prd');

  const productsSeed = [
    {
      id: pLamp,
      name: 'Lámpara de Escritorio Meridiano Latón',
      shortDescription: 'Luminaria arquitectónica LED orientable en latón cepillado macizo.',
      longDescription: 'Diseñada para despachos ejecutivos y hoteles boutique, combina un brazo curvo fresado en latón cepillado con óptica LED anti-deslumbramiento de 2700K y regulador táctil integrado.',
      internalRef: 'REF-26-0001',
      sku: 'NCD-ILU-0001',
      ean13: generateStructuredEan13({ gs1Prefix: '840', companySeed: 'Vesper Studio', categoryNum: 6, sequenceOrder: 1 }).code,
      isTestBarcode: false,
      sourcingType: 'own' as const,
      brandId: brdVesper,
      manufacturerId: mfgValencia,
      model: 'Meridiano L-40',
      productType: 'Iluminación',
      status: 'active' as const,
      categoryId: catIlum,
      material: 'Latón cepillado y acero',
      color: 'Latón satinado',
      weight: '2.4 kg',
      dimensions: '42 × 16 × 38 cm',
      unitOfMeasure: 'Unidad',
      technicalFeatures: 'LED 12W · 2700K CRI>95 · Dimmer integrado · Cable textil trenzado',
      specifications: [
        { key: 'Potencia lumínica', value: '1.150 lm' },
        { key: 'Temperatura de color', value: '2700 K cálido' },
        { key: 'Índice reproducción (CRI)', value: '95+' },
        { key: 'Certificación', value: 'CE / RoHS' },
      ],
      originCountry: 'España',
      manufacturingCountry: 'España',
      warranty: '3 años garantía comercial',
      costPrice: 145,
      salePrice: 340,
      vatRate: 21,
      marginPct: 57.35,
      markupPct: 134.48,
      discountPct: 0,
      currency: 'EUR',
      salesUnit: 'Ud.',
      volumePrices: [
        { minQty: 5, price: 315 },
        { minQty: 15, price: 290 },
      ],
      commercialStatus: 'En catálogo',
      mainImageUrl: '/src/assets/images/prod_lamp_brass_1797176688096.jpg',
      galleryUrls: ['/src/assets/images/prod_lamp_brass_1797176688096.jpg'],
      variants: [
        { id: 'v1', sku: 'NCD-ILU-0001-LAT', ean13: generateStructuredEan13({ gs1Prefix: '840', companySeed: 'Vesper Studio', categoryNum: 6, sequenceOrder: 101 }).code, isTestBarcode: false, attributes: { Acabado: 'Latón Cepillado' }, price: 340, active: true },
        { id: 'v2', sku: 'NCD-ILU-0001-BRO', ean13: generateStructuredEan13({ gs1Prefix: '840', companySeed: 'Vesper Studio', categoryNum: 6, sequenceOrder: 102 }).code, isTestBarcode: false, attributes: { Acabado: 'Bronce Oscuro' }, price: 365, active: true },
      ],
      updatedByEmail: email,
    },
    {
      id: pChair,
      name: 'Butaca Lounge Roble & Piel Cognac',
      shortDescription: 'Estructura en roble europeo macizo con tapizado en piel plena flor.',
      longDescription: 'Butaca de recepción y salón con ensamblaje tradicional de espiga en roble europeo certificado FSC y cojines de espuma ignífuga HR tapizados en piel anilina color cognac.',
      internalRef: 'REF-26-0002',
      sku: 'NCD-MOB-0002',
      ean13: generateStructuredEan13({ gs1Prefix: '840', companySeed: 'Vesper Studio', categoryNum: 1, sequenceOrder: 2 }).code,
      isTestBarcode: false,
      sourcingType: 'own' as const,
      brandId: brdVesper,
      manufacturerId: mfgValencia,
      model: 'Siena Lounge 02',
      productType: 'Mobiliario',
      status: 'active' as const,
      categoryId: catMob,
      subcategoryId: subMobAsiento,
      familyId: famLounge,
      subfamilyId: subfamPiel,
      lineId: lineNordic,
      material: 'Roble europeo macizo y piel vacuno',
      composition: '70% madera certificada FSC, 25% piel plena flor, 5% acero',
      color: 'Cognac / Roble natural',
      weight: '16.5 kg',
      dimensions: '74 × 78 × 76 cm',
      unitOfMeasure: 'Unidad',
      technicalFeatures: 'Tapizado ignífugo EN 1021 · Barniz mate al agua',
      specifications: [
        { key: 'Altura asiento', value: '41 cm' },
        { key: 'Uso recomendado', value: 'Contract / Hotel / Oficina' },
      ],
      originCountry: 'España',
      manufacturingCountry: 'España',
      warranty: '5 años estructura',
      costPrice: 480,
      salePrice: 1120,
      vatRate: 21,
      marginPct: 57.14,
      markupPct: 133.33,
      discountPct: 5,
      currency: 'EUR',
      salesUnit: 'Ud.',
      volumePrices: [
        { minQty: 4, price: 1020 },
        { minQty: 12, price: 940 },
      ],
      commercialStatus: 'Novedad 2026',
      mainImageUrl: '/src/assets/images/prod_chair_oak_1797176688132.jpg',
      galleryUrls: ['/src/assets/images/prod_chair_oak_1797176688132.jpg'],
      variants: [
        { id: 'v1', sku: 'NCD-MOB-0002-COG', ean13: generateStructuredEan13({ gs1Prefix: '840', companySeed: 'Vesper Studio', categoryNum: 1, sequenceOrder: 201 }).code, isTestBarcode: false, attributes: { Tapizado: 'Piel Cognac', Madera: 'Roble Natural' }, price: 1120, active: true },
        { id: 'v2', sku: 'NCD-MOB-0002-ANT', ean13: generateStructuredEan13({ gs1Prefix: '840', companySeed: 'Vesper Studio', categoryNum: 1, sequenceOrder: 202 }).code, isTestBarcode: false, attributes: { Tapizado: 'Piel Antracita', Madera: 'Nogal' }, price: 1190, active: true },
      ],
      updatedByEmail: email,
    },
    {
      id: pSpeaker,
      name: 'Monitor Acústico Referencia K-8 Slate',
      shortDescription: 'Altavoz activo de campo cercano con chasis en aluminio anodizado.',
      longDescription: 'Monitor bi-amplificado Clase D de 180W RMS diseñado para estudios de postproducción, salas de juntas acústicas y retail arquitectónico.',
      internalRef: 'REF-26-0003',
      sku: 'NCD-EQP-0003',
      ean13: generateStructuredEan13({ gs1Prefix: '400', companySeed: 'Klangwerk Precision', categoryNum: 7, sequenceOrder: 3 }).code,
      isTestBarcode: false,
      sourcingType: 'purchased' as const,
      brandId: brdKlang,
      manufacturerId: mfgMunich,
      model: 'K-8 Reference',
      productType: 'Audio Profesional',
      status: 'active' as const,
      categoryId: catAudio,
      material: 'Aluminio anodizado CNC',
      color: 'Gris Pizarra',
      weight: '7.8 kg',
      dimensions: '24 × 28 × 36 cm',
      unitOfMeasure: 'Unidad',
      technicalFeatures: 'Respuesta 38 Hz – 24 kHz · Entradas XLR balanceadas y Dante',
      specifications: [
        { key: 'Potencia RMS', value: '180 W bi-amplificado' },
        { key: 'SPL máximo', value: '112 dB' },
      ],
      originCountry: 'Alemania',
      manufacturingCountry: 'Alemania',
      warranty: '3 años',
      costPrice: 310,
      salePrice: 690,
      vatRate: 21,
      marginPct: 55.07,
      markupPct: 122.58,
      discountPct: 0,
      currency: 'EUR',
      salesUnit: 'Ud.',
      commercialStatus: 'En catálogo',
      mainImageUrl: '/src/assets/images/prod_audio_speaker_1797176687229.jpg',
      galleryUrls: ['/src/assets/images/prod_audio_speaker_1797176687229.jpg'],
      variants: [
        { id: 'v1', sku: 'NCD-EQP-0003-SLT', ean13: generateStructuredEan13({ gs1Prefix: '400', companySeed: 'Klangwerk Precision', categoryNum: 7, sequenceOrder: 301 }).code, isTestBarcode: false, attributes: { Color: 'Slate Anodizado' }, price: 690, active: true },
      ],
      updatedByEmail: email,
    },
    {
      id: pCarafe,
      name: 'Set Jarra y Vasos Gres Mineral',
      shortDescription: 'Conjunto de 3 piezas en gres esmaltado cocido a alta temperatura.',
      longDescription: 'Elaborado artesanalmente para restauración de autor y espacios hospitality. Apto para lavavajillas industrial y choque térmico.',
      internalRef: 'REF-26-0004',
      sku: 'NCD-EQP-0004',
      ean13: generateStructuredEan13({ gs1Prefix: '800', companySeed: 'Atelier Barista & Gres', categoryNum: 7, sequenceOrder: 4 }).code,
      isTestBarcode: false,
      sourcingType: 'purchased' as const,
      brandId: brdAtelier,
      manufacturerId: mfgValencia,
      model: 'Terra Set 3P',
      productType: 'Menaje Contract',
      status: 'active' as const,
      categoryId: catAudio,
      material: 'Gres refractario esmaltado',
      color: 'Arena moteado',
      weight: '1.15 kg',
      dimensions: 'Jarra 18 cm · Vasos 8.5 cm',
      unitOfMeasure: 'Set',
      specifications: [
        { key: 'Capacidad jarra', value: '950 ml' },
        { key: 'Temperatura cocción', value: '1.260 °C' },
      ],
      originCountry: 'Italia',
      manufacturingCountry: 'España',
      warranty: '2 años',
      costPrice: 28,
      salePrice: 74,
      vatRate: 21,
      marginPct: 62.16,
      markupPct: 164.29,
      discountPct: 10,
      currency: 'EUR',
      salesUnit: 'Set 3 uds',
      volumePrices: [{ minQty: 12, price: 62 }],
      commercialStatus: 'Promoción',
      mainImageUrl: '/src/assets/images/prod_ceramic_carafe_1797176689912.jpg',
      galleryUrls: ['/src/assets/images/prod_ceramic_carafe_1797176689912.jpg'],
      variants: [],
      updatedByEmail: email,
    },
    {
      id: pEspresso,
      name: 'Cafetera Espresso Comercial E61 Acero & Nogal',
      shortDescription: 'Grupo profesional termoestabilizado con mandos en nogal macizo.',
      longDescription: 'Máquina compacta de un grupo con caldera dual en acero inoxidable AISI 316, bomba rotativa silenciosa y manómetro doble de extracción.',
      internalRef: 'REF-26-0005',
      sku: 'NCD-EQP-0005',
      ean13: generateStructuredEan13({ gs1Prefix: '800', companySeed: 'Atelier Barista & Gres', categoryNum: 7, sequenceOrder: 5 }).code,
      isTestBarcode: false,
      sourcingType: 'purchased' as const,
      brandId: brdAtelier,
      manufacturerId: mfgMunich,
      model: 'Barista Pro E61',
      productType: 'Maquinaria Hostelería',
      status: 'active' as const,
      categoryId: catAudio,
      material: 'Acero inoxidable cepillado y nogal',
      color: 'Inox / Nogal',
      weight: '26.5 kg',
      dimensions: '32 × 44 × 41 cm',
      unitOfMeasure: 'Unidad',
      technicalFeatures: 'Doble caldera PID · Bomba rotativa · Conexión directa a red hídrica',
      specifications: [
        { key: 'Potencia eléctrica', value: '2.200 W / 230V' },
        { key: 'Capacidad calderas', value: '1.8 L + 0.8 L' },
      ],
      originCountry: 'Italia',
      manufacturingCountry: 'Italia',
      warranty: '2 años piezas y mano de obra',
      costPrice: 1280,
      salePrice: 2490,
      vatRate: 21,
      marginPct: 48.59,
      markupPct: 94.53,
      discountPct: 0,
      currency: 'EUR',
      salesUnit: 'Ud.',
      commercialStatus: 'En catálogo',
      mainImageUrl: '/src/assets/images/prod_espresso_steel_1797176688936.jpg',
      galleryUrls: ['/src/assets/images/prod_espresso_steel_1797176688936.jpg'],
      variants: [
        { id: 'v1', sku: 'NCD-EQP-0005-230', ean13: generateStructuredEan13({ gs1Prefix: '800', companySeed: 'Atelier Barista & Gres', categoryNum: 7, sequenceOrder: 501 }).code, isTestBarcode: false, attributes: { Tensión: '230V EU', Acabado: 'Nogal' }, price: 2490, active: true },
      ],
      updatedByEmail: email,
    },
  ];

  const productSuppliersSeed = [
    { productId: pLamp, supplierId: sup1, isPrimary: true, supplierRef: 'TUR-LAM-40', purchasePrice: 145, discountPct: 5, minOrderQty: 4, deliveryDays: 10, priceUpdatedAt: '2026-11-15', priceHistory: [{ date: '2026-06-01', price: 152, note: 'Tarifa verano' }, { date: '2026-11-15', price: 145, note: 'Acuerdo anual' }] },
    { productId: pLamp, supplierId: sup2, isPrimary: false, supplierRef: 'EAL-ML40', purchasePrice: 158, discountPct: 0, minOrderQty: 2, deliveryDays: 5, priceUpdatedAt: '2026-10-01', priceHistory: [{ date: '2026-10-01', price: 158, note: 'Stock rápido Madrid' }] },
    { productId: pChair, supplierId: sup1, isPrimary: true, supplierRef: 'TUR-SIE-02', purchasePrice: 480, discountPct: 5, minOrderQty: 2, deliveryDays: 14, priceUpdatedAt: '2026-11-20', priceHistory: [{ date: '2026-11-20', price: 480, note: 'Nueva serie' }] },
    { productId: pSpeaker, supplierId: sup2, isPrimary: true, supplierRef: 'KLG-K8-S', purchasePrice: 310, discountPct: 3, minOrderQty: 2, deliveryDays: 5, priceUpdatedAt: '2026-12-01', priceHistory: [{ date: '2026-12-01', price: 310, note: 'Importación directa' }] },
    { productId: pCarafe, supplierId: sup3, isPrimary: true, supplierRef: 'MLH-TER-03', purchasePrice: 28, discountPct: 4, minOrderQty: 12, deliveryDays: 9, priceUpdatedAt: '2026-11-05', priceHistory: [{ date: '2026-11-05', price: 28, note: 'Lote cerámica' }] },
    { productId: pEspresso, supplierId: sup3, isPrimary: true, supplierRef: 'MLH-E61-NW', purchasePrice: 1280, discountPct: 4, minOrderQty: 1, deliveryDays: 9, priceUpdatedAt: '2026-11-28', priceHistory: [{ date: '2026-05-10', price: 1320, note: 'Lista inicial' }, { date: '2026-11-28', price: 1280, note: 'Descuento volumen Q4' }] },
  ];

  const sel1 = makeDemoId('sel');
  const sel2 = makeDemoId('sel');
  const sellersSeed = [
    { id: sel1, sellerCode: 'VND-01', firstName: 'Lucía', lastName: 'Mendoza', email: 'lucia.mendoza@nortecontract.example', phone: '+34 610 223 411', commercialZone: 'Centro & Norte', provinces: ['Madrid', 'Vizcaya', 'Navarra'], territories: ['España Centro', 'País Vasco'], status: 'active' as const },
    { id: sel2, sellerCode: 'VND-02', firstName: 'Marc', lastName: 'Puigdomènech', email: 'marc.p@nortecontract.example', phone: '+34 622 891 004', commercialZone: 'Levante & Baleares', provinces: ['Barcelona', 'Valencia', 'Islas Baleares'], territories: ['Arco Mediterráneo'], status: 'active' as const },
  ];

  const tarGeneral = makeDemoId('tar');
  const tarDist = makeDemoId('tar');
  const tariffsSeed = [
    { id: tarGeneral, name: 'Tarifa General PVP B2B 2026', tariffType: 'general' as const, currency: 'EUR', discountPct: 0, minPriceFloor: 15, validFrom: '2026-01-01', validTo: '2026-12-31', priceOverrides: [], history: [{ date: '2026-01-01', summary: 'Publicación tarifa anual 2026' }], active: true },
    { id: tarDist, name: 'Tarifa Distribuidores Oficiales (-18%)', tariffType: 'distributors' as const, currency: 'EUR', discountPct: 18, minPriceFloor: 20, validFrom: '2026-01-01', validTo: '2026-12-31', priceOverrides: [{ productId: pEspresso, customPrice: 1990 }], history: [{ date: '2026-02-15', summary: 'Ajuste precio especial E61 para distribuidores' }], active: true },
  ];

  const grpContract = makeDemoId('grp');
  const clientGroupsSeed = [
    { id: grpContract, name: 'Estudios de Arquitectura & Contract', groupType: 'sector' as const, description: 'Despacho de interiorismo, hoteles boutique y estudios prescriptores', tariffId: tarGeneral, discountPct: 12 },
  ];

  const clientsSeed = [
    { id: makeDemoId('cli'), clientCode: 'CLI-101', legalName: 'Estudio Serrano Interiorismo S.L.', tradeName: 'Serrano Arquitectura', taxId: 'B87123456', fiscalAddress: 'C/ Velázquez 62, Madrid', commercialAddress: 'C/ Velázquez 62, Madrid', country: 'España', province: 'Madrid', city: 'Madrid', phone: '+34 914 330 912', email: 'compras@serranoarq.example', contactName: 'Beatriz Serrano', clientType: 'Prescriptor Contract', businessActivity: 'Arquitectura y equipamiento hotelero', paymentTerms: '30 días', tariffId: tarGeneral, groupId: grpContract, discountPct: 12, sellerId: sel1, status: 'active' as const },
    { id: makeDemoId('cli'), clientCode: 'CLI-102', legalName: 'Grupo Hotelero Costa Brava S.A.', tradeName: 'Hoteles Empordà', taxId: 'A17456789', country: 'España', province: 'Girona', city: 'Begur', phone: '+34 972 624 100', email: 'equipamiento@empordahotels.example', contactName: 'Oriol Casals', clientType: 'Cadena Hotelera', paymentTerms: '60 días', tariffId: tarGeneral, groupId: grpContract, discountPct: 15, sellerId: sel2, status: 'active' as const },
  ];

  const storesSeed = [
    { id: makeDemoId('str'), tradeName: 'Showroom Flagship Madrid Salamanca', address: 'C/ Claudio Coello 84', city: 'Madrid', province: 'Madrid', country: 'España', phone: '+34 915 760 100', email: 'madrid@nortecontract.example', openingHours: 'L-V 10:00–20:00 · S 10:30–14:30', storeType: 'Showroom Propio', parentCompany: 'Norte Contract & Diseño S.L.', commercialGroup: 'Red Propia Iberia', chainName: 'Norte Showrooms', sellerId: sel1, status: 'active' as const },
    { id: makeDemoId('str'), tradeName: 'Espai Eixample Barcelona', address: 'Rambla de Catalunya 110', city: 'Barcelona', province: 'Barcelona', country: 'España', phone: '+34 932 158 440', email: 'bcn@nortecontract.example', openingHours: 'L-S 10:00–20:30', storeType: 'Tienda Asociada', parentCompany: 'Catalunya Diseño S.L.', commercialGroup: 'Red Propia Iberia', chainName: 'Norte Showrooms', sellerId: sel2, status: 'active' as const },
  ];

  const distributorsSeed = [
    { id: makeDemoId('dst'), tradeName: 'Ibérica Contract Distribution', legalName: 'Ibérica Contract Distribution S.A.', taxId: 'A48912345', contactName: 'Iñigo Etxebarria', email: 'canal@ibericacontract.example', phone: '+34 944 210 800', distributionZones: ['País Vasco', 'Navarra', 'Portugal Norte'], countries: ['España', 'Portugal'], geographicCoverage: 'Norte peninsular y Oporto con almacén regulador en Bilbao', brandIds: [brdVesper, brdKlang], productIds: [pLamp, pChair, pSpeaker], discountPct: 18, commercialConditions: 'Pedido mínimo palet completo, entrega 48h en zona norte.', tariffId: tarDist, sellerId: sel1, status: 'active' as const },
  ];

  const dcatId = makeDemoId('dcat');
  const slug = `coleccion-contract-2026-${uid.slice(0, 6).toLowerCase()}-${Date.now().toString(36).slice(-4)}`;
  const catalogBase = {
    ownerId: uid,
    name: 'Colección Architectural & Hospitality 2026',
    slug,
    description: 'Selección curada de mobiliario, iluminación de latón, audio de referencia y equipamiento barista para proyectos contract.',
    catalogType: 'collection' as const,
    template: 'editorial' as const,
    published: true,
    coverTitle: 'Colección Architectural & Hospitality 2026',
    coverSubtitle: 'Mobiliario europeo en roble macizo, iluminación técnica y equipamiento de precisión para espacios contemporáneos.',
    coverImageUrl: '/src/assets/images/hero_catalog_showroom_1797176686912.jpg',
    companyPresentation: 'En Norte Contract & Diseño seleccionamos y fabricamos piezas duraderas con trazabilidad industrial europea para hoteles, oficinas y estudios de arquitectura.',
    contactInfo: `Showroom Madrid: C/ Claudio Coello 84 · ${email} · +34 912 480 310`,
    commercialTerms: 'Precios expresados en EUR. Plazos de entrega orientativos 5–14 días laborables según stock y acabados. Garantía comercial europea de 2 a 5 años.',
    branding: {
      primaryColor: '#0F172A',
      accentColor: '#1D4ED8',
      bgColor: '#FAF9F6',
      fontFamily: 'serif' as const,
      columns: 3 as const,
      cardStyle: 'editorial' as const,
      showHeader: true,
      showFooter: true,
      bannerText: 'Edición Profesional 2026 · Proyectos Contract & Retail',
    },
    visibleFields: {
      photo: true,
      name: true,
      description: true,
      brand: true,
      internalRef: true,
      sku: true,
      ean13: false,
      price: true,
      includeVat: false,
      discount: true,
      specs: true,
      variants: true,
      salesUnit: true,
      availability: true,
    },
    sections: [
      {
        id: 'sec-1',
        title: 'Mobiliario & Iluminación de Autor',
        subtitle: 'Piezas estructurales en roble europeo, piel plena flor y latón macizo',
        productIds: [pChair, pLamp],
      },
      {
        id: 'sec-2',
        title: 'Studio Audio & Hospitality Boutique',
        subtitle: 'Ingeniería acústica y equipamiento profesional para restauración',
        productIds: [pSpeaker, pEspresso, pCarafe],
      },
    ],
    tariffId: tarGeneral,
  };

  return {
    catMob,
    catIlum,
    catAudio,
    brdVesper,
    brdKlang,
    brdAtelier,
    categories,
    brands,
    manufacturers,
    suppliers,
    productsSeed,
    productSuppliersSeed,
    sellersSeed,
    tariffsSeed,
    clientGroupsSeed,
    clientsSeed,
    storesSeed,
    distributorsSeed,
    dcatId,
    slug,
    catalogBase,
  };
}

async function seedLocalCommercialDataset(): Promise<void> {
  const now = new Date().toISOString();
  const uid = LOCAL_OWNER_ID;
  const email = LOCAL_USER_EMAIL;
  const e = buildSeedEntities(uid, email);

  const current = readStoredDataset() || createEmptyLocalDataset();
  const keepNonDemo = <T extends { id: string }>(arr: T[]) =>
    arr.filter((item) => !isDemoRecordId(item.id));

  const digitalCatalog: DigitalCatalog = {
    id: e.dcatId,
    ...e.catalogBase,
    createdAt: now,
    updatedAt: now,
  };

  const dataset: CatalogDataset = {
    workspace: current.workspace,
    products: [
      ...keepNonDemo(current.products),
      ...e.productsSeed.map((p) => ({ ownerId: uid, ...p, createdAt: now, updatedAt: now })),
    ],
    categories: [
      ...keepNonDemo(current.categories),
      ...e.categories.map((c, idx) => ({ ownerId: uid, ...c, sortOrder: idx + 1, createdAt: now, updatedAt: now })),
    ],
    brands: [
      ...keepNonDemo(current.brands),
      ...e.brands.map((b) => ({ ownerId: uid, ...b, createdAt: now, updatedAt: now })),
    ],
    manufacturers: [
      ...keepNonDemo(current.manufacturers),
      ...e.manufacturers.map((m) => ({ ownerId: uid, ...m, createdAt: now, updatedAt: now })),
    ],
    suppliers: [
      ...keepNonDemo(current.suppliers),
      ...e.suppliers.map((s) => ({ ownerId: uid, ...s, createdAt: now, updatedAt: now })),
    ],
    productSuppliers: [
      ...keepNonDemo(current.productSuppliers),
      ...e.productSuppliersSeed.map((ps) => ({ id: makeDemoId('ps'), ownerId: uid, ...ps, createdAt: now, updatedAt: now })),
    ],
    sellers: [
      ...keepNonDemo(current.sellers),
      ...e.sellersSeed.map((s) => ({ ownerId: uid, ...s, createdAt: now, updatedAt: now })),
    ],
    clientGroups: [
      ...keepNonDemo(current.clientGroups),
      ...e.clientGroupsSeed.map((g) => ({ ownerId: uid, ...g, createdAt: now, updatedAt: now })),
    ],
    clients: [
      ...keepNonDemo(current.clients),
      ...e.clientsSeed.map((c) => ({ ownerId: uid, ...c, createdAt: now, updatedAt: now })),
    ],
    stores: [
      ...keepNonDemo(current.stores),
      ...e.storesSeed.map((s) => ({ ownerId: uid, ...s, createdAt: now, updatedAt: now })),
    ],
    distributors: [
      ...keepNonDemo(current.distributors),
      ...e.distributorsSeed.map((d) => ({ ownerId: uid, ...d, createdAt: now, updatedAt: now })),
    ],
    tariffs: [
      ...keepNonDemo(current.tariffs),
      ...e.tariffsSeed.map((t) => ({ ownerId: uid, ...t, createdAt: now, updatedAt: now })),
    ],
    documents: current.documents,
    savedFilters: current.savedFilters,
    auditLogs: [
      {
        id: makeId('aud'),
        ownerId: uid,
        entityType: 'workspace',
        entityName: 'Datos de prueba',
        action: 'import' as const,
        summary: 'Carga de datos de prueba (productos, categorías, proveedores, tarifas y catálogo digital).',
        userEmail: email,
        createdAt: now,
      },
      ...(current.auditLogs || []),
    ].slice(0, 150),
    digitalCatalogs: [...keepNonDemo(current.digitalCatalogs), digitalCatalog],
  };

  writeStoredDataset(dataset);

  const pubMap = readPublicCatalogsMap();
  Object.keys(pubMap).forEach((slugKey) => {
    if (isDemoRecordId(pubMap[slugKey]?.catalogId)) {
      delete pubMap[slugKey];
    }
  });
  const pubSnapshot = buildPublicCatalogSnapshot(digitalCatalog, dataset);
  pubMap[e.slug] = {
    ...pubSnapshot,
    id: e.slug,
    createdAt: now,
    updatedAt: now,
  };
  writePublicCatalogsMap(pubMap);
}

export async function seedCommercialDataset(): Promise<void> {
  if (currentStorageMode === 'local') {
    await seedLocalCommercialDataset();
    return;
  }

  const { uid, email } = getUidOrThrow();
  const batch = writeBatch(db);
  const now = serverTimestamp();
  const e = buildSeedEntities(uid, email);

  const wsRef = doc(db, 'workspaces', uid);
  const existingWs = await getDoc(wsRef);
  const wsFields = {
    companyName: 'Norte Contract & Diseño S.L.',
    skuPrefix: 'NCD',
    skuPattern: '{PREFIX}-{CAT}-{SEQ}',
    defaultCurrency: 'EUR',
    defaultVat: 21,
    contactEmail: email,
    contactPhone: '+34 912 480 310',
    address: 'Paseo de la Castellana 142, Madrid, España',
    updatedAt: now,
  };
  if (existingWs.exists()) {
    batch.update(wsRef, wsFields);
  } else {
    batch.set(wsRef, {
      ownerId: uid,
      ...wsFields,
      createdAt: now,
    });
  }

  e.categories.forEach((c, idx) => {
    batch.set(doc(db, 'categories', c.id), {
      ownerId: uid,
      name: c.name,
      nodeType: c.nodeType,
      ...(c.parentId ? { parentId: c.parentId } : {}),
      code: c.code,
      ...(c.description ? { description: c.description } : {}),
      sortOrder: idx + 1,
      createdAt: now,
      updatedAt: now,
    });
  });

  e.brands.forEach(({ id, ...brandData }) => {
    batch.set(doc(db, 'brands', id), { ownerId: uid, ...brandData, createdAt: now, updatedAt: now });
  });
  e.manufacturers.forEach(({ id, ...mfgData }) => {
    batch.set(doc(db, 'manufacturers', id), { ownerId: uid, ...mfgData, createdAt: now, updatedAt: now });
  });
  e.suppliers.forEach(({ id, ...supData }) => {
    batch.set(doc(db, 'suppliers', id), { ownerId: uid, ...supData, createdAt: now, updatedAt: now });
  });
  e.productsSeed.forEach(({ id, ...prodData }) => {
    batch.set(doc(db, 'products', id), { ownerId: uid, ...prodData, createdAt: now, updatedAt: now });
  });
  e.sellersSeed.forEach(({ id, ...selData }) => {
    batch.set(doc(db, 'sellers', id), { ownerId: uid, ...selData, createdAt: now, updatedAt: now });
  });
  e.tariffsSeed.forEach(({ id, ...tarData }) => {
    batch.set(doc(db, 'tariffs', id), { ownerId: uid, ...tarData, createdAt: now, updatedAt: now });
  });
  e.clientGroupsSeed.forEach(({ id, ...grpData }) => {
    batch.set(doc(db, 'clientGroups', id), { ownerId: uid, ...grpData, createdAt: now, updatedAt: now });
  });
  e.clientsSeed.forEach(({ id, ...cliData }) => {
    batch.set(doc(db, 'clients', id), { ownerId: uid, ...cliData, createdAt: now, updatedAt: now });
  });
  e.storesSeed.forEach(({ id, ...strData }) => {
    batch.set(doc(db, 'stores', id), { ownerId: uid, ...strData, createdAt: now, updatedAt: now });
  });
  e.distributorsSeed.forEach(({ id, ...dstData }) => {
    batch.set(doc(db, 'distributors', id), { ownerId: uid, ...dstData, createdAt: now, updatedAt: now });
  });

  const { tariffId: _unusedTariffId, ...publicCatalogBase } = e.catalogBase;
  batch.set(doc(db, 'digitalCatalogs', e.dcatId), {
    ...e.catalogBase,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedCommercialDataset:base');
  }

  const batchDeps = writeBatch(db);
  e.productSuppliersSeed.forEach((ps) => {
    batchDeps.set(doc(db, 'productSuppliers', makeDemoId('ps')), { ownerId: uid, ...ps, createdAt: now, updatedAt: now });
  });

  const brandLookup: Record<string, string> = {
    [e.brdVesper]: 'Vesper Studio',
    [e.brdKlang]: 'Klangwerk Precision',
    [e.brdAtelier]: 'Atelier Barista & Gres',
  };
  const catLookup: Record<string, string> = {
    [e.catMob]: 'Mobiliario Contract',
    [e.catIlum]: 'Iluminación Técnica',
    [e.catAudio]: 'Equipamiento Studio & Hostelería',
  };
  const publicItems = e.productsSeed.map((p) =>
    stripUndefined({
      id: p.id,
      name: p.name,
      shortDescription: p.shortDescription,
      longDescription: p.longDescription,
      brandName: brandLookup[p.brandId],
      categoryName: catLookup[p.categoryId],
      internalRef: p.internalRef,
      sku: p.sku,
      ean13: p.ean13,
      isTestBarcode: p.isTestBarcode,
      salePrice: p.salePrice,
      vatRate: p.vatRate,
      discountPct: p.discountPct,
      currency: p.currency,
      salesUnit: p.salesUnit,
      status: p.status,
      mainImageUrl: p.mainImageUrl,
      galleryUrls: p.galleryUrls,
      specifications: p.specifications,
      technicalFeatures: p.technicalFeatures,
      variants: p.variants,
      material: p.material,
      dimensions: p.dimensions,
      color: p.color,
    })
  );

  batchDeps.set(doc(db, 'publicCatalogs', e.slug), {
    ...publicCatalogBase,
    catalogId: e.dcatId,
    items: publicItems,
    createdAt: now,
    updatedAt: now,
  });

  batchDeps.set(doc(db, 'auditLogs', makeId('aud')), {
    ownerId: uid,
    entityType: 'workspace',
    entityName: 'Datos de prueba',
    action: 'import',
    summary: 'Carga de datos de prueba: productos, categorías, proveedores, red comercial, tarifas y catálogo digital.',
    userEmail: email,
    createdAt: now,
  });

  try {
    await batchDeps.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedCommercialDataset:deps');
  }
}

export async function deleteDemoDataset(dataset: CatalogDataset): Promise<void> {
  if (currentStorageMode === 'local') {
    const current = readStoredDataset() || dataset;
    const keepNonDemo = <T extends { id: string }>(arr: T[]) =>
      arr.filter((item) => !isDemoRecordId(item.id));

    const cleaned: CatalogDataset = {
      ...current,
      products: keepNonDemo(current.products),
      categories: keepNonDemo(current.categories),
      brands: keepNonDemo(current.brands),
      manufacturers: keepNonDemo(current.manufacturers),
      suppliers: keepNonDemo(current.suppliers),
      productSuppliers: current.productSuppliers.filter(
        (ps) =>
          !isDemoRecordId(ps.id) &&
          !isDemoRecordId(ps.productId) &&
          !isDemoRecordId(ps.supplierId)
      ),
      sellers: keepNonDemo(current.sellers),
      clientGroups: keepNonDemo(current.clientGroups),
      clients: keepNonDemo(current.clients),
      stores: keepNonDemo(current.stores),
      distributors: keepNonDemo(current.distributors),
      tariffs: keepNonDemo(current.tariffs),
      documents: keepNonDemo(current.documents),
      savedFilters: keepNonDemo(current.savedFilters),
      digitalCatalogs: keepNonDemo(current.digitalCatalogs),
    };

    appendLocalAuditLog(
      cleaned,
      'workspace',
      'Datos de prueba',
      'delete',
      'Eliminados todos los datos de prueba conservando los registros propios.'
    );
    writeStoredDataset(cleaned);

    const pubMap = readPublicCatalogsMap();
    Object.keys(pubMap).forEach((slugKey) => {
      if (isDemoRecordId(pubMap[slugKey]?.catalogId)) {
        delete pubMap[slugKey];
      }
    });
    writePublicCatalogsMap(pubMap);
    return;
  }

  getUidOrThrow();
  const refsToDelete: ReturnType<typeof doc>[] = [];
  const collect = (col: string, items: { id: string }[]) => {
    items.forEach((item) => {
      if (isDemoRecordId(item.id)) {
        refsToDelete.push(doc(db, col, item.id));
      }
    });
  };

  collect('products', dataset.products);
  collect('categories', dataset.categories);
  collect('brands', dataset.brands);
  collect('manufacturers', dataset.manufacturers);
  collect('suppliers', dataset.suppliers);
  dataset.productSuppliers.forEach((ps) => {
    if (isDemoRecordId(ps.id) || isDemoRecordId(ps.productId) || isDemoRecordId(ps.supplierId)) {
      refsToDelete.push(doc(db, 'productSuppliers', ps.id));
    }
  });
  collect('sellers', dataset.sellers);
  collect('clientGroups', dataset.clientGroups);
  collect('clients', dataset.clients);
  collect('stores', dataset.stores);
  collect('distributors', dataset.distributors);
  collect('tariffs', dataset.tariffs);
  collect('documents', dataset.documents);
  collect('savedFilters', dataset.savedFilters);
  for (const dc of dataset.digitalCatalogs) {
    if (isDemoRecordId(dc.id)) {
      refsToDelete.push(doc(db, 'digitalCatalogs', dc.id));
      if (dc.slug) {
        const pubRef = doc(db, 'publicCatalogs', dc.slug);
        try {
          const pubSnap = await getDoc(pubRef);
          if (pubSnap.exists()) {
            refsToDelete.push(pubRef);
          }
        } catch {
          // Public snapshot may not exist or belong to another state; skip safely
        }
      }
    }
  }

  try {
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(db);
      refsToDelete.slice(i, i + 400).forEach((r) => batch.delete(r));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'demo_dataset');
  }
  await safeLogAudit(
    'workspace',
    'Datos de prueba',
    'delete',
    'Eliminados los registros de demostración en Firestore.'
  );
}

export async function searchProductAcrossPublicCatalogs(code: string): Promise<{ product: Product; variant?: ProductVariant; catalogName: string } | null> {
  const needle = code.trim().toLowerCase();
  if (!needle) return null;

  try {
    const snap = await getDocs(collection(db, 'publicCatalogs'));
    for (const docSnap of snap.docs) {
      const data = docSnap.data() as PublicCatalog;
      if (!data.published || !Array.isArray(data.items)) continue;
      for (const item of data.items) {
        if (!item) continue;
        if (
          (item.ean13 || '').trim().toLowerCase() === needle ||
          (item.sku || '').trim().toLowerCase() === needle ||
          (item.internalRef || '').trim().toLowerCase() === needle ||
          item.id.toLowerCase() === needle
        ) {
          const productObj: Product = {
            id: item.id,
            ownerId: data.ownerId,
            name: item.name,
            shortDescription: item.shortDescription,
            longDescription: item.longDescription,
            sku: item.sku,
            ean13: item.ean13,
            internalRef: item.internalRef,
            status: item.status,
            salePrice: item.salePrice,
            vatRate: item.vatRate || 21,
            discountPct: item.discountPct || 0,
            currency: item.currency || 'EUR',
            salesUnit: item.salesUnit,
            mainImageUrl: item.mainImageUrl,
            galleryUrls: item.galleryUrls || [],
            specifications: item.specifications || [],
            technicalFeatures: item.technicalFeatures,
            variants: item.variants || [],
            material: item.material,
            dimensions: item.dimensions,
            color: item.color,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return { product: productObj, catalogName: data.name };
        }
        const matchedVar = (item.variants || []).find(
          (v: ProductVariant) =>
            v.active &&
            ((v.ean13 || '').trim().toLowerCase() === needle ||
              (v.sku || '').trim().toLowerCase() === needle)
        );
        if (matchedVar) {
          const productObj: Product = {
            id: item.id,
            ownerId: data.ownerId,
            name: item.name,
            shortDescription: item.shortDescription,
            longDescription: item.longDescription,
            sku: item.sku,
            ean13: item.ean13,
            internalRef: item.internalRef,
            status: item.status,
            salePrice: item.salePrice,
            vatRate: item.vatRate || 21,
            discountPct: item.discountPct || 0,
            currency: item.currency || 'EUR',
            salesUnit: item.salesUnit,
            mainImageUrl: item.mainImageUrl,
            galleryUrls: item.galleryUrls || [],
            specifications: item.specifications || [],
            technicalFeatures: item.technicalFeatures,
            variants: item.variants || [],
            material: item.material,
            dimensions: item.dimensions,
            color: item.color,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          return { product: productObj, variant: matchedVar, catalogName: data.name };
        }
      }
    }
  } catch (err) {
    console.warn('Public catalog search error:', err);
  }
  return null;
}

