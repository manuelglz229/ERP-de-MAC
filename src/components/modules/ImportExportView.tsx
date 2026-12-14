import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { createRecord } from '../../services/catalogService';
import type { CatalogDataset } from '../../types/catalog';
import { useI18n } from '../../i18n/I18nContext';
import { exportRowsToSpreadsheet } from '../../utils/formatters';
import { sanitizeImportedRow } from '../../utils/urlSecurity';
import { ActionDropdown } from '../ui/ActionDropdown';
import { ModuleGuideBanner } from '../ui/DidacticComponents';

interface ImportExportViewProps {
  dataset: CatalogDataset;
  userEmail: string;
  onRefresh: () => Promise<void>;
}

type ImportTarget = 'products' | 'categories' | 'suppliers' | 'clients' | 'sellers' | 'brands';

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  dataset,
  userEmail,
  onRefresh,
}) => {
  const { tr } = useI18n();
  const [target, setTarget] = useState<ImportTarget>('products');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; errors: string[] } | null>(null);

  const TARGET_FIELDS: Record<ImportTarget, { key: string; label: string; required?: boolean }[]> = useMemo(
    () => ({
      products: [
        { key: 'name', label: tr('Nombre comercial', 'Commercial name'), required: true },
        { key: 'sku', label: 'SKU' },
        { key: 'internalRef', label: tr('Referencia interna', 'Internal reference') },
        { key: 'ean13', label: 'EAN-13' },
        { key: 'salePrice', label: tr('Precio venta', 'Sale price'), required: true },
        { key: 'costPrice', label: tr('Precio compra', 'Cost price') },
        { key: 'shortDescription', label: tr('Descripción corta', 'Short description') },
        { key: 'originCountry', label: tr('País origen', 'Origin country') },
      ],
      categories: [
        { key: 'name', label: tr('Nombre categoría', 'Category name'), required: true },
        { key: 'nodeType', label: tr('Nivel (category/family/line)', 'Level (category/family/line)') },
        { key: 'code', label: tr('Código', 'Code') },
      ],
      suppliers: [
        { key: 'tradeName', label: tr('Nombre comercial', 'Trade name'), required: true },
        { key: 'taxId', label: tr('CIF / NIF', 'Tax ID / VAT') },
        { key: 'email', label: 'Email' },
        { key: 'phone', label: tr('Teléfono', 'Phone') },
        { key: 'country', label: tr('País', 'Country') },
      ],
      clients: [
        { key: 'tradeName', label: tr('Nombre comercial', 'Trade name'), required: true },
        { key: 'clientCode', label: tr('Código cliente', 'Client code') },
        { key: 'taxId', label: tr('CIF / NIF', 'Tax ID / VAT') },
        { key: 'email', label: 'Email' },
        { key: 'city', label: tr('Localidad', 'City') },
        { key: 'province', label: tr('Provincia', 'Province / Region') },
      ],
      sellers: [
        { key: 'sellerCode', label: tr('Código vendedor', 'Rep code'), required: true },
        { key: 'firstName', label: tr('Nombre', 'First name'), required: true },
        { key: 'lastName', label: tr('Apellidos', 'Last name'), required: true },
        { key: 'email', label: 'Email' },
        { key: 'commercialZone', label: tr('Zona comercial', 'Sales territory') },
      ],
      brands: [
        { key: 'name', label: tr('Nombre marca', 'Brand name'), required: true },
        { key: 'country', label: tr('País origen', 'Origin country') },
        { key: 'website', label: tr('Web', 'Website') },
        { key: 'contactEmail', label: 'Email' },
      ],
    }),
    [tr]
  );

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setImportResult({ imported: 0, errors: [tr('El archivo supera el límite seguro de 5 MB.', 'File exceeds the 5 MB security limit.')] });
      return;
    }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setImportResult({ imported: 0, errors: [tr('Formato no permitido. Usa únicamente .xlsx, .xls o .csv.', 'Unsupported format. Use only .xlsx, .xls, or .csv.')] });
      return;
    }
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      const data = evt.target?.result;
      if (!data) return;
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheet = workbook.SheetNames[0];
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheet], {
        defval: '',
      });
      const rows = raw.slice(0, 2000).map((r) => sanitizeImportedRow(r));
      setRawRows(rows);
      const cols = rows.length > 0 ? Object.keys(rows[0]) : [];
      setColumns(cols);

      const autoMap: Record<string, string> = {};
      TARGET_FIELDS[target].forEach((field) => {
        const match = cols.find(
          (c) =>
            c.toLowerCase() === field.key.toLowerCase() ||
            c.toLowerCase().includes(field.label.toLowerCase().split(' ')[0])
        );
        if (match) autoMap[field.key] = match;
      });
      setMapping(autoMap);
    };
    reader.readAsArrayBuffer(file);
  };

  const validationIssues = useMemo(() => {
    const errors: string[] = [];
    const existingSkus = new Set(dataset.products.map((p) => (p.sku || '').toLowerCase()).filter(Boolean));
    rawRows.forEach((row, idx) => {
      TARGET_FIELDS[target].forEach((field) => {
        if (field.required) {
          const col = mapping[field.key];
          const val = col ? String(row[col] ?? '').trim() : '';
          if (!val) errors.push(`${tr('Fila', 'Row')} ${idx + 2}: ${tr('falta campo obligatorio', 'missing required field')} "${field.label}".`);
        }
      });
      if (target === 'products' && mapping.sku) {
        const skuVal = String(row[mapping.sku] ?? '').trim().toLowerCase();
        if (skuVal && existingSkus.has(skuVal)) {
          errors.push(`${tr('Fila', 'Row')} ${idx + 2}: ${tr('SKU duplicado', 'Duplicate SKU')} "${skuVal}".`);
        }
      }
      if (target === 'products' && mapping.salePrice) {
        const priceVal = Number(row[mapping.salePrice]);
        if (Number.isNaN(priceVal) || priceVal < 0) {
          errors.push(`${tr('Fila', 'Row')} ${idx + 2}: ${tr('formato numérico inválido en precio de venta.', 'invalid number format in sale price.')}`);
        }
      }
    });
    return errors;
  }, [rawRows, mapping, target, dataset.products, TARGET_FIELDS, tr]);

  const handleImportCommit = async () => {
    if (rawRows.length === 0) return;
    setImporting(true);
    let imported = 0;
    const errors: string[] = [];

    try {
      for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        const getVal = (key: string) => (mapping[key] ? String(row[mapping[key]] ?? '').trim() : '');

        try {
          if (target === 'products') {
            const name = getVal('name').slice(0, 200);
            const salePrice = Number(getVal('salePrice'));
            if (!name || !Number.isFinite(salePrice) || salePrice < 0) {
              errors.push(`${tr('Fila', 'Row')} ${i + 2} ${tr('omitida: nombre o precio inválido.', 'skipped: invalid name or price.')}`);
              continue;
            }
            const parsedCost = Number(getVal('costPrice'));
            const costPrice = Number.isFinite(parsedCost) && parsedCost >= 0 ? parsedCost : 0;
            const rawVat = dataset.workspace?.defaultVat ?? 21;
            const vatRate = Number.isFinite(rawVat) ? Math.max(0, Math.min(100, rawVat)) : 21;
            await createRecord(
              'products',
              'prd',
              {
                name,
                sku: getVal('sku').slice(0, 80),
                internalRef: getVal('internalRef').slice(0, 80),
                ean13: getVal('ean13').slice(0, 20),
                isTestBarcode: false,
                sourcingType: 'own',
                salePrice,
                costPrice,
                shortDescription: getVal('shortDescription').slice(0, 500),
                originCountry: getVal('originCountry').slice(0, 100),
                status: 'active',
                currency: (dataset.workspace?.defaultCurrency || 'EUR').trim().toUpperCase().slice(0, 8) || 'EUR',
                vatRate,
                updatedByEmail: (userEmail || 'usuario@cataloglab.app').trim().slice(0, 160),
              },
              name,
              tr('Importado desde Excel/CSV', 'Imported from Excel/CSV')
            );
            imported++;
          } else if (target === 'categories') {
            const name = getVal('name').slice(0, 160);
            if (!name) continue;
            const nt = getVal('nodeType');
            const nodeType = ['category', 'subcategory', 'family', 'subfamily', 'line'].includes(nt) ? nt : 'category';
            await createRecord(
              'categories',
              'cat',
              { name, nodeType, code: getVal('code').slice(0, 48) },
              name,
              tr('Importada desde archivo', 'Imported from file')
            );
            imported++;
          } else if (target === 'suppliers') {
            const tradeName = getVal('tradeName').slice(0, 180);
            if (!tradeName) continue;
            await createRecord(
              'suppliers',
              'sup',
              {
                tradeName,
                taxId: getVal('taxId').slice(0, 48),
                email: getVal('email').slice(0, 160),
                phone: getVal('phone').slice(0, 64),
                country: getVal('country').slice(0, 100),
                supplierType: 'wholesaler',
                status: 'active',
              },
              tradeName,
              tr('Proveedor importado', 'Imported supplier')
            );
            imported++;
          } else if (target === 'clients') {
            const tradeName = getVal('tradeName').slice(0, 180);
            if (!tradeName) continue;
            await createRecord(
              'clients',
              'cli',
              {
                tradeName,
                clientCode: getVal('clientCode').slice(0, 48),
                taxId: getVal('taxId').slice(0, 48),
                email: getVal('email').slice(0, 160),
                city: getVal('city').slice(0, 100),
                province: getVal('province').slice(0, 100),
                status: 'active',
              },
              tradeName,
              tr('Cliente importado', 'Imported client')
            );
            imported++;
          } else if (target === 'sellers') {
            const sellerCode = getVal('sellerCode').slice(0, 48);
            const firstName = getVal('firstName').slice(0, 100);
            const lastName = getVal('lastName').slice(0, 120);
            if (!sellerCode || !firstName || !lastName) continue;
            await createRecord(
              'sellers',
              'sel',
              {
                sellerCode,
                firstName,
                lastName,
                email: getVal('email').slice(0, 160),
                commercialZone: getVal('commercialZone').slice(0, 120),
                status: 'active',
              },
              `${firstName} ${lastName}`,
              tr('Vendedor importado', 'Imported sales rep')
            );
            imported++;
          } else if (target === 'brands') {
            const name = getVal('name').slice(0, 160);
            if (!name) continue;
            await createRecord(
              'brands',
              'brd',
              {
                name,
                country: getVal('country').slice(0, 100),
                website: getVal('website').slice(0, 300),
                contactEmail: getVal('contactEmail').slice(0, 160),
              },
              name,
              tr('Marca importada', 'Imported brand')
            );
            imported++;
          }
        } catch (rowErr) {
          errors.push(`${tr('Fila', 'Row')} ${i + 2}: ${rowErr instanceof Error ? rowErr.message : tr('error al guardar', 'save error')}`);
        }
      }
      setImportResult({ imported, errors });
      await onRefresh();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {tr('Importación y Exportación', 'Import & Export')}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {tr(
            'Carga masiva desde Excel (.xlsx) o CSV con mapeo de columnas y validación, más exportación directa de tablas e informes',
            'Bulk upload from Excel (.xlsx) or CSV with column mapping and validation, plus direct table & report exports'
          )}
        </p>
      </div>

      <ModuleGuideBanner
        title={tr('¿Cómo funciona la carga y exportación masiva?', 'How does bulk import & export work?')}
        summary={tr(
          'En un ERP o PIM real, rara vez se introducen 500 productos uno a uno: se preparan hojas de cálculo, se mapean columnas y se validan duplicados antes de grabar.',
          'In a real ERP/PIM, 500 products are rarely entered one by one: teams prepare spreadsheets, map columns, and validate duplicates before saving.'
        )}
        takeaways={[
          tr('Paso 1 (Exportación): descarga plantillas limpias en Excel o CSV para compartirlas o editarlas fuera.', 'Step 1 (Export): download clean Excel or CSV templates to share or edit offline.'),
          tr('Paso 2 (Mapeo): enlaza cada columna de tu archivo con el campo exacto de CatalogLab.', 'Step 2 (Mapping): match each spreadsheet column to the exact CatalogLab field.'),
          tr('Paso 3 (Validación): detecta SKUs repetidos o precios no numéricos antes de confirmar la subida.', 'Step 3 (Validation): spot duplicate SKUs or invalid numbers before committing.'),
        ]}
        workplaceTip={tr(
          'Siempre conserva el SKU como clave única al actualizar catálogos externos para evitar duplicar referencias.',
          'Always keep the SKU as a unique key when updating external catalogs to avoid duplicate items.'
        )}
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              {tr('Exportar tablas e informes', 'Export tables & reports')}
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {tr('Elige formato Excel o CSV por conjunto de datos', 'Choose Excel or CSV format per dataset')}
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {[
            {
              label: tr('Catálogo maestro de productos', 'Master product catalog'),
              meta: `${dataset.products.length} ${tr('referencias con SKU, EAN-13, precios, IVA y margen', 'items with SKU, EAN-13, prices, VAT & margin')}`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.products.map((p) => ({
                    [tr('Nombre', 'Name')]: p.name,
                    SKU: p.sku || '',
                    [tr('Referencia', 'Reference')]: p.internalRef || '',
                    EAN13: p.ean13 || '',
                    [tr('PrecioCompra', 'CostPrice')]: p.costPrice || 0,
                    [tr('PrecioVenta', 'SalePrice')]: p.salePrice,
                    [tr('IVA', 'VAT')]: p.vatRate ?? 21,
                    [tr('MargenPct', 'MarginPct')]: p.marginPct ?? 0,
                    [tr('Moneda', 'Currency')]: p.currency,
                    [tr('Estado', 'Status')]: p.status,
                  })),
                  tr('Productos', 'Products'),
                  tr('cataloglab-productos', 'cataloglab-products'),
                  fmt
                ),
            },
            {
              label: tr('Directorio de proveedores', 'Supplier directory'),
              meta: `${dataset.suppliers.length} ${tr('proveedores con NIF, contacto y plazo de entrega', 'suppliers with Tax ID, contact & lead time')}`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.suppliers.map((s) => ({
                    [tr('NombreComercial', 'TradeName')]: s.tradeName,
                    [tr('RazonSocial', 'LegalName')]: s.legalName || '',
                    [tr('NIF', 'TaxID')]: s.taxId || '',
                    [tr('Codigo', 'Code')]: s.supplierCode || '',
                    Email: s.email || '',
                    [tr('Telefono', 'Phone')]: s.phone || '',
                    [tr('Pais', 'Country')]: s.country || '',
                    [tr('PlazoDias', 'LeadTimeDays')]: s.deliveryDays ?? '',
                  })),
                  tr('Proveedores', 'Suppliers'),
                  tr('cataloglab-proveedores', 'cataloglab-suppliers'),
                  fmt
                ),
            },
            {
              label: tr('Cartera de clientes', 'Client portfolio'),
              meta: `${dataset.clients.length} ${tr('clientes con código, provincia y condiciones de descuento', 'clients with code, region & discount terms')}`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.clients.map((c) => ({
                    [tr('Codigo', 'Code')]: c.clientCode || '',
                    [tr('NombreComercial', 'TradeName')]: c.tradeName,
                    [tr('NIF', 'TaxID')]: c.taxId || '',
                    [tr('Localidad', 'City')]: c.city || '',
                    [tr('Provincia', 'Region')]: c.province || '',
                    Email: c.email || '',
                    [tr('Descuento', 'Discount')]: c.discountPct || 0,
                  })),
                  tr('Clientes', 'Clients'),
                  tr('cataloglab-clientes', 'cataloglab-clients'),
                  fmt
                ),
            },
            {
              label: tr('Equipo de vendedores', 'Sales team'),
              meta: `${dataset.sellers.length} ${tr('comerciales con código de agente y zona asignada', 'sales reps with agent code and assigned territory')}`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.sellers.map((sl) => ({
                    [tr('Codigo', 'Code')]: sl.sellerCode,
                    [tr('Nombre', 'FirstName')]: sl.firstName,
                    [tr('Apellidos', 'LastName')]: sl.lastName,
                    [tr('Zona', 'Territory')]: sl.commercialZone || '',
                    Email: sl.email || '',
                  })),
                  tr('Vendedores', 'SalesReps'),
                  tr('cataloglab-vendedores', 'cataloglab-sales-reps'),
                  fmt
                ),
            },
            {
              label: tr('Informe general consolidado del catálogo', 'Consolidated general catalog report'),
              meta: tr('Vista ejecutiva cruzando producto, categoría, marca, margen y variantes', 'Executive view combining product, category, brand, margin, and variants'),
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.products.map((p) => ({
                    [tr('Producto', 'Product')]: p.name,
                    SKU: p.sku || '',
                    [tr('Categoria', 'Category')]: dataset.categories.find((c) => c.id === p.categoryId)?.name || tr('Sin categoría', 'Uncategorized'),
                    [tr('Marca', 'Brand')]: dataset.brands.find((b) => b.id === p.brandId)?.name || tr('Sin marca', 'No brand'),
                    [tr('Coste', 'Cost')]: p.costPrice || 0,
                    [tr('Venta', 'SalePrice')]: p.salePrice,
                    [tr('MargenPct', 'MarginPct')]: p.marginPct || 0,
                    [tr('Variantes', 'Variants')]: (p.variants || []).length,
                    [tr('Estado', 'Status')]: p.status,
                  })),
                  tr('InformeCatalogo', 'CatalogReport'),
                  tr('cataloglab-informe-general', 'cataloglab-general-report'),
                  fmt
                ),
            },
          ].map((row) => (
            <div key={row.label} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{row.meta}</p>
              </div>
              <ActionDropdown
                label={tr('Exportar', 'Export')}
                icon={Download}
                size="sm"
                groups={[
                  {
                    groupLabel: tr('Formato de descarga', 'Download format'),
                    items: [
                      {
                        id: `${row.label}-xlsx`,
                        label: 'Excel (.xlsx)',
                        description: tr('Libro con formato de tabla listo para análisis', 'Formatted workbook ready for analysis'),
                        icon: FileSpreadsheet,
                        onClick: () => row.onExport('xlsx'),
                      },
                      {
                        id: `${row.label}-csv`,
                        label: tr('Archivo CSV (.csv)', 'CSV File (.csv)'),
                        description: tr('Texto plano compatible con otros ERPs', 'Plain text compatible with external ERPs'),
                        icon: Download,
                        onClick: () => row.onExport('csv'),
                      },
                    ],
                  },
                ]}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">
              {tr('Importar datos desde Excel o CSV', 'Import data from Excel or CSV')}
            </h2>
          </div>
          <select
            value={target}
            onChange={(e) => {
              setTarget(e.target.value as ImportTarget);
              setRawRows([]);
              setColumns([]);
              setMapping({});
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
          >
            <option value="products">{tr('Importar Productos', 'Import Products')}</option>
            <option value="categories">{tr('Importar Categorías', 'Import Categories')}</option>
            <option value="suppliers">{tr('Importar Proveedores', 'Import Suppliers')}</option>
            <option value="clients">{tr('Importar Clientes', 'Import Clients')}</option>
            <option value="sellers">{tr('Importar Vendedores', 'Import Sales Reps')}</option>
            <option value="brands">{tr('Importar Marcas', 'Import Brands')}</option>
          </select>
        </div>

        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50">
          <Upload className="w-6 h-6 text-slate-400 mb-2" />
          <span className="text-sm font-medium text-slate-700">
            {tr('Subir archivo .xlsx, .xls o .csv', 'Upload .xlsx, .xls or .csv file')}
          </span>
          <span className="text-xs text-slate-500 mt-1">
            {tr(
              'Podrás asignar cada columna del archivo a los campos de CatalogLab antes de importar',
              'You can map each file column to CatalogLab fields before importing'
            )}
          </span>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
        </label>

        {rawRows.length > 0 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">
                {tr('Asignación de columnas', 'Column mapping')} ({rawRows.length} {tr('filas detectadas', 'rows detected')})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {TARGET_FIELDS[target].map((field) => (
                  <div key={field.key} className="p-3 border border-slate-200 rounded-lg">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {field.label} {field.required ? '*' : ''}
                    </label>
                    <select
                      value={mapping[field.key] || ''}
                      onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                    >
                      <option value="">{tr('— Ignorar —', '— Ignore —')}</option>
                      {columns.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {validationIssues.length > 0 && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                  <AlertCircle className="w-4 h-4" />
                  {tr('Incidencias detectadas', 'Issues detected')} ({validationIssues.length}):
                </div>
                <ul className="text-xs text-amber-800 list-disc pl-5 max-h-32 overflow-y-auto">
                  {validationIssues.slice(0, 15).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    {columns.map((c) => (
                      <th key={c} className="py-2 px-3">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rawRows.slice(0, 5).map((r, i) => (
                    <tr key={i}>
                      {columns.map((c) => (
                        <td key={c} className="py-2 px-3 text-slate-700">{String(r[c] ?? '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={importing}
                onClick={handleImportCommit}
                className="px-5 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60"
              >
                {importing
                  ? tr('Importando registros...', 'Importing records...')
                  : tr(`Importar ${rawRows.length} registros a CatalogLab`, `Import ${rawRows.length} records to CatalogLab`)}
              </button>
            </div>
          </div>
        )}

        {importResult && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 space-y-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {tr('Importación finalizada:', 'Import finished:')} <strong>{importResult.imported}</strong> {tr('registros guardados en el catálogo.', 'records saved to catalog.')}
                {importResult.errors.length > 0 ? ` (${importResult.errors.length} ${tr('filas omitidas', 'rows skipped')})` : ''}
              </span>
            </div>
            {importResult.errors.length > 0 && (
              <ul className="list-disc pl-5 text-rose-800 space-y-0.5 max-h-32 overflow-y-auto">
                {importResult.errors.slice(0, 15).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
