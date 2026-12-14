export type TimestampLike = {
  toDate?: () => Date;
  seconds?: number;
} | string | Date | null | undefined;

export type ModuleId =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'brands'
  | 'suppliers'
  | 'commercial'
  | 'tariffs'
  | 'documents'
  | 'search'
  | 'import_export'
  | 'quality_reports'
  | 'digital_catalogs';

export interface WorkspaceConfig {
  id: string;
  ownerId: string;
  companyName: string;
  skuPrefix?: string;
  skuPattern?: string;
  defaultCurrency: string;
  defaultVat: number;
  logoUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export type CategoryNodeType = 'category' | 'subcategory' | 'family' | 'subfamily' | 'line';

export interface CategoryNode {
  id: string;
  ownerId: string;
  name: string;
  nodeType: CategoryNodeType;
  parentId?: string;
  code?: string;
  description?: string;
  sortOrder?: number;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Brand {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  country?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Manufacturer {
  id: string;
  ownerId: string;
  name: string;
  country?: string;
  website?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  notes?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface ProductSpec {
  key: string;
  value: string;
}

export interface VolumePriceTier {
  minQty: number;
  price: number;
}

export interface ProductAttachment {
  id: string;
  name: string;
  type: 'datasheet' | 'manual' | 'pdf' | 'certificate' | 'catalog';
  url: string;
  sizeLabel?: string;
}

export interface ProductVariant {
  id: string;
  sku: string;
  ean13?: string;
  isTestBarcode?: boolean;
  attributes: Record<string, string>;
  price: number;
  imageUrl?: string;
  active: boolean;
}

export type ProductStatus = 'active' | 'inactive' | 'discontinued' | 'archived';
export type ProductSourcingType = 'own' | 'purchased';

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  shortDescription?: string;
  longDescription?: string;
  internalRef?: string;
  sku?: string;
  ean13?: string;
  isTestBarcode?: boolean;
  sourcingType?: ProductSourcingType;
  brandId?: string;
  manufacturerId?: string;
  model?: string;
  productType?: string;
  status: ProductStatus;
  categoryId?: string;
  subcategoryId?: string;
  familyId?: string;
  subfamilyId?: string;
  lineId?: string;
  material?: string;
  composition?: string;
  color?: string;
  size?: string;
  weight?: string;
  dimensions?: string;
  unitOfMeasure?: string;
  technicalFeatures?: string;
  specifications?: ProductSpec[];
  originCountry?: string;
  manufacturingCountry?: string;
  warranty?: string;
  notes?: string;
  costPrice?: number;
  salePrice: number;
  vatRate?: number;
  marginPct?: number;
  markupPct?: number;
  discountPct?: number;
  currency: string;
  salesUnit?: string;
  volumePrices?: VolumePriceTier[];
  commercialStatus?: string;
  mainImageUrl?: string;
  galleryUrls?: string[];
  attachments?: ProductAttachment[];
  variants?: ProductVariant[];
  updatedByEmail?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Supplier {
  id: string;
  ownerId: string;
  tradeName: string;
  legalName?: string;
  taxId?: string;
  supplierCode?: string;
  country?: string;
  province?: string;
  city?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  contactName?: string;
  contactRole?: string;
  supplierType: 'manufacturer' | 'wholesaler' | 'importer' | 'distributor';
  purchaseCurrency?: string;
  paymentTerms?: string;
  deliveryDays?: number;
  minOrderAmount?: number;
  discountPct?: number;
  shippingCost?: number;
  incoterms?: string;
  notes?: string;
  status: 'active' | 'inactive' | 'archived';
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface PriceHistoryEntry {
  date: string;
  price: number;
  note?: string;
}

export interface ProductSupplier {
  id: string;
  ownerId: string;
  productId: string;
  supplierId: string;
  isPrimary: boolean;
  supplierRef?: string;
  purchasePrice: number;
  discountPct?: number;
  minOrderQty?: number;
  deliveryDays?: number;
  priceUpdatedAt?: string;
  priceHistory?: PriceHistoryEntry[];
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Seller {
  id: string;
  ownerId: string;
  sellerCode: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  commercialZone?: string;
  provinces?: string[];
  territories?: string[];
  status: 'active' | 'inactive';
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface ClientGroup {
  id: string;
  ownerId: string;
  name: string;
  groupType: 'sector' | 'size' | 'location' | 'volume' | 'stores' | 'distributors';
  description?: string;
  tariffId?: string;
  discountPct?: number;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Client {
  id: string;
  ownerId: string;
  clientCode?: string;
  legalName?: string;
  tradeName: string;
  taxId?: string;
  fiscalAddress?: string;
  commercialAddress?: string;
  country?: string;
  province?: string;
  city?: string;
  phone?: string;
  email?: string;
  website?: string;
  contactName?: string;
  clientType?: string;
  businessActivity?: string;
  paymentTerms?: string;
  commercialConditions?: string;
  tariffId?: string;
  groupId?: string;
  discountPct?: number;
  sellerId?: string;
  notes?: string;
  status: 'active' | 'inactive' | 'archived';
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Store {
  id: string;
  ownerId: string;
  tradeName: string;
  address?: string;
  city?: string;
  province?: string;
  country?: string;
  phone?: string;
  email?: string;
  openingHours?: string;
  storeType?: string;
  parentCompany?: string;
  commercialGroup?: string;
  chainName?: string;
  sellerId?: string;
  groupId?: string;
  status: 'active' | 'inactive' | 'archived';
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface Distributor {
  id: string;
  ownerId: string;
  tradeName: string;
  legalName?: string;
  taxId?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  distributionZones?: string[];
  countries?: string[];
  geographicCoverage?: string;
  brandIds?: string[];
  productIds?: string[];
  discountPct?: number;
  commercialConditions?: string;
  tariffId?: string;
  sellerId?: string;
  status: 'active' | 'inactive' | 'archived';
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface TariffOverride {
  productId: string;
  variantId?: string;
  customPrice: number;
  minQty?: number;
}

export interface Tariff {
  id: string;
  ownerId: string;
  name: string;
  tariffType: 'general' | 'distributors' | 'stores' | 'client_group' | 'client_specific';
  currency: string;
  discountPct?: number;
  minPriceFloor?: number;
  validFrom?: string;
  validTo?: string;
  targetClientId?: string;
  targetGroupId?: string;
  priceOverrides?: TariffOverride[];
  history?: { date: string; summary: string }[];
  active: boolean;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface CatalogDocument {
  id: string;
  ownerId: string;
  title: string;
  docType: 'photo' | 'datasheet' | 'catalog_pdf' | 'certificate' | 'manual' | 'supplier_doc';
  entityType: 'product' | 'supplier' | 'brand' | 'general';
  entityId?: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  dataUrl?: string;
  notes?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface SavedFilter {
  id: string;
  ownerId: string;
  name: string;
  module: string;
  criteria: Record<string, string>;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  entityType: string;
  entityId?: string;
  entityName: string;
  action: 'create' | 'update' | 'delete' | 'archive' | 'bulk_update' | 'import' | 'publish';
  summary: string;
  userEmail: string;
  createdAt?: TimestampLike;
}

export type CatalogTemplate =
  | 'editorial'
  | 'minimalist'
  | 'premium'
  | 'modern'
  | 'commercial'
  | 'magazine'
  | 'ecommerce';

export interface CatalogBranding {
  logoUrl?: string;
  primaryColor: string;
  accentColor: string;
  bgColor: string;
  fontFamily: 'sans' | 'serif' | 'mono';
  columns: 2 | 3 | 4;
  cardStyle: 'clean' | 'bordered' | 'editorial';
  showHeader: boolean;
  showFooter: boolean;
  bannerText?: string;
}

export interface CatalogVisibleFields {
  photo: boolean;
  name: boolean;
  description: boolean;
  brand: boolean;
  internalRef: boolean;
  sku: boolean;
  ean13: boolean;
  price: boolean;
  includeVat: boolean;
  discount: boolean;
  specs: boolean;
  variants: boolean;
  salesUnit: boolean;
  availability: boolean;
}

export interface CatalogSection {
  id: string;
  title: string;
  subtitle?: string;
  productIds: string[];
}

export interface DigitalCatalog {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description?: string;
  catalogType: 'season' | 'campaign' | 'collection' | 'general';
  template: CatalogTemplate;
  published: boolean;
  coverTitle?: string;
  coverSubtitle?: string;
  coverImageUrl?: string;
  companyPresentation?: string;
  contactInfo?: string;
  commercialTerms?: string;
  branding: CatalogBranding;
  visibleFields: CatalogVisibleFields;
  sections: CatalogSection[];
  tariffId?: string;
  clientId?: string;
  accessCode?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface PublicCatalogProductSnapshot {
  id: string;
  name: string;
  shortDescription?: string;
  longDescription?: string;
  brandName?: string;
  categoryName?: string;
  internalRef?: string;
  sku?: string;
  ean13?: string;
  isTestBarcode?: boolean;
  salePrice: number;
  vatRate?: number;
  discountPct?: number;
  currency: string;
  salesUnit?: string;
  status: ProductStatus;
  mainImageUrl?: string;
  galleryUrls?: string[];
  specifications?: ProductSpec[];
  technicalFeatures?: string;
  variants?: ProductVariant[];
  material?: string;
  dimensions?: string;
  color?: string;
}

export interface PublicCatalog {
  id?: string;
  ownerId: string;
  catalogId: string;
  slug: string;
  name: string;
  description?: string;
  catalogType: 'season' | 'campaign' | 'collection' | 'general';
  template: CatalogTemplate;
  published: boolean;
  coverTitle?: string;
  coverSubtitle?: string;
  coverImageUrl?: string;
  companyPresentation?: string;
  contactInfo?: string;
  commercialTerms?: string;
  branding: CatalogBranding;
  visibleFields: CatalogVisibleFields;
  sections: CatalogSection[];
  items: PublicCatalogProductSnapshot[];
  clientName?: string;
  clientCode?: string;
  tariffName?: string;
  accessCode?: string;
  createdAt?: TimestampLike;
  updatedAt?: TimestampLike;
}

export interface CatalogDataset {
  workspace: WorkspaceConfig | null;
  products: Product[];
  categories: CategoryNode[];
  brands: Brand[];
  manufacturers: Manufacturer[];
  suppliers: Supplier[];
  productSuppliers: ProductSupplier[];
  sellers: Seller[];
  clientGroups: ClientGroup[];
  clients: Client[];
  stores: Store[];
  distributors: Distributor[];
  tariffs: Tariff[];
  documents: CatalogDocument[];
  savedFilters: SavedFilter[];
  auditLogs: AuditLog[];
  digitalCatalogs: DigitalCatalog[];
}
