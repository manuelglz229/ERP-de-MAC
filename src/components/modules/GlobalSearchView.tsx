import React, { useMemo, useState } from 'react';
import { Bookmark, Plus, Search, Trash2 } from 'lucide-react';
import { createRecord, deleteRecord } from '../../services/catalogService';
import type { CatalogDataset } from '../../types/catalog';
import { formatCurrency } from '../../utils/formatters';
import { ModuleGuideBanner } from '../ui/DidacticComponents';

interface GlobalSearchViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

interface SearchHit {
  id: string;
  module: string;
  title: string;
  subtitle: string;
  country?: string;
  status?: string;
  price?: number;
  currency?: string;
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({ dataset, onRefresh }) => {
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

  const allHits = useMemo<SearchHit[]>(() => {
    const hits: SearchHit[] = [];

    dataset.products.forEach((p) => {
      hits.push({
        id: `prd_${p.id}`,
        module: 'Productos',
        title: p.name,
        subtitle: `SKU: ${p.sku || '—'} · Ref: ${p.internalRef || '—'} · EAN: ${p.ean13 || '—'} · ${
          p.brandId ? brandMap.get(p.brandId) : 'Sin marca'
        } · ${p.categoryId ? catMap.get(p.categoryId) : 'Sin categoría'}`,
        country: p.originCountry,
        status: p.status,
        price: p.salePrice,
        currency: p.currency,
      });
    });

    dataset.categories.forEach((c) => {
      hits.push({
        id: `cat_${c.id}`,
        module: 'Categorías',
        title: c.name,
        subtitle: `${c.nodeType} · Código: ${c.code || '—'}`,
      });
    });

    dataset.brands.forEach((b) => {
      hits.push({
        id: `brd_${b.id}`,
        module: 'Marcas',
        title: b.name,
        subtitle: `${b.country || '—'} · ${b.contactEmail || '—'}`,
        country: b.country,
      });
    });

    dataset.manufacturers.forEach((m) => {
      hits.push({
        id: `mfg_${m.id}`,
        module: 'Fabricantes',
        title: m.name,
        subtitle: `${m.country || '—'} · ${m.contactName || '—'}`,
        country: m.country,
      });
    });

    dataset.suppliers.forEach((s) => {
      hits.push({
        id: `sup_${s.id}`,
        module: 'Proveedores',
        title: s.tradeName,
        subtitle: `${s.supplierCode || '—'} · ${s.taxId || '—'} · ${s.city || '—'}`,
        country: s.country,
        status: s.status,
      });
    });

    dataset.clients.forEach((c) => {
      hits.push({
        id: `cli_${c.id}`,
        module: 'Clientes',
        title: c.tradeName,
        subtitle: `${c.clientCode || '—'} · ${c.taxId || '—'} · ${c.province || '—'}`,
        country: c.country,
        status: c.status,
      });
    });

    dataset.stores.forEach((st) => {
      hits.push({
        id: `str_${st.id}`,
        module: 'Tiendas',
        title: st.tradeName,
        subtitle: `${st.chainName || '—'} · ${st.city || '—'}`,
        country: st.country,
        status: st.status,
      });
    });

    dataset.distributors.forEach((d) => {
      hits.push({
        id: `dst_${d.id}`,
        module: 'Distribuidores',
        title: d.tradeName,
        subtitle: `${(d.distributionZones || []).join(', ') || '—'} · ${d.taxId || '—'}`,
        country: d.countries?.[0],
        status: d.status,
      });
    });

    dataset.sellers.forEach((sl) => {
      hits.push({
        id: `sel_${sl.id}`,
        module: 'Vendedores',
        title: `${sl.firstName} ${sl.lastName}`,
        subtitle: `${sl.sellerCode} · ${sl.commercialZone || '—'} · ${sl.email || '—'}`,
        status: sl.status,
      });
    });

    return hits;
  }, [dataset, brandMap, catMap]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const minP = minPrice ? Number(minPrice) : null;
    const maxP = maxPrice ? Number(maxPrice) : null;

    return allHits
      .filter((h) => {
        if (moduleFilter !== 'all' && h.module !== moduleFilter) return false;
        if (statusFilter !== 'all' && h.status !== statusFilter) return false;
        if (countryFilter !== 'all' && (h.country || '') !== countryFilter) return false;
        if (categoryFilter !== 'all') {
          if (h.module !== 'Productos') return false;
          const prod = dataset.products.find((p) => `prd_${p.id}` === h.id);
          if (prod?.categoryId !== categoryFilter) return false;
        }
        if (brandFilter !== 'all') {
          if (h.module !== 'Productos') return false;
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
        if (sortOrder === 'module') return a.module.localeCompare(b.module);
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
      `Filtro favorito guardado: ${filterName.trim()}`
    );
    setFilterName('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Buscador Global y Filtros</h1>
        <p className="text-sm text-slate-500 mt-1">
          Localiza al instante productos, referencias, SKUs, EAN, marcas, proveedores, clientes, tiendas, distribuidores y vendedores
        </p>
      </div>

      <ModuleGuideBanner
        title="Búsqueda transversal entre módulos"
        summary="En el día a día comercial, una llamada o pedido suele llegar solo con un código parcial, un NIF o un EAN. Este buscador cruza las 9 entidades a la vez."
        takeaways={[
          'Cruce instantáneo: busca por SKU, EAN-13, CIF/NIF, provincia, marca o código de vendedor.',
          'Filtros combinables: acota por estado y rango de precios para preparar campañas.',
          'Vistas favoritas: guarda búsquedas recurrentes (ej. "Productos activos > 500 €") para un clic.',
        ]}
      />

      {/* Saved Filters */}
      {dataset.savedFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Filtros favoritos:</span>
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

      {/* Search & Combinable Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Buscar en toda la base de datos comercial..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
            <option value="all">Todos los módulos</option>
            {['Productos', 'Categorías', 'Marcas', 'Fabricantes', 'Proveedores', 'Clientes', 'Tiendas', 'Distribuidores', 'Vendedores'].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg">
            <option value="all">Cualquier estado</option>
            <option value="active">Activo</option>
            <option value="inactive">Inactivo</option>
            <option value="discontinued">Descatalogado</option>
            <option value="archived">Archivado</option>
          </select>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="all">Todos los países</option>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="all">Categoría (prod.)</option>
            {dataset.categories.filter((c) => c.nodeType === 'category').map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="all">Marca (prod.)</option>
            {dataset.brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input type="number" placeholder="Precio mín." value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
          <input type="number" placeholder="Precio máx." value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono" />
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value as typeof sortOrder)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg">
            <option value="title">Orden: A-Z</option>
            <option value="module">Orden: Módulo</option>
            <option value="price_desc">Orden: Precio desc.</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <span className="text-xs text-slate-500 tabular-nums">
            {filtered.length} resultados · {selectedHits.size} seleccionados
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              placeholder="Guardar filtro como..."
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="button"
              onClick={() => void handleSaveFilter()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg"
            >
              <Plus className="w-3.5 h-3.5" />
              Guardar favorito
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No se encontraron registros que coincidan con la búsqueda.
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
                    <span className="text-xs font-medium text-blue-700">{h.module}</span>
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
