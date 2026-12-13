import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { createRecord } from '../../services/catalogService';
import type { CatalogDataset } from '../../types/catalog';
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

const TARGET_FIELDS: Record<ImportTarget, { key: string; label: string; required?: boolean }[]> = {
  products: [
    { key: 'name', label: 'Nombre comercial', required: true },
    { key: 'sku', label: 'SKU' },
    { key: 'internalRef', label: 'Referencia interna' },
    { key: 'ean13', label: 'EAN-13' },
    { key: 'salePrice', label: 'Precio venta', required: true },
    { key: 'costPrice', label: 'Precio compra' },
    { key: 'shortDescription', label: 'Descripción corta' },
    { key: 'originCountry', label: 'País origen' },
  ],
  categories: [
    { key: 'name', label: 'Nombre categoría', required: true },
    { key: 'nodeType', label: 'Nivel (category/family/line)' },
    { key: 'code', label: 'Código' },
  ],
  suppliers: [
    { key: 'tradeName', label: 'Nombre comercial', required: true },
    { key: 'taxId', label: 'CIF / NIF' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Teléfono' },
    { key: 'country', label: 'País' },
  ],
  clients: [
    { key: 'tradeName', label: 'Nombre comercial', required: true },
    { key: 'clientCode', label: 'Código cliente' },
    { key: 'taxId', label: 'CIF / NIF' },
    { key: 'email', label: 'Email' },
    { key: 'city', label: 'Localidad' },
    { key: 'province', label: 'Provincia' },
  ],
  sellers: [
    { key: 'sellerCode', label: 'Código vendedor', required: true },
    { key: 'firstName', label: 'Nombre', required: true },
    { key: 'lastName', label: 'Apellidos', required: true },
    { key: 'email', label: 'Email' },
    { key: 'commercialZone', label: 'Zona comercial' },
  ],
  brands: [
    { key: 'name', label: 'Nombre marca', required: true },
    { key: 'country', label: 'País origen' },
    { key: 'website', label: 'Web' },
    { key: 'contactEmail', label: 'Email' },
  ],
};

export const ImportExportView: React.FC<ImportExportViewProps> = ({
  dataset,
  userEmail,
  onRefresh,
}) => {
  const [target, setTarget] = useState<ImportTarget>('products');
  const [rawRows, setRawRows] = useState<Record<string, unknown>[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{ imported: number; errors: string[] } | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setImportResult({ imported: 0, errors: ['El archivo supera el límite seguro de 5 MB.'] });
      return;
    }
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      setImportResult({ imported: 0, errors: ['Formato no permitido. Usa únicamente .xlsx, .xls o .csv.'] });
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

      // Auto-map matching column names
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
          if (!val) errors.push(`Fila ${idx + 2}: falta campo obligatorio "${field.label}".`);
        }
      });
      if (target === 'products' && mapping.sku) {
        const skuVal = String(row[mapping.sku] ?? '').trim().toLowerCase();
        if (skuVal && existingSkus.has(skuVal)) {
          errors.push(`Fila ${idx + 2}: SKU duplicado "${skuVal}".`);
        }
      }
      if (target === 'products' && mapping.salePrice) {
        const priceVal = Number(row[mapping.salePrice]);
        if (Number.isNaN(priceVal) || priceVal < 0) {
          errors.push(`Fila ${idx + 2}: formato numérico inválido en precio de venta.`);
        }
      }
    });
    return errors;
  }, [rawRows, mapping, target, dataset.products]);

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
            const name = getVal('name');
            const salePrice = Number(getVal('salePrice'));
            if (!name || Number.isNaN(salePrice) || salePrice < 0) {
              errors.push(`Fila ${i + 2} omitida: nombre o precio inválido.`);
              continue;
            }
            await createRecord(
              'products',
              'prd',
              {
                name: name.slice(0, 200),
                sku: getVal('sku').slice(0, 80),
                internalRef: getVal('internalRef').slice(0, 80),
                ean13: getVal('ean13').slice(0, 20),
                isTestBarcode: false,
                sourcingType: 'own',
                salePrice,
                costPrice: Math.max(0, Number(getVal('costPrice')) || 0),
                shortDescription: getVal('shortDescription').slice(0, 500),
                originCountry: getVal('originCountry').slice(0, 100),
                status: 'active',
                currency: dataset.workspace?.defaultCurrency || 'EUR',
                vatRate: dataset.workspace?.defaultVat ?? 21,
                updatedByEmail: userEmail,
              },
              name,
              `Importado desde Excel/CSV`
            );
            imported++;
          } else if (target === 'categories') {
            const name = getVal('name');
            if (!name) continue;
            const nt = getVal('nodeType');
            const nodeType = ['category', 'subcategory', 'family', 'subfamily', 'line'].includes(nt) ? nt : 'category';
            await createRecord('categories', 'cat', { name, nodeType, code: getVal('code') }, name, 'Importada desde archivo');
            imported++;
          } else if (target === 'suppliers') {
            const tradeName = getVal('tradeName');
            if (!tradeName) continue;
            await createRecord(
              'suppliers',
              'sup',
              { tradeName, taxId: getVal('taxId'), email: getVal('email'), phone: getVal('phone'), country: getVal('country'), supplierType: 'wholesaler', status: 'active' },
              tradeName,
              'Proveedor importado'
            );
            imported++;
          } else if (target === 'clients') {
            const tradeName = getVal('tradeName');
            if (!tradeName) continue;
            await createRecord(
              'clients',
              'cli',
              { tradeName, clientCode: getVal('clientCode'), taxId: getVal('taxId'), email: getVal('email'), city: getVal('city'), province: getVal('province'), status: 'active' },
              tradeName,
              'Cliente importado'
            );
            imported++;
          } else if (target === 'sellers') {
            const sellerCode = getVal('sellerCode');
            const firstName = getVal('firstName');
            const lastName = getVal('lastName');
            if (!sellerCode || !firstName || !lastName) continue;
            await createRecord(
              'sellers',
              'sel',
              { sellerCode, firstName, lastName, email: getVal('email'), commercialZone: getVal('commercialZone'), status: 'active' },
              `${firstName} ${lastName}`,
              'Vendedor importado'
            );
            imported++;
          } else if (target === 'brands') {
            const name = getVal('name');
            if (!name) continue;
            await createRecord(
              'brands',
              'brd',
              { name, country: getVal('country'), website: getVal('website'), contactEmail: getVal('contactEmail') },
              name,
              'Marca importada'
            );
            imported++;
          }
        } catch (rowErr) {
          errors.push(`Fila ${i + 2}: ${rowErr instanceof Error ? rowErr.message : 'error al guardar'}`);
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
        <h1 className="text-2xl font-bold text-slate-900">Importación y Exportación</h1>
        <p className="text-sm text-slate-500 mt-1">
          Carga masiva desde Excel (.xlsx) o CSV con mapeo de columnas y validación, más exportación directa de tablas e informes
        </p>
      </div>

      <ModuleGuideBanner
        title="¿Cómo funciona la carga y exportación masiva?"
        summary="En un ERP o PIM real, rara vez se introducen 500 productos uno a uno: se preparan hojas de cálculo, se mapean columnas y se validan duplicados antes de grabar."
        takeaways={[
          'Paso 1 (Exportación): descarga plantillas limpias en Excel o CSV para compartirlas o editarlas fuera.',
          'Paso 2 (Mapeo): enlaza cada columna de tu archivo con el campo exacto de CatalogLab.',
          'Paso 3 (Validación): detecta SKUs repetidos o precios no numéricos antes de confirmar la subida.',
        ]}
        workplaceTip="Siempre conserva el SKU como clave única al actualizar catálogos externos para evitar duplicar referencias."
      />

      {/* Export List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Download className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">Exportar tablas e informes</h2>
          </div>
          <span className="text-xs text-slate-500">Elige formato Excel o CSV por conjunto de datos</span>
        </div>
        <div className="divide-y divide-slate-100">
          {[
            {
              label: 'Catálogo maestro de productos',
              meta: `${dataset.products.length} referencias con SKU, EAN-13, precios, IVA y margen`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.products.map((p) => ({
                    Nombre: p.name,
                    SKU: p.sku || '',
                    Referencia: p.internalRef || '',
                    EAN13: p.ean13 || '',
                    PrecioCompra: p.costPrice || 0,
                    PrecioVenta: p.salePrice,
                    IVA: p.vatRate ?? 21,
                    MargenPct: p.marginPct ?? 0,
                    Moneda: p.currency,
                    Estado: p.status,
                  })),
                  'Productos',
                  'cataloglab-productos',
                  fmt
                ),
            },
            {
              label: 'Directorio de proveedores',
              meta: `${dataset.suppliers.length} proveedores con NIF, contacto y plazo de entrega`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.suppliers.map((s) => ({
                    NombreComercial: s.tradeName,
                    RazonSocial: s.legalName || '',
                    NIF: s.taxId || '',
                    Codigo: s.supplierCode || '',
                    Email: s.email || '',
                    Telefono: s.phone || '',
                    Pais: s.country || '',
                    PlazoDias: s.deliveryDays ?? '',
                  })),
                  'Proveedores',
                  'cataloglab-proveedores',
                  fmt
                ),
            },
            {
              label: 'Cartera de clientes',
              meta: `${dataset.clients.length} clientes con código, provincia y condiciones de descuento`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.clients.map((c) => ({
                    Codigo: c.clientCode || '',
                    NombreComercial: c.tradeName,
                    NIF: c.taxId || '',
                    Localidad: c.city || '',
                    Provincia: c.province || '',
                    Email: c.email || '',
                    Descuento: c.discountPct || 0,
                  })),
                  'Clientes',
                  'cataloglab-clientes',
                  fmt
                ),
            },
            {
              label: 'Equipo de vendedores',
              meta: `${dataset.sellers.length} comerciales con código de agente y zona asignada`,
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.sellers.map((sl) => ({
                    Codigo: sl.sellerCode,
                    Nombre: sl.firstName,
                    Apellidos: sl.lastName,
                    Zona: sl.commercialZone || '',
                    Email: sl.email || '',
                  })),
                  'Vendedores',
                  'cataloglab-vendedores',
                  fmt
                ),
            },
            {
              label: 'Informe general consolidado del catálogo',
              meta: 'Vista ejecutiva cruzando producto, categoría, marca, margen y variantes',
              onExport: (fmt: 'xlsx' | 'csv') =>
                exportRowsToSpreadsheet(
                  dataset.products.map((p) => ({
                    Producto: p.name,
                    SKU: p.sku || '',
                    Categoria: dataset.categories.find((c) => c.id === p.categoryId)?.name || 'Sin categoría',
                    Marca: dataset.brands.find((b) => b.id === p.brandId)?.name || 'Sin marca',
                    Coste: p.costPrice || 0,
                    Venta: p.salePrice,
                    MargenPct: p.marginPct || 0,
                    Variantes: (p.variants || []).length,
                    Estado: p.status,
                  })),
                  'InformeCatalogo',
                  'cataloglab-informe-general',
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
                label="Exportar"
                icon={Download}
                size="sm"
                groups={[
                  {
                    groupLabel: 'Formato de descarga',
                    items: [
                      {
                        id: `${row.label}-xlsx`,
                        label: 'Excel (.xlsx)',
                        description: 'Libro con formato de tabla listo para análisis',
                        icon: FileSpreadsheet,
                        onClick: () => row.onExport('xlsx'),
                      },
                      {
                        id: `${row.label}-csv`,
                        label: 'Archivo CSV (.csv)',
                        description: 'Texto plano compatible con otros ERPs',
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

      {/* Importer */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-slate-700" />
            <h2 className="text-base font-semibold text-slate-900">Importar datos desde Excel o CSV</h2>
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
            <option value="products">Importar Productos</option>
            <option value="categories">Importar Categorías</option>
            <option value="suppliers">Importar Proveedores</option>
            <option value="clients">Importar Clientes</option>
            <option value="sellers">Importar Vendedores</option>
            <option value="brands">Importar Marcas</option>
          </select>
        </div>

        <label className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50">
          <Upload className="w-6 h-6 text-slate-400 mb-2" />
          <span className="text-sm font-medium text-slate-700">
            Subir archivo .xlsx, .xls o .csv
          </span>
          <span className="text-xs text-slate-500 mt-1">
            Podrás asignar cada columna del archivo a los campos de CatalogLab antes de importar
          </span>
          <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
        </label>

        {rawRows.length > 0 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">
                Asignación de columnas ({rawRows.length} filas detectadas)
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
                      <option value="">— Ignorar —</option>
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
                  Incidencias detectadas ({validationIssues.length}):
                </div>
                <ul className="text-xs text-amber-800 list-disc pl-5 max-h-32 overflow-y-auto">
                  {validationIssues.slice(0, 15).map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Preview */}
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
                {importing ? 'Importando registros...' : `Importar ${rawRows.length} registros a CatalogLab`}
              </button>
            </div>
          </div>
        )}

        {importResult && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Importación finalizada: <strong>{importResult.imported}</strong> registros guardados en Firestore.
              {importResult.errors.length > 0 ? ` (${importResult.errors.length} filas omitidas)` : ''}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
