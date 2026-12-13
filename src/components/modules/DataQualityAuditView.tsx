import React, { useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, Download, History, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CatalogDataset } from '../../types/catalog';
import { analyzeDataQuality, exportRowsToSpreadsheet, formatCurrency, formatDate, toMillis } from '../../utils/formatters';
import { ActionDropdown } from '../ui/ActionDropdown';
import { ModuleGuideBanner } from '../ui/DidacticComponents';

interface DataQualityAuditViewProps {
  dataset: CatalogDataset;
}

export const DataQualityAuditView: React.FC<DataQualityAuditViewProps> = ({ dataset }) => {
  const [tab, setTab] = useState<'quality' | 'reports' | 'audit'>('quality');
  const quality = useMemo(() => analyzeDataQuality(dataset), [dataset]);

  const marginDistribution = useMemo(() => {
    const buckets = [
      { name: '< 20%', count: 0 },
      { name: '20–40%', count: 0 },
      { name: '40–60%', count: 0 },
      { name: '> 60%', count: 0 },
    ];
    dataset.products.forEach((p) => {
      const m = p.marginPct || 0;
      if (m < 20) buckets[0].count++;
      else if (m < 40) buckets[1].count++;
      else if (m <= 60) buckets[2].count++;
      else buckets[3].count++;
    });
    return buckets;
  }, [dataset.products]);

  const priceRanges = useMemo(() => {
    const buckets = [
      { name: '0–100 €', count: 0 },
      { name: '100–500 €', count: 0 },
      { name: '500–1500 €', count: 0 },
      { name: '> 1500 €', count: 0 },
    ];
    dataset.products.forEach((p) => {
      if (p.salePrice < 100) buckets[0].count++;
      else if (p.salePrice < 500) buckets[1].count++;
      else if (p.salePrice <= 1500) buckets[2].count++;
      else buckets[3].count++;
    });
    return buckets;
  }, [dataset.products]);

  const clientsByProvince = useMemo(() => {
    const map = new Map<string, number>();
    dataset.clients.forEach((c) => {
      const prov = c.province || 'Sin provincia';
      map.set(prov, (map.get(prov) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [dataset.clients]);

  const sortedAuditLogs = useMemo(
    () => [...dataset.auditLogs].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    [dataset.auditLogs]
  );

  const exportFullReport = (fmt: 'xlsx' | 'csv') => {
    exportRowsToSpreadsheet(
      dataset.products.map((p) => ({
        Producto: p.name,
        SKU: p.sku || '',
        Referencia: p.internalRef || '',
        Categoria: dataset.categories.find((c) => c.id === p.categoryId)?.name || 'Sin categoría',
        Marca: dataset.brands.find((b) => b.id === p.brandId)?.name || 'Sin marca',
        PaisOrigen: p.originCountry || '',
        Coste: p.costPrice || 0,
        Venta: p.salePrice,
        MargenPct: p.marginPct || 0,
        Estado: p.status,
      })),
      'InformeCompleto',
      'cataloglab-informe-analitico',
      fmt
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Calidad de Datos, Informes y Auditoría</h1>
          <p className="text-sm text-slate-500 mt-1">
            Control de integridad comercial, detección de duplicados, analítica del catálogo y registro de modificaciones
          </p>
        </div>
        <ActionDropdown
          label="Exportar informe"
          icon={Download}
          variant="primary"
          groups={[
            {
              groupLabel: 'Formato de salida',
              items: [
                {
                  id: 'rep-xlsx',
                  label: 'Excel analítico (.xlsx)',
                  description: 'Incluye costes, márgenes, SKU y clasificación',
                  icon: Download,
                  onClick: () => exportFullReport('xlsx'),
                },
                {
                  id: 'rep-csv',
                  label: 'Tabla CSV (.csv)',
                  description: 'Compatible con hojas de cálculo y BI externo',
                  icon: Download,
                  onClick: () => exportFullReport('csv'),
                },
              ],
            },
          ]}
        />
      </div>

      <ModuleGuideBanner
        title="¿Por qué se audita la calidad del dato en un PIM?"
        summary="Un catálogo con SKUs duplicados, NIF erróneos o productos sin proveedor genera errores de facturación, roturas de stock y devoluciones en e-commerce."
        takeaways={[
          'Integridad automática: revisa campos obligatorios, duplicados y validaciones fiscales en tiempo real.',
          'Analítica de márgenes: detecta líneas poco rentables (< 20%) antes de aplicar descuentos.',
          'Trazabilidad (Audit Log): registra qué usuario creó, modificó o eliminó cada registro.',
        ]}
      />

      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => setTab('quality')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md whitespace-nowrap ${
            tab === 'quality' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Calidad e Integridad ({quality.integrityPct}%)
        </button>
        <button
          type="button"
          onClick={() => setTab('reports')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md whitespace-nowrap ${
            tab === 'reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Informes y Estadísticas
        </button>
        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md whitespace-nowrap ${
            tab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Auditoría de Cambios ({sortedAuditLogs.length})
        </button>
      </div>

      {tab === 'quality' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ShieldCheck className="w-10 h-10 text-slate-900 shrink-0" />
              <div>
                <p className="text-sm font-medium text-slate-500">Porcentaje de integridad de la base de datos</p>
                <p className="text-3xl font-bold text-slate-900 tabular-nums">{quality.integrityPct}%</p>
              </div>
            </div>
            <div className="text-sm text-slate-600 tabular-nums">
              {quality.totalIssues === 0 ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                  <CheckCircle2 className="w-4 h-4" /> Sin errores pendientes
                </span>
              ) : (
                <span className="text-amber-700 font-medium">{quality.totalIssues} incidencias detectadas</span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { title: 'Productos sin categoría', items: quality.uncategorizedProducts.map((p) => p.name) },
              { title: 'Productos sin proveedor', items: quality.productsWithoutSupplier.map((p) => p.name) },
              { title: 'Productos sin SKU o referencia', items: quality.productsWithoutSkuOrRef.map((p) => p.name) },
              { title: 'Productos con ficha incompleta', items: quality.incompleteProducts.map((i) => `${i.product.name} (${i.missing.join(', ')})`) },
              { title: 'SKUs / Referencias / Productos duplicados', items: [...quality.duplicateSkus.map((s) => `SKU: ${s}`), ...quality.duplicateRefs.map((r) => `Ref: ${r}`), ...quality.duplicateProductNames.map((n) => `Producto: ${n}`)] },
              { title: 'Clientes sin vendedor / Proveedores sin contacto', items: [...quality.clientsWithoutSeller.map((c) => `Cliente: ${c}`), ...quality.suppliersWithoutContact.map((s) => `Proveedor: ${s}`)] },
              { title: 'NIF / CIF / VAT con formato inválido', items: quality.invalidTaxIds.map((t) => `${t.entityType} ${t.name}: ${t.taxId}`) },
              { title: 'Productos descatalogados', items: quality.discontinuedProducts.map((p) => p.name) },
            ].map((block) => (
              <div key={block.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">{block.title}</h3>
                  <span className="text-xs font-mono font-semibold text-slate-700 tabular-nums">
                    {block.items.length}
                  </span>
                </div>
                {block.items.length === 0 ? (
                  <p className="text-xs text-emerald-700">Correcto · 0 incidencias</p>
                ) : (
                  <ul className="text-xs text-slate-600 space-y-1 max-h-36 overflow-y-auto">
                    {block.items.map((item, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">Productos por rango de precios</h3>
              </div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={priceRanges}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Productos por margen comercial</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={marginDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Clientes por provincia</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clientsByProvince}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0369a1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Summary Table: Sellers, Stores, Distributors, Suppliers */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Vendedores por número de clientes</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {dataset.sellers.map((s) => (
                  <li key={s.id} className="py-2 flex justify-between">
                    <span>{s.firstName} {s.lastName} ({s.commercialZone || 'General'})</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {dataset.clients.filter((c) => c.sellerId === s.id).length} clientes
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Proveedores por número de productos</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {dataset.suppliers.map((sup) => {
                  const links = dataset.productSuppliers.filter((ps) => ps.supplierId === sup.id);
                  const avg = links.length > 0 ? links.reduce((a, b) => a + b.purchasePrice, 0) / links.length : 0;
                  return (
                    <li key={sup.id} className="py-2 flex justify-between">
                      <span>{sup.tradeName}</span>
                      <span className="font-mono text-xs tabular-nums">
                        {links.length} prod. · coste medio {formatCurrency(avg)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">Registro histórico de modificaciones</h2>
          </div>
          {sortedAuditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Sin registros de auditoría aún.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Fecha y hora</th>
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">Módulo / Acción</th>
                    <th className="py-3 px-4">Registro</th>
                    <th className="py-3 px-4">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedAuditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {formatDate(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700">{log.userEmail}</td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-800">
                        {log.entityType} · {log.action}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{log.entityName}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
