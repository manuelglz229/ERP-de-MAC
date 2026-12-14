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
  toLocalizedOptions,
  translateCatalogOption,
} from '../../constants/catalogOptions';
import { useI18n } from '../../i18n/I18nContext';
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
  suggestTaxonomyCode,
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
  { labelEs: 'Lámpara Latón', labelEn: 'Brass Lamp', url: '/src/assets/images/prod_lamp_brass_1797176688096.jpg' },
  { labelEs: 'Butaca Roble & Piel', labelEn: 'Oak & Leather Chair', url: '/src/assets/images/prod_chair_oak_1797176688132.jpg' },
  { labelEs: 'Monitor Audio Slate', labelEn: 'Slate Audio Monitor', url: '/src/assets/images/prod_audio_speaker_1797176687229.jpg' },
  { labelEs: 'Set Jarra Gres', labelEn: 'Stoneware Carafe Set', url: '/src/assets/images/prod_ceramic_carafe_1797176689912.jpg' },
  { labelEs: 'Cafetera E61 Inox', labelEn: 'E61 Steel Espresso', url: '/src/assets/images/prod_espresso_steel_1797176688936.jpg' },
  { labelEs: 'Showroom Editorial', labelEn: 'Editorial Showroom', url: '/src/assets/images/hero_catalog_showroom_1797176686912.jpg' },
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
  const { lang, tr } = useI18n();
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

  const localizedCountries = useMemo(() => toLocalizedOptions(COUNTRIES, lang), [lang]);
  const localizedProductTypes = useMemo(() => toLocalizedOptions(PRODUCT_TYPES, lang), [lang]);
  const localizedUnitsOfMeasure = useMemo(() => toLocalizedOptions(UNITS_OF_MEASURE, lang), [lang]);
  const localizedSalesUnits = useMemo(() => toLocalizedOptions(SALES_UNITS, lang), [lang]);
  const localizedWarranties = useMemo(() => toLocalizedOptions(WARRANTIES, lang), [lang]);
  const localizedCommercialStatuses = useMemo(() => toLocalizedOptions(COMMERCIAL_STATUSES, lang), [lang]);
  const localizedVariantAttributes = useMemo(() => toLocalizedOptions(VARIANT_ATTRIBUTE_NAMES, lang), [lang]);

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

  const safeStr = (val: unknown, maxLen: number): string =>
    typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

  const safeNum = (val: unknown, fallback = 0): number => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  const buildSanitizedProductPayload = (
    source: Partial<Product>,
    previous?: Product | null
  ): Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => {
    const rawCost = Math.max(0, safeNum(source.costPrice, 0));
    const rawSale = Math.max(0, safeNum(source.salePrice, 0));
    const { marginPct, markupPct } = computeMarginAndMarkup(rawCost, rawSale);

    const validAttTypes = new Set(['pdf', 'datasheet', 'manual', 'certificate', 'catalog']);

    const fullPayload: Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      name: safeStr(source.name, 200),
      shortDescription: safeStr(source.shortDescription, 500),
      longDescription: safeStr(source.longDescription, 5000),
      internalRef: safeStr(source.internalRef, 80),
      sku: safeStr(source.sku, 80),
      ean13: safeStr(source.ean13, 20),
      isTestBarcode: Boolean(source.isTestBarcode),
      sourcingType: source.sourcingType === 'purchased' ? 'purchased' : 'own',
      brandId: safeStr(source.brandId, 128),
      manufacturerId: safeStr(source.manufacturerId, 128),
      model: safeStr(source.model, 120),
      productType: safeStr(source.productType, 100),
      status: (['active', 'inactive', 'discontinued', 'archived'].includes(String(source.status || ''))
        ? source.status
        : 'active') as ProductStatus,
      categoryId: safeStr(source.categoryId, 128),
      subcategoryId: safeStr(source.subcategoryId, 128),
      familyId: safeStr(source.familyId, 128),
      subfamilyId: safeStr(source.subfamilyId, 128),
      lineId: safeStr(source.lineId, 128),
      material: safeStr(source.material, 200),
      composition: safeStr(source.composition, 400),
      color: safeStr(source.color, 80),
      size: safeStr(source.size, 80),
      weight: safeStr(source.weight, 64),
      dimensions: safeStr(source.dimensions, 120),
      unitOfMeasure: safeStr(source.unitOfMeasure, 32),
      technicalFeatures: safeStr(source.technicalFeatures, 3000),
      specifications: Array.isArray(source.specifications)
        ? source.specifications.slice(0, 40).map((s) => ({
            key: safeStr(s?.key, 120),
            value: safeStr(s?.value, 300),
          }))
        : [],
      originCountry: safeStr(source.originCountry, 100),
      manufacturingCountry: safeStr(source.manufacturingCountry, 100),
      warranty: safeStr(source.warranty, 160),
      notes: safeStr(source.notes, 2000),
      costPrice: rawCost,
      salePrice: rawSale,
      vatRate: Math.max(0, Math.min(100, safeNum(source.vatRate, 21))),
      marginPct: Number.isFinite(marginPct) ? marginPct : 0,
      markupPct: Number.isFinite(markupPct) ? markupPct : 0,
      discountPct: Math.max(0, Math.min(100, safeNum(source.discountPct, 0))),
      currency: safeStr(source.currency, 8) || 'EUR',
      salesUnit: safeStr(source.salesUnit, 48),
      volumePrices: Array.isArray(source.volumePrices)
        ? source.volumePrices.slice(0, 10).map((tier) => ({
            minQty: Math.max(1, safeNum(tier?.minQty, 1)),
            price: Math.max(0, safeNum(tier?.price, 0)),
          }))
        : [],
      commercialStatus: safeStr(source.commercialStatus, 64),
      mainImageUrl: safeStr(source.mainImageUrl, 250000),
      galleryUrls: Array.isArray(source.galleryUrls)
        ? source.galleryUrls
            .filter((u): u is string => typeof u === 'string')
            .map((u) => u.trim().slice(0, 120000))
            .filter(Boolean)
            .slice(0, 10)
        : [],
      attachments: Array.isArray(source.attachments)
        ? source.attachments.slice(0, 15).map((att) => ({
            id: safeStr(att?.id, 64) || `att_${Date.now()}`,
            name: safeStr(att?.name, 160) || tr('Documento', 'Document'),
            type: (validAttTypes.has(String(att?.type || ''))
              ? att!.type
              : 'datasheet') as ProductAttachment['type'],
            url: typeof att?.url === 'string' ? att.url.trim().slice(0, 450000) : '',
          }))
        : [],
      variants: Array.isArray(source.variants)
        ? source.variants.slice(0, 30).map((v) => {
            const cleanAttrs: Record<string, string> = {};
            if (v?.attributes && typeof v.attributes === 'object') {
              Object.entries(v.attributes).forEach(([k, val]) => {
                if (typeof val === 'string' && k.trim()) {
                  cleanAttrs[k.trim().slice(0, 64)] = val.trim().slice(0, 120);
                }
              });
            }
            return {
              id: safeStr(v?.id, 64) || `var_${Date.now()}`,
              sku: safeStr(v?.sku, 80),
              ean13: safeStr(v?.ean13, 20),
              isTestBarcode: Boolean(v?.isTestBarcode),
              attributes: cleanAttrs,
              price: Math.max(0, safeNum(v?.price, 0)),
              imageUrl: safeStr(v?.imageUrl, 120000),
              active: Boolean(v?.active),
            };
          })
        : [],
      updatedByEmail: safeStr(userEmail, 160) || 'usuario@cataloglab.app',
    };

    const requiredKeys = new Set([
      'name',
      'status',
      'sourcingType',
      'salePrice',
      'costPrice',
      'vatRate',
      'marginPct',
      'markupPct',
      'discountPct',
      'currency',
      'isTestBarcode',
      'updatedByEmail',
    ]);

    const compact: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(fullPayload)) {
      if (requiredKeys.has(key)) {
        compact[key] = val;
        continue;
      }
      const prevVal = previous ? (previous as unknown as Record<string, unknown>)[key] : undefined;
      const hadPrevValue = Array.isArray(prevVal)
        ? prevVal.length > 0
        : typeof prevVal === 'string'
          ? prevVal.length > 0
          : prevVal !== undefined && prevVal !== null;

      if (typeof val === 'string') {
        if (val.length > 0 || hadPrevValue) compact[key] = val;
      } else if (Array.isArray(val)) {
        if (val.length > 0 || hadPrevValue) compact[key] = val;
      } else if (val !== undefined) {
        compact[key] = val;
      }
    }

    return compact as Omit<Product, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;
  };

  const formatActionError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    try {
      const parsed = JSON.parse(raw) as { error?: string; code?: string; path?: string; operationType?: string };
      if (parsed?.error) {
        const msg = parsed.error.toLowerCase();
        const code = (parsed.code || '').toLowerCase();
        if (code.includes('permission') || msg.includes('permission') || msg.includes('insufficient')) {
          return tr(
            `Permisos insuficientes en Firestore (${parsed.operationType || 'escritura'} en ${parsed.path || 'productos'}). Verifica que tu sesión de Google esté activa y vuelve a intentarlo.`,
            `Insufficient Firestore permissions (${parsed.operationType || 'write'} on ${parsed.path || 'products'}). Verify your Google session is active and try again.`
          );
        }
        if (code.includes('resource-exhausted') || msg.includes('quota')) {
          return tr(
            'Se ha alcanzado la cuota diaria de escritura en Firestore. Inténtalo de nuevo más tarde.',
            'Daily Firestore write quota has been reached. Please try again later.'
          );
        }
        if (code.includes('invalid-argument') || msg.includes('exceeds the maximum') || msg.includes('1048576')) {
          return tr(
            'La ficha supera el límite de tamaño de Firestore (1 MB). Reduce imágenes o adjuntos.',
            'Product sheet exceeds Firestore 1 MB document limit. Reduce images or attachments.'
          );
        }
        return `${tr('Error al guardar en base de datos:', 'Database save error:')} ${parsed.error}`;
      }
    } catch {
      // Plain error message
    }
    if (raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('insufficient')) {
      return tr(
        'Permisos insuficientes en Firestore. Cierra sesión y vuelve a entrar con Google para renovar tu token.',
        'Insufficient Firestore permissions. Sign out and sign in with Google again to refresh your token.'
      );
    }
    if (raw.toLowerCase().includes('maximum') || raw.toLowerCase().includes('too large') || raw.toLowerCase().includes('1048576')) {
      return tr(
        'La ficha supera el límite máximo de 1 MB por documento (demasiadas fotos o adjuntos). Reduce el peso de las imágenes.',
        'The product sheet exceeds the 1 MB Firestore document limit (too many photos or attachments). Reduce image file sizes.'
      );
    }
    return raw || tr('No se pudo guardar la ficha del producto.', 'Could not save product sheet.');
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
      const copyPayload = buildSanitizedProductPayload(
        {
          ...emptyProduct(p.currency, p.vatRate),
          ...p,
          name: `${p.name} (${tr('Copia', 'Copy')})`,
          sku: dupSku,
          internalRef: generateInternalRef(seq),
          ean13: dupEan,
          isTestBarcode: false,
        },
        null
      );

      const approxBytes = new Blob([JSON.stringify(copyPayload)]).size;
      if (approxBytes > 920000) {
        setListError(
          tr(
            `La copia pesa ${(approxBytes / 1024).toFixed(0)} KB y supera el límite seguro de Firestore (920 KB).`,
            `Duplicate weighs ${(approxBytes / 1024).toFixed(0)} KB and exceeds the safe Firestore limit (920 KB).`
          )
        );
        return;
      }

      await createRecord(
        'products',
        'prd',
        copyPayload,
        copyPayload.name,
        `${tr('Producto duplicado desde', 'Product duplicated from')} ${p.name}`
      );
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
        { status, updatedByEmail: safeStr(userEmail, 160) || 'usuario@cataloglab.app' },
        p.name,
        `${tr('Estado cambiado a', 'Status changed to')} ${status}`,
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
          combinations.push({ [attrName1.trim() || tr('Atributo 1', 'Attribute 1')]: v1, [attrName2.trim()]: v2 });
        });
      });
    } else {
      list1.forEach((v1) => {
        combinations.push({ [attrName1.trim() || tr('Atributo', 'Attribute')]: v1 });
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
        imageUrl: '',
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
      setFormError(
        tr(
          'Recorre todos los pasos de la ficha antes de guardar el nuevo producto.',
          'Review every step of the sheet before saving the new product.'
        )
      );
      return;
    }

    if (!form.name.trim()) {
      goToStep('identification');
      setFormError(tr('El nombre comercial es obligatorio.', 'Product name is required.'));
      return;
    }

    // Uniqueness checks for SKU & internalRef
    if (form.sku?.trim()) {
      const dupSku = dataset.products.find(
        (p) => p.id !== editingProduct?.id && (p.sku || '').trim().toLowerCase() === form.sku!.trim().toLowerCase()
      );
      if (dupSku) {
        setFormError(
          tr(
            `El SKU "${form.sku}" ya pertenece al producto "${dupSku.name}".`,
            `SKU "${form.sku}" already belongs to "${dupSku.name}".`
          )
        );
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
        setFormError(
          tr(
            `La referencia interna "${form.internalRef}" ya está en uso.`,
            `Internal reference "${form.internalRef}" is already in use.`
          )
        );
        return;
      }
    }
    if (form.ean13?.trim()) {
      const check = validateEan13(form.ean13);
      if (!check.valid) {
        setFormError(check.reason || tr('Código EAN-13 inválido.', 'Invalid EAN-13 barcode.'));
        return;
      }
    }

    const payload = buildSanitizedProductPayload(form, editingProduct);

    const approxBytes = new Blob([JSON.stringify(payload)]).size;
    if (approxBytes > 920000) {
      setFormError(
        tr(
          `La ficha pesa ${(approxBytes / 1024).toFixed(0)} KB y supera el límite seguro de Firestore (920 KB). Reduce imágenes de galería o adjuntos PDF.`,
          `Product sheet is ${(approxBytes / 1024).toFixed(0)} KB and exceeds the safe Firestore limit (920 KB). Reduce gallery photos or PDF attachments.`
        )
      );
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await updateRecord(
          'products',
          editingProduct.id,
          payload,
          payload.name,
          tr(
            `Ficha de producto actualizada (${payload.sku || 'sin SKU'})`,
            `Updated product sheet (${payload.sku || 'no SKU'})`
          )
        );
      } else {
        const created = await createRecord(
          'products',
          'prd',
          payload,
          payload.name,
          tr(
            `Nuevo producto creado (${payload.sku || 'sin SKU'})`,
            `Created new product (${payload.sku || 'no SKU'})`
          )
        );
        if (draftSupplierLinks.length > 0) {
          const today = new Date().toISOString().slice(0, 10);
          for (const link of draftSupplierLinks) {
            const sup = dataset.suppliers.find((s) => s.id === link.supplierId);
            const cleanPrice = Math.max(0, safeNum(link.purchasePrice, 0));
            await createRecord(
              'productSuppliers',
              'ps',
              {
                productId: created.id,
                supplierId: link.supplierId,
                isPrimary: link.isPrimary,
                supplierRef: safeStr(link.supplierRef, 80),
                purchasePrice: cleanPrice,
                discountPct: Math.max(0, Math.min(100, safeNum(link.discountPct, 0))),
                minOrderQty: 1,
                deliveryDays: Math.max(0, safeNum(link.deliveryDays, 7)),
                priceUpdatedAt: today,
                priceHistory: [
                  {
                    date: today,
                    price: cleanPrice,
                    note: tr('Alta desde ficha de producto', 'Added from product sheet'),
                  },
                ],
              },
              `${payload.name} - ${sup?.tradeName || link.supplierId}`,
              `${tr('Proveedor vinculado al crear', 'Linked supplier while creating')} ${payload.name}`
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
  const handleQuickCreateBrand = async (rawName: string): Promise<string | null> => {
    const name = safeStr(rawName, 160);
    if (!name) return null;
    try {
      const created = await createRecord(
        'brands',
        'brd',
        { name, country: safeStr(form.originCountry, 100) || 'España' },
        name,
        `${tr('Marca creada desde ficha de producto:', 'Brand created from product sheet:')} ${name}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setFormError(formatActionError(err));
      return null;
    }
  };

  const handleQuickCreateManufacturer = async (rawName: string): Promise<string | null> => {
    const name = safeStr(rawName, 160);
    if (!name) return null;
    try {
      const created = await createRecord(
        'manufacturers',
        'mfg',
        { name, country: safeStr(form.manufacturingCountry, 100) || 'España' },
        name,
        `${tr('Fabricante creado desde ficha de producto:', 'Manufacturer created from product sheet:')} ${name}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setFormError(formatActionError(err));
      return null;
    }
  };

  const handleQuickCreateCategoryNode = async (
    rawName: string,
    nodeType: CategoryNodeType
  ): Promise<string | null> => {
    const name = safeStr(rawName, 160);
    if (!name) return null;
    let parentId = '';
    if (nodeType === 'subcategory') parentId = form.categoryId || '';
    else if (nodeType === 'family') parentId = form.subcategoryId || form.categoryId || '';
    else if (nodeType === 'subfamily') parentId = form.familyId || form.subcategoryId || form.categoryId || '';
    else if (nodeType === 'line') parentId = form.subfamilyId || form.familyId || form.subcategoryId || form.categoryId || '';

    const code = suggestTaxonomyCode(
      name,
      dataset.categories.map((c) => c.code || '')
    );
    try {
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
        `${tr('Nodo', 'Node')} (${nodeType}) ${tr('creado desde producto:', 'created from product:')} ${name}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setFormError(formatActionError(err));
      return null;
    }
  };

  const isNodeDescendantOf = (nodeId: string | undefined, ancestorId: string): boolean => {
    if (!nodeId || !ancestorId) return false;
    let cur = catMap.get(nodeId);
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      if (cur.parentId === ancestorId) return true;
      seen.add(cur.id);
      cur = cur.parentId ? catMap.get(cur.parentId) : undefined;
    }
    return false;
  };

  const handleClassificationChange = (
    field: 'categoryId' | 'subcategoryId' | 'familyId' | 'subfamilyId' | 'lineId',
    val: string
  ) => {
    setForm((prev) => {
      const next = { ...prev, [field]: val };

      if (!val) {
        if (field === 'categoryId') {
          next.subcategoryId = '';
          next.familyId = '';
          next.subfamilyId = '';
          next.lineId = '';
        } else if (field === 'subcategoryId') {
          next.familyId = '';
          next.subfamilyId = '';
          next.lineId = '';
        } else if (field === 'familyId') {
          next.subfamilyId = '';
          next.lineId = '';
        } else if (field === 'subfamilyId') {
          next.lineId = '';
        }
        return next;
      }

      if (field === 'categoryId') {
        if (next.subcategoryId && !isNodeDescendantOf(next.subcategoryId, val)) next.subcategoryId = '';
        if (next.familyId && !isNodeDescendantOf(next.familyId, val)) next.familyId = '';
        if (next.subfamilyId && !isNodeDescendantOf(next.subfamilyId, val)) next.subfamilyId = '';
        if (next.lineId && !isNodeDescendantOf(next.lineId, val)) next.lineId = '';
      } else if (field === 'subcategoryId') {
        if (next.familyId && !isNodeDescendantOf(next.familyId, val)) next.familyId = '';
        if (next.subfamilyId && !isNodeDescendantOf(next.subfamilyId, val)) next.subfamilyId = '';
        if (next.lineId && !isNodeDescendantOf(next.lineId, val)) next.lineId = '';
      } else if (field === 'familyId') {
        if (next.subfamilyId && !isNodeDescendantOf(next.subfamilyId, val)) next.subfamilyId = '';
        if (next.lineId && !isNodeDescendantOf(next.lineId, val)) next.lineId = '';
      } else if (field === 'subfamilyId') {
        if (next.lineId && !isNodeDescendantOf(next.lineId, val)) next.lineId = '';
      }

      // Walk upward so selecting a deeper node automatically fills its parent levels
      let cur = catMap.get(val);
      const seen = new Set<string>();
      while (cur?.parentId && !seen.has(cur.id)) {
        seen.add(cur.id);
        const parent = catMap.get(cur.parentId);
        if (!parent) break;
        if (parent.nodeType === 'category') next.categoryId = parent.id;
        else if (parent.nodeType === 'subcategory') next.subcategoryId = parent.id;
        else if (parent.nodeType === 'family') next.familyId = parent.id;
        else if (parent.nodeType === 'subfamily') next.subfamilyId = parent.id;
        cur = parent;
      }

      return next;
    });
  };

  const handleQuickCreateSupplier = async (rawTradeName: string): Promise<string | null> => {
    const tradeName = safeStr(rawTradeName, 180);
    if (!tradeName) return null;
    try {
      const created = await createRecord(
        'suppliers',
        'sup',
        {
          tradeName,
          supplierType: 'wholesaler',
          status: 'active',
          country: 'España',
          purchaseCurrency: safeStr(form.currency, 8) || 'EUR',
          paymentTerms: '30 días',
          deliveryDays: 7,
        },
        tradeName,
        `${tr('Proveedor creado desde ficha de producto:', 'Supplier created from product sheet:')} ${tradeName}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setFormError(formatActionError(err));
      return null;
    }
  };

  const handleAddInlineSupplierLink = async () => {
    if (!inlineSupForm.supplierId) return;
    const price = Math.max(0, safeNum(inlineSupForm.purchasePrice, 0));
    const discount = Math.max(0, Math.min(100, safeNum(inlineSupForm.discountPct, 0)));
    const delivery = Math.max(0, safeNum(inlineSupForm.deliveryDays, 0));

    if (!editingProduct) {
      setDraftSupplierLinks((prev) => [
        ...(inlineSupForm.isPrimary ? prev.map((x) => ({ ...x, isPrimary: false })) : prev),
        {
          tempId: `tmp_${Date.now().toString(36)}`,
          supplierId: inlineSupForm.supplierId,
          supplierRef: safeStr(inlineSupForm.supplierRef, 80),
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
          supplierRef: safeStr(inlineSupForm.supplierRef, 80),
          purchasePrice: price,
          discountPct: discount,
          minOrderQty: 1,
          deliveryDays: delivery,
          priceUpdatedAt: today,
          priceHistory: [
            {
              date: today,
              price,
              note: tr('Vinculado desde ficha de producto', 'Linked from product sheet'),
            },
          ],
        },
        `${form.name || editingProduct.name} - ${sup?.tradeName || inlineSupForm.supplierId}`,
        tr('Proveedor vinculado desde ficha de producto', 'Supplier linked from product sheet')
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
              const newPrice = Math.max(0, Number((p.salePrice * (1 + pct / 100)).toFixed(2)));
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
                  updatedByEmail: safeStr(userEmail, 160) || 'usuario@cataloglab.app',
                },
                p.name,
                `${tr('Actualización masiva de precio', 'Bulk price update')} (${pct > 0 ? '+' : ''}${pct}%)`,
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
          await bulkUpdateProducts(
            ids,
            patch,
            tr(`Actualización masiva sobre ${ids.length} productos`, `Bulk update across ${ids.length} products`)
          );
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
          companyName: dataset.workspace?.companyName || tr('Mi Empresa Comercial', 'My Company'),
          defaultCurrency: dataset.workspace?.defaultCurrency || 'EUR',
          defaultVat: dataset.workspace?.defaultVat ?? 21,
          skuPrefix: skuPrefix.trim().toUpperCase().slice(0, 32),
          skuPattern: skuPattern.trim().slice(0, 64),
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
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Gestión de Productos (PIM)', 'Product Management (PIM)')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Fichas técnicas, variantes, proveedores de compra, precios, márgenes y códigos EAN-13 / SKU',
              'Spec sheets, variants, purchasing suppliers, pricing, margins and EAN-13 / SKU codes'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ActionDropdown
            label={tr('Herramientas', 'Tools')}
            icon={MoreHorizontal}
            groups={[
              {
                groupLabel: tr('Codificación y lectura', 'Coding & scanning'),
                items: [
                  {
                    id: 'tool-scan',
                    label: tr('Escanear código de barras', 'Scan barcode'),
                    description: tr('Buscar por cámara EAN-13 / SKU', 'Search by camera EAN-13 / SKU'),
                    icon: Camera,
                    onClick: () => setScannerOpen(true),
                  },
                  {
                    id: 'tool-sku',
                    label: tr('Configurar patrón SKU', 'Configure SKU pattern'),
                    description: tr('Plantilla automática de códigos', 'Automatic code template'),
                    icon: Settings2,
                    onClick: () => setSkuConfigOpen(true),
                  },
                ],
              },
              ...(onNavigate
                ? [
                    {
                      groupLabel: tr('Carga masiva', 'Bulk import'),
                      items: [
                        {
                          id: 'tool-import',
                          label: tr('Importar desde Excel / CSV', 'Import from Excel / CSV'),
                          description: tr('Subir tarifas o listados completos', 'Upload price lists or full catalogs'),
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
            {tr('Nuevo producto', 'New product')}
          </button>
        </div>
      </div>

      {listError && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{listError}</span>
          <button type="button" onClick={() => setListError('')} className="font-semibold hover:underline shrink-0">
            {tr('Cerrar', 'Close')}
          </button>
        </div>
      )}

      <ModuleGuideBanner
        title={tr(
          'Cómo funciona la ficha de producto en un PIM comercial',
          'How a product sheet works in a commercial PIM'
        )}
        summary={tr(
          'En una empresa real, el catálogo maestro centraliza una única ficha de verdad para compras, almacén y ventas. Puedes buscar o crear Marcas, Fabricantes, Categorías y Proveedores sin salir de la ficha.',
          'In a real company, the master catalog centralizes a single source of truth for purchasing, warehouse and sales. You can search or create Brands, Manufacturers, Categories and Suppliers directly from the sheet.'
        )}
        takeaways={[
          tr(
            'SKU vs EAN-13: El SKU es tu código interno de empresa; el EAN-13 identifica el producto en tienda o logística externa.',
            'SKU vs EAN-13: SKU is your internal company code; EAN-13 identifies the product in retail stores or external logistics.'
          ),
          tr(
            'Margen vs Recargo: El margen mide cuánto ganas sobre la venta; el recargo cuánto sumas sobre el coste de compra.',
            'Margin vs Markup: Margin measures profit over sale price; markup measures how much you add over purchase cost.'
          ),
          tr(
            'Proveedores en ficha: Vincula a quién compras cada referencia para calcular tu coste neto real y evitar rupturas.',
            'Suppliers on sheet: Link who supplies each SKU to calculate true net cost and avoid stockouts.'
          ),
        ]}
        workplaceTip={tr(
          'Prueba a escribir una marca nueva o un proveedor nuevo directamente en sus selectores dentro de la ficha para ver cómo se crean al instante.',
          'Try typing a new brand or supplier directly inside the sheet selectors to see how records are created on the fly.'
        )}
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
              placeholder={tr(
                'Buscar por nombre, SKU, referencia, EAN-13 o modelo...',
                'Search by name, SKU, reference, EAN-13 or model...'
              )}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductStatus)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          >
            <option value="all">{tr('Todos los estados', 'All statuses')}</option>
            <option value="active">{tr('Activos', 'Active')}</option>
            <option value="inactive">{tr('Inactivos', 'Inactive')}</option>
            <option value="discontinued">{tr('Descatalogados', 'Discontinued')}</option>
            <option value="archived">{tr('Archivados', 'Archived')}</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          >
            <option value="all">{tr('Todas las categorías', 'All categories')}</option>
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
            <option value="all">{tr('Todas las marcas', 'All brands')}</option>
            {dataset.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-3 text-slate-600">
            <span className="tabular-nums font-medium">
              {filteredProducts.length} {tr('productos mostrados', 'products shown')}
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="px-2 py-1 border border-slate-200 rounded bg-slate-50 text-slate-700"
            >
              <option value="name">{tr('Ordenar: Nombre (A-Z)', 'Sort: Name (A-Z)')}</option>
              <option value="sku">{tr('Ordenar: SKU', 'Sort: SKU')}</option>
              <option value="price_asc">{tr('Ordenar: Precio menor a mayor', 'Sort: Price low to high')}</option>
              <option value="price_desc">{tr('Ordenar: Precio mayor a menor', 'Sort: Price high to low')}</option>
            </select>
          </div>

          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2.5">
              <span className="font-medium text-blue-700 tabular-nums">
                {selectedIds.size} {tr('seleccionados', 'selected')}
              </span>
              <ActionDropdown
                label={tr('Acciones en lote', 'Bulk actions')}
                size="sm"
                variant="primary"
                groups={[
                  {
                    groupLabel: tr('Operaciones masivas', 'Bulk operations'),
                    items: [
                      {
                        id: 'bulk-edit',
                        label: tr('Edición simultánea', 'Bulk edit'),
                        description: tr('Cambiar estado, categoría o precio %', 'Change status, category or price %'),
                        icon: CheckSquare,
                        onClick: () => setBulkOpen(true),
                      },
                      {
                        id: 'bulk-labels',
                        label: `${tr('Imprimir etiquetas', 'Print labels')} (${selectedIds.size})`,
                        description: tr('Generar códigos de barras PNG/PDF', 'Generate PNG/PDF barcode labels'),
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
              {tr(
                'No se encontraron productos con los filtros aplicados.',
                'No products match the applied filters.'
              )}
            </p>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              {tr('Crear primer producto', 'Create first product')}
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
                  <th className="py-3 px-4">{tr('Producto', 'Product')}</th>
                  <th className="py-3 px-4">{tr('SKU / Ref / EAN', 'SKU / Ref / EAN')}</th>
                  <th className="py-3 px-4">{tr('Clasificación', 'Classification')}</th>
                  <th className="py-3 px-4">{tr('Variantes', 'Variants')}</th>
                  <th className="py-3 px-4 text-right">{tr('Coste', 'Cost')}</th>
                  <th className="py-3 px-4 text-right">{tr('Venta', 'Sale')}</th>
                  <th className="py-3 px-4 text-right">{tr('Margen', 'Margin')}</th>
                  <th className="py-3 px-4">{tr('Estado', 'Status')}</th>
                  <th className="py-3 px-4 text-right">{tr('Acciones', 'Actions')}</th>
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
                              {brandName || tr('Sin marca', 'No brand')} · {p.model || tr('Sin modelo', 'No model')}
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
                        {catName || <span className="text-rose-600">{tr('Sin categoría', 'No category')}</span>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {(p.variants || []).length > 0 ? `${p.variants!.length} var.` : tr('Simple', 'Simple')}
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
                            ? tr('Activo', 'Active')
                            : p.status === 'inactive'
                              ? tr('Inactivo', 'Inactive')
                              : p.status === 'discontinued'
                                ? tr('Descatalogado', 'Discontinued')
                                : tr('Archivado', 'Archived')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title={tr('Editar ficha', 'Edit sheet')}
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title={tr('Duplicar producto', 'Duplicate product')}
                            onClick={() => void handleDuplicate(p)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title={p.status === 'archived' ? tr('Reactivar', 'Reactivate') : tr('Archivar', 'Archive')}
                            onClick={() => void handleStatusChange(p, p.status === 'archived' ? 'active' : 'archived')}
                            className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title={tr('Eliminar', 'Delete')}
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
        title={
          editingProduct
            ? `${tr('Ficha de producto', 'Product sheet')}: ${editingProduct.name}`
            : tr('Alta de nuevo producto', 'Create new product')
        }
        subtitle={
          editingProduct
            ? `${tr('Creado', 'Created')}: ${formatDate(editingProduct.createdAt)} · ${tr('Última actualización', 'Last updated')}: ${formatDate(editingProduct.updatedAt)}`
            : tr(
                'Completa la información identificativa, técnica, comercial y multimedia',
                'Complete identification, technical, commercial and media details'
              )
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
                label: tr('Identificación', 'Identification'),
                hint:
                  form.sourcingType === 'purchased'
                    ? tr('Comprado a proveedor', 'Purchased from supplier')
                    : tr('Producto propio', 'Own product'),
              },
              {
                id: 'descriptions',
                num: 2,
                label: tr('Descripción comercial', 'Commercial copy'),
                hint: form.shortDescription?.trim()
                  ? tr('Completada', 'Completed')
                  : tr('Textos del producto', 'Product texts'),
              },
              {
                id: 'classification',
                num: 3,
                label: tr('Clasificación jerárquica', 'Hierarchy'),
                hint: form.categoryId
                  ? catMap.get(form.categoryId)?.name || tr('Asignada', 'Assigned')
                  : tr('Categoría a línea', 'Category to line'),
              },
              {
                id: 'technical',
                num: 4,
                label: tr('Información técnica', 'Technical specs'),
                hint: form.weight
                  ? `${form.weight} · ${translateCatalogOption(form.unitOfMeasure || 'Ud.', lang)}`
                  : tr('Peso, origen y garantía', 'Weight, origin & warranty'),
              },
              {
                id: 'commercial',
                num: 5,
                label: tr('Precios y márgenes', 'Pricing & margins'),
                hint: form.salePrice ? formatCurrency(form.salePrice, form.currency) : tr('Tarifa e IVA', 'Price & VAT'),
              },
              {
                id: 'media',
                num: 6,
                label: tr('Multimedia y docs', 'Media & docs'),
                hint: form.mainImageUrl ? tr('Con imagen', 'Has image') : tr('Fotos y PDFs', 'Photos & PDFs'),
              },
              {
                id: 'variants',
                num: 7,
                label: `${tr('Variantes', 'Variants')} (${form.variants?.length || 0})`,
                hint:
                  (form.variants?.length || 0) > 0
                    ? tr('Con matriz activa', 'Matrix active')
                    : tr('Opcional', 'Optional'),
              },
              {
                id: 'barcode',
                num: 8,
                label:
                  form.sourcingType === 'purchased'
                    ? tr('SKU, Proveedor y EAN-13', 'SKU, Supplier & EAN-13')
                    : tr('SKU, Código y Etiqueta', 'SKU, Code & Label'),
                hint: form.sku?.trim() || tr('Cierre de identificación', 'Identification closure'),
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
                      aria-label={tr('Pasos de la ficha de producto', 'Product sheet steps')}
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
                              {tr('Origen del producto', 'Product sourcing')}
                              <FieldHint
                                title={tr(
                                  '¿Producto propio o comprado a proveedor?',
                                  'Own product or purchased from supplier?'
                                )}
                                explanation={tr(
                                  'Define si fabricas o comercializas bajo marca propia (coste de fabricación y etiqueta interna al final) o si lo compras a un tercero (precio de compra, proveedor y su EAN-13 al final).',
                                  'Defines whether you manufacture or sell under your own brand (manufacturing cost and internal label at the end) or buy from a third party (purchase cost, supplier and their EAN-13 at the end).'
                                )}
                              />
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {tr('Adapta costes y el paso final (8)', 'Adapts costs and final step (8)')}
                            </span>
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
                                <p className="text-xs font-semibold text-slate-900">
                                  {tr('Producto propio', 'Own product')}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {tr(
                                    'Marca o fabricación propia. Coste de fabricación y etiqueta interna.',
                                    'Own brand or manufacturing. Production cost and internal label.'
                                  )}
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
                                <p className="text-xs font-semibold text-slate-900">
                                  {tr('Comprado a proveedor', 'Purchased from supplier')}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {tr(
                                    'Adquirido a terceros. Proveedor de compra y su EAN-13 al final.',
                                    'Sourced from third parties. Purchasing supplier and EAN-13 at the end.'
                                  )}
                                </p>
                              </div>
                            </button>
                          </div>
                        </div>

                        {/* Core Identity */}
                        <div className="p-3.5 bg-white border border-slate-200 rounded-xl space-y-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-900">
                              {tr('Identificación básica', 'Basic identification')}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {tr(
                                'Nombre comercial, marca, fabricante, modelo y estado de catálogo.',
                                'Commercial name, brand, manufacturer, model and catalog status.'
                              )}
                            </p>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="md:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Nombre comercial *', 'Commercial name *')}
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
                                {tr('Estado del producto', 'Product status')}
                              </label>
                              <select
                                value={form.status}
                                onChange={(e) => setForm({ ...form, status: e.target.value as ProductStatus })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                              >
                                <option value="active">{tr('Activo', 'Active')}</option>
                                <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
                                <option value="discontinued">{tr('Descatalogado', 'Discontinued')}</option>
                                <option value="archived">{tr('Archivado', 'Archived')}</option>
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Marca', 'Brand')}
                                <FieldHint
                                  title={tr('Marca comercial', 'Commercial brand')}
                                  explanation={tr(
                                    'Nombre comercial bajo el que se vende el producto al cliente final. Puedes buscar una existente o crearla aquí.',
                                    'Commercial brand under which the product is sold to end customers. Search existing ones or create one here.'
                                  )}
                                />
                              </label>
                              <SearchableCreatableSelect
                                compact
                                value={form.brandId || ''}
                                onChange={(val) => setForm({ ...form, brandId: val })}
                                options={dataset.brands.map((b) => ({
                                  value: b.id,
                                  label: b.name,
                                  sublabel: b.country ? translateCatalogOption(b.country, lang) : undefined,
                                }))}
                                emptyOptionLabel={tr('Sin marca', 'No brand')}
                                placeholder={tr('Buscar o crear marca...', 'Search or create brand...')}
                                searchPlaceholder={tr('Buscar marca o escribir nueva...', 'Search brand or type new...')}
                                createLabel={tr('Crear marca', 'Create brand')}
                                onCreateNew={handleQuickCreateBrand}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Fabricante', 'Manufacturer')}
                                <FieldHint
                                  title={tr('Fabricante vs Proveedor', 'Manufacturer vs Supplier')}
                                  explanation={tr(
                                    'El fabricante produce el artículo (origen industrial); el proveedor es la empresa a la que se lo compras.',
                                    'The manufacturer produces the item (industrial origin); the supplier is the company you buy it from.'
                                  )}
                                />
                              </label>
                              <SearchableCreatableSelect
                                compact
                                value={form.manufacturerId || ''}
                                onChange={(val) => setForm({ ...form, manufacturerId: val })}
                                options={dataset.manufacturers.map((m) => ({
                                  value: m.id,
                                  label: m.name,
                                  sublabel: m.country ? translateCatalogOption(m.country, lang) : undefined,
                                }))}
                                emptyOptionLabel={tr('Sin fabricante', 'No manufacturer')}
                                placeholder={tr('Buscar o crear fabricante...', 'Search or create manufacturer...')}
                                searchPlaceholder={tr(
                                  'Buscar fabricante o escribir nuevo...',
                                  'Search manufacturer or type new...'
                                )}
                                createLabel={tr('Crear fabricante', 'Create manufacturer')}
                                onCreateNew={handleQuickCreateManufacturer}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Modelo', 'Model')}
                              </label>
                              <input
                                type="text"
                                value={form.model || ''}
                                onChange={(e) => setForm({ ...form, model: e.target.value })}
                                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Tipo de producto', 'Product type')}
                              </label>
                              <ConsistentSelect
                                value={form.productType || ''}
                                onChange={(val) => setForm({ ...form, productType: val })}
                                options={localizedProductTypes}
                                placeholder={tr('Selecciona tipo...', 'Select type...')}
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
                          <h4 className="text-sm font-semibold text-slate-900">
                            {tr('Descripción comercial', 'Commercial description')}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {tr(
                              'Textos comerciales visibles en listados, fichas de cliente y catálogo digital público.',
                              'Commercial texts displayed in listings, client sheets and the public digital catalog.'
                            )}
                          </p>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {tr('Descripción corta', 'Short description')}
                          </label>
                          <input
                            type="text"
                            placeholder={tr(
                              'Resumen breve en una línea para tarjetas y listados...',
                              'Brief one-line summary for cards and lists...'
                            )}
                            value={form.shortDescription || ''}
                            onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            {tr('Descripción larga', 'Long description')}
                          </label>
                          <textarea
                            rows={6}
                            placeholder={tr(
                              'Detalle comercial completo, ventajas, materiales destacados y aplicaciones del producto...',
                              'Full commercial details, benefits, key materials and product applications...'
                            )}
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
                            {tr(
                              'Clasificación jerárquica (busca o crea niveles al vuelo)',
                              'Hierarchical classification (search or create levels on the fly)'
                            )}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {tr(
                              'Asigna categoría, subcategoría, familia, subfamilia y línea. Alimentarán la fórmula del SKU y del EAN-13 en el paso final.',
                              'Assign category, subcategory, family, subfamily and line. They feed the SKU and EAN-13 formula in the final step.'
                            )}
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                          {(
                            [
                              ['categoryId', 'category', tr('Categoría', 'Category')],
                              ['subcategoryId', 'subcategory', tr('Subcategoría', 'Subcategory')],
                              ['familyId', 'family', tr('Familia', 'Family')],
                              ['subfamilyId', 'subfamily', tr('Subfamilia', 'Subfamily')],
                              ['lineId', 'line', tr('Línea', 'Line')],
                            ] as const
                          ).map(([field, nodeType, label]) => {
                            const selectedAncestorId =
                              field === 'subcategoryId'
                                ? form.categoryId
                                : field === 'familyId'
                                  ? form.subcategoryId || form.categoryId
                                  : field === 'subfamilyId'
                                    ? form.familyId || form.subcategoryId || form.categoryId
                                    : field === 'lineId'
                                      ? form.subfamilyId || form.familyId || form.subcategoryId || form.categoryId
                                      : '';

                            const allOfLevel = dataset.categories.filter((c) => c.nodeType === nodeType);
                            const branchFiltered = selectedAncestorId
                              ? allOfLevel.filter(
                                  (c) => c.parentId === selectedAncestorId || isNodeDescendantOf(c.id, selectedAncestorId)
                                )
                              : allOfLevel;
                            const visibleOptions = (selectedAncestorId ? branchFiltered : allOfLevel).map((c) => {
                              const parentName = c.parentId ? catMap.get(c.parentId)?.name : '';
                              const codeLabel = c.code ? `${tr('Cód', 'Code')}: ${c.code}` : '';
                              const sublabel = [parentName, codeLabel].filter(Boolean).join(' · ') || undefined;
                              return {
                                value: c.id,
                                label: c.name,
                                sublabel,
                              };
                            });

                            return (
                              <div key={field}>
                                <label className="block text-xs font-medium text-slate-700 mb-1">{label}</label>
                                <SearchableCreatableSelect
                                  value={(form[field] as string) || ''}
                                  onChange={(val) => handleClassificationChange(field, val)}
                                  options={visibleOptions}
                                  emptyOptionLabel="—"
                                  placeholder={`${tr('Elegir', 'Select')} ${label.toLowerCase()}...`}
                                  searchPlaceholder={`${tr('Buscar o crear', 'Search or create')} ${label.toLowerCase()}...`}
                                  createLabel={`${tr('Crear', 'Create')} ${label.toLowerCase()}`}
                                  onCreateNew={(name) => handleQuickCreateCategoryNode(name, nodeType)}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {formTab === 'technical' && (
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3.5">
                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            {tr('Datos técnicos y logísticos esenciales', 'Essential technical and logistics data')}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {tr(
                              'Campos clave para logística, trazabilidad aduanera y condiciones de garantía.',
                              'Key fields for logistics, customs traceability and warranty terms.'
                            )}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {tr('Peso', 'Weight')}
                            </label>
                            <input
                              type="text"
                              placeholder={tr('Ej. 1,5 kg', 'e.g. 1.5 kg')}
                              value={form.weight || ''}
                              onChange={(e) => setForm({ ...form, weight: e.target.value })}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {tr('Unidad de medida', 'Unit of measure')}
                            </label>
                            <ConsistentSelect
                              value={form.unitOfMeasure || ''}
                              onChange={(val) => setForm({ ...form, unitOfMeasure: val })}
                              options={localizedUnitsOfMeasure}
                              placeholder={tr('Selecciona unidad...', 'Select unit...')}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {tr('Garantía', 'Warranty')}
                            </label>
                            <ConsistentSelect
                              value={form.warranty || ''}
                              onChange={(val) => setForm({ ...form, warranty: val })}
                              options={localizedWarranties}
                              placeholder={tr('Selecciona garantía...', 'Select warranty...')}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {tr('País de origen', 'Country of origin')}
                            </label>
                            <ConsistentSelect
                              value={form.originCountry || ''}
                              onChange={(val) => {
                                setForm({ ...form, originCountry: val });
                                if (!eanPrefixManual) {
                                  setEanCountryPrefix(resolveGs1PrefixForCountry(val));
                                }
                              }}
                              options={localizedCountries}
                              placeholder={tr('Selecciona país de origen...', 'Select country of origin...')}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              {tr('País de fabricación', 'Country of manufacture')}
                            </label>
                            <ConsistentSelect
                              value={form.manufacturingCountry || ''}
                              onChange={(val) => setForm({ ...form, manufacturingCountry: val })}
                              options={localizedCountries}
                              placeholder={tr('Selecciona país de fabricación...', 'Select country of manufacture...')}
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
                      const saleWithVat =
                        (Number(form.salePrice) || 0) *
                        (1 - (Number(form.discountPct) || 0) / 100) *
                        (1 + (Number(form.vatRate) || 0) / 100);
                      return (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {form.sourcingType === 'purchased'
                                  ? tr('Precio de compra', 'Purchase price')
                                  : tr('Coste de fabricación', 'Manufacturing cost')}
                                <FieldHint
                                  title={
                                    form.sourcingType === 'purchased'
                                      ? tr('Precio de compra', 'Purchase price')
                                      : tr('Coste de fabricación', 'Manufacturing cost')
                                  }
                                  explanation={
                                    form.sourcingType === 'purchased'
                                      ? tr(
                                          'Importe neto al que adquieres el producto a tu proveedor antes de impuestos.',
                                          'Net amount you pay your supplier for the product before taxes.'
                                        )
                                      : tr(
                                          'Coste unitario estimado de materiales, mano de obra y producción interna del producto propio.',
                                          'Estimated unit cost of materials, labor and internal production for your own product.'
                                        )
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
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Precio de venta (sin IVA) *', 'Sale price (excl. VAT) *')}
                              </label>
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
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('IVA (%)', 'VAT (%)')}
                              </label>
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
                                    {translateCatalogOption(v.label, lang)}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Descuento (%)', 'Discount (%)')}
                              </label>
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
                                {tr('Margen comercial', 'Commercial margin')}
                                <FieldHint
                                  title={tr('Margen comercial', 'Commercial margin')}
                                  explanation={tr(
                                    'Porcentaje de beneficio sobre el precio de venta sin IVA: (Venta - Coste) / Venta.',
                                    'Profit percentage over net sale price: (Sale - Cost) / Sale.'
                                  )}
                                  example={tr(
                                    'Coste 60€ y Venta 100€ → Margen 40%',
                                    'Cost €60 and Sale €100 → Margin 40%'
                                  )}
                                />
                              </p>
                              <p className="text-base font-bold font-mono text-slate-900 tabular-nums">
                                {marginPct.toFixed(2)}%
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">
                                {tr('Recargo sobre coste', 'Cost markup')}
                                <FieldHint
                                  title={tr('Recargo (Markup)', 'Markup')}
                                  explanation={
                                    form.sourcingType === 'purchased'
                                      ? tr(
                                          'Porcentaje añadido encima del coste de compra: (Venta - Coste) / Coste.',
                                          'Percentage added on top of purchase cost: (Sale - Cost) / Cost.'
                                        )
                                      : tr(
                                          'Porcentaje añadido encima del coste de fabricación: (Venta - Coste) / Coste.',
                                          'Percentage added on top of manufacturing cost: (Sale - Cost) / Cost.'
                                        )
                                  }
                                  example={tr(
                                    'Coste 60€ y Venta 100€ → Recargo 66,67%',
                                    'Cost €60 and Sale €100 → Markup 66.67%'
                                  )}
                                />
                              </p>
                              <p className="text-base font-bold font-mono text-slate-900 tabular-nums">
                                {markupPct.toFixed(2)}%
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">
                                {tr('PVP Final (IVA incl.)', 'Final RRP (incl. VAT)')}
                              </p>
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
                                    ? `${editingProduct ? linkedSuppliersForEditing.length : draftSupplierLinks.length} ${tr('proveedor(es) de compra vinculado(s).', 'purchasing supplier(s) linked.')}`
                                    : tr(
                                        'Vincularás el proveedor de compra y su EAN-13 en el paso 8.',
                                        'You will link the purchasing supplier and its EAN-13 in step 8.'
                                      )
                                  : tr(
                                      'Producto propio: genera su SKU y etiqueta/EAN-13 en el paso 8.',
                                      'Own product: generate its SKU and label/EAN-13 in step 8.'
                                    )}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => goToStep('barcode')}
                              className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                            >
                              {tr('Ir al paso final →', 'Go to final step →')}
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Moneda', 'Currency')}
                              </label>
                              <ConsistentSelect
                                value={form.currency}
                                onChange={(val) => setForm({ ...form, currency: val || 'EUR' })}
                                options={CURRENCY_OPTIONS}
                                placeholder={tr('Selecciona moneda...', 'Select currency...')}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Unidad de venta', 'Sales unit')}
                              </label>
                              <ConsistentSelect
                                value={form.salesUnit || ''}
                                onChange={(val) => setForm({ ...form, salesUnit: val })}
                                options={localizedSalesUnits}
                                placeholder={tr('Selecciona unidad...', 'Select unit...')}
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 mb-1">
                                {tr('Estado comercial', 'Commercial status')}
                              </label>
                              <ConsistentSelect
                                value={form.commercialStatus || ''}
                                onChange={(val) => setForm({ ...form, commercialStatus: val })}
                                options={localizedCommercialStatuses}
                                placeholder={tr('Selecciona estado...', 'Select status...')}
                              />
                            </div>
                          </div>

                          {/* Volume Prices */}
                          <div className="space-y-1.5 pt-2 border-t border-slate-100">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-slate-700">
                                {tr('Precios por volumen (escalados)', 'Volume pricing (tiers)')}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    volumePrices: [
                                      ...(prev.volumePrices || []),
                                      { minQty: 10, price: Number(form.salePrice) || 0 },
                                    ],
                                  }))
                                }
                                className="text-xs font-medium text-blue-700 hover:underline"
                              >
                                {tr('+ Añadir tramo', '+ Add tier')}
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
                                  <span className="text-xs text-slate-500">
                                    {tr('unidades →', 'units →')}
                                  </span>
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
                            label={tr('Imagen principal del producto', 'Main product image')}
                            aspectClass="w-16 h-16"
                            value={form.mainImageUrl || ''}
                            onChange={(nextUrl) => setForm({ ...form, mainImageUrl: nextUrl })}
                            uploadOptions={{ maxDimension: 960, maxDataUrlLength: 160000 }}
                            presets={[
                              ...PRESET_IMAGES.slice(0, 4).map((p) => ({
                                label: lang === 'en' ? p.labelEn : p.labelEs,
                                url: p.url,
                              })),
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
                                {tr('Galería de fotografías', 'Photo gallery')} ({(form.galleryUrls || []).length}/10)
                              </span>
                              <div className="flex items-center gap-2">
                                <label className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap">
                                  <Upload className="w-3 h-3" />
                                  {tr('Subir fotos', 'Upload photos')}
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
                                          setFormError(
                                            err instanceof Error
                                              ? err.message
                                              : tr(
                                                  'Error al procesar imagen de galería.',
                                                  'Error processing gallery image.'
                                                )
                                          );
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
                                {tr(
                                  'Sube fotografías adicionales desde tu dispositivo.',
                                  'Upload additional photos from your device.'
                                )}
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                                {(form.galleryUrls || []).map((url, idx) => (
                                  <div
                                    key={idx}
                                    className="p-2 border border-slate-200 rounded-lg bg-slate-50/60 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-medium text-slate-500">
                                        {tr('Foto', 'Photo')} #{idx + 1}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setForm({
                                            ...form,
                                            galleryUrls: (form.galleryUrls || []).filter((_, i) => i !== idx),
                                          })
                                        }
                                        className="text-slate-400 hover:text-rose-600"
                                        title={tr('Eliminar foto de galería', 'Delete gallery photo')}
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
                                {tr('Fichas técnicas, manuales y PDFs', 'Datasheets, manuals & PDFs')}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    attachments: [
                                      ...(prev.attachments || []),
                                      {
                                        id: `att_${Date.now()}`,
                                        name: tr('Ficha técnica', 'Datasheet'),
                                        type: 'datasheet',
                                        url: '',
                                      },
                                    ],
                                  }))
                                }
                                className="text-xs font-medium text-blue-700 hover:underline"
                              >
                                {tr('+ Añadir documento', '+ Add document')}
                              </button>
                            </div>
                            {(form.attachments || []).length === 0 ? (
                              <p className="text-xs text-slate-400">
                                {tr(
                                  'Adjunta manuales, certificados o catálogos del fabricante en PDF.',
                                  'Attach manufacturer manuals, certificates or catalogs in PDF.'
                                )}
                              </p>
                            ) : (
                              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                                {(form.attachments || []).map((att: ProductAttachment, idx: number) => (
                                  <div key={att.id} className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                                    <input
                                      type="text"
                                      placeholder={tr('Nombre', 'Name')}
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
                                      <option value="datasheet">{tr('Ficha técnica', 'Datasheet')}</option>
                                      <option value="manual">{tr('Manual', 'Manual')}</option>
                                      <option value="pdf">{tr('Documento PDF', 'PDF document')}</option>
                                      <option value="certificate">{tr('Certificado', 'Certificate')}</option>
                                      <option value="catalog">{tr('Catálogo', 'Catalog')}</option>
                                    </select>
                                    <input
                                      type="text"
                                      placeholder={tr('URL o archivo', 'URL or file')}
                                      value={att.url.startsWith('data:') ? tr('Archivo cargado', 'File uploaded') : att.url}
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
                                      {tr('Subir', 'Upload')}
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
                                            setFormError(
                                              err instanceof Error
                                                ? err.message
                                                : tr('No se pudo adjuntar el archivo.', 'Could not attach file.')
                                            );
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
                                {tr(
                                  'Generador automático de combinaciones de atributos',
                                  'Automatic attribute combination generator'
                                )}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={handleGenerateVariantCombinations}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                            >
                              {tr('Generar combinaciones', 'Generate combinations')}
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <ConsistentSelect
                              value={attrName1}
                              onChange={(val) => setAttrName1(val)}
                              options={localizedVariantAttributes}
                              placeholder={tr('Atributo 1...', 'Attribute 1...')}
                              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                            <input
                              type="text"
                              value={attrVals1}
                              onChange={(e) => setAttrVals1(e.target.value)}
                              placeholder={tr('Valores separados por coma', 'Comma-separated values')}
                              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                            <ConsistentSelect
                              value={attrName2}
                              onChange={(val) => setAttrName2(val)}
                              options={localizedVariantAttributes}
                              placeholder={tr('Atributo 2 (opcional)...', 'Attribute 2 (optional)...')}
                              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                            <input
                              type="text"
                              value={attrVals2}
                              onChange={(e) => setAttrVals2(e.target.value)}
                              placeholder={tr('Valores separados por coma', 'Comma-separated values')}
                              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                            />
                          </div>
                        </div>

                        {(form.variants || []).length === 0 ? (
                          <p className="text-xs text-slate-500 text-center py-6">
                            {tr(
                              'No hay variantes configuradas. Usa el generador superior para crear combinaciones.',
                              'No variants configured. Use the generator above to create combinations.'
                            )}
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
                                      .map(([k, val]) => `${translateCatalogOption(k, lang)}: ${val}`)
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
                                  placeholder={tr('SKU variante', 'Variant SKU')}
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
                                    {tr('Activa', 'Active')}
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
                          ? tr('Código de barras comercial (EAN-13)', 'Commercial barcode (EAN-13)')
                          : tr('Código de barras interno (SKU · Code 128)', 'Internal barcode (SKU · Code 128)');
                      const carouselValue = activeCarouselSlide === 0 ? form.ean13 || '' : form.sku || '';

                      const codeCarouselPanel = (
                        <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">{carouselTitle}</p>
                              <p className="text-[11px] text-slate-500">
                                {tr(
                                  `Vista ${activeCarouselSlide + 1} de 2 · Alterna entre EAN-13 y SKU`,
                                  `View ${activeCarouselSlide + 1} of 2 · Switch between EAN-13 & SKU`
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setCodeCarouselIndex((prev) => (prev === 0 ? 1 : 0))}
                                aria-label={tr('Código anterior', 'Previous code')}
                                className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-md text-slate-700"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setCodeCarouselIndex((prev) => (prev === 0 ? 1 : 0))}
                                aria-label={tr('Código siguiente', 'Next code')}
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
                              label={form.name || tr('Producto sin título', 'Untitled product')}
                              sku={form.sku}
                              priceLabel={formatCurrency(form.salePrice, form.currency)}
                              isTestBarcode={activeCarouselSlide === 0 ? form.isTestBarcode : false}
                            />
                          ) : (
                            <div className="border border-dashed border-slate-300 bg-white rounded-lg p-5 text-center space-y-2">
                              <p className="text-xs text-slate-500">
                                {activeCarouselSlide === 0
                                  ? tr(
                                      'Aún no has generado o introducido el código EAN-13.',
                                      'You have not generated or entered an EAN-13 code yet.'
                                    )
                                  : tr(
                                      'Aún no has generado el SKU interno desde tu clasificación.',
                                      'You have not generated the internal SKU from your classification yet.'
                                    )}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  activeCarouselSlide === 0 ? handleGenerateLegalEan13() : handleGenerateSku()
                                }
                                className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                              >
                                {activeCarouselSlide === 0
                                  ? tr('Generar EAN-13 ahora', 'Generate EAN-13 now')
                                  : tr('Generar SKU ahora', 'Generate SKU now')}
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
                                  {tr('Proveedor al que se compra *', 'Purchasing supplier *')}
                                </label>
                                <SearchableCreatableSelect
                                  compact
                                  value={inlineSupForm.supplierId}
                                  onChange={(val) => setInlineSupForm({ ...inlineSupForm, supplierId: val })}
                                  options={dataset.suppliers.map((s) => ({
                                    value: s.id,
                                    label: s.tradeName,
                                    sublabel: `${s.supplierCode || tr('Sin cód.', 'No code')} · ${translateCatalogOption(s.paymentTerms || '30 días', lang)}`,
                                  }))}
                                  placeholder={tr('Buscar proveedor o crear nuevo...', 'Search or create supplier...')}
                                  searchPlaceholder={tr('Escribe nombre del proveedor...', 'Type supplier name...')}
                                  createLabel={tr('Crear proveedor', 'Create supplier')}
                                  onCreateNew={handleQuickCreateSupplier}
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                  {tr('Ref. en proveedor', 'Supplier ref.')}
                                </label>
                                <input
                                  type="text"
                                  placeholder={tr('Ej. PROV-882', 'e.g. SUP-882')}
                                  value={inlineSupForm.supplierRef}
                                  onChange={(e) => setInlineSupForm({ ...inlineSupForm, supplierRef: e.target.value })}
                                  className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                                />
                              </div>
                              <div className="grid grid-cols-3 gap-1.5">
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                    {tr('Coste (€)', 'Cost (€)')}
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={inlineSupForm.purchasePrice}
                                    onChange={(e) =>
                                      setInlineSupForm({ ...inlineSupForm, purchasePrice: Number(e.target.value) })
                                    }
                                    className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                    {tr('Dto. %', 'Disc. %')}
                                  </label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    value={inlineSupForm.discountPct}
                                    onChange={(e) =>
                                      setInlineSupForm({ ...inlineSupForm, discountPct: Number(e.target.value) })
                                    }
                                    className="w-full px-2 py-1 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                                    {tr('Días', 'Days')}
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    value={inlineSupForm.deliveryDays}
                                    onChange={(e) =>
                                      setInlineSupForm({ ...inlineSupForm, deliveryDays: Number(e.target.value) })
                                    }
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
                                {tr('Proveedor principal', 'Primary supplier')}
                              </label>
                              <button
                                type="button"
                                disabled={!inlineSupForm.supplierId || savingSupLink}
                                onClick={() => void handleAddInlineSupplierLink()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                {savingSupLink
                                  ? tr('Vinculando...', 'Linking...')
                                  : tr('Vincular al producto', 'Link to product')}
                              </button>
                            </div>
                          </div>

                          {editingProduct ? (
                            linkedSuppliersForEditing.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                {tr(
                                  'Aún no hay proveedores vinculados. Usa el buscador superior para añadir uno.',
                                  'No suppliers linked yet. Use the search box above to add one.'
                                )}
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
                                          {link.supplier?.tradeName || tr('Proveedor', 'Supplier')}{' '}
                                          {link.isPrimary ? `· ${tr('Principal', 'Primary')}` : ''}
                                        </p>
                                        <p className="text-slate-500 font-mono text-[11px]">
                                          {tr('Ref', 'Ref')}: {link.supplierRef || '—'} · {tr('Dto', 'Disc')}:{' '}
                                          {link.discountPct || 0}% · {link.deliveryDays ?? '—'} {tr('días', 'days')}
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
                                            {tr('Usar coste', 'Use cost')}
                                          </button>
                                        </div>
                                        <button
                                          type="button"
                                          title={tr('Desvincular proveedor', 'Unlink supplier')}
                                          onClick={async () => {
                                            setFormError('');
                                            try {
                                              await deleteRecord(
                                                'productSuppliers',
                                                link.id,
                                                tr('Relación producto-proveedor', 'Product-supplier link')
                                              );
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
                              {tr(
                                'Los proveedores que vincules aquí se guardarán al crear la ficha.',
                                'Suppliers linked here will be saved when creating the product.'
                              )}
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
                                        {sup?.tradeName || tr('Proveedor', 'Supplier')}{' '}
                                        {link.isPrimary ? `· ${tr('Principal', 'Primary')}` : ''}
                                      </p>
                                      <p className="text-slate-500 font-mono text-[11px]">
                                        {tr('Ref', 'Ref')}: {link.supplierRef || '—'} · {tr('Dto', 'Disc')}:{' '}
                                        {link.discountPct}% · {link.deliveryDays} {tr('días', 'days')}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                        {formatCurrency(netCost, form.currency)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDraftSupplierLinks((prev) =>
                                            prev.filter((x) => x.tempId !== link.tempId)
                                          )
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
                                <span className="font-semibold text-slate-900">
                                  {tr('Identificación interna (SKU y Ref.):', 'Internal ID (SKU & Ref.):')}
                                </span>{' '}
                                <span className="text-slate-500">
                                  {[
                                    form.categoryId ? catMap.get(form.categoryId)?.name : '',
                                    form.familyId ? catMap.get(form.familyId)?.name : '',
                                    form.lineId ? catMap.get(form.lineId)?.name : '',
                                    form.brandId ? brandMap.get(form.brandId) : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || tr('Sin clasificación seleccionada', 'No classification selected')}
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
                                  {isPurchased
                                    ? tr('Modo: Comprado', 'Mode: Purchased')
                                    : tr('Modo: Propio', 'Mode: Own')}{' '}
                                  · {tr('Cambiar', 'Change')}
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={form.sku || ''}
                                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                                  placeholder={tr(
                                    'SKU estructurado (Ej. CLB-MOB-0001)',
                                    'Structured SKU (e.g. CLB-MOB-0001)'
                                  )}
                                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={handleGenerateSku}
                                  className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                                >
                                  {tr('Generar SKU', 'Generate SKU')}
                                </button>
                              </div>

                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={form.internalRef || ''}
                                  onChange={(e) => setForm({ ...form, internalRef: e.target.value })}
                                  placeholder={tr(
                                    'Referencia interna (Ej. REF-26-0001)',
                                    'Internal reference (e.g. REF-26-0001)'
                                  )}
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
                                  {tr('Auto Ref.', 'Auto Ref.')}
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
                                        placeholder={tr(
                                          'EAN-13 del proveedor (13 dígitos)',
                                          'Supplier EAN-13 (13 digits)'
                                        )}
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
                                        {tr('Escanear', 'Scan')}
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleGenerateLegalEan13()}
                                      className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
                                    >
                                      {tr(
                                        `Sin EAN → Generar GTIN-13 (${eanCountryPrefix}…)`,
                                        `No EAN → Generate GTIN-13 (${eanCountryPrefix}…)`
                                      )}
                                    </button>
                                  </div>
                                  {eanCheck && (
                                    <p className={`text-[11px] ${eanCheck.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                                      {eanCheck.valid
                                        ? `${tr('EAN-13 (GTIN-13) válido', 'Valid EAN-13 (GTIN-13)')}${eanCheck.gs1Country ? ` · GS1 ${eanCheck.gs1Country}` : ''} · ${tr('Dígito de control correcto.', 'Check digit valid.')}`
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
                                      {tr('EAN-13 (GTIN-13) estándar GS1', 'GS1 standard EAN-13 (GTIN-13)')}
                                      <FieldHint
                                        title={tr(
                                          'Estructura oficial EAN-13 (13 dígitos)',
                                          'Official EAN-13 structure (13 digits)'
                                        )}
                                        explanation={tr(
                                          '1) Prefijo GS1 de país (en España 840, empieza por 84). 2) Código de empresa (4 dígitos de marca o fabricante). 3) Código de producto (5 dígitos: categoría + orden de referencia). 4) Dígito de control (Módulo 10).',
                                          '1) GS1 country prefix (Spain 840, starts with 84). 2) Company code (4 digits for brand/manufacturer). 3) Product code (5 digits: category + reference sequence). 4) Check digit (Modulo 10).'
                                        )}
                                        example={formulaPreview.code}
                                      />
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-500">
                                      {tr('13 dígitos', '13 digits')}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                    <div className="sm:col-span-7">
                                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                        {tr('Prefijo GS1 (país)', 'GS1 prefix (country)')}
                                      </label>
                                      <select
                                        value={eanCountryPrefix}
                                        onChange={(e) => {
                                          setEanPrefixManual(true);
                                          setEanCountryPrefix(e.target.value);
                                        }}
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-md bg-slate-50 font-mono"
                                      >
                                        {GS1_COUNTRY_PREFIXES.map((c) => {
                                          const cName = lang === 'en' ? c.countryEn || c.country : c.country;
                                          const rLabel = lang === 'en' ? c.rangeLabelEn || c.rangeLabel : c.rangeLabel;
                                          return (
                                            <option key={c.prefix} value={c.prefix}>
                                              {c.prefix} · {cName} ({rLabel.split(' ')[0]})
                                            </option>
                                          );
                                        })}
                                      </select>
                                    </div>
                                    <div className="sm:col-span-5">
                                      <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                                        {tr('Cód. empresa (4 díg.)', 'Company code (4 dig.)')}
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={4}
                                        inputMode="numeric"
                                        value={eanCompanyCode}
                                        onChange={(e) =>
                                          setEanCompanyCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                                        }
                                        placeholder={`Auto: ${deriveGs1CompanyCode(companySeed)}`}
                                        className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded-md bg-slate-50 font-mono"
                                      />
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap gap-1.5">
                                    <input
                                      type="text"
                                      placeholder={`${tr('Ej.', 'e.g.')} ${formulaPreview.code}`}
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
                                      {tr('Generar EAN-13', 'Generate EAN-13')}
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
                                      {tr('Escanear', 'Scan')}
                                    </button>
                                  </div>

                                  {/* 4-Part Official GS1 Formula Breakdown Strip */}
                                  <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <span>
                                      <strong className="text-slate-900">{formulaPreview.parts.gs1Prefix}</strong>{' '}
                                      {tr('País GS1', 'GS1 Country')}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span>
                                      <strong className="text-slate-900">{formulaPreview.parts.companyCode}</strong>{' '}
                                      {tr('Empresa', 'Company')}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span>
                                      <strong className="text-slate-900">{formulaPreview.parts.productCode}</strong>{' '}
                                      {tr('Producto', 'Product')}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span>
                                      <strong className="text-blue-700">{formulaPreview.parts.checkDigit}</strong>{' '}
                                      {tr('Control', 'Check')}
                                    </span>
                                  </div>

                                  {eanCheck && (
                                    <p className={`text-[11px] ${eanCheck.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                                      {eanCheck.valid
                                        ? `${tr('EAN-13 (GTIN-13) válido', 'Valid EAN-13 (GTIN-13)')}${eanCheck.gs1Country ? ` · GS1 ${eanCheck.gs1Country}` : ''} · ${tr('Dígito de control Módulo 10 correcto.', 'Modulo 10 check digit valid.')}`
                                        : eanCheck.reason}
                                    </p>
                                  )}
                                </div>

                                <details className="border border-slate-200 rounded-xl bg-white p-3">
                                  <summary className="text-xs font-medium text-slate-700 cursor-pointer select-none">
                                    {tr(
                                      '¿Subcontratas algún componente? Vincular proveedor opcional',
                                      'Outsource any component? Link optional supplier'
                                    )}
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
                        {tr('Siguiente', 'Next')}: {nextStep.label} →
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
                        {tr(
                          `Faltan ${remainingStepsCount} ${remainingStepsCount === 1 ? 'paso' : 'pasos'} · Ir a ${nextUnvisitedStep.num}. ${nextUnvisitedStep.label} →`,
                          `${remainingStepsCount} ${remainingStepsCount === 1 ? 'step' : 'steps'} left · Go to ${nextUnvisitedStep.num}. ${nextUnvisitedStep.label} →`
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditorOpen(false)}
                      className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      {tr('Cancelar', 'Cancel')}
                    </button>
                    <button
                      type="submit"
                      disabled={saving || !allStepsVisited}
                      title={
                        !allStepsVisited
                          ? tr(
                              'Recorre todos los pasos del menú lateral para habilitar Guardar',
                              'Visit all sidebar steps to enable Save'
                            )
                          : undefined
                      }
                      className="px-4 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {saving ? tr('Guardando...', 'Saving...') : tr('Guardar ficha', 'Save sheet')}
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
        title={tr('Configurar estructura de SKU', 'Configure SKU structure')}
        size="md"
      >
        <form onSubmit={handleSaveSkuConfig} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {tr('Prefijo empresa', 'Company prefix')}
            </label>
            <input
              type="text"
              value={skuPrefix}
              onChange={(e) => setSkuPrefix(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {tr(
                'Plantilla SKU (tokens: {PREFIX}, {CAT}, {SUBCAT}, {FAM}, {LINE}, {BRAND}, {SEQ}, {RAND})',
                'SKU template (tokens: {PREFIX}, {CAT}, {SUBCAT}, {FAM}, {LINE}, {BRAND}, {SEQ}, {RAND})'
              )}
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
              {tr('Cancelar', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg">
              {tr('Guardar configuración', 'Save configuration')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Bulk Edit Modal */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title={`${tr('Edición simultánea', 'Bulk edit')} (${selectedIds.size} ${tr('productos', 'products')})`}
        size="md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {tr('Cambiar estado', 'Change status')}
            </label>
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as '' | ProductStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">{tr('Mantener actual', 'Keep current')}</option>
              <option value="active">{tr('Activo', 'Active')}</option>
              <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
              <option value="discontinued">{tr('Descatalogado', 'Discontinued')}</option>
              <option value="archived">{tr('Archivado', 'Archived')}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {tr('Reasignar categoría', 'Reassign category')}
            </label>
            <select
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            >
              <option value="">{tr('Mantener actual', 'Keep current')}</option>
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
              {tr('Ajustar precio de venta (% ej. +5 o -10)', 'Adjust sale price (% e.g. +5 or -10)')}
            </label>
            <input
              type="number"
              step="0.5"
              value={bulkPriceDeltaPct}
              onChange={(e) => setBulkPriceDeltaPct(e.target.value)}
              placeholder={tr('Ej. 5 para subir un 5%', 'e.g. 5 to increase by 5%')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBulkOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
            >
              {tr('Cancelar', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={handleBulkSubmit}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              {tr('Aplicar cambios', 'Apply changes')}
            </button>
          </div>
        </div>
      </Modal>

      {/* Printable Labels Modal */}
      <Modal
        open={labelsOpen}
        onClose={() => setLabelsOpen(false)}
        title={tr('Etiquetas imprimibles de productos', 'Printable product labels')}
        size="xl"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between no-print">
            <p className="text-xs text-slate-600">
              {tr(
                'Etiquetas listas para impresión comercial o descarga individual en PNG.',
                'Labels ready for commercial printing or individual PNG download.'
              )}
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg"
            >
              <Printer className="w-3.5 h-3.5" />
              {tr('Imprimir hoja de etiquetas', 'Print label sheet')}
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
