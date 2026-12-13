import React, { useMemo, useState } from 'react';
import {
  Archive,
  Camera,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Factory,
  FileSpreadsheet,
  Link2,
  MoreHorizontal,
  Package,
  Plus,
  Printer,
  Search,
  Settings2,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import {
  COMMERCIAL_STATUSES,
  COUNTRIES,
  CURRENCY_OPTIONS,
  PRODUCT_TYPES,
  SALES_UNITS,
  UNITS_OF_MEASURE,
  VARIANT_ATTRIBUTE_NAMES,
  VAT_RATE_OPTIONS,
  WARRANTIES,
} from '../../constants/catalogOptions';
import {
  bulkUpdateProducts,
  createRecord,
  deleteRecord,
  saveWorkspaceConfig,
  updateRecord,
} from '../../services/catalogService';
import type {
  CatalogDataset,
  CategoryNodeType,
  ModuleId,
  Product,
  ProductAttachment,
  ProductSourcingType,
  ProductStatus,
  ProductVariant,
  VolumePriceTier,
} from '../../types/catalog';
import {
  GS1_COUNTRY_PREFIXES,
  deriveGs1CompanyCode,
  generateInternalRef,
  generateStructuredEan13,
  generateStructuredSku,
  resolveGs1PrefixForCountry,
  validateEan13,
} from '../../utils/barcode';
import { computeMarginAndMarkup, formatCurrency, formatDate } from '../../utils/formatters';
import { compressImageFileToDataUrl, readAttachmentFileToDataUrl } from '../../utils/imageUpload';
import { sanitizeMediaSrc } from '../../utils/urlSecurity';
import { ActionDropdown } from '../ui/ActionDropdown';
import { BarcodeDisplay, BarcodeScannerModal } from '../ui/BarcodeDisplay';
import { ConsistentSelect } from '../ui/ConsistentSelect';
import { FieldHint, ModuleGuideBanner } from '../ui/DidacticComponents';
import { ImageField } from '../ui/ImageField';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface ProductsViewProps {
  dataset: CatalogDataset;
  userEmail: string;
  onRefresh: () => Promise<void>;
  onNavigate?: (module: ModuleId) => void;
}

interface DraftSupplierLink {
  tempId: string;
  supplierId: string;
  supplierRef: string;
  purchasePrice: number;
  discountPct: number;
  deliveryDays: number;
  isPrimary: boolean;
}

const PRESET_IMAGES = [
  { label: 'Lámpara Latón', url: '/src/assets/images/prod_lamp_brass_1797176688096.jpg' },
  { label: 'Butaca Roble & Piel', url: '/src/assets/images/prod_chair_oak_1797176688132.jpg' },
  { label: 'Monitor Audio Slate', url: '/src/assets/images/prod_audio_speaker_1797176687229.jpg' },
  { label: 'Set Jarra Gres', url: '/src/assets/images/prod_ceramic_carafe_1797176689912.jpg' },
  { label: 'Cafetera E61 Inox', url: '/src/assets/images/prod_espresso_steel_1797176688936.jpg' },
  { label: 'Showroom Editorial', url: '/src/assets/images/hero_catalog_showroom_1797176686912.jpg' },
];

type FormTab =
  | 'identification'
  | 'descriptions'
  | 'classification'
  | 'technical'
  | 'commercial'
  | 'media'
  | 'variants'
  | 'barcode';

const ALL_FORM_STEPS: FormTab[] = [
  'identification',
  'descriptions',
  'classification',
  'technical',
  'commercial',
  'media',
  'variants',
  'barcode',
];

const emptyProduct = (currency = 'EUR', vatRate = 21): Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => ({
  name: '',
  shortDescription: '',
  longDescription: '',
  internalRef: '',
  sku: '',
  ean13: '',
  isTestBarcode: false,
  sourcingType: 'own' as ProductSourcingType,
  brandId: '',
  manufacturerId: '',
  model: '',
  productType: '',
  status: 'active',
  categoryId: '',
  subcategoryId: '',
  familyId: '',
  subfamilyId: '',
  lineId: '',
  material: '',
  composition: '',
  color: '',
  size: '',
  weight: '',
  dimensions: '',
  unitOfMeasure: 'Unidad',
  technicalFeatures: '',
  specifications: [],
  originCountry: 'España',
  manufacturingCountry: 'España',
  warranty: '2 años',
  notes: '',
  costPrice: 0,
  salePrice: 0,
  vatRate,
  marginPct: 0,
  markupPct: 0,
  discountPct: 0,
  currency,
  salesUnit: 'Ud.',
  volumePrices: [],
  commercialStatus: 'En catálogo',
  mainImageUrl: '',
  galleryUrls: [],
  attachments: [],
  variants: [],
});

export const ProductsView: React.FC<ProductsViewProps> = ({
  dataset,
  userEmail,
  onRefresh,
  onNavigate,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'name' | 'price_asc' | 'price_desc' | 'sku'>('name');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formTab, setFormTab] = useState<FormTab>('identification');
  const [visitedSteps, setVisitedSteps] = useState<Set<FormTab>>(new Set(['identification']));
  const [eanCountryPrefix, setEanCountryPrefix] = useState<string>('840');
  const [eanPrefixManual, setEanPrefixManual] = useState<boolean>(false);
  const [eanCompanyCode, setEanCompanyCode] = useState<string>('');
  const [codeCarouselIndex, setCodeCarouselIndex] = useState<0 | 1>(0);
  const [form, setForm] = useState(() =>
    emptyProduct(dataset.workspace?.defaultCurrency || 'EUR', dataset.workspace?.defaultVat ?? 21)
  );
  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline supplier linking inside Product Editor
  const [draftSupplierLinks, setDraftSupplierLinks] = useState<DraftSupplierLink[]>([]);
  const [inlineSupForm, setInlineSupForm] = useState({
    supplierId: '',
    supplierRef: '',
    purchasePrice: 0,
    discountPct: 0,
    deliveryDays: 7,
    isPrimary: true,
  });
  const [savingSupLink, setSavingSupLink] = useState(false);

  // Variant matrix generator state
  const [attrName1, setAttrName1] = useState('Talla');
  const [attrVals1, setAttrVals1] = useState('S, M, L');
  const [attrName2, setAttrName2] = useState('Color');
  const [attrVals2, setAttrVals2] = useState('Negro, Arena');

  // Modals
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'search' | 'form_ean13'>('search');
  const [skuConfigOpen, setSkuConfigOpen] = useState(false);
  const [skuPrefix, setSkuPrefix] = useState(dataset.workspace?.skuPrefix || 'CLB');
  const [skuPattern, setSkuPattern] = useState(dataset.workspace?.skuPattern || '{PREFIX}-{CAT}-{SEQ}');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<'' | ProductStatus>('');
  const [bulkCategory, setBulkCategory] = useState('');
  const [bulkPriceDeltaPct, setBulkPriceDeltaPct] = useState('');
  const [labelsOpen, setLabelsOpen] = useState(false);

  const brandMap = useMemo(() => new Map(dataset.brands.map((b) => [b.id, b.name])), [dataset.brands]);
  const catMap = useMemo(() => new Map(dataset.categories.map((c) => [c.id, c])), [dataset.categories]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return dataset.products
      .filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
        if (brandFilter !== 'all' && p.brandId !== brandFilter) return false;
        if (q) {
          const hit =
            p.name.toLowerCase().includes(q) ||
            (p.sku || '').toLowerCase().includes(q) ||
            (p.internalRef || '').toLowerCase().includes(q) ||
            (p.ean13 || '').toLowerCase().includes(q) ||
            (p.model || '').toLowerCase().includes(q) ||
            (p.variants || []).some(
              (v) => v.sku.toLowerCase().includes(q) || (v.ean13 || '').toLowerCase().includes(q)
            );
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.salePrice - b.salePrice;
        if (sortBy === 'price_desc') return b.salePrice - a.salePrice;
        if (sortBy === 'sku') return (a.sku || '').localeCompare(b.sku || '');
        return a.name.localeCompare(b.name);
      });
  }, [dataset.products, searchTerm, statusFilter, categoryFilter, brandFilter, sortBy]);

  const goToStep = (step: FormTab) => {
    setFormTab(step);
    setVisitedSteps((prev) => {
      if (prev.has(step)) return prev;
      const next = new Set(prev);
      next.add(step);
      return next;
    });
  };

  const openCreate = () => {
    const defaultCurrency = dataset.workspace?.defaultCurrency || 'EUR';
    const defaultVat = dataset.workspace?.defaultVat ?? 21;
    const initial = emptyProduct(defaultCurrency, defaultVat);
    setEditingProduct(null);
    setFormTab('identification');
    setVisitedSteps(new Set(['identification']));
    setEanCountryPrefix(resolveGs1PrefixForCountry(initial.originCountry));
    setEanPrefixManual(false);
    setEanCompanyCode('');
    setCodeCarouselIndex(0);
    setFormError('');
    setDraftSupplierLinks([]);
    setInlineSupForm({
      supplierId: '',
      supplierRef: '',
      purchasePrice: 0,
      discountPct: 0,
      deliveryDays: 7,
      isPrimary: true,
    });
    setForm(initial);
    setEditorOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setFormTab('identification');
    setVisitedSteps(new Set(ALL_FORM_STEPS));
    const existingPrefix =
      p.ean13 && /^\d{13}$/.test(p.ean13) && GS1_COUNTRY_PREFIXES.some((c) => c.prefix === p.ean13!.slice(0, 3))
        ? p.ean13.slice(0, 3)
        : resolveGs1PrefixForCountry(p.originCountry);
    setEanCountryPrefix(existingPrefix);
    setEanPrefixManual(Boolean(p.ean13 && /^\d{13}$/.test(p.ean13)));
    setEanCompanyCode(p.ean13 && /^\d{13}$/.test(p.ean13) ? p.ean13.slice(3, 7) : '');
    setCodeCarouselIndex(0);
    setFormError('');
    setDraftSupplierLinks([]);
    const hasLinkedSupplier = dataset.productSuppliers.some((ps) => ps.productId === p.id);
    setInlineSupForm({
      supplierId: '',
      supplierRef: '',
      purchasePrice: p.costPrice || 0,
      discountPct: 0,
      deliveryDays: 7,
      isPrimary: !hasLinkedSupplier,
    });
    setForm({
      ...emptyProduct(dataset.workspace?.defaultCurrency || 'EUR', dataset.workspace?.defaultVat ?? 21),
      ...p,
      sourcingType: p.sourcingType || (hasLinkedSupplier ? 'purchased' : 'own'),
      specifications: p.specifications ? [...p.specifications] : [],
      volumePrices: p.volumePrices ? [...p.volumePrices] : [],
      galleryUrls: p.galleryUrls ? [...p.galleryUrls] : [],
      attachments: p.attachments ? [...p.attachments] : [],
      variants: p.variants ? [...p.variants] : [],
    });
    setEditorOpen(true);
  };

  const formatActionError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw) as { error?: string; path?: string; operationType?: string };
      if (parsed?.error) {
        if (parsed.error.toLowerCase().includes('permission') || parsed.error.toLowerCase().includes('insufficient')) {
          return `Permisos insuficientes en Firestore (${parsed.operationType || 'escritura'} en ${parsed.path || 'productos'}). Verifica que tu sesión de Google esté activa y vuelve a intentarlo.`;
        }
        if (parsed.error.toLowerCase().includes('quota')) {
          return 'Se ha alcanzado la cuota diaria de escritura en Firestore. Inténtalo de nuevo más tarde.';
        }
        return `Error al guardar en base de datos: ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    if (raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('insufficient')) {
      return 'Permisos insuficientes en Firestore. Cierra sesión y vuelve a entrar con Google para renovar tu token.';
    }
    if (raw.toLowerCase().includes('maximum') || raw.toLowerCase().includes('too large') || raw.toLowerCase().includes('1048576')) {
      return 'La ficha supera el límite máximo de 1 MB por documento (demasiadas fotos o adjuntos). Reduce el peso de las imágenes.';
    }
    return raw || 'No se pudo guardar la ficha del producto.';
  };

  const handleDuplicate = async (p: Product) => {
    setListError('');
    try {
      const seq = dataset.products.length + 1;
      const dupSku = `${p.sku || 'PRD'}-CPY-${seq}`;
      const brandName = p.brandId ? brandMap.get(p.brandId) : undefined;
      const mfgName = p.manufacturerId
        ? dataset.manufacturers.find((m) => m.id === p.manufacturerId)?.name
        : undefined;
      const dupEan = generateStructuredEan13({
        gs1Prefix: resolveGs1PrefixForCountry(p.originCountry),
        companySeed: brandName || mfgName || dataset.workspace?.companyName || 'CatalogLab',
        categoryNum: getTaxonomyNumericCode(p.categoryId, ['category']),
        sequenceOrder: seq,
      }).code;
      const copyPayload = {
        ...emptyProduct(p.currency, p.vatRate),
        ...p,
        name: `${p.name} (Copia)`.slice(0, 200),
        sku: dupSku.slice(0, 80),
        internalRef: generateInternalRef(seq),
        ean13: dupEan,
        isTestBarcode: false,
        sourcingType: (p.sourcingType === 'purchased' ? 'purchased' : 'own') as ProductSourcingType,
        updatedByEmail: userEmail,
      };
      delete (copyPayload as Partial<Product>).id;
      delete (copyPayload as Partial<Product>).ownerId;
      delete (copyPayload as Partial<Product>).createdAt;
      delete (copyPayload as Partial<Product>).updatedAt;

      await createRecord('products', 'prd', copyPayload, copyPayload.name, `Producto duplicado desde ${p.name}`);
      await onRefresh();
    } catch (err) {
      setListError(formatActionError(err));
    }
  };

  const handleStatusChange = async (p: Product, status: ProductStatus) => {
    setListError('');
    try {
      await updateRecord(
        'products',
        p.id,
        { status, updatedByEmail: userEmail },
        p.name,
        `Estado cambiado a ${status}`,
        status === 'archived' ? 'archive' : 'update'
      );
      await onRefresh();
    } catch (err) {
      setListError(formatActionError(err));
    }
  };

  const getTaxonomyNumericCode = (id: string | undefined, nodeTypes: CategoryNodeType[]): number => {
    if (!id) return 0;
    const node = catMap.get(id);
    if (!node) return 0;
    const digits = (node.code || '').replace(/\D/g, '');
    if (digits) return Number(digits.slice(-2)) % 100 || 1;
    const sameType = dataset.categories
      .filter((c) => nodeTypes.includes(c.nodeType))
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name));
    const idx = sameType.findIndex((c) => c.id === id);
    return idx >= 0 ? (idx % 99) + 1 : 1;
  };

  const getCreationOrderSequence = (): number => {
    if (editingProduct) {
      const idx = dataset.products.findIndex((p) => p.id === editingProduct.id);
      if (idx >= 0) return idx + 1;
    }
    return dataset.products.length + 1;
  };

  const getCompanySeedForEan = (): string => {
    const brandName = form.brandId ? brandMap.get(form.brandId) : undefined;
    const mfgName = form.manufacturerId
      ? dataset.manufacturers.find((m) => m.id === form.manufacturerId)?.name
      : undefined;
    return brandName || mfgName || dataset.workspace?.companyName || dataset.workspace?.skuPrefix || 'CatalogLab';
  };

  const handleGenerateSku = () => {
    const getNodeToken = (id?: string) => {
      if (!id) return undefined;
      const node = catMap.get(id);
      return node?.code || node?.name;
    };
    const brandName = form.brandId ? brandMap.get(form.brandId) : undefined;
    const candidate = generateStructuredSku({
      pattern: dataset.workspace?.skuPattern,
      prefix: dataset.workspace?.skuPrefix,
      categoryCode: getNodeToken(form.categoryId),
      subcategoryCode: getNodeToken(form.subcategoryId),
      familyCode: getNodeToken(form.familyId),
      lineCode: getNodeToken(form.lineId),
      brandName,
      sequence: getCreationOrderSequence(),
    });
    setForm((prev) => ({ ...prev, sku: candidate }));
  };

  const handleGenerateLegalEan13 = (prefixOverride?: string) => {
    const prefix = prefixOverride || eanCountryPrefix;
    const catNum = getTaxonomyNumericCode(form.categoryId, ['category']);
    const companyDigits = eanCompanyCode.replace(/\D/g, '');
    const generated = generateStructuredEan13({
      gs1Prefix: prefix,
      companyCode: companyDigits.length > 0 ? companyDigits : undefined,
      companySeed: getCompanySeedForEan(),
      categoryNum: catNum,
      sequenceOrder: getCreationOrderSequence(),
    });
    setForm((prev) => ({
      ...prev,
      ean13: generated.code,
      isTestBarcode: false,
    }));
    setCodeCarouselIndex(0);
  };

  const handleGenerateVariantCombinations = () => {
    const list1 = attrVals1
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const list2 = attrVals2
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (list1.length === 0) return;

    const baseSku = form.sku?.trim() || 'VAR';
    const combinations: Record<string, string>[] = [];
    if (list2.length > 0 && attrName2.trim()) {
      list1.forEach((v1) => {
        list2.forEach((v2) => {
          combinations.push({ [attrName1.trim() || 'Atributo 1']: v1, [attrName2.trim()]: v2 });
        });
      });
    } else {
      list1.forEach((v1) => {
        combinations.push({ [attrName1.trim() || 'Atributo']: v1 });
      });
    }

    const catNum = getTaxonomyNumericCode(form.categoryId, ['category']);
    const baseSeq = getCreationOrderSequence();
    const companyDigits = eanCompanyCode.replace(/\D/g, '');
    const companySeed = getCompanySeedForEan();

    const newVariants: ProductVariant[] = combinations.slice(0, 25).map((attrs, idx) => {
      const suffix = Object.values(attrs)
        .map((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))
        .join('-');
      const variantEan = generateStructuredEan13({
        gs1Prefix: eanCountryPrefix,
        companyCode: companyDigits.length > 0 ? companyDigits : undefined,
        companySeed,
        categoryNum: catNum,
        sequenceOrder: baseSeq * 25 + idx + 1,
      }).code;
      return {
        id: `var_${Date.now().toString(36)}_${idx}`,
        sku: `${baseSku}-${suffix}`,
        ean13: variantEan,
        isTestBarcode: false,
        attributes: attrs,
        price: Number(form.salePrice) || 0,
        imageUrl: form.mainImageUrl || '',
        active: true,
      };
    });

    setForm((prev) => ({
      ...prev,
      variants: [...(prev.variants || []), ...newVariants].slice(0, 30),
    }));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!editingProduct && visitedSteps.size < ALL_FORM_STEPS.length) {
      const nextMissing = ALL_FORM_STEPS.find((step) => !visitedSteps.has(step));
      if (nextMissing) {
        goToStep(nextMissing);
      }
      setFormError('Recorre todos los pasos de la ficha antes de guardar el nuevo producto.');
      return;
    }

    if (!form.name.trim()) {
      goToStep('identification');
      setFormError('El nombre comercial es obligatorio.');
      return;
    }

    // Uniqueness checks for SKU & internalRef
    if (form.sku?.trim()) {
      const dupSku = dataset.products.find(
        (p) => p.id !== editingProduct?.id && (p.sku || '').trim().toLowerCase() === form.sku!.trim().toLowerCase()
      );
      if (dupSku) {
        setFormError(`El SKU "${form.sku}" ya pertenece al producto "${dupSku.name}".`);
        return;
      }
    }
    if (form.internalRef?.trim()) {
      const dupRef = dataset.products.find(
        (p) =>
          p.id !== editingProduct?.id &&
          (p.internalRef || '').trim().toLowerCase() === form.internalRef!.trim().toLowerCase()
      );
      if (dupRef) {
        setFormError(`La referencia interna "${form.internalRef}" ya está en uso.`);
        return;
      }
    }
    if (form.ean13?.trim()) {
      const check = validateEan13(form.ean13);
      if (!check.valid) {
        setFormError(check.reason || 'Código EAN-13 inválido.');
        return;
      }
    }

    const safeStr = (val: unknown, maxLen: number): string =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
    const safeNum = (val: unknown, fallback = 0): number => {
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    };

    const rawCost = Math.max(0, safeNum(form.costPrice, 0));
    const rawSale = Math.max(0, safeNum(form.salePrice, 0));
    const { marginPct, markupPct } = computeMarginAndMarkup(rawCost, rawSale);

    const payload: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      name: safeStr(form.name, 200),
      shortDescription: safeStr(form.shortDescription, 500),
      longDescription: safeStr(form.longDescription, 5000),
      internalRef: safeStr(form.internalRef, 80),
      sku: safeStr(form.sku, 80),
      ean13: safeStr(form.ean13, 20),
      isTestBarcode: Boolean(form.isTestBarcode),
      sourcingType: form.sourcingType === 'purchased' ? 'purchased' : 'own',
      brandId: safeStr(form.brandId, 128),
      manufacturerId: safeStr(form.manufacturerId, 128),
      model: safeStr(form.model, 120),
      productType: safeStr(form.productType, 100),
      status: (['active', 'inactive', 'discontinued', 'archived'].includes(form.status)
        ? form.status
        : 'active') as ProductStatus,
      categoryId: safeStr(form.categoryId, 128),
      subcategoryId: safeStr(form.subcategoryId, 128),
      familyId: safeStr(form.familyId, 128),
      subfamilyId: safeStr(form.subfamilyId, 128),
      lineId: safeStr(form.lineId, 128),
      material: safeStr(form.material, 200),
      composition: safeStr(form.composition, 400),
      color: safeStr(form.color, 80),
      size: safeStr(form.size, 80),
      weight: safeStr(form.weight, 64),
      dimensions: safeStr(form.dimensions, 120),
      unitOfMeasure: safeStr(form.unitOfMeasure, 32),
      technicalFeatures: safeStr(form.technicalFeatures, 3000),
      specifications: Array.isArray(form.specifications)
        ? form.specifications.slice(0, 40).map((s) => ({
            key: safeStr(s?.key, 120),
            value: safeStr(s?.value, 300),
          }))
        : [],
      originCountry: safeStr(form.originCountry, 100),
      manufacturingCountry: safeStr(form.manufacturingCountry, 100),
      warranty: safeStr(form.warranty, 160),
      notes: safeStr(form.notes, 2000),
      costPrice: rawCost,
      salePrice: rawSale,
      vatRate: Math.max(0, Math.min(100, safeNum(form.vatRate, 21))),
      marginPct: Number.isFinite(marginPct) ? marginPct : 0,
      markupPct: Number.isFinite(markupPct) ? markupPct : 0,
      discountPct: Math.max(0, Math.min(100, safeNum(form.discountPct, 0))),
      currency: safeStr(form.currency, 8) || 'EUR',
      salesUnit: safeStr(form.salesUnit, 48),
      volumePrices: Array.isArray(form.volumePrices)
        ? form.volumePrices.slice(0, 10).map((tier) => ({
            minQty: Math.max(1, safeNum(tier?.minQty, 1)),
            price: Math.max(0, safeNum(tier?.price, 0)),
          }))
        : [],
      commercialStatus: safeStr(form.commercialStatus, 64),
      mainImageUrl: safeStr(form.mainImageUrl, 250000),
      galleryUrls: Array.isArray(form.galleryUrls)
        ? form.galleryUrls.filter((u): u is string => typeof u === 'string').slice(0, 10)
        : [],
      attachments: Array.isArray(form.attachments)
        ? form.attachments.slice(0, 15).map((att) => ({
            id: safeStr(att?.id, 64) || `att_${Date.now()}`,
            name: safeStr(att?.name, 160) || 'Documento',
            type: att?.type || 'datasheet',
            url: typeof att?.url === 'string' ? att.url : '',
          }))
        : [],
      variants: Array.isArray(form.variants)
        ? form.variants.slice(0, 30).map((v) => ({
            id: safeStr(v?.id, 64) || `var_${Date.now()}`,
            sku: safeStr(v?.sku, 80),
            ean13: safeStr(v?.ean13, 20),
            isTestBarcode: Boolean(v?.isTestBarcode),
            attributes: v?.attributes && typeof v.attributes === 'object' ? v.attributes : {},
            price: Math.max(0, safeNum(v?.price, 0)),
            imageUrl: safeStr(v?.imageUrl, 120000),
            active: Boolean(v?.active),
          }))
        : [],
      updatedByEmail: safeStr(userEmail, 160) || 'usuario@cataloglab.app',
    };

    const approxBytes = new Blob([JSON.stringify(payload)]).size;
    if (approxBytes > 920000) {
      setFormError(
        `La ficha pesa ${(approxBytes / 1024).toFixed(0)} KB y supera el límite seguro de Firestore (920 KB). Reduce imágenes de galería o adjuntos PDF.`
      );
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await updateRecord('products', editingProduct.id, payload, payload.name, `Ficha de producto actualizada (${payload.sku || 'sin SKU'})`);
      } else {
        const created = await createRecord('products', 'prd', payload, payload.name, `Nuevo producto creado (${payload.sku || 'sin SKU'})`);
        if (draftSupplierLinks.length > 0) {
          const today = new Date().toISOString().slice(0, 10);
          for (const link of draftSupplierLinks) {
            const sup = dataset.suppliers.find((s) => s.id === link.supplierId);
            await createRecord(
              'productSuppliers',
              'ps',
              {
                productId: created.id,
                supplierId: link.supplierId,
                isPrimary: link.isPrimary,
                supplierRef: safeStr(link.supplierRef, 80),
                purchasePrice: Math.max(0, safeNum(link.purchasePrice, 0)),
                discountPct: Math.max(0, safeNum(link.discountPct, 0)),
                minOrderQty: 1,
                deliveryDays: Math.max(0, safeNum(link.deliveryDays, 7)),
                priceUpdatedAt: today,
                priceHistory: [{ date: today, price: Math.max(0, safeNum(link.purchasePrice, 0)), note: 'Alta desde ficha de producto' }],
              },
              `${payload.name} - ${sup?.tradeName || link.supplierId}`,
              `Proveedor vinculado al crear ${payload.name}`
            );
          }
        }
      }
      setEditorOpen(false);
      await onRefresh();
    } catch (err) {
      setFormError(formatActionError(err));
    } finally {
      setSaving(false);
    }
  };

  // Inline relational quick-create handlers inside Product Editor
  const handleQuickCreateBrand = async (name: string): Promise<string | null> => {
    const created = await createRecord(
      'brands',
      'brd',
      { name, country: form.originCountry || 'España' },
      name,
      `Marca creada desde ficha de producto: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateManufacturer = async (name: string): Promise<string | null> => {
    const created = await createRecord(
      'manufacturers',
      'mfg',
      { name, country: form.manufacturingCountry || 'España' },
      name,
      `Fabricante creado desde ficha de producto: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateCategoryNode = async (
    name: string,
    nodeType: CategoryNodeType
  ): Promise<string | null> => {
    let parentId = '';
    if (nodeType === 'subcategory') parentId = form.categoryId || '';
    else if (nodeType === 'family') parentId = form.subcategoryId || form.categoryId || '';
    else if (nodeType === 'subfamily') parentId = form.familyId || form.subcategoryId || form.categoryId || '';
    else if (nodeType === 'line') parentId = form.subfamilyId || form.familyId || form.subcategoryId || form.categoryId || '';

    const code = name
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3);
    const created = await createRecord(
      'categories',
      'cat',
      {
        name,
        nodeType,
        ...(parentId ? { parentId } : {}),
        ...(code ? { code } : {}),
        sortOrder: dataset.categories.length + 1,
      },
      name,
      `Nodo (${nodeType}) creado desde producto: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateSupplier = async (tradeName: string): Promise<string | null> => {
    const created = await createRecord(
      'suppliers',
      'sup',
      {
        tradeName,
        supplierType: 'wholesaler',
        status: 'active',
        country: 'España',
        purchaseCurrency: form.currency || 'EUR',
        paymentTerms: '30 días',
        deliveryDays: 7,
      },
      tradeName,
      `Proveedor creado desde ficha de producto: ${tradeName}`
    );
    await onRefresh();
    return created.id;
  };

  const handleAddInlineSupplierLink = async () => {
    if (!inlineSupForm.supplierId) return;
    const price = Number(inlineSupForm.purchasePrice) || 0;
    const discount = Number(inlineSupForm.discountPct) || 0;
    const delivery = Number(inlineSupForm.deliveryDays) || 0;

    if (!editingProduct) {
      setDraftSupplierLinks((prev) => [
        ...(inlineSupForm.isPrimary ? prev.map((x) => ({ ...x, isPrimary: false })) : prev),
        {
          tempId: `tmp_${Date.now().toString(36)}`,
          supplierId: inlineSupForm.supplierId,
          supplierRef: inlineSupForm.supplierRef.trim(),
          purchasePrice: price,
          discountPct: discount,
          deliveryDays: delivery,
          isPrimary: inlineSupForm.isPrimary,
        },
      ]);
      if (price > 0 && (Number(form.costPrice) || 0) === 0) {
        const net = Number((price * (1 - discount / 100)).toFixed(2));
        setForm((prev) => ({ ...prev, costPrice: net }));
      }
      setInlineSupForm({
        supplierId: '',
        supplierRef: '',
        purchasePrice: 0,
        discountPct: 0,
        deliveryDays: 7,
        isPrimary: false,
      });
      return;
    }

    setSavingSupLink(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const sup = dataset.suppliers.find((s) => s.id === inlineSupForm.supplierId);
      await createRecord(
        'productSuppliers',
        'ps',
        {
          productId: editingProduct.id,
          supplierId: inlineSupForm.supplierId,
          isPrimary: inlineSupForm.isPrimary,
          supplierRef: inlineSupForm.supplierRef.trim(),
          purchasePrice: price,
          discountPct: discount,
          minOrderQty: 1,
          deliveryDays: delivery,
          priceUpdatedAt: today,
          priceHistory: [{ date: today, price, note: 'Vinculado desde ficha de producto' }],
        },
        `${form.name || editingProduct.name} - ${sup?.tradeName || inlineSupForm.supplierId}`,
        `Proveedor vinculado desde ficha de producto`
      );
      if (price > 0 && (Number(form.costPrice) || 0) === 0) {
        const net = Number((price * (1 - discount / 100)).toFixed(2));
        setForm((prev) => ({ ...prev, costPrice: net }));
      }
      setInlineSupForm({
        supplierId: '',
        supplierRef: '',
        purchasePrice: 0,
        discountPct: 0,
        deliveryDays: 7,
        isPrimary: false,
      });
      await onRefresh();
    } catch (err) {
      setFormError(formatActionError(err));
    } finally {
      setSavingSupLink(false);
    }
  };

  const handleBulkSubmit = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setListError('');
    try {
      if (bulkPriceDeltaPct.trim()) {
        const pct = Number(bulkPriceDeltaPct);
        if (Number.isFinite(pct) && pct !== 0) {
          await Promise.all(
            ids.map((id) => {
              const p = dataset.products.find((prod) => prod.id === id);
              if (!p) return Promise.resolve();
              const newPrice = Number((p.salePrice * (1 + pct / 100)).toFixed(2));
              const { marginPct, markupPct } = computeMarginAndMarkup(p.costPrice || 0, newPrice);
              return updateRecord(
                'products',
                id,
                {
                  salePrice: newPrice,
                  marginPct,
                  markupPct,
                  ...(bulkStatus ? { status: bulkStatus } : {}),
                  ...(bulkCategory ? { categoryId: bulkCategory } : {}),
                  updatedByEmail: userEmail,
                },
                p.name,
                `Actualización masiva de precio (${pct > 0 ? '+' : ''}${pct}%)`,
                'bulk_update'
              );
            })
          );
        }
      } else {
        const patch: Partial<Product> = {};
        if (bulkStatus) patch.status = bulkStatus;
        if (bulkCategory) patch.categoryId = bulkCategory;
        if (Object.keys(patch).length > 0) {
          await bulkUpdateProducts(ids, patch, `Actualización masiva sobre ${ids.length} productos`);
        }
      }

      setBulkOpen(false);
      setSelectedIds(new Set());
      setBulkStatus('');
      setBulkCategory('');
      setBulkPriceDeltaPct('');
      await onRefresh();
    } catch (err) {
      setListError(formatActionError(err));
    }
  };

  const handleSaveSkuConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setListError('');
    try {
      await saveWorkspaceConfig(
        {
          companyName: dataset.workspace?.companyName || 'Mi Empresa Comercial',
          defaultCurrency: dataset.workspace?.defaultCurrency || 'EUR',
          defaultVat: dataset.workspace?.defaultVat ?? 21,
          skuPrefix: skuPrefix.trim().toUpperCase(),
          skuPattern: skuPattern.trim(),
        },
        Boolean(dataset.workspace)
      );
      setSkuConfigOpen(false);
      await onRefresh();
    } catch (err) {
      setListError(formatActionError(err));
    }
  };

  const linkedSuppliersForEditing = useMemo(() => {
    if (!editingProduct) return [];
    return dataset.productSuppliers
      .filter((ps) => ps.productId === editingProduct.id)
      .map((ps) => ({
        ...ps,
        supplier: dataset.suppliers.find((s) => s.id === ps.supplierId),
      }));
  }, [editingProduct, dataset.productSuppliers, dataset.suppliers]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Gestión de Productos (PIM)</h1>
          <p className="text-sm text-slate-500 mt-1">
            Fichas técnicas, variantes, proveedores de compra, precios, márgenes y códigos EAN-13 / SKU
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ActionDropdown
            label="Herramientas"
            icon={MoreHorizontal}
            groups={[
              {
                groupLabel: 'Codificación y lectura',
                items: [
                  {
                    id: 'tool-scan',
                    label: 'Escanear código de barras',
                    description: 'Buscar por cámara EAN-13 / SKU',
                    icon: Camera,
                    onClick: () => setScannerOpen(true),
                  },
                  {
                    id: 'tool-sku',
                    label: 'Configurar patrón SKU',
                    description: 'Plantilla automática de códigos',
                    icon: Settings2,
                    onClick: () => setSkuConfigOpen(true),
                  },
                ],
              },
              ...(onNavigate
                ? [
                    {
                      groupLabel: 'Carga masiva',
                      items: [
                        {
                          id: 'tool-import',
                          label: 'Importar desde Excel / CSV',
                          description: 'Subir tarifas o listados completos',
                          icon: FileSpreadsheet,
                          onClick: () => onNavigate('import_export'),
                        },
                      ],
                    },
                  ]
                : []),
            ]}
          />
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nuevo producto
          </button>
        </div>
      </div>

      {listError && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{listError}</span>
          <button type="button" onClick={() => setListError('')} className="font-semibold hover:underline shrink-0">
            Cerrar
          </button>
        </div>
      )}

      <ModuleGuideBanner
        title="Cómo funciona la ficha de producto en un PIM comercial"
        summary="En una empresa real, el catálogo maestro centraliza una única ficha de verdad para compras, almacén y ventas. Puedes buscar o crear Marcas, Fabricantes, Categorías y Proveedores sin salir de la ficha."
        takeaways={[
          'SKU vs EAN-13: El SKU es tu código interno de empresa; el EAN-13 identifica el producto en tienda o logística externa.',
          'Margen vs Recargo: El margen mide cuánto ganas sobre la venta; el recargo cuánto sumas sobre el coste de compra.',
          'Proveedores en ficha: Vincula a quién compras cada referencia para calcular tu coste neto real y evitar rupturas.',
        ]}
        workplaceTip="Prueba a escribir una marca nueva o un proveedor nuevo directamente en sus selectores dentro de la ficha para ver cómo se crean al instante."
      />

      {/* Filters & Bulk Actions Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nombre, SKU, referencia, EAN-13 o modelo..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductStatus)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          >
            <option value="all">Todos los estados</option>
            <option value="active">Activos</option>
            <option value="inactive">Inactivos</option>
            <option value="discontinued">Descatalogados</option>
            <option value="archived">Archivados</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          >
            <option value="all">Todas las categorías</option>
            {dataset.categories
              .filter((c) => c.nodeType === 'category')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          >
            <option value="all">Todas las marcas</option>
            {dataset.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-3 text-slate-600">
            <span className="tabular-nums font-medium">{filteredProducts.length} productos mostrados</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-2 py-1 border border-slate-200 rounded bg-slate-50 text-slate-700"
            >
              <option value="name">Ordenar: Nombre (A-Z)</option>
              <option value="sku">Ordenar: SKU</option>
              <option value="price_asc">Ordenar: Precio menor a mayor</option>
              <option value="price_desc">Ordenar: Precio mayor a menor</option>
            </select>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2.5">
              <span className="font-medium text-blue-700 tabular-nums">
                {selectedIds.size} seleccionados
              </span>
              <ActionDropdown
                label="Acciones en lote"
                size="sm"
                variant="primary"
                groups={[
                  {
                    groupLabel: 'Operaciones masivas',
                    items: [
                      {
                        id: 'bulk-edit',
                        label: 'Edición simultánea',
                        description: 'Cambiar estado, categoría o precio %',
                        icon: CheckSquare,
                        onClick: () => setBulkOpen(true),
                      },
                      {
                        id: 'bulk-labels',
                        label: `Imprimir etiquetas (${selectedIds.size})`,
                        description: 'Generar códigos de barras PNG/PDF',
                        icon: Printer,
                        onClick: () => setLabelsOpen(true),
                      },
                    ],
                  },
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {/* Product Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredProducts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-500">
              No se encontraron productos con los filtros aplicados.
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Crear primer producto
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={selectedIds.size === filteredProducts.length && filteredProducts.length > 0}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds(new Set(filteredProducts.map((p) => p.id)));
                        else setSelectedIds(new Set());
                      }}
                      className="rounded border-slate-300"
                    />
                  </th>
                  <th className="py-3 px-4">Producto</th>
                  <th className="py-3 px-4">SKU / Ref / EAN</th>
                  <th className="py-3 px-4">Clasificación</th>
                  <th className="py-3 px-4">Variantes</th>
                  <th className="py-3 px-4 text-right">Coste</th>
                  <th className="py-3 px-4 text-right">Venta</th>
                  <th className="py-3 px-4 text-right">Margen</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredProducts.map((p) => {
                  const checked = selectedIds.has(p.id);
                  const brandName = p.brandId ? brandMap.get(p.brandId) : undefined;
                  const catName = p.categoryId ? catMap.get(p.categoryId)?.name : undefined;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = new Set(selectedIds);
                            if (next.has(p.id)) next.delete(p.id);
                            else next.add(p.id);
                            setSelectedIds(next);
                          }}
                          className="rounded border-slate-300"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {sanitizeMediaSrc(p.mainImageUrl) ? (
                            <img
                              src={sanitizeMediaSrc(p.mainImageUrl)}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-md object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                              <Package className="w-4 h-4 text-slate-400" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              className="font-semibold text-slate-900 hover:text-blue-700 text-left truncate max-w-[230px] block"
                            >
                              {p.name}
                            </button>
                            <p className="text-xs text-slate-500 truncate max-w-[230px]">
                              {brandName || 'Sin marca'} · {p.model || 'Sin modelo'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                        <div>{p.sku || '—'}</div>
                        <div className="text-slate-400">
                          {p.internalRef || '—'} {p.ean13 ? `· ${p.ean13}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {catName || <span className="text-rose-600">Sin categoría</span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {(p.variants || []).length > 0 ? `${p.variants!.length} var.` : 'Simple'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatCurrency(p.costPrice, p.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(p.salePrice, p.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {p.marginPct !== undefined ? `${p.marginPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span
                          className={
                            p.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : p.status === 'discontinued'
                                ? 'text-rose-700 font-medium'
                                : 'text-slate-500'
                          }
                        >
                          {p.status === 'active'
                            ? 'Activo'
                            : p.status === 'inactive'
                              ? 'Inactivo'
                              : p.status === 'discontinued'
                                ? 'Descatalogado'
                                : 'Archivado'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Editar ficha"
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Duplicar producto"
                            onClick={() => void handleDuplicate(p)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title={p.status === 'archived' ? 'Reactivar' : 'Archivar'}
                            onClick={() => void handleStatusChange(p, p.status === 'archived' ? 'active' : 'archived')}
                            className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Eliminar"
                            onClick={async () => {
                              setListError('');
                              try {
                                await deleteRecord('products', p.id, p.name);
                                await onRefresh();
                              } catch (err) {
                                setListError(formatActionError(err));
                              }
                            }}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingProduct ? `Ficha de producto: ${editingProduct.name}` : 'Alta de nuevo producto'}
        subtitle={
          editingProduct
            ? `Creado: ${formatDate(editingProduct.createdAt)} · Última actualización: ${formatDate(editingProduct.updatedAt)}`
            : 'Completa la información identificativa, técnica, comercial y multimedia'
        }
        size="full"
        compactHeader
        bodyClassName="p-4 flex-1 overflow-y-auto lg:overflow-hidden flex flex-col"
      >
        <form onSubmit={handleSaveProduct} className="flex flex-col flex-1 min-h-0 gap-3">
          {(() => {
            const steps: { id: FormTab; num: number; label: string; hint: string }[] = [
              {
                id: 'identification',
                num: 1,
                label: 'Identificación',
                hint: form.sourcingType === 'purchased' ? 'Comprado a proveedor' : 'Producto propio',
              },
              {
                id: 'descriptions',
                num: 2,
                label: 'Descripción comercial',
                hint: form.shortDescription?.trim() ? 'Completada' : 'Textos del producto',
              },
              {
                id: 'classification',
                num: 3,
                label: 'Clasificación jerárquica',
                hint: form.categoryId ? catMap.get(form.categoryId)?.name || 'Asignada' : 'Categoría a línea',
              },
              {
                id: 'technical',
                num: 4,
                label: 'Información técnica',
                hint: form.weight ? `${form.weight} · ${form.unitOfMeasure || 'Ud.'}` : 'Peso, origen y garantía',
              },
              {
                id: 'commercial',
                num: 5,
                label: 'Precios y márgenes',
                hint: form.salePrice ? formatCurrency(form.salePrice, form.currency) : 'Tarifa e IVA',
              },
              {
                id: 'media',
                num: 6,
                label: 'Multimedia y docs',
                hint: form.mainImageUrl ? 'Con imagen' : 'Fotos y PDFs',
              },
              {
                id: 'variants',
                num: 7,
                label: `Variantes (${form.variants?.length || 0})`,
                hint: (form.variants?.length || 0) > 0 ? 'Con matriz activa' : 'Opcional',
              },
              {
                id: 'barcode',
                num: 8,
                label: form.sourcingType === 'purchased' ? 'SKU, Proveedor y EAN-13' : 'SKU, Código y Etiqueta',
                hint: form.sku?.trim() || 'Cierre de identificación',
              },
            ];
            const activeStepIndex = Math.max(0, steps.findIndex((s) => s.id === formTab));
            const prevStep = activeStepIndex > 0 ? steps[activeStepIndex - 1] : null;
            const nextStep = activeStepIndex < steps.length - 1 ? steps[activeStepIndex + 1] : null;
            const nextUnvisitedStep = steps.find((s) => !visitedSteps.has(s.id)) || null;
            const allStepsVisited = editingProduct !== null || visitedSteps.size >= ALL_FORM_STEPS.length;
            const remainingStepsCount = Math.max(0, ALL_FORM_STEPS.length - visitedSteps.size);

            return (
              <>
                <div className="flex flex-col lg:flex-row gap-4 items-stretch flex-1 min-h-0">
                  {/* Left Sidebar Stepper */}
                  <aside className="w-full lg:w-60 shrink-0">
                    <nav
                      aria-label="Pasos de la ficha de producto"
                      className="bg-slate-50 border border-slate-200 rounded-xl p-1.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1"
                    >
                      {steps.map((step) => {
                        const isActive = formTab === step.id;
                        const isVisited = visitedSteps.has(step.id);
                        return (
                          <button
                            key={step.id}
                            type="button"
                            onClick={() => goToStep(step.id)}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left transition-all border ${
                              isActive
                                ? 'bg-white border-slate-300 shadow-sm'
                                : 'bg-transparent border-transparent hover:bg-white/70'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-slate-900 text-white'
                                  : isVisited
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {isVisited && !isActive ? <Check className="w-3 h-3" /> : step.num}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-xs truncate ${
                                  isActive ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                                }`}
                              >
                                {step.label}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate hidden lg:block">{step.hint}</p>
                            </div>
                          </button>
                        );
                      })}
                    </nav>
                  </aside>

                  {/* Right Main Step Content */}
                  <div className="flex-1 min-w-0 min-h-0 w-full flex flex-col gap-3 overflow-y-auto pr-1">
                    {formError && (
                      <div className="px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 shrink-0">
                        {formError}
                      </div>
                    )}

                    {formTab === 'identification' && (
                      <div className="space-y-3">
                        {/* Origin / Sourcing Type */}
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              Origen del producto
                              <FieldHint
                                title="¿Producto propio o comprado a proveedor?"
                                explanation="Define si fabricas o comercializas bajo marca propia (coste de fabricación y etiqueta interna al final) o si lo compras a un tercero (precio de compra, proveedor y su EAN-13 al final)."
                              />
                            </span>
                            <span className="text-[11px] text-slate-500">Adapta costes y el paso final (8)</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, sourcingType: 'own' })}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all ${
                                (form.sourcingType || 'own') === 'own'
                                  ? 'bg-white border-slate-900 ring-1 ring-slate-900 shadow-sm'
                                  : 'bg-white/60 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <Factory
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  (form.sourcingType || 'own') === 'own' ? 'text-slate-900' : 'text-slate-400'
                                }`}
                              />
                              <div>
                                <p className="text-xs font-semibold text-slate-900">Producto propio</p>
                                <p className="text-[11px] text-slate-500">
                                  Marca o fabricación propia. Coste de fabricación y etiqueta interna.
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setForm({ ...form, sourcingType: 'purchased' })}
                              className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-all ${
                                form.sourcingType === 'purchased'
                                  ? 'bg-white border-blue-700 ring-1 ring-blue-700 shadow-sm'
                                  : 'bg-white/60 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              <Truck
                                className={`w-4 h-4 mt-0.5 shrink-0 ${
                                  form.sourcingType === 'purchased' ? 'text-blue-700' : 'text-slate-400'
                                }`}
                              />
                              <div>
                                <p className="text-xs font-semibold text-slate-900">Comprado a proveedor</p>
                                <p className="text-[11px] text-slate-500">
                                  Adquirido a terceros. Proveedor de compra y su EAN-13 al final.
                                </p>
                              </div>
                            </button>
                          </div>
                        </div>

                        {/* Core Identity */}
                        <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-900">Identificación básica</p>
                            <p className="text-[11px] text-slate-500">
                              Nombre comercial, marca, fabricante, modelo y estado de catálogo.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="md:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Nombre comercial *
                              </label>
                              <input
                                type="text"
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Estado del producto
                              </label>
                              <select
                                value={form.status}
                                onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                              >
                                <option value="active">Activo</option>
                                <option value="inactive">Inactivo</option>
                                <option value="discontinued">Descatalogado</option>
                                <option value="archived">Archivado</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Marca
                                <FieldHint
                                  title="Marca comercial"
                                  explanation="Nombre comercial bajo el que se vende el producto al cliente final. Puedes buscar una existente o crearla aquí."
                                />
                              </label>
                              <SearchableCreatableSelect
                                compact
                                value={form.brandId || ''}
                                onChange={(val) => setForm({ ...form, brandId: val })}
                                options={dataset.brands.map((b) => ({
                                  value: b.id,
                                  label: b.name,
                                  sublabel: b.country || undefined,
                                }))}
                                emptyOptionLabel="Sin marca"
                                placeholder="Buscar o crear marca..."
                                searchPlaceholder="Buscar marca o escribir nueva..."
                                createLabel="Crear marca"
                                onCreateNew={handleQuickCreateBrand}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                Fabricante
                                <FieldHint
                                  title="Fabricante vs Proveedor"
                                  explanation="El fabricante produce el artículo (origen industrial); el proveedor es la empresa a la que se lo compras."
                                />
                              </label>
                              <SearchableCreatableSelect
                                compact
                                value={form.manufacturerId || ''}
                                onChange={(val) => setForm({ ...form, manufacturerId: val })}
                                options={dataset.manufacturers.map((m) => ({
                                  value: m.id,
                                  label: m.name,
                                  sublabel: m.country || undefined,
                                }))}
                                emptyOptionLabel="Sin fabricante"
                                placeholder="Buscar o crear fabricante..."
                                searchPlaceholder="Buscar fabricante o escribir nuevo..."
                                createLabel="Crear fabricante"
                                onCreateNew={handleQuickCreateManufacturer}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Modelo</label>
                              <input
                                type="text"
                                value={form.model || ''}
                                onChange={(e) => setForm({ ...form, model: e.target.value })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de producto</label>
                              <ConsistentSelect
                                value={form.productType || ''}
                                onChange={(val) => setForm({ ...form, productType: val })}
                                options={PRODUCT_TYPES}
                                placeholder="Selecciona tipo..."
                                className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {formTab === 'descriptions' && (
                      <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3.5">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">Descripción comercial</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Textos comerciales visibles en listados, fichas de cliente y catálogo digital público.
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Descripción corta</label>
                          <input
                            type="text"
                            placeholder="Resumen breve en una línea para tarjetas y listados..."
                            value={form.shortDescription || ''}
                            onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">Descripción larga</label>
                          <textarea
                            rows={6}
                            placeholder="Detalle comercial completo, ventajas, materiales destacados y aplicaciones del producto..."
                            value={form.longDescription || ''}
                            onChange={(e) => setForm({ ...form, longDescription: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>
                    )}

                    {formTab === 'classification' && (
                      <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-4">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            Clasificación jerárquica (busca o crea niveles al vuelo)
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Asigna categoría, subcategoría, familia, subfamilia y línea. Alimentarán la fórmula del SKU y del EAN-13 en el paso final.
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {(
                            [
                              ['categoryId', 'category', 'Categoría'],
                              ['subcategoryId', 'subcategory', 'Subcategoría'],
                              ['familyId', 'family', 'Familia'],
                              ['subfamilyId', 'subfamily', 'Subfamilia'],
                              ['lineId', 'line', 'Línea'],
                            ] as const
                          ).map(([field, nodeType, label]) => (
                            <div key={field}>
                              <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
                              <SearchableCreatableSelect
                                value={(form[field] as string) || ''}
                                onChange={(val) => setForm({ ...form, [field]: val })}
                                options={dataset.categories
                                  .filter((c) => c.nodeType === nodeType)
                                  .map((c) => ({
                                    value: c.id,
                                    label: c.name,
                                    sublabel: c.code ? `Cód: ${c.code}` : undefined,
                                  }))}
                                emptyOptionLabel="—"
                                placeholder={`Elegir ${label.toLowerCase()}...`}
                                searchPlaceholder={`Buscar o crear ${label.toLowerCase()}...`}
                                createLabel={`Crear ${label.toLowerCase()}`}
                                onCreateNew={(name) => handleQuickCreateCategoryNode(name, nodeType)}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {formTab === 'technical' && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">Datos técnicos y logísticos esenciales</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Campos clave para logística, trazabilidad aduanera y condiciones de garantía.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">Peso</label>
                            <input
                              type="text"
                              placeholder="Ej. 1,5 kg"
                              value={form.weight || ''}
                              onChange={(e) => setForm({ ...form, weight: e.target.value })}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">Unidad de medida</label>
                            <ConsistentSelect
                              value={form.unitOfMeasure || ''}
                              onChange={(val) => setForm({ ...form, unitOfMeasure: val })}
                              options={UNITS_OF_MEASURE}
                              placeholder="Selecciona unidad..."
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">Garantía</label>
                            <ConsistentSelect
                              value={form.warranty || ''}
                              onChange={(val) => setForm({ ...form, warranty: val })}
                              options={WARRANTIES}
                              placeholder="Selecciona garantía..."
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">País de origen</label>
                            <ConsistentSelect
                              value={form.originCountry || ''}
                              onChange={(val) => {
                                setForm({ ...form, originCountry: val });
                                if (!eanPrefixManual) {
                                  setEanCountryPrefix(resolveGs1PrefixForCountry(val));
                                }
                              }}
                              options={COUNTRIES}
                              placeholder="Selecciona país de origen..."
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">País de fabricación</label>
                            <ConsistentSelect
                              value={form.manufacturingCountry || ''}
                              onChange={(val) => setForm({ ...form, manufacturingCountry: val })}
                              options={COUNTRIES}
                              placeholder="Selecciona país de fabricación..."
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {formTab === 'commercial' && (() => {
                      const { marginPct, markupPct } = computeMarginAndMarkup(
                        Number(form.costPrice) || 0,
                        Number(form.salePrice) || 0
                      );
                      const saleWithVat = (Number(form.salePrice) || 0) * (1 - (Number(form.discountPct) || 0) / 100) * (1 + (Number(form.vatRate) || 0) / 100);
                      return (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {form.sourcingType === 'purchased' ? 'Precio de compra' : 'Coste de fabricación'}
                                <FieldHint
                                  title={form.sourcingType === 'purchased' ? 'Precio de compra' : 'Coste de fabricación'}
                                  explanation={
                                    form.sourcingType === 'purchased'
                                      ? 'Importe neto al que adquieres el producto a tu proveedor antes de impuestos.'
                                      : 'Coste unitario estimado de materiales, mano de obra y producción interna del producto propio.'
                                  }
                                />
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.costPrice ?? 0}
                                onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Precio de venta (sin IVA) *</label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.salePrice ?? 0}
                                onChange={(e) => setForm({ ...form, salePrice: Number(e.target.value) })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">IVA (%)</label>
                              <select
                                value={form.vatRate ?? 21}
                                onChange={(e) => setForm({ ...form, vatRate: Number(e.target.value) })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                              >
                                {!VAT_RATE_OPTIONS.some((v) => v.value === Number(form.vatRate ?? 21)) && (
                                  <option value={form.vatRate ?? 21}>{form.vatRate}%</option>
                                )}
                                {VAT_RATE_OPTIONS.map((v) => (
                                  <option key={v.value} value={v.value}>
                                    {v.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Descuento (%)</label>
                              <input
                                type="number"
                                step="0.5"
                                min="0"
                                max="100"
                                value={form.discountPct ?? 0}
                                onChange={(e) => setForm({ ...form, discountPct: Number(e.target.value) })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono tabular-nums"
                              />
                            </div>
                          </div>

                          {/* Live Margin / Markup Strip */}
                          <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                            <div>
                              <p className="text-xs text-slate-500">
                                Margen comercial
                                <FieldHint
                                  title="Margen comercial"
                                  explanation="Porcentaje de beneficio sobre el precio de venta sin IVA: (Venta - Coste) / Venta."
                                  example="Coste 60€ y Venta 100€ → Margen 40%"
                                />
                              </p>
                              <p className="text-base font-bold font-mono text-slate-900 tabular-nums">{marginPct.toFixed(2)}%</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">
                                Recargo sobre coste
                                <FieldHint
                                  title="Recargo (Markup)"
                                  explanation={
                                    form.sourcingType === 'purchased'
                                      ? 'Porcentaje añadido encima del coste de compra: (Venta - Coste) / Coste.'
                                      : 'Porcentaje añadido encima del coste de fabricación: (Venta - Coste) / Coste.'
                                  }
                                  example="Coste 60€ y Venta 100€ → Recargo 66,67%"
                                />
                              </p>
                              <p className="text-base font-bold font-mono text-slate-900 tabular-nums">{markupPct.toFixed(2)}%</p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">PVP Final (IVA incl.)</p>
                              <p className="text-base font-bold font-mono text-blue-700 tabular-nums">
                                {formatCurrency(saleWithVat, form.currency)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-blue-50/50 border border-blue-200/80 rounded-lg text-xs">
                            <div className="flex items-center gap-2 text-slate-700">
                              {form.sourcingType === 'purchased' ? (
                                <Truck className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                              ) : (
                                <Tag className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                              )}
                              <span>
                                {form.sourcingType === 'purchased'
                                  ? (editingProduct ? linkedSuppliersForEditing.length : draftSupplierLinks.length) > 0
                                    ? `${editingProduct ? linkedSuppliersForEditing.length : draftSupplierLinks.length} proveedor(es) de compra vinculado(s).`
                                    : 'Vincularás el proveedor de compra y su EAN-13 en el paso 8.'
                                  : 'Producto propio: genera su SKU y etiqueta/EAN-13 en el paso 8.'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => goToStep('barcode')}
                              className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                            >
                              Ir al paso final →
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Moneda</label>
                              <ConsistentSelect
                                value={form.currency}
                                onChange={(val) => setForm({ ...form, currency: val || 'EUR' })}
                                options={CURRENCY_OPTIONS}
                                placeholder="Selecciona moneda..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Unidad de venta</label>
                              <ConsistentSelect
                                value={form.salesUnit || ''}
                                onChange={(val) => setForm({ ...form, salesUnit: val })}
                                options={SALES_UNITS}
                                placeholder="Selecciona unidad..."
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">Estado comercial</label>
                              <ConsistentSelect
                                value={form.commercialStatus || ''}
                                onChange={(val) => setForm({ ...form, commercialStatus: val })}
                                options={COMMERCIAL_STATUSES}
                                placeholder="Selecciona estado..."
                              />
                            </div>
                          </div>

                          {/* Volume Prices */}
                          <div className="space-y-1.5 pt-2 border-t border-slate-100">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">Precios por volumen (escalados)</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    volumePrices: [...(prev.volumePrices || []), { minQty: 10, price: Number(form.salePrice) || 0 }],
                                  }))
                                }
                                className="text-xs font-medium text-blue-700 hover:underline"
                              >
                                + Añadir tramo
                              </button>
                            </div>
                            <div className="space-y-1.5 max-h-24 overflow-y-auto pr-1">
                              {(form.volumePrices || []).map((tier: VolumePriceTier, idx: number) => (
                                <div key={idx} className="flex items-center gap-3">
                                  <input
                                    type="number"
                                    min="1"
                                    value={tier.minQty}
                                    onChange={(e) => {
                                      const next = [...(form.volumePrices || [])];
                                      next[idx] = { ...next[idx], minQty: Number(e.target.value) };
                                      setForm({ ...form, volumePrices: next });
                                    }}
                                    className="w-28 px-2.5 py-1 text-xs border border-slate-300 rounded-lg font-mono"
                                  />
                                  <span className="text-xs text-slate-500">unidades →</span>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={tier.price}
                                    onChange={(e) => {
                                      const next = [...(form.volumePrices || [])];
                                      next[idx] = { ...next[idx], price: Number(e.target.value) };
                                      setForm({ ...form, volumePrices: next });
                                    }}
                                    className="w-32 px-2.5 py-1 text-xs border border-slate-300 rounded-lg font-mono"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setForm({
                                        ...form,
                                        volumePrices: (form.volumePrices || []).filter((_, i) => i !== idx),
                                      })
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {formTab === 'media' && (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                        <div className="lg:col-span-5">
                          <ImageField
                            label="Imagen principal del producto"
                            aspectClass="w-16 h-16"
                            value={form.mainImageUrl || ''}
                            onChange={(nextUrl) => setForm({ ...form, mainImageUrl: nextUrl })}
                            uploadOptions={{ maxDimension: 960, maxDataUrlLength: 160000 }}
                            presets={[
                              ...PRESET_IMAGES.slice(0, 4),
                              ...dataset.documents
                                .filter((d) => d.docType === 'photo' && d.dataUrl)
                                .slice(0, 2)
                                .map((d) => ({ label: d.title, url: d.dataUrl! })),
                            ]}
                          />
                        </div>

                        <div className="lg:col-span-7 space-y-3">
                          <div className="p-3 border border-slate-200 rounded-xl bg-white space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-800">
                                Galería de fotografías ({(form.galleryUrls || []).length}/10)
                              </span>
                              <div className="flex items-center gap-2">
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap">
                                  <Upload className="w-3 h-3" />
                                  Subir fotos
                                  <input
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    onChange={async (e) => {
                                      const files = Array.from(e.target.files || []);
                                      e.target.value = '';
                                      if (files.length === 0) return;
                                      setFormError('');
                                      const remaining = Math.max(0, 10 - (form.galleryUrls || []).length);
                                      const slice = files.slice(0, remaining);
                                      const uploaded: string[] = [];
                                      for (const file of slice) {
                                        try {
                                          const dataUrl = await compressImageFileToDataUrl(file, {
                                            maxDimension: 640,
                                            maxDataUrlLength: 55000,
                                          });
                                          uploaded.push(dataUrl);
                                        } catch (err) {
                                          setFormError(err instanceof Error ? err.message : 'Error al procesar imagen de galería.');
                                        }
                                      }
                                      if (uploaded.length > 0) {
                                        setForm((prev) => ({
                                          ...prev,
                                          galleryUrls: [...(prev.galleryUrls || []), ...uploaded].slice(0, 10),
                                        }));
                                      }
                                    }}
                                    className="hidden"
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={(form.galleryUrls || []).length >= 10}
                                  onClick={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      galleryUrls: [...(prev.galleryUrls || []), ''].slice(0, 10),
                                    }))
                                  }
                                  className="text-xs font-medium text-blue-700 hover:underline disabled:opacity-40"
                                >
                                  + URL
                                </button>
                              </div>
                            </div>

                            {(form.galleryUrls || []).length === 0 ? (
                              <p className="text-xs text-slate-400">
                                Sube fotografías adicionales desde tu dispositivo.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                                {(form.galleryUrls || []).map((url, idx) => (
                                  <div key={idx} className="p-2 border border-slate-200 rounded-lg bg-slate-50/60 space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-medium text-slate-500">Foto #{idx + 1}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setForm({
                                            ...form,
                                            galleryUrls: (form.galleryUrls || []).filter((_, i) => i !== idx),
                                          })
                                        }
                                        className="text-slate-400 hover:text-rose-600"
                                        title="Eliminar foto de galería"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <ImageField
                                      compact
                                      value={url}
                                      uploadOptions={{ maxDimension: 640, maxDataUrlLength: 55000 }}
                                      onChange={(nextVal) => {
                                        const next = [...(form.galleryUrls || [])];
                                        next[idx] = nextVal;
                                        setForm({ ...form, galleryUrls: next });
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="p-3 border border-slate-200 rounded-xl bg-white space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-800">
                                Fichas técnicas, manuales y PDFs
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    attachments: [
                                      ...(prev.attachments || []),
                                      { id: `att_${Date.now()}`, name: 'Ficha técnica', type: 'datasheet', url: '' },
                                    ],
                                  }))
                                }
                                className="text-xs font-medium text-blue-700 hover:underline"
                              >
                                + Añadir documento
                              </button>
                            </div>
                            {(form.attachments || []).length === 0 ? (
                              <p className="text-xs text-slate-400">
                                Adjunta manuales, certificados o catálogos del fabricante en PDF.
                              </p>
                            ) : (
                              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                                {(form.attachments || []).map((att: ProductAttachment, idx: number) => (
                                  <div key={att.id} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                                    <input
                                      type="text"
                                      placeholder="Nombre"
                                      value={att.name}
                                      onChange={(e) => {
                                        const next = [...(form.attachments || [])];
                                        next[idx] = { ...next[idx], name: e.target.value };
                                        setForm({ ...form, attachments: next });
                                      }}
                                      className="sm:col-span-3 px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                                    />
                                    <select
                                      value={att.type}
                                      onChange={(e) => {
                                        const next = [...(form.attachments || [])];
                                        next[idx] = { ...next[idx], type: e.target.value as ProductAttachment['type'] };
                                        setForm({ ...form, attachments: next });
                                      }}
                                      className="sm:col-span-3 px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                                    >
                                      <option value="datasheet">Ficha técnica</option>
                                      <option value="manual">Manual</option>
                                      <option value="pdf">Documento PDF</option>
                                      <option value="certificate">Certificado</option>
                                      <option value="catalog">Catálogo</option>
                                    </select>
                                    <input
                                      type="text"
                                      placeholder="URL o archivo"
                                      value={att.url.startsWith('data:') ? 'Archivo cargado' : att.url}
                                      readOnly={att.url.startsWith('data:')}
                                      onChange={(e) => {
                                        const next = [...(form.attachments || [])];
                                        next[idx] = { ...next[idx], url: e.target.value };
                                        setForm({ ...form, attachments: next });
                                      }}
                                      className="sm:col-span-3 px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                                    />
                                    <label className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer whitespace-nowrap">
                                      <Upload className="w-3 h-3" />
                                      Subir
                                      <input
                                        type="file"
                                        accept=".pdf,image/*"
                                        onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          e.target.value = '';
                                          if (!file) return;
                                          setFormError('');
                                          try {
                                            const dataUrl = await readAttachmentFileToDataUrl(file, 320000);
                                            const next = [...(form.attachments || [])];
                                            next[idx] = {
                                              ...next[idx],
                                              name: next[idx].name || file.name.replace(/\.[^.]+$/, ''),
                                              url: dataUrl,
                                            };
                                            setForm({ ...form, attachments: next });
                                          } catch (err) {
                                            setFormError(err instanceof Error ? err.message : 'No se pudo adjuntar el archivo.');
                                          }
                                        }}
                                        className="hidden"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setForm({
                                          ...form,
                                          attachments: (form.attachments || []).filter((_, i) => i !== idx),
                                        })
                                      }
                                      className="sm:col-span-1 justify-self-start p-1 text-slate-400 hover:text-rose-600"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

          {formTab === 'variants' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-blue-700" />
                    <span className="text-xs font-semibold text-slate-900">
                      Generador automático de combinaciones de atributos
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateVariantCombinations}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                  >
                    Generar combinaciones
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <ConsistentSelect
                    value={attrName1}
                    onChange={(val) => setAttrName1(val)}
                    options={VARIANT_ATTRIBUTE_NAMES}
                    placeholder="Atributo 1..."
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    value={attrVals1}
                    onChange={(e) => setAttrVals1(e.target.value)}
                    placeholder="Valores separados por coma"
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <ConsistentSelect
                    value={attrName2}
                    onChange={(val) => setAttrName2(val)}
                    options={VARIANT_ATTRIBUTE_NAMES}
                    placeholder="Atributo 2 (opcional)..."
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    value={attrVals2}
                    onChange={(e) => setAttrVals2(e.target.value)}
                    placeholder="Valores separados por coma"
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                </div>
              </div>

              {(form.variants || []).length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-6">
                  No hay variantes configuradas. Usa el generador superior para crear combinaciones.
                </p>
              ) : (
                <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                  {(form.variants || []).map((v, idx) => (
                    <div
                      key={v.id}
                      className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center p-3 border border-slate-200 rounded-lg"
                    >
                      <div className="sm:col-span-2 space-y-1.5">
                        <p className="text-xs font-medium text-slate-900">
                          {Object.entries(v.attributes)
                            .map(([k, val]) => `${k}: ${val}`)
                            .join(' · ')}
                        </p>
                        <ImageField
                          compact
                          value={v.imageUrl || ''}
                          uploadOptions={{ maxDimension: 480, maxDataUrlLength: 45000 }}
                          onChange={(nextUrl) => {
                            const next = [...(form.variants || [])];
                            next[idx] = { ...next[idx], imageUrl: nextUrl };
                            setForm({ ...form, variants: next });
                          }}
                        />
                      </div>
                      <input
                        type="text"
                        value={v.sku}
                        placeholder="SKU variante"
                        onChange={(e) => {
                          const next = [...(form.variants || [])];
                          next[idx] = { ...next[idx], sku: e.target.value };
                          setForm({ ...form, variants: next });
                        }}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded font-mono"
                      />
                      <input
                        type="text"
                        value={v.ean13 || ''}
                        placeholder="EAN-13"
                        onChange={(e) => {
                          const next = [...(form.variants || [])];
                          next[idx] = { ...next[idx], ean13: e.target.value };
                          setForm({ ...form, variants: next });
                        }}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded font-mono"
                      />
                      <input
                        type="number"
                        step="0.01"
                        value={v.price}
                        onChange={(e) => {
                          const next = [...(form.variants || [])];
                          next[idx] = { ...next[idx], price: Number(e.target.value) };
                          setForm({ ...form, variants: next });
                        }}
                        className="px-2.5 py-1.5 text-xs border border-slate-300 rounded font-mono tabular-nums"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <label className="inline-flex items-center gap-1 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={v.active}
                            onChange={(e) => {
                              const next = [...(form.variants || [])];
                              next[idx] = { ...next[idx], active: e.target.checked };
                              setForm({ ...form, variants: next });
                            }}
                          />
                          Activa
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              variants: (form.variants || []).filter((_, i) => i !== idx),
                            })
                          }
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {formTab === 'barcode' && (() => {
            const isPurchased = form.sourcingType === 'purchased';
            const eanCheck = form.ean13?.trim() ? validateEan13(form.ean13) : null;
            const catNum = getTaxonomyNumericCode(form.categoryId, ['category']);
            const seqOrder = getCreationOrderSequence();
            const companySeed = getCompanySeedForEan();
            const companyDigits = eanCompanyCode.replace(/\D/g, '');
            const formulaPreview = generateStructuredEan13({
              gs1Prefix: eanCountryPrefix,
              companyCode: companyDigits.length > 0 ? companyDigits : undefined,
              companySeed,
              categoryNum: catNum,
              sequenceOrder: seqOrder,
            });

            const activeCarouselSlide = codeCarouselIndex;
            const carouselTitle =
              activeCarouselSlide === 0
                ? 'Código de barras comercial (EAN-13)'
                : 'Código de barras interno (SKU · Code 128)';
            const carouselValue = activeCarouselSlide === 0 ? form.ean13 || '' : form.sku || '';

            const codeCarouselPanel = (
              <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{carouselTitle}</p>
                    <p className="text-[11px] text-slate-500">
                      Vista {activeCarouselSlide + 1} de 2 · Alterna entre EAN-13 y SKU
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCodeCarouselIndex((prev) => (prev === 0 ? 1 : 0))}
                      aria-label="Código anterior"
                      className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-md text-slate-700"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setCodeCarouselIndex((prev) => (prev === 0 ? 1 : 0))}
                      aria-label="Código siguiente"
                      className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-md text-slate-700"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCodeCarouselIndex(0)}
                    className={`py-1 text-[11px] font-medium rounded-md transition-colors ${
                      activeCarouselSlide === 0
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    1 · EAN-13 {form.ean13?.trim() ? '✓' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeCarouselIndex(1)}
                    className={`py-1 text-[11px] font-medium rounded-md transition-colors ${
                      activeCarouselSlide === 1
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2 · SKU (Code 128) {form.sku?.trim() ? '✓' : ''}
                  </button>
                </div>

                {carouselValue.trim() ? (
                  <BarcodeDisplay
                    value={carouselValue}
                    label={form.name || 'Producto sin título'}
                    sku={form.sku}
                    priceLabel={formatCurrency(form.salePrice, form.currency)}
                    isTestBarcode={activeCarouselSlide === 0 ? form.isTestBarcode : false}
                  />
                ) : (
                  <div className="border border-dashed border-slate-300 bg-white rounded-lg p-5 text-center space-y-2">
                    <p className="text-xs text-slate-500">
                      {activeCarouselSlide === 0
                        ? 'Aún no has generado o introducido el código EAN-13.'
                        : 'Aún no has generado el SKU interno desde tu clasificación.'}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        activeCarouselSlide === 0 ? handleGenerateLegalEan13() : handleGenerateSku()
                      }
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                    >
                      {activeCarouselSlide === 0 ? 'Generar EAN-13 ahora' : 'Generar SKU ahora'}
                    </button>
                  </div>
                )}
              </div>
            );

            const supplierLinkingBlock = (
              <div className="space-y-2.5">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Proveedor al que se compra *
                      </label>
                      <SearchableCreatableSelect
                        compact
                        value={inlineSupForm.supplierId}
                        onChange={(val) => setInlineSupForm({ ...inlineSupForm, supplierId: val })}
                        options={dataset.suppliers.map((s) => ({
                          value: s.id,
                          label: s.tradeName,
                          sublabel: `${s.supplierCode || 'Sin cód.'} · ${s.paymentTerms || '30 días'}`,
                        }))}
                        placeholder="Buscar proveedor o crear nuevo..."
                        searchPlaceholder="Escribe nombre del proveedor..."
                        createLabel="Crear proveedor"
                        onCreateNew={handleQuickCreateSupplier}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Ref. en proveedor
                      </label>
                      <input
                        type="text"
                        placeholder="Ej. PROV-882"
                        value={inlineSupForm.supplierRef}
                        onChange={(e) => setInlineSupForm({ ...inlineSupForm, supplierRef: e.target.value })}
                        className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">Coste (€)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={inlineSupForm.purchasePrice}
                          onChange={(e) => setInlineSupForm({ ...inlineSupForm, purchasePrice: Number(e.target.value) })}
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">Dto. %</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={inlineSupForm.discountPct}
                          onChange={(e) => setInlineSupForm({ ...inlineSupForm, discountPct: Number(e.target.value) })}
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">Días</label>
                        <input
                          type="number"
                          min="0"
                          value={inlineSupForm.deliveryDays}
                          onChange={(e) => setInlineSupForm({ ...inlineSupForm, deliveryDays: Number(e.target.value) })}
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={inlineSupForm.isPrimary}
                        onChange={(e) => setInlineSupForm({ ...inlineSupForm, isPrimary: e.target.checked })}
                      />
                      Proveedor principal
                    </label>
                    <button
                      type="button"
                      disabled={!inlineSupForm.supplierId || savingSupLink}
                      onClick={() => void handleAddInlineSupplierLink()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      {savingSupLink ? 'Vinculando...' : 'Vincular al producto'}
                    </button>
                  </div>
                </div>

                {editingProduct ? (
                  linkedSuppliersForEditing.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aún no hay proveedores vinculados. Usa el buscador superior para añadir uno.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white max-h-28 overflow-y-auto">
                      {linkedSuppliersForEditing.map((link) => {
                        const netCost = Number(
                          (link.purchasePrice * (1 - (link.discountPct || 0) / 100)).toFixed(2)
                        );
                        return (
                          <div key={link.id} className="p-2.5 flex items-center justify-between gap-3 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">
                                {link.supplier?.tradeName || 'Proveedor'} {link.isPrimary ? '· Principal' : ''}
                              </p>
                              <p className="text-slate-500 font-mono text-[11px]">
                                Ref: {link.supplierRef || '—'} · Dto: {link.discountPct || 0}% · {link.deliveryDays ?? '—'} días
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <span className="font-mono font-semibold text-slate-900 tabular-nums block">
                                  {formatCurrency(netCost, form.currency)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setForm((prev) => ({ ...prev, costPrice: netCost }))}
                                  className="text-[11px] text-blue-700 hover:underline"
                                >
                                  Usar coste
                                </button>
                              </div>
                              <button
                                type="button"
                                title="Desvincular proveedor"
                                onClick={async () => {
                                  setFormError('');
                                  try {
                                    await deleteRecord('productSuppliers', link.id, 'Relación producto-proveedor');
                                    await onRefresh();
                                  } catch (err) {
                                    setFormError(formatActionError(err));
                                  }
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : draftSupplierLinks.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Los proveedores que vincules aquí se guardarán al crear la ficha.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white max-h-28 overflow-y-auto">
                    {draftSupplierLinks.map((link) => {
                      const sup = dataset.suppliers.find((s) => s.id === link.supplierId);
                      const netCost = Number(
                        (link.purchasePrice * (1 - (link.discountPct || 0) / 100)).toFixed(2)
                      );
                      return (
                        <div key={link.tempId} className="p-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {sup?.tradeName || 'Proveedor'} {link.isPrimary ? '· Principal' : ''}
                            </p>
                            <p className="text-slate-500 font-mono text-[11px]">
                              Ref: {link.supplierRef || '—'} · Dto: {link.discountPct}% · {link.deliveryDays} días
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatCurrency(netCost, form.currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftSupplierLinks((prev) => prev.filter((x) => x.tempId !== link.tempId))
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );

            return (
              <div className="space-y-3">
                {/* Compact SKU & Internal Reference Identification Row */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">Identificación interna (SKU y Ref.):</span>{' '}
                      <span className="text-slate-500">
                        {[
                          form.categoryId ? catMap.get(form.categoryId)?.name : '',
                          form.familyId ? catMap.get(form.familyId)?.name : '',
                          form.lineId ? catMap.get(form.lineId)?.name : '',
                          form.brandId ? brandMap.get(form.brandId) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Sin clasificación seleccionada'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-slate-600 bg-white border border-slate-200 rounded px-2 py-0.5">
                        {dataset.workspace?.skuPattern || '{PREFIX}-{CAT}-{SEQ}'}
                      </span>
                      <button
                        type="button"
                        onClick={() => goToStep('identification')}
                        className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        {isPurchased ? 'Modo: Comprado' : 'Modo: Propio'} · Cambiar
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={form.sku || ''}
                        onChange={(e) => setForm({ ...form, sku: e.target.value })}
                        placeholder="SKU estructurado (Ej. CLB-MOB-0001)"
                        className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleGenerateSku}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                      >
                        Generar SKU
                      </button>
                    </div>

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={form.internalRef || ''}
                        onChange={(e) => setForm({ ...form, internalRef: e.target.value })}
                        placeholder="Referencia interna (Ej. REF-26-0001)"
                        className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            internalRef: generateInternalRef(seqOrder),
                          }))
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                      >
                        Auto Ref.
                      </button>
                    </div>
                  </div>
                </div>

                {isPurchased ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-7 space-y-2">
                      {supplierLinkingBlock}
                      <div className="p-2.5 bg-blue-50/50 border border-blue-200/80 rounded-lg space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex-1 min-w-[200px] flex gap-1.5">
                            <input
                              type="text"
                              placeholder="EAN-13 del proveedor (13 dígitos)"
                              value={form.ean13 || ''}
                              onChange={(e) => {
                                setForm({
                                  ...form,
                                  ean13: e.target.value,
                                  isTestBarcode: false,
                                });
                              }}
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setScannerTarget('form_ean13');
                                setScannerOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              Escanear
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleGenerateLegalEan13()}
                            className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                          >
                            Sin EAN → Generar GTIN-13 ({eanCountryPrefix}…)
                          </button>
                        </div>
                        {eanCheck && (
                          <p className={`text-[11px] ${eanCheck.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {eanCheck.valid
                              ? `EAN-13 (GTIN-13) válido${eanCheck.gs1Country ? ` · GS1 ${eanCheck.gs1Country}` : ''} · Dígito de control correcto.`
                              : eanCheck.reason}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="lg:col-span-5">{codeCarouselPanel}</div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div className="lg:col-span-6 space-y-3">
                      <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            EAN-13 (GTIN-13) estándar GS1
                            <FieldHint
                              title="Estructura oficial EAN-13 (13 dígitos)"
                              explanation="1) Prefijo GS1 de país (en España 840, empieza por 84). 2) Código de empresa (4 dígitos de marca o fabricante). 3) Código de producto (5 dígitos: categoría + orden de referencia). 4) Dígito de control (Módulo 10)."
                              example={formulaPreview.code}
                            />
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">13 dígitos</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <div className="sm:col-span-7">
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                              Prefijo GS1 (país)
                            </label>
                            <select
                              value={eanCountryPrefix}
                              onChange={(e) => {
                                setEanPrefixManual(true);
                                setEanCountryPrefix(e.target.value);
                              }}
                              className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-md bg-slate-50 font-mono"
                            >
                              {GS1_COUNTRY_PREFIXES.map((c) => (
                                <option key={c.prefix} value={c.prefix}>
                                  {c.prefix} · {c.country} ({c.rangeLabel.split(' ')[0]})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-5">
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                              Cód. empresa (4 díg.)
                            </label>
                            <input
                              type="text"
                              maxLength={4}
                              inputMode="numeric"
                              value={eanCompanyCode}
                              onChange={(e) => setEanCompanyCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              placeholder={`Auto: ${deriveGs1CompanyCode(companySeed)}`}
                              className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-md bg-slate-50 font-mono"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <input
                            type="text"
                            placeholder={`Ej. ${formulaPreview.code}`}
                            value={form.ean13 || ''}
                            onChange={(e) => {
                              setForm({
                                ...form,
                                ean13: e.target.value,
                                isTestBarcode: false,
                              });
                            }}
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => handleGenerateLegalEan13()}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                          >
                            Generar EAN-13
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setScannerTarget('form_ean13');
                              setScannerOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Escanear
                          </button>
                        </div>

                        {/* 4-Part Official GS1 Formula Breakdown Strip */}
                        <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>
                            <strong className="text-slate-900">{formulaPreview.parts.gs1Prefix}</strong> País GS1
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            <strong className="text-slate-900">{formulaPreview.parts.companyCode}</strong> Empresa
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            <strong className="text-slate-900">{formulaPreview.parts.productCode}</strong> Producto
                          </span>
                          <span className="text-slate-400">·</span>
                          <span>
                            <strong className="text-blue-700">{formulaPreview.parts.checkDigit}</strong> Control
                          </span>
                        </div>

                        {eanCheck && (
                          <p className={`text-[11px] ${eanCheck.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {eanCheck.valid
                              ? `EAN-13 (GTIN-13) válido${eanCheck.gs1Country ? ` · GS1 ${eanCheck.gs1Country}` : ''} · Dígito de control Módulo 10 correcto.`
                              : eanCheck.reason}
                          </p>
                        )}
                      </div>

                      <details className="border border-slate-200 rounded-xl bg-white p-3">
                        <summary className="text-xs font-medium text-slate-700 cursor-pointer select-none">
                          ¿Subcontratas algún componente? Vincular proveedor opcional
                        </summary>
                        <div className="pt-3">{supplierLinkingBlock}</div>
                      </details>
                    </div>
                    <div className="lg:col-span-6">{codeCarouselPanel}</div>
                  </div>
                )}
              </div>
            );
          })()}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 shrink-0">
                  <div className="flex items-center gap-2">
                    {prevStep && (
                      <button
                        type="button"
                        onClick={() => goToStep(prevStep.id)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
                      >
                        ← {prevStep.label}
                      </button>
                    )}
                    {nextStep && (
                      <button
                        type="button"
                        onClick={() => goToStep(nextStep.id)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg whitespace-nowrap"
                      >
                        Siguiente: {nextStep.label} →
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                    {!allStepsVisited && nextUnvisitedStep && (
                      <button
                        type="button"
                        onClick={() => goToStep(nextUnvisitedStep.id)}
                        className="text-[11px] text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg font-medium whitespace-nowrap"
                      >
                        Faltan {remainingStepsCount} {remainingStepsCount === 1 ? 'paso' : 'pasos'} · Ir a {nextUnvisitedStep.num}. {nextUnvisitedStep.label} →
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditorOpen(false)}
                      className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={saving || !allStepsVisited}
                      title={!allStepsVisited ? 'Recorre todos los pasos del menú lateral para habilitar Guardar' : undefined}
                      className="px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {saving ? 'Guardando...' : 'Guardar ficha'}
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
        </form>
      </Modal>

      {/* Camera Scanner */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => {
          setScannerOpen(false);
          setScannerTarget('search');
        }}
        onDetected={(code) => {
          if (scannerTarget === 'form_ean13') {
            setForm((prev) => ({
              ...prev,
              ean13: code.trim(),
              isTestBarcode: false,
            }));
          } else {
            setSearchTerm(code);
          }
        }}
      />

      {/* SKU Pattern Config Modal */}
      <Modal
        open={skuConfigOpen}
        onClose={() => setSkuConfigOpen(false)}
        title="Configurar estructura de SKU"
        size="md"
      >
        <form onSubmit={handleSaveSkuConfig} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Prefijo empresa</label>
            <input
              type="text"
              value={skuPrefix}
              onChange={(e) => setSkuPrefix(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Plantilla SKU (tokens: {'{PREFIX}'}, {'{CAT}'}, {'{SUBCAT}'}, {'{FAM}'}, {'{LINE}'}, {'{BRAND}'}, {'{SEQ}'}, {'{RAND}'})
            </label>
            <input
              type="text"
              value={skuPattern}
              onChange={(e) => setSkuPattern(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSkuConfigOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
            >
              Guardar configuración
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Edit Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title={`Edición simultánea (${selectedIds.size} productos)`}
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cambiar estado</label>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as '' | ProductStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">Mantener actual</option>
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
              <option value="discontinued">Descatalogado</option>
              <option value="archived">Archivado</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reasignar categoría</label>
            <select
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">Mantener actual</option>
              {dataset.categories
                .filter((c) => c.nodeType === 'category')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Ajustar precio de venta (% ej. +5 o -10)
            </label>
            <input
              type="number"
              step="0.5"
              value={bulkPriceDeltaPct}
              onChange={(e) => setBulkPriceDeltaPct(e.target.value)}
              placeholder="Ej. 5 para subir un 5%"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleBulkSubmit}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Aplicar cambios
            </button>
          </div>
        </div>
      </Modal>

      {/* Printable Labels Modal */}
      <Modal
        open={labelsOpen}
        onClose={() => setLabelsOpen(false)}
        title="Etiquetas imprimibles de productos"
        size="xl"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between no-print">
            <p className="text-xs text-slate-600">
              Etiquetas listas para impresión comercial o descarga individual en PNG.
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir hoja de etiquetas
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from(selectedIds).map((id) => {
              const p = dataset.products.find((prod) => prod.id === id);
              if (!p) return null;
              return (
                <BarcodeDisplay
                  key={p.id}
                  value={p.ean13 || p.sku || p.internalRef || p.id}
                  label={p.name}
                  sku={p.sku}
                  priceLabel={formatCurrency(p.salePrice, p.currency)}
                  isTestBarcode={p.isTestBarcode}
                />
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
};
