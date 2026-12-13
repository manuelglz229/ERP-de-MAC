import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FolderTree,
  Globe,
  MoreHorizontal,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Tag,
  Truck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CatalogDataset, ModuleId } from '../../types/catalog';
import { analyzeDataQuality, formatCurrency, formatDate, toMillis } from '../../utils/formatters';
import { sanitizeMediaSrc } from '../../utils/urlSecurity';
import { ActionDropdown } from '../ui/ActionDropdown';
import { useDidacticMode } from '../ui/DidacticComponents';

interface DashboardViewProps {
  dataset: CatalogDataset;
  onNavigate: (module: ModuleId) => void;
  onOpenSettings: () => void;
  onRefresh: () => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  dataset,
  onNavigate,
  onOpenSettings,
  onRefresh,
}) => {
  const { didacticMode } = useDidacticMode();

  const quality = useMemo(() => analyzeDataQuality(dataset), [dataset]);

  const counts = useMemo(() => {
    const activeProducts = dataset.products.filter((p) => p.status === 'active').length;
    const inactiveProducts = dataset.products.filter((p) => p.status === 'inactive').length;
    const discontinuedProducts = dataset.products.filter((p) => p.status === 'discontinued').length;
    const catCount = dataset.categories.filter((c) => c.nodeType === 'category' || c.nodeType === 'subcategory').length;
    const famCount = dataset.categories.filter((c) => c.nodeType === 'family' || c.nodeType === 'subfamily').length;
    const lineCount = dataset.categories.filter((c) => c.nodeType === 'line').length;
    return {
      totalProducts: dataset.products.length,
      activeProducts,
      inactiveProducts,
      discontinuedProducts,
      catCount,
      famCount,
      lineCount,
      brands: dataset.brands.length,
      suppliers: dataset.suppliers.length,
      clients: dataset.clients.length,
      stores: dataset.stores.length,
      distributors: dataset.distributors.length,
      sellers: dataset.sellers.length,
    };
  }, [dataset]);

  const chartByCategory = useMemo(() => {
    const catMap = new Map(dataset.categories.map((c) => [c.id, c.name]));
    const tally = new Map<string, number>();
    dataset.products.forEach((p) => {
      const name = p.categoryId ? catMap.get(p.categoryId) || 'Sin categoría' : 'Sin categoría';
      tally.set(name, (tally.get(name) || 0) + 1);
    });
    return Array.from(tally.entries())
      .map(([name, total]) => ({ name: name.slice(0, 18), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dataset]);

  const chartByBrand = useMemo(() => {
    const brandMap = new Map(dataset.brands.map((b) => [b.id, b.name]));
    const tally = new Map<string, number>();
    dataset.products.forEach((p) => {
      const name = p.brandId ? brandMap.get(p.brandId) || 'Sin marca' : 'Sin marca';
      tally.set(name, (tally.get(name) || 0) + 1);
    });
    return Array.from(tally.entries())
      .map(([name, total]) => ({ name: name.slice(0, 18), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dataset]);

  const chartBySupplier = useMemo(() => {
    const supMap = new Map(dataset.suppliers.map((s) => [s.id, s.tradeName]));
    const tally = new Map<string, number>();
    dataset.productSuppliers.forEach((ps) => {
      const name = supMap.get(ps.supplierId) || 'Proveedor';
      tally.set(name, (tally.get(name) || 0) + 1);
    });
    return Array.from(tally.entries())
      .map(([name, total]) => ({ name: name.slice(0, 18), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dataset]);

  const latestCreated = useMemo(
    () => [...dataset.products].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)).slice(0, 5),
    [dataset.products]
  );

  const latestLogs = useMemo(
    () => [...dataset.auditLogs].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)).slice(0, 6),
    [dataset.auditLogs]
  );

  const workflowSteps: {
    step: string;
    title: string;
    detail: string;
    done: boolean;
    nav: ModuleId;
  }[] = [
    {
      step: '01',
      title: 'Estructura y Marcas',
      detail: 'Define categorías, familias, marcas y fabricantes base.',
      done: dataset.categories.length > 0 && dataset.brands.length > 0,
      nav: 'categories',
    },
    {
      step: '02',
      title: 'Proveedores y Compras',
      detail: 'Registra a quién compras y tus condiciones de coste.',
      done: dataset.suppliers.length > 0,
      nav: 'suppliers',
    },
    {
      step: '03',
      title: 'Alta de Productos (PIM)',
      detail: 'Crea fichas con SKU, EAN-13, precios, margen y fotos.',
      done: dataset.products.length > 0,
      nav: 'products',
    },
    {
      step: '04',
      title: 'Tarifas y Red Comercial',
      detail: 'Asigna listas de precios a clientes, tiendas y vendedores.',
      done: dataset.tariffs.length > 0 && dataset.clients.length > 0,
      nav: 'tariffs',
    },
    {
      step: '05',
      title: 'Auditoría y Catálogo Web',
      detail: 'Verifica calidad del dato y publica tu catálogo compartible.',
      done: dataset.digitalCatalogs.some((c) => c.published),
      nav: 'digital_catalogs',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Header & Consolidated Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Panel de Control Comercial
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {dataset.workspace?.companyName || 'CatalogLab PIM'} · Visión global del catálogo maestro, compras y red de ventas
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <ActionDropdown
            label="Acciones"
            icon={MoreHorizontal}
            groups={[
              {
                groupLabel: 'Catálogo maestro',
                items: [
                  {
                    id: 'act-products',
                    label: 'Gestionar productos',
                    description: 'Crear fichas, variantes y códigos',
                    icon: Package,
                    onClick: () => onNavigate('products'),
                  },
                  {
                    id: 'act-cats',
                    label: 'Categorías y líneas',
                    description: 'Organizar taxonomía comercial',
                    icon: FolderTree,
                    onClick: () => onNavigate('categories'),
                  },
                  {
                    id: 'act-brands',
                    label: 'Marcas y fabricantes',
                    icon: Award,
                    onClick: () => onNavigate('brands'),
                  },
                ],
              },
              {
                groupLabel: 'Compras y ventas',
                items: [
                  {
                    id: 'act-sup',
                    label: 'Proveedores y costes',
                    icon: Truck,
                    onClick: () => onNavigate('suppliers'),
                  },
                  {
                    id: 'act-tariffs',
                    label: 'Tarifas y precios',
                    icon: Tag,
                    onClick: () => onNavigate('tariffs'),
                  },
                  {
                    id: 'act-net',
                    label: 'Red comercial',
                    description: 'Clientes, tiendas, distribuidores',
                    icon: Building2,
                    onClick: () => onNavigate('commercial'),
                  },
                ],
              },
              {
                groupLabel: 'Publicación y datos',
                items: [
                  {
                    id: 'act-catweb',
                    label: 'Catálogo digital web',
                    description: 'Diseñar y publicar enlace QR',
                    icon: Globe,
                    onClick: () => onNavigate('digital_catalogs'),
                  },
                  {
                    id: 'act-import',
                    label: 'Importar / Exportar Excel',
                    icon: FileSpreadsheet,
                    onClick: () => onNavigate('import_export'),
                  },
                  {
                    id: 'act-audit',
                    label: 'Auditoría e informes',
                    icon: BarChart3,
                    onClick: () => onNavigate('quality_reports'),
                  },
                  {
                    id: 'act-refresh',
                    label: 'Sincronizar base de datos',
                    icon: RefreshCw,
                    onClick: () => void onRefresh(),
                  },
                  {
                    id: 'act-settings',
                    label: 'Configuración y datos de prueba',
                    description: 'Cargar o eliminar datos de ejemplo',
                    icon: Settings,
                    onClick: onOpenSettings,
                  },
                ],
              },
            ]}
          />

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4" />
            Configuración
          </button>

          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Nuevo producto
          </button>
        </div>
      </div>

      {/* Didactic Workplace Workflow Guide */}
      {didacticMode && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900">
                Flujo de trabajo real en un departamento comercial (ERP / PIM)
              </h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {workflowSteps.filter((s) => s.done).length} de {workflowSteps.length} fases completadas
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {workflowSteps.map((st) => (
              <button
                key={st.step}
                type="button"
                onClick={() => onNavigate(st.nav)}
                className={`text-left p-3.5 rounded-xl border transition-colors ${
                  st.done
                    ? 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                    : 'bg-white border-slate-200 hover:border-blue-300 hover:bg-blue-50/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="font-mono text-[11px] font-semibold text-blue-700">
                    FASE {st.step}
                  </span>
                  {st.done ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs font-semibold text-slate-900">{st.title}</p>
                <p className="text-[11px] text-slate-500 mt-1 leading-snug">{st.detail}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        {[
          { label: 'Productos', value: counts.totalProducts, sub: `${counts.activeProducts} activos`, nav: 'products' as ModuleId },
          { label: 'Categorías', value: counts.catCount, sub: `${counts.famCount} fam · ${counts.lineCount} lín`, nav: 'categories' as ModuleId },
          { label: 'Marcas', value: counts.brands, sub: `${dataset.manufacturers.length} fabricantes`, nav: 'brands' as ModuleId },
          { label: 'Proveedores', value: counts.suppliers, sub: `${dataset.productSuppliers.length} enlaces`, nav: 'suppliers' as ModuleId },
          { label: 'Clientes', value: counts.clients, sub: `${dataset.clientGroups.length} grupos`, nav: 'commercial' as ModuleId },
          { label: 'Tiendas', value: counts.stores, sub: 'Establecimientos', nav: 'commercial' as ModuleId },
          { label: 'Distribuidores', value: counts.distributors, sub: 'Canales B2B', nav: 'commercial' as ModuleId },
          { label: 'Vendedores', value: counts.sellers, sub: 'Equipo comercial', nav: 'commercial' as ModuleId },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.nav)}
            className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 transition-colors"
          >
            <p className="text-xs font-medium text-slate-500 truncate">{kpi.label}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{kpi.value}</p>
            <p className="text-[11px] text-slate-500 mt-1 truncate tabular-nums">{kpi.sub}</p>
          </button>
        ))}
      </div>

      {/* Catalog Health & Alerts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Status & Integrity Breakdown */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Estado e Integridad del Catálogo</h2>
            <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
              {quality.integrityPct}% íntegro
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                quality.integrityPct >= 85
                  ? 'bg-emerald-600'
                  : quality.integrityPct >= 60
                    ? 'bg-amber-500'
                    : 'bg-rose-600'
              }`}
              style={{ width: `${quality.integrityPct}%` }}
            />
          </div>
          <div className="divide-y divide-slate-100 text-sm">
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Activos / Inactivos</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {counts.activeProducts} / {counts.inactiveProducts}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Descatalogados</span>
              <span className="font-mono text-slate-900 tabular-nums">{counts.discontinuedProducts}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Sin categoría asignada</span>
              <span className="font-mono text-amber-700 tabular-nums">{quality.uncategorizedProducts.length}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Sin proveedor vinculado</span>
              <span className="font-mono text-amber-700 tabular-nums">{quality.productsWithoutSupplier.length}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Sin referencia o SKU</span>
              <span className="font-mono text-rose-700 tabular-nums">{quality.productsWithoutSkuOrRef.length}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">Fichas incompletas</span>
              <span className="font-mono text-rose-700 tabular-nums">{quality.incompleteProducts.length}</span>
            </div>
          </div>
        </div>

        {/* Data Quality Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Alertas de Calidad de Datos</h2>
              <button
                type="button"
                onClick={() => onNavigate('quality_reports')}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                Ver auditoría <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {quality.totalIssues === 0 ? (
              <p className="text-sm text-slate-500 py-6">
                No se detectan incidencias críticas en el catálogo actual.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {quality.uncategorizedProducts.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.uncategorizedProducts.length}</strong> productos sin categoría asignada.
                    </span>
                  </li>
                )}
                {quality.productsWithoutSupplier.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.productsWithoutSupplier.length}</strong> productos sin proveedor vinculado.
                    </span>
                  </li>
                )}
                {quality.productsWithoutSkuOrRef.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.productsWithoutSkuOrRef.length}</strong> productos sin SKU o referencia interna.
                    </span>
                  </li>
                )}
                {quality.incompleteProducts.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.incompleteProducts.length}</strong> fichas con campos obligatorios incompletos.
                    </span>
                  </li>
                )}
                {(quality.duplicateSkus.length > 0 || quality.duplicateRefs.length > 0) && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      Duplicados detectados: {quality.duplicateSkus.length} SKU / {quality.duplicateRefs.length} referencias.
                    </span>
                  </li>
                )}
                {quality.clientsWithoutSeller.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.clientsWithoutSeller.length}</strong> clientes sin vendedor responsable.
                    </span>
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>

        {/* Latest Audit Modifications */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Últimas Modificaciones</h2>
            <button
              type="button"
              onClick={() => onNavigate('quality_reports')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              Histórico completo
            </button>
          </div>
          {latestLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">Aún no hay actividad registrada.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {latestLogs.map((log) => (
                <li key={log.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">{log.entityName}</span>
                    <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap shrink-0">
                      {formatDate(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    {log.summary} · {log.userEmail}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Distribution Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[
          { title: 'Productos por Categoría', data: chartByCategory, color: '#0f172a' },
          { title: 'Productos por Marca', data: chartByBrand, color: '#1d4ed8' },
          { title: 'Referencias por Proveedor', data: chartBySupplier, color: '#0369a1' },
        ].map((chart) => (
          <div key={chart.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">{chart.title}</h3>
            {chart.data.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                Sin datos suficientes para graficar
              </div>
            ) : (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart.data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} interval={0} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#e2e8f0',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="total" fill={chart.color} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Latest Created Products */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Últimos Productos Creados</h2>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            Ir al catálogo maestro
          </button>
        </div>
        {latestCreated.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-500">
              Todavía no has dado de alta productos en CatalogLab.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Producto</th>
                  <th className="py-3 px-4">SKU / Ref</th>
                  <th className="py-3 px-4">Estado</th>
                  <th className="py-3 px-4 text-right">Precio venta</th>
                  <th className="py-3 px-4 text-right">Margen</th>
                  <th className="py-3 px-4 text-right">Fecha alta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {latestCreated.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {sanitizeMediaSrc(p.mainImageUrl) ? (
                          <img
                            src={sanitizeMediaSrc(p.mainImageUrl)}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                            <Package className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 truncate max-w-xs">{p.name}</p>
                          <p className="text-xs text-slate-500 truncate max-w-xs">{p.shortDescription || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums">
                      {p.sku || '—'} · {p.internalRef || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700 capitalize">{p.status}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(p.salePrice, p.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {p.marginPct !== undefined ? `${p.marginPct.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                      {formatDate(p.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
