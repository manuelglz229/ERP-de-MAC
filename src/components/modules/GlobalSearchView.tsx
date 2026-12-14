import React, { useMemo, useState } from 'react';
import { Bookmark, Plus, Search, Trash2 } from 'lucide-react';
import { createRecord, deleteRecord } from '../../services/catalogService';
import type { CatalogDataset } from '../../types/catalog';
import { useI18n } from '../../i18n/I18nContext';
import { formatCurrency } from '../../utils/formatters';
import { ModuleGuideBanner } from '../ui/DidacticComponents';

interface GlobalSearchViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

interface SearchHit {
  id: string;
  moduleKey: string;
  moduleLabel: string;
  title: string;
  subtitle: string;
  country?: string;
  status?: string;
  price?: number;
  currency?: string;
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({ dataset, onRefresh }) => {
  const { tr } = useI18n();
  const [queryText, setQueryText] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortOrder, setSortOrder] = useState<'title' | 'module' | 'price_desc'>('title');
  const [filterName, setFilterName] = useState('');
  const [selectedHits, setSelectedHits] = useState<Set<string>>(new Set());

  const brandMap = useMemo(() => new Map(dataset.brands.map((b) => [b.id, b.name])), [dataset.brands]);
  const catMap = useMemo(() => new Map(dataset.categories.map((c) => [c.id, c.name])), [dataset.categories]);

  const moduleOptions = useMemo(
    () => [
      { key: 'products', label: tr('Productos', 'Products') },
      { key: 'categories', label: tr('Categorías', 'Categories') },
      { key: 'brands', label: tr('Marcas', 'Brands') },
      { key: 'manufacturers', label: tr('Fabricantes', 'Manufacturers') },
      { key: 'suppliers', label: tr('Proveedores', 'Suppliers') },
      { key: 'clients', label: tr('Clientes', 'Clients') },
      { key: 'stores', label: tr('Tiendas', 'Stores') },
      { key: 'distributors', label: tr('Distribuidores', 'Distributors') },
      { key: 'sellers', label: tr('Vendedores', 'Sales Reps') },
    ],
    [tr]
  );

  const allHits = useMemo<SearchHit[]>(() => {
    const hits: SearchHit[] = [];

    dataset.products.forEach((p) => {
      hits.push({
        id: `prd_${p.id}`,
        moduleKey: 'products',
        moduleLabel: tr('Productos', 'Products'),
        title: p.name,
        subtitle: `SKU: ${p.sku || '—'} · Ref: ${p.internalRef || '—'} · EAN: ${p.ean13 || '—'} · ${
          p.brandId ? brandMap.get(p.brandId) : tr('Sin marca', 'No brand')
        } · ${p.categoryId ? catMap.get(p.categoryId) : tr('Sin categoría', 'Uncategorized')}`,
        country: p.originCountry,
        status: p.status,
        price: p.salePrice,
        currency: p.currency,
      });
    });

    dataset.categories.forEach((c) => {
      hits.push({
        id: `cat_${c.id}`,
        moduleKey: 'categories',
        moduleLabel: tr('Categorías', 'Categories'),
        title: c.name,
        subtitle: `${c.nodeType} · ${tr('Código', 'Code')}: ${c.code || '—'}`,
      });
    });

    dataset.brands.forEach((b) => {
      hits.push({
        id: `brd_${b.id}`,
        moduleKey: 'brands',
        moduleLabel: tr('Marcas', 'Brands'),
        title: b.name,
        subtitle: `${b.country || '—'} · ${b.contactEmail || '—'}`,
        country: b.country,
      });
    });

    dataset.manufacturers.forEach((m) => {
      hits.push({
        id: `mfg_${m.id}`,
        moduleKey: 'manufacturers',
        moduleLabel: tr('Fabricantes', 'Manufacturers'),
        title: m.name,
        subtitle: `${m.country || '—'} · ${m.contactName || '—'}`,
        country: m.country,
      });
    });

    dataset.suppliers.forEach((s) => {
      hits.push({
        id: `sup_${s.id}`,
        moduleKey: 'suppliers',
        moduleLabel: tr('Proveedores', 'Suppliers'),
        title: s.tradeName,
        subtitle: `${s.supplierCode || '—'} · ${s.taxId || '—'} · ${s.city || '—'}`,
        country: s.country,
        status: s.status,
      });
    });

    dataset.clients.forEach((c) => {
      hits.push({
        id: `cli_${c.id}`,
        moduleKey: 'clients',
        moduleLabel: tr('Clientes', 'Clients'),
        title: c.tradeName,
        subtitle: `${c.clientCode || '—'} · ${c.taxId || '—'} · ${c.province || '—'}`,
        country: c.country,
        status: c.status,
      });
    });

    dataset.stores.forEach((st) => {
      hits.push({
        id: `str_${st.id}`,
        moduleKey: 'stores',
        moduleLabel: tr('Tiendas', 'Stores'),
        title: st.tradeName,
        subtitle: `${st.chainName || '—'} · ${st.city || '—'}`,
        country: st.country,
        status: st.status,
      });
    });

    dataset.distributors.forEach((d) => {
      hits.push({
        id: `dst_${d.id}`,
        moduleKey: 'distributors',
        moduleLabel: tr('Distribuidores', 'Distributors'),
        title: d.tradeName,
        subtitle: `${(d.distributionZones || []).join(', ') || '—'} · ${d.taxId || '—'}`,
        country: d.countries?.[0],
        status: d.status,
      });
    });

    dataset.sellers.forEach((sl) => {
      hits.push({
        id: `sel_${sl.id}`,
        moduleKey: 'sellers',
        moduleLabel: tr('Vendedores', 'Sales Reps'),
        title: `${sl.firstName} ${sl.lastName}`,
        subtitle: `${sl.sellerCode} · ${sl.commercialZone || '—'} · ${sl.email || '—'}`,
        status: sl.status,
      });
    });

    return hits;
  }, [dataset, brandMap, catMap, tr]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const minP = minPrice ? Number(minPrice) : null;
    const maxP = maxPrice ? Number(maxPrice) : null;

    return allHits
      .filter((h) => {
        if (moduleFilter !== 'all' && h.moduleKey !== moduleFilter && h.moduleLabel !== moduleFilter) return false;
        if (statusFilter !== 'all' && h.status !== statusFilter) return false;
        if (countryFilter !== 'all' && (h.country || '') !== countryFilter) return false;
        if (categoryFilter !== 'all') {
          if (h.moduleKey !== 'products') return false;
          const prod = dataset.products.find((p) => `prd_${p.id}` === h.id);
          if (prod?.categoryId !== categoryFilter) return false;
        }
        if (brandFilter !== 'all') {
          if (h.moduleKey !== 'products') return false;
          const prod = dataset.products.find((p) => `prd_${p.id}` === h.id);
          if (prod?.brandId !== brandFilter) return false;
        }
        if (minP !== null && (h.price === undefined || h.price < minP)) return false;
        if (maxP !== null && (h.price === undefined || h.price > maxP)) return false;
        if (q) {
          return h.title.toLowerCase().includes(q) || h.subtitle.toLowerCase().includes(q);
        }
        return true;
      })
      .sort((a, b) => {
        if (sortOrder === 'module') return a.moduleLabel.localeCompare(b.moduleLabel);
        if (sortOrder === 'price_desc') return (b.price || 0) - (a.price || 0);
        return a.title.localeCompare(b.title);
      });
  }, [allHits, queryText, moduleFilter, statusFilter, countryFilter, categoryFilter, brandFilter, minPrice, maxPrice, sortOrder, dataset.products]);

  const countries = Array.from(new Set(allHits.map((h) => h.country).filter(Boolean))) as string[];

  const handleSaveFilter = async () => {
    if (!filterName.trim()) return;
    await createRecord(
      'savedFilters',
      'flt',
      {
        name: filterName.trim(),
        module: moduleFilter,
        criteria: { queryText, moduleFilter, statusFilter, countryFilter, categoryFilter, brandFilter, minPrice, maxPrice },
      },
      filterName.trim(),
      `${tr('Filtro favorito guardado', 'Saved favorite filter')}: ${filterName.trim()}`
    );
    setFilterName('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {tr('Buscador Global y Filtros', 'Global Search & Filters')}
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          {tr(
            'Localiza al instante productos, referencias, SKUs, EAN, marcas, proveedores, clientes, tiendas, distribuidores y vendedores',
            'Instantly find products, references, SKUs, EANs, brands, suppliers, clients, stores, distributors, and sales reps'
          )}
        </p>
      </div>

      <ModuleGuideBanner
        title={tr('Búsqueda transversal entre módulos', 'Cross-module search')}
        summary={tr(
          'En el día a día comercial, una llamada o pedido suele llegar solo con un código parcial, un NIF o un EAN. Este buscador cruza las 9 entidades a la vez.',
          'In daily operations, calls or orders often arrive with just a partial code, Tax ID, or EAN. This search queries all 9 entities simultaneously.'
        )}
        takeaways={[
          tr('Cruce instantáneo: busca por SKU, EAN-13, CIF/NIF, provincia, marca o código de vendedor.', 'Instant match: search by SKU, EAN-13, Tax ID, region, brand, or rep code.'),
          tr('Filtros combinables: acota por estado y rango de precios para preparar campañas.', 'Combinable filters: narrow down by status and price range for campaigns.'),
          tr('Vistas favoritas: guarda búsquedas recurrentes (ej. "Productos activos > 500 €") para un clic.', 'Saved views: bookmark recurring searches (e.g., "Active products > €500") for 1-click access.'),
        ]}
      />

      {dataset.savedFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">{tr('Filtros favoritos:', 'Saved filters:')}</span>
          {dataset.savedFilters.map((sf) => (
            <div key={sf.id} className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setQueryText(sf.criteria?.queryText || '');
                  setModuleFilter(sf.criteria?.moduleFilter || 'all');
                  setStatusFilter(sf.criteria?.statusFilter || 'all');
                  setCountryFilter(sf.criteria?.countryFilter || 'all');
                  setCategoryFilter(sf.criteria?.categoryFilter || 'all');
                  setBrandFilter(sf.criteria?.brandFilter || 'all');
                  setMinPrice(sf.criteria?.minPrice || '');
                  setMaxPrice(sf.criteria?.maxPrice || '');
                }}
                className="font-medium text-slate-800 hover:text-blue-700 inline-flex items-center gap-1"
              >
                <Bookmark className="w-3 h-3 text-blue-600" />
                {sf.name}
              </button>
              <button
                type="button"
                onClick={() => void deleteRecord('savedFilters', sf.id, sf.name).then(onRefresh)}
                className="text-slate-400 hover:text-rose-600 ml-1"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={tr('Buscar en toda la base de datos comercial...', 'Search across the entire commercial database...')}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
            <option value="all">{tr('Todos los módulos', 'All modules')}</option>
            {moduleOptions.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
            <option value="all">{tr('Cualquier estado', 'Any status')}</option>
            <option value="active">{tr('Activo', 'Active')}</option>
            <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
            <option value="discontinued">{tr('Descatalogado', 'Discontinued')}</option>
            <option value="archived">{tr('Archivado', 'Archived')}</option>
          </select>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="all">{tr('Todos los países', 'All countries')}</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="all">{tr('Categoría (prod.)', 'Category (prod.)')}</option>
            {dataset.categories.filter((c) => c.nodeType === 'category').map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="all">{tr('Marca (prod.)', 'Brand (prod.)')}</option>
            {dataset.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input type="number" placeholder={tr('Precio mín.', 'Min price')} value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
          <input type="number" placeholder={tr('Precio máx.', 'Max price')} value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="title">{tr('Orden: A-Z', 'Sort: A-Z')}</option>
            <option value="module">{tr('Orden: Módulo', 'Sort: Module')}</option>
            <option value="price_desc">{tr('Orden: Precio desc.', 'Sort: Price desc.')}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <span className="text-xs text-slate-500 tabular-nums">
            {filtered.length} {tr('resultados', 'results')} · {selectedHits.size} {tr('seleccionados', 'selected')}
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              placeholder={tr('Guardar filtro como...', 'Save filter as...')}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() => void handleSaveFilter()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr('Guardar favorito', 'Save favorite')}
            </button>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {tr('No se encontraron registros que coincidan con la búsqueda.', 'No records matched your search criteria.')}
          </div>
        ) : (
          filtered.map((h) => (
            <label
              key={h.id}
              className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={selectedHits.has(h.id)}
                  onChange={() => {
                    const next = new Set(selectedHits);
                    if (next.has(h.id)) next.delete(h.id);
                    else next.add(h.id);
                    setSelectedHits(next);
                  }}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-blue-700">{h.moduleLabel}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-sm font-semibold text-slate-900 truncate">{h.title}</span>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{h.subtitle}</p>
                </div>
              </div>
              <div className="text-right shrink-0">
                {h.price !== undefined && (
                  <p className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(h.price, h.currency)}
                  </p>
                )}
                {h.status && <p className="text-[11px] text-slate-500 capitalize">{h.status}</p>}
              </div>
            </label>
          ))
        )}
      </div>
    </div>
  );
};
