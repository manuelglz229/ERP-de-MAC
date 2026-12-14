import * as XLSX from 'xlsx';
import { getCurrentLanguage } from '../i18n/I18nContext';
import type { CatalogDataset, Product, TimestampLike } from '../types/catalog';

export function formatCurrency(amount: number | undefined, currency = 'EUR'): string {
  const val = Number.isFinite(amount) ? Number(amount) : 0;
  const locale = getCurrentLanguage() === 'en' ? 'en-GB' : 'es-ES';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency || 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val);
  } catch {
    return `${val.toFixed(2)} ${currency}`;
  }
}

export function formatDate(ts: TimestampLike): string {
  if (!ts) return '—';
  let d: Date | null = null;
  if (ts instanceof Date) d = ts;
  else if (typeof ts === 'string') d = new Date(ts);
  else if (typeof ts === 'object' && typeof ts.toDate === 'function') d = ts.toDate();
  else if (typeof ts === 'object' && typeof ts.seconds === 'number') d = new Date(ts.seconds * 1000);
  if (!d || Number.isNaN(d.getTime())) return '—';
  const locale = getCurrentLanguage() === 'en' ? 'en-US' : 'es-ES';
  return d.toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toMillis(ts: TimestampLike): number {
  if (!ts) return 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  if (typeof ts === 'object' && typeof ts.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts === 'object' && typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export function computeMarginAndMarkup(costPrice: number, salePrice: number): { marginPct: number; markupPct: number } {
  const cost = Number(costPrice) || 0;
  const sale = Number(salePrice) || 0;
  const marginPct = sale > 0 ? Number((((sale - cost) / sale) * 100).toFixed(2)) : 0;
  const markupPct = cost > 0 ? Number((((sale - cost) / cost) * 100).toFixed(2)) : 0;
  return { marginPct, markupPct };
}

export function computePriceWithVat(price: number, vatRate = 21, discountPct = 0): number {
  const discounted = price * (1 - (discountPct || 0) / 100);
  return Number((discounted * (1 + (vatRate || 0) / 100)).toFixed(2));
}

export function validateSpanishOrEuTaxId(taxId?: string): boolean {
  if (!taxId) return false;
  const clean = taxId.trim().toUpperCase().replace(/[\s-]/g, '');
  // Spanish NIF/CIF/NIE or EU VAT pattern
  return /^([A-Z]{2}[A-Z0-9]{7,12}|[0-9]{8}[A-Z]|[ABCDEFGHJKLMNPQRSUVW][0-9]{7}[0-9A-J]|[XYZ][0-9]{7}[A-Z])$/.test(clean);
}

export function isProductIncomplete(p: Product): string[] {
  const isEn = getCurrentLanguage() === 'en';
  const missing: string[] = [];
  if (!p.sku?.trim()) missing.push(isEn ? 'Missing SKU' : 'Sin SKU');
  if (!p.internalRef?.trim()) missing.push(isEn ? 'Missing internal ref' : 'Sin referencia interna');
  if (!p.categoryId) missing.push(isEn ? 'Missing category' : 'Sin categoría');
  if (!p.brandId) missing.push(isEn ? 'Missing brand' : 'Sin marca');
  if (!p.shortDescription?.trim()) missing.push(isEn ? 'Missing short description' : 'Sin descripción corta');
  if (!p.mainImageUrl?.trim()) missing.push(isEn ? 'Missing main image' : 'Sin imagen principal');
  if (!p.salePrice || p.salePrice <= 0) missing.push(isEn ? 'Invalid sale price' : 'Precio de venta no válido');
  return missing;
}

export interface DataQualitySummary {
  integrityPct: number;
  uncategorizedProducts: Product[];
  productsWithoutSupplier: Product[];
  productsWithoutSkuOrRef: Product[];
  incompleteProducts: { product: Product; missing: string[] }[];
  discontinuedProducts: Product[];
  duplicateSkus: string[];
  duplicateRefs: string[];
  duplicateProductNames: string[];
  duplicateSuppliers: string[];
  duplicateClients: string[];
  clientsWithoutSeller: string[];
  suppliersWithoutContact: string[];
  invalidTaxIds: { entityType: string; name: string; taxId: string }[];
  totalIssues: number;
}

export function analyzeDataQuality(data: CatalogDataset): DataQualitySummary {
  const isEn = getCurrentLanguage() === 'en';
  const linkedProductIds = new Set(data.productSuppliers.map((ps) => ps.productId));
  const uncategorizedProducts = data.products.filter((p) => !p.categoryId);
  const productsWithoutSupplier = data.products.filter((p) => !linkedProductIds.has(p.id));
  const productsWithoutSkuOrRef = data.products.filter((p) => !p.sku?.trim() || !p.internalRef?.trim());
  const incompleteProducts = data.products
    .map((product) => ({ product, missing: isProductIncomplete(product) }))
    .filter((item) => item.missing.length > 0);
  const discontinuedProducts = data.products.filter((p) => p.status === 'discontinued');

  const findDuplicates = (values: (string | undefined)[]) => {
    const seen = new Map<string, number>();
    values.forEach((v) => {
      const k = (v || '').trim().toLowerCase();
      if (k) seen.set(k, (seen.get(k) || 0) + 1);
    });
    return Array.from(seen.entries())
      .filter(([, count]) => count > 1)
      .map(([k]) => k);
  };

  const duplicateSkus = findDuplicates(data.products.map((p) => p.sku));
  const duplicateRefs = findDuplicates(data.products.map((p) => p.internalRef));
  const duplicateProductNames = findDuplicates(data.products.map((p) => p.name));
  const duplicateSuppliers = findDuplicates(data.suppliers.map((s) => s.tradeName));
  const duplicateClients = findDuplicates(data.clients.map((c) => c.tradeName));

  const clientsWithoutSeller = data.clients.filter((c) => !c.sellerId).map((c) => c.tradeName);
  const suppliersWithoutContact = data.suppliers
    .filter((s) => !s.email?.trim() && !s.phone?.trim())
    .map((s) => s.tradeName);

  const invalidTaxIds: { entityType: string; name: string; taxId: string }[] = [];
  data.suppliers.forEach((s) => {
    if (s.taxId && !validateSpanishOrEuTaxId(s.taxId)) {
      invalidTaxIds.push({ entityType: isEn ? 'Supplier' : 'Proveedor', name: s.tradeName, taxId: s.taxId });
    }
  });
  data.clients.forEach((c) => {
    if (c.taxId && !validateSpanishOrEuTaxId(c.taxId)) {
      invalidTaxIds.push({ entityType: isEn ? 'Client' : 'Cliente', name: c.tradeName, taxId: c.taxId });
    }
  });

  const totalChecks =
    Math.max(1, data.products.length * 4 + data.clients.length + data.suppliers.length);
  const totalIssues =
    uncategorizedProducts.length +
    productsWithoutSupplier.length +
    productsWithoutSkuOrRef.length +
    incompleteProducts.length +
    duplicateSkus.length +
    duplicateRefs.length +
    clientsWithoutSeller.length +
    suppliersWithoutContact.length +
    invalidTaxIds.length;

  const integrityPct = Math.max(
    0,
    Math.min(100, Math.round(((totalChecks - Math.min(totalChecks, totalIssues)) / totalChecks) * 100))
  );

  return {
    integrityPct,
    uncategorizedProducts,
    productsWithoutSupplier,
    productsWithoutSkuOrRef,
    incompleteProducts,
    discontinuedProducts,
    duplicateSkus,
    duplicateRefs,
    duplicateProductNames,
    duplicateSuppliers,
    duplicateClients,
    clientsWithoutSeller,
    suppliersWithoutContact,
    invalidTaxIds,
    totalIssues,
  };
}

export function exportRowsToSpreadsheet(
  rows: Record<string, unknown>[],
  sheetName: string,
  fileName: string,
  format: 'xlsx' | 'csv'
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  } else {
    XLSX.writeFile(workbook, `${fileName}.xlsx`);
  }
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'catalogo';
}
