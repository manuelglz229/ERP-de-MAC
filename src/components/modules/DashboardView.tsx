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
import { useI18n } from '../../i18n/I18nContext';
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
  const { tr } = useI18n();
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
    const uncat = tr('Sin categoría', 'Uncategorized');
    dataset.products.forEach((p) => {
      const name = p.categoryId ? catMap.get(p.categoryId) || uncat : uncat;
      tally.set(name, (tally.get(name) || 0) + 1);
    });
    return Array.from(tally.entries())
      .map(([name, total]) => ({ name: name.slice(0, 18), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dataset, tr]);

  const chartByBrand = useMemo(() => {
    const brandMap = new Map(dataset.brands.map((b) => [b.id, b.name]));
    const tally = new Map<string, number>();
    const noBrand = tr('Sin marca', 'No brand');
    dataset.products.forEach((p) => {
      const name = p.brandId ? brandMap.get(p.brandId) || noBrand : noBrand;
      tally.set(name, (tally.get(name) || 0) + 1);
    });
    return Array.from(tally.entries())
      .map(([name, total]) => ({ name: name.slice(0, 18), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dataset, tr]);

  const chartBySupplier = useMemo(() => {
    const supMap = new Map(dataset.suppliers.map((s) => [s.id, s.tradeName]));
    const tally = new Map<string, number>();
    const supFallback = tr('Proveedor', 'Supplier');
    dataset.productSuppliers.forEach((ps) => {
      const name = supMap.get(ps.supplierId) || supFallback;
      tally.set(name, (tally.get(name) || 0) + 1);
    });
    return Array.from(tally.entries())
      .map(([name, total]) => ({ name: name.slice(0, 18), total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [dataset, tr]);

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
      title: tr('Estructura y Marcas', 'Structure & Brands'),
      detail: tr(
        'Define categorías, familias, marcas y fabricantes base.',
        'Define base categories, families, brands, and manufacturers.'
      ),
      done: dataset.categories.length > 0 && dataset.brands.length > 0,
      nav: 'categories',
    },
    {
      step: '02',
      title: tr('Proveedores y Compras', 'Suppliers & Purchasing'),
      detail: tr(
        'Registra a quién compras y tus condiciones de coste.',
        'Register your suppliers and purchase cost terms.'
      ),
      done: dataset.suppliers.length > 0,
      nav: 'suppliers',
    },
    {
      step: '03',
      title: tr('Alta de Productos (PIM)', 'Product Authoring (PIM)'),
      detail: tr(
        'Crea fichas con SKU, EAN-13, precios, margen y fotos.',
        'Create sheets with SKU, EAN-13, prices, margin, and photos.'
      ),
      done: dataset.products.length > 0,
      nav: 'products',
    },
    {
      step: '04',
      title: tr('Tarifas y Red Comercial', 'Pricing & Network'),
      detail: tr(
        'Asigna listas de precios a clientes, tiendas y vendedores.',
        'Assign price lists to clients, stores, and sales reps.'
      ),
      done: dataset.tariffs.length > 0 && dataset.clients.length > 0,
      nav: 'tariffs',
    },
    {
      step: '05',
      title: tr('Auditoría y Catálogo Web', 'Audit & Web Catalog'),
      detail: tr(
        'Verifica calidad del dato y publica tu catálogo compartible.',
        'Verify data quality and publish your shareable catalog.'
      ),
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
            {tr('Panel de Control Comercial', 'Commercial Dashboard')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {dataset.workspace?.companyName || 'CatalogLab PIM'} ·{' '}
            {tr(
              'Visión global del catálogo maestro, compras y red de ventas',
              'Overview of master catalog, purchasing, and sales network'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <ActionDropdown
            label={tr('Acciones', 'Actions')}
            icon={MoreHorizontal}
            groups={[
              {
                groupLabel: tr('Catálogo maestro', 'Master catalog'),
                items: [
                  {
                    id: 'act-products',
                    label: tr('Gestionar productos', 'Manage products'),
                    description: tr('Crear fichas, variantes y códigos', 'Create sheets, variants & codes'),
                    icon: Package,
                    onClick: () => onNavigate('products'),
                  },
                  {
                    id: 'act-cats',
                    label: tr('Categorías y líneas', 'Categories & lines'),
                    description: tr('Organizar taxonomía comercial', 'Organize commercial taxonomy'),
                    icon: FolderTree,
                    onClick: () => onNavigate('categories'),
                  },
                  {
                    id: 'act-brands',
                    label: tr('Marcas y fabricantes', 'Brands & manufacturers'),
                    icon: Award,
                    onClick: () => onNavigate('brands'),
                  },
                ],
              },
              {
                groupLabel: tr('Compras y ventas', 'Purchasing & sales'),
                items: [
                  {
                    id: 'act-sup',
                    label: tr('Proveedores y costes', 'Suppliers & costs'),
                    icon: Truck,
                    onClick: () => onNavigate('suppliers'),
                  },
                  {
                    id: 'act-tariffs',
                    label: tr('Tarifas y precios', 'Price lists & tariffs'),
                    icon: Tag,
                    onClick: () => onNavigate('tariffs'),
                  },
                  {
                    id: 'act-net',
                    label: tr('Red comercial', 'Commercial network'),
                    description: tr('Clientes, tiendas, distribuidores', 'Clients, stores, distributors'),
                    icon: Building2,
                    onClick: () => onNavigate('commercial'),
                  },
                ],
              },
              {
                groupLabel: tr('Publicación y datos', 'Publishing & data'),
                items: [
                  {
                    id: 'act-catweb',
                    label: tr('Catálogo digital web', 'Digital web catalog'),
                    description: tr('Diseñar y publicar enlace QR', 'Design and publish QR link'),
                    icon: Globe,
                    onClick: () => onNavigate('digital_catalogs'),
                  },
                  {
                    id: 'act-import',
                    label: tr('Importar / Exportar Excel', 'Import / Export Excel'),
                    icon: FileSpreadsheet,
                    onClick: () => onNavigate('import_export'),
                  },
                  {
                    id: 'act-audit',
                    label: tr('Auditoría e informes', 'Audit & reports'),
                    icon: BarChart3,
                    onClick: () => onNavigate('quality_reports'),
                  },
                  {
                    id: 'act-refresh',
                    label: tr('Sincronizar base de datos', 'Sync database'),
                    icon: RefreshCw,
                    onClick: () => void onRefresh(),
                  },
                  {
                    id: 'act-settings',
                    label: tr('Configuración y datos de prueba', 'Settings & sample data'),
                    description: tr('Cargar o eliminar datos de ejemplo', 'Load or remove sample records'),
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
            {tr('Configuración', 'Settings')}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {tr('Nuevo producto', 'New product')}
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
                {tr(
                  'Flujo de trabajo real en un departamento comercial (ERP / PIM)',
                  'Real-world commercial department workflow (ERP / PIM)'
                )}
              </h2>
            </div>
            <span className="text-xs text-slate-500 tabular-nums">
              {workflowSteps.filter((s) => s.done).length} {tr('de', 'of')} {workflowSteps.length}{' '}
              {tr('fases completadas', 'phases completed')}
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
                    {tr('FASE', 'PHASE')} {st.step}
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
          { label: tr('Productos', 'Products'), value: counts.totalProducts, sub: `${counts.activeProducts} ${tr('activos', 'active')}`, nav: 'products' as ModuleId },
          { label: tr('Categorías', 'Categories'), value: counts.catCount, sub: `${counts.famCount} ${tr('fam', 'fam')} · ${counts.lineCount} ${tr('lín', 'ln')}`, nav: 'categories' as ModuleId },
          { label: tr('Marcas', 'Brands'), value: counts.brands, sub: `${dataset.manufacturers.length} ${tr('fabricantes', 'makers')}`, nav: 'brands' as ModuleId },
          { label: tr('Proveedores', 'Suppliers'), value: counts.suppliers, sub: `${dataset.productSuppliers.length} ${tr('enlaces', 'links')}`, nav: 'suppliers' as ModuleId },
          { label: tr('Clientes', 'Clients'), value: counts.clients, sub: `${dataset.clientGroups.length} ${tr('grupos', 'groups')}`, nav: 'commercial' as ModuleId },
          { label: tr('Tiendas', 'Stores'), value: counts.stores, sub: tr('Establecimientos', 'Locations'), nav: 'commercial' as ModuleId },
          { label: tr('Distribuidores', 'Distributors'), value: counts.distributors, sub: tr('Canales B2B', 'B2B channels'), nav: 'commercial' as ModuleId },
          { label: tr('Vendedores', 'Sales reps'), value: counts.sellers, sub: tr('Equipo comercial', 'Sales team'), nav: 'commercial' as ModuleId },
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
            <h2 className="text-base font-semibold text-slate-900">
              {tr('Estado e Integridad del Catálogo', 'Catalog Health & Integrity')}
            </h2>
            <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
              {quality.integrityPct}% {tr('íntegro', 'complete')}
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
              <span className="text-slate-600">{tr('Activos / Inactivos', 'Active / Inactive')}</span>
              <span className="font-mono text-slate-900 tabular-nums">
                {counts.activeProducts} / {counts.inactiveProducts}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">{tr('Descatalogados', 'Discontinued')}</span>
              <span className="font-mono text-slate-900 tabular-nums">{counts.discontinuedProducts}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">{tr('Sin categoría asignada', 'Uncategorized')}</span>
              <span className="font-mono text-amber-700 tabular-nums">{quality.uncategorizedProducts.length}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">{tr('Sin proveedor vinculado', 'No supplier linked')}</span>
              <span className="font-mono text-amber-700 tabular-nums">{quality.productsWithoutSupplier.length}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">{tr('Sin referencia o SKU', 'Missing SKU or ref')}</span>
              <span className="font-mono text-rose-700 tabular-nums">{quality.productsWithoutSkuOrRef.length}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600">{tr('Fichas incompletas', 'Incomplete sheets')}</span>
              <span className="font-mono text-rose-700 tabular-nums">{quality.incompleteProducts.length}</span>
            </div>
          </div>
        </div>

        {/* Data Quality Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {tr('Alertas de Calidad de Datos', 'Data Quality Alerts')}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('quality_reports')}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                {tr('Ver auditoría', 'View audit')} <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {quality.totalIssues === 0 ? (
              <p className="text-sm text-slate-500 py-6">
                {tr(
                  'No se detectan incidencias críticas en el catálogo actual.',
                  'No critical issues detected in the current catalog.'
                )}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {quality.uncategorizedProducts.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.uncategorizedProducts.length}</strong>{' '}
                      {tr('productos sin categoría asignada.', 'products without an assigned category.')}
                    </span>
                  </li>
                )}
                {quality.productsWithoutSupplier.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.productsWithoutSupplier.length}</strong>{' '}
                      {tr('productos sin proveedor vinculado.', 'products without a linked supplier.')}
                    </span>
                  </li>
                )}
                {quality.productsWithoutSkuOrRef.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.productsWithoutSkuOrRef.length}</strong>{' '}
                      {tr('productos sin SKU o referencia interna.', 'products missing SKU or internal ref.')}
                    </span>
                  </li>
                )}
                {quality.incompleteProducts.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.incompleteProducts.length}</strong>{' '}
                      {tr('fichas con campos obligatorios incompletos.', 'sheets with incomplete required fields.')}
                    </span>
                  </li>
                )}
                {(quality.duplicateSkus.length > 0 || quality.duplicateRefs.length > 0) && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      {tr(
                        `Duplicados detectados: ${quality.duplicateSkus.length} SKU / ${quality.duplicateRefs.length} referencias.`,
                        `Duplicates detected: ${quality.duplicateSkus.length} SKU / ${quality.duplicateRefs.length} refs.`
                      )}
                    </span>
                  </li>
                )}
                {quality.clientsWithoutSeller.length > 0 && (
                  <li className="py-2.5 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span className="text-slate-700">
                      <strong className="tabular-nums">{quality.clientsWithoutSeller.length}</strong>{' '}
                      {tr('clientes sin vendedor responsable.', 'clients without an assigned sales rep.')}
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
            <h2 className="text-base font-semibold text-slate-900">
              {tr('Últimas Modificaciones', 'Recent Activity')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('quality_reports')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
            >
              {tr('Histórico completo', 'Full history')}
            </button>
          </div>
          {latestLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">
              {tr('Aún no hay actividad registrada.', 'No recorded activity yet.')}
            </p>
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
          { title: tr('Productos por Categoría', 'Products by Category'), data: chartByCategory, color: '#0f172a' },
          { title: tr('Productos por Marca', 'Products by Brand'), data: chartByBrand, color: '#1d4ed8' },
          { title: tr('Referencias por Proveedor', 'Items by Supplier'), data: chartBySupplier, color: '#0369a1' },
        ].map((chart) => (
          <div key={chart.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">{chart.title}</h3>
            {chart.data.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-xs text-slate-400">
                {tr('Sin datos suficientes para graficar', 'Not enough data to chart')}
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
          <h2 className="text-base font-semibold text-slate-900">
            {tr('Últimos Productos Creados', 'Latest Created Products')}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('products')}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            {tr('Ir al catálogo maestro', 'Go to master catalog')}
          </button>
        </div>
        {latestCreated.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm text-slate-500">
              {tr(
                'Todavía no has dado de alta productos en CatalogLab.',
                'You have not created any products in CatalogLab yet.'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{tr('Producto', 'Product')}</th>
                  <th className="py-3 px-4">{tr('SKU / Ref', 'SKU / Ref')}</th>
                  <th className="py-3 px-4">{tr('Estado', 'Status')}</th>
                  <th className="py-3 px-4 text-right">{tr('Precio venta', 'Sale price')}</th>
                  <th className="py-3 px-4 text-right">{tr('Margen', 'Margin')}</th>
                  <th className="py-3 px-4 text-right">{tr('Fecha alta', 'Created')}</th>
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
