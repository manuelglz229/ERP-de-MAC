import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  Search,
  Store as StoreIcon,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type {
  CatalogDataset,
  Client,
  ClientGroup,
  Distributor,
  Seller,
  Store,
} from '../../types/catalog';
import {
  CLIENT_TYPES,
  COMMERCIAL_ZONES,
  COUNTRIES,
  DISTRIBUTION_ZONES,
  OPENING_HOURS,
  PAYMENT_TERMS,
  PROVINCES_ES,
  STORE_TYPES,
} from '../../constants/catalogOptions';
import { ConsistentSelect } from '../ui/ConsistentSelect';
import { ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { MultiSelectChips } from '../ui/MultiSelectChips';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface CommercialNetworkViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

type NetTab = 'clients' | 'stores' | 'distributors' | 'groups' | 'sellers';

export const CommercialNetworkView: React.FC<CommercialNetworkViewProps> = ({
  dataset,
  onRefresh,
}) => {
  const [tab, setTab] = useState<NetTab>('clients');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [sellerFilter, setSellerFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);

  // Selected entity for quick inspection
  const [inspectSellerId, setInspectSellerId] = useState<string | null>(null);
  const [inspectGroupId, setInspectGroupId] = useState<string | null>(null);

  // Forms
  const [editId, setEditId] = useState<string | null>(null);
  const [clientForm, setClientForm] = useState<Omit<Client, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>({
    tradeName: '',
    legalName: '',
    clientCode: '',
    taxId: '',
    country: 'España',
    province: '',
    city: '',
    phone: '',
    email: '',
    contactName: '',
    clientType: 'Empresa',
    paymentTerms: '30 días',
    discountPct: 0,
    status: 'active',
  });
  const [storeForm, setStoreForm] = useState<Omit<Store, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>({
    tradeName: '',
    address: '',
    city: '',
    province: '',
    country: 'España',
    phone: '',
    email: '',
    openingHours: '',
    storeType: 'Tienda Propia',
    parentCompany: '',
    commercialGroup: '',
    chainName: '',
    status: 'active',
  });
  const [distForm, setDistForm] = useState<Omit<Distributor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>({
    tradeName: '',
    legalName: '',
    taxId: '',
    contactName: '',
    email: '',
    phone: '',
    distributionZones: [],
    countries: [],
    geographicCoverage: '',
    brandIds: [],
    productIds: [],
    discountPct: 15,
    commercialConditions: '',
    status: 'active',
  });
  const [groupForm, setGroupForm] = useState<Omit<ClientGroup, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>({
    name: '',
    groupType: 'sector',
    description: '',
    discountPct: 0,
  });
  const [sellerForm, setSellerForm] = useState<Omit<Seller, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>({
    sellerCode: '',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    commercialZone: '',
    provinces: [],
    territories: [],
    status: 'active',
  });

  const sellerMap = useMemo(
    () => new Map(dataset.sellers.map((s) => [s.id, `${s.firstName} ${s.lastName}`])),
    [dataset.sellers]
  );
  const groupMap = useMemo(
    () => new Map(dataset.clientGroups.map((g) => [g.id, g.name])),
    [dataset.clientGroups]
  );
  const tariffMap = useMemo(
    () => new Map(dataset.tariffs.map((t) => [t.id, t.name])),
    [dataset.tariffs]
  );

  const openCreate = () => {
    setEditId(null);
    if (tab === 'clients') {
      setClientForm({
        tradeName: '',
        legalName: '',
        clientCode: `CLI-${dataset.clients.length + 101}`,
        taxId: '',
        country: 'España',
        province: '',
        city: '',
        phone: '',
        email: '',
        contactName: '',
        clientType: 'Empresa',
        paymentTerms: '30 días',
        discountPct: 0,
        status: 'active',
      });
    } else if (tab === 'stores') {
      setStoreForm({
        tradeName: '',
        address: '',
        city: '',
        province: '',
        country: 'España',
        phone: '',
        email: '',
        openingHours: '',
        storeType: 'Showroom',
        parentCompany: '',
        commercialGroup: '',
        chainName: '',
        status: 'active',
      });
    } else if (tab === 'distributors') {
      setDistForm({
        tradeName: '',
        legalName: '',
        taxId: '',
        contactName: '',
        email: '',
        phone: '',
        distributionZones: [],
        countries: ['España'],
        geographicCoverage: '',
        brandIds: [],
        productIds: [],
        discountPct: 15,
        commercialConditions: '',
        status: 'active',
      });
    } else if (tab === 'groups') {
      setGroupForm({ name: '', groupType: 'sector', description: '', discountPct: 0 });
    } else {
      setSellerForm({
        sellerCode: `VND-${String(dataset.sellers.length + 1).padStart(2, '0')}`,
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        commercialZone: '',
        provinces: [],
        territories: [],
        status: 'active',
      });
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'clients') {
      if (!clientForm.tradeName.trim()) return;
      if (editId) {
        await updateRecord('clients', editId, clientForm, clientForm.tradeName, 'Cliente actualizado');
      } else {
        await createRecord('clients', 'cli', clientForm, clientForm.tradeName, `Nuevo cliente: ${clientForm.tradeName}`);
      }
    } else if (tab === 'stores') {
      if (!storeForm.tradeName.trim()) return;
      if (editId) {
        await updateRecord('stores', editId, storeForm, storeForm.tradeName, 'Tienda actualizada');
      } else {
        await createRecord('stores', 'str', storeForm, storeForm.tradeName, `Nueva tienda: ${storeForm.tradeName}`);
      }
    } else if (tab === 'distributors') {
      if (!distForm.tradeName.trim()) return;
      const payload = {
        ...distForm,
        distributionZones: distForm.distributionZones || [],
        countries: distForm.countries || [],
      };
      if (editId) {
        await updateRecord('distributors', editId, payload, payload.tradeName, 'Distribuidor actualizado');
      } else {
        await createRecord('distributors', 'dst', payload, payload.tradeName, `Nuevo distribuidor: ${payload.tradeName}`);
      }
    } else if (tab === 'groups') {
      if (!groupForm.name.trim()) return;
      if (editId) {
        await updateRecord('clientGroups', editId, groupForm, groupForm.name, 'Grupo actualizado');
      } else {
        await createRecord('clientGroups', 'grp', groupForm, groupForm.name, `Nuevo grupo: ${groupForm.name}`);
      }
    } else {
      if (!sellerForm.firstName.trim()) return;
      const payload = {
        ...sellerForm,
        provinces: sellerForm.provinces || [],
      };
      const fullName = `${payload.firstName} ${payload.lastName}`;
      if (editId) {
        await updateRecord('sellers', editId, payload, fullName, 'Vendedor actualizado');
      } else {
        await createRecord('sellers', 'sel', payload, fullName, `Nuevo vendedor: ${fullName}`);
      }
    }
    setModalOpen(false);
    await onRefresh();
  };

  const handleQuickCreateGroup = async (name: string): Promise<string | null> => {
    const created = await createRecord(
      'clientGroups',
      'grp',
      { name, groupType: 'sector', discountPct: 0 },
      name,
      `Grupo creado al vuelo: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateTariff = async (name: string): Promise<string | null> => {
    const created = await createRecord(
      'tariffs',
      'tar',
      {
        name,
        tariffType: 'client_group',
        currency: dataset.workspace?.defaultCurrency || 'EUR',
        discountPct: 0,
        minPriceFloor: 0,
        active: true,
      },
      name,
      `Tarifa creada al vuelo: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateSeller = async (fullName: string): Promise<string | null> => {
    const parts = fullName.trim().split(/\s+/);
    const firstName = parts[0] || fullName;
    const lastName = parts.slice(1).join(' ') || 'Comercial';
    const sellerCode = `VND-${String(dataset.sellers.length + 1).padStart(2, '0')}`;
    const created = await createRecord(
      'sellers',
      'sel',
      {
        sellerCode,
        firstName,
        lastName,
        status: 'active',
        provinces: [],
      },
      fullName,
      `Vendedor creado al vuelo: ${fullName}`
    );
    await onRefresh();
    return created.id;
  };

  const q = search.trim().toLowerCase();

  const filteredClients = dataset.clients.filter(
    (c) =>
      (!q || c.tradeName.toLowerCase().includes(q) || (c.clientCode || '').toLowerCase().includes(q) || (c.taxId || '').toLowerCase().includes(q)) &&
      (cityFilter === 'all' || (c.city || '') === cityFilter) &&
      (sellerFilter === 'all' || (c.sellerId || '') === sellerFilter)
  );

  const filteredStores = dataset.stores.filter(
    (s) =>
      (!q || s.tradeName.toLowerCase().includes(q) || (s.chainName || '').toLowerCase().includes(q) || (s.city || '').toLowerCase().includes(q)) &&
      (cityFilter === 'all' || (s.city || '') === cityFilter) &&
      (sellerFilter === 'all' || (s.sellerId || '') === sellerFilter)
  );

  const filteredDistributors = dataset.distributors.filter(
    (d) =>
      (!q || d.tradeName.toLowerCase().includes(q) || (d.geographicCoverage || '').toLowerCase().includes(q)) &&
      (sellerFilter === 'all' || (d.sellerId || '') === sellerFilter)
  );

  const cities = Array.from(
    new Set([
      ...dataset.clients.map((c) => c.city).filter(Boolean),
      ...dataset.stores.map((s) => s.city).filter(Boolean),
    ])
  ) as string[];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Red Comercial y Clientes</h1>
          <p className="text-sm text-slate-500 mt-1">
            Clientes, tiendas y establecimientos, distribuidores, grupos comerciales y vendedores
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {tab === 'clients'
            ? 'Nuevo cliente'
            : tab === 'stores'
              ? 'Nueva tienda'
              : tab === 'distributors'
                ? 'Nuevo distribuidor'
                : tab === 'groups'
                  ? 'Nuevo grupo'
                  : 'Nuevo vendedor'}
        </button>
      </div>

      {/* Tabs */}
      <ModuleGuideBanner
        title="Cómo organiza una empresa su red de ventas"
        summary="La red comercial conecta a tus vendedores con clientes B2B, tiendas físicas y distribuidores. Agrupar clientes permite aplicar tarifas y descuentos masivos en segundos."
        takeaways={[
          'Grupos de clientes: Segmentan por sector o volumen (ej. Hostelería, Grandes Cuentas) para heredar tarifa.',
          'Cartera de vendedores: Cada comercial tiene zonas o provincias asignadas para seguimiento de objetivos.',
          'Creación al vuelo: Si al crear un cliente falta su vendedor, grupo o tarifa, créalos desde el propio selector.',
        ]}
      />

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['clients', `Clientes (${dataset.clients.length})`],
            ['stores', `Tiendas (${dataset.stores.length})`],
            ['distributors', `Distribuidores (${dataset.distributors.length})`],
            ['groups', `Grupos (${dataset.clientGroups.length})`],
            ['sellers', `Vendedores (${dataset.sellers.length})`],
          ] as [NetTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, código, cadena o localidad..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">Todas las localidades</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={sellerFilter}
          onChange={(e) => setSellerFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">Todos los vendedores</option>
          {dataset.sellers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.firstName} {s.lastName}
            </option>
          ))}
        </select>
      </div>

      {/* Content */}
      {tab === 'clients' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">CIF/NIF</th>
                  <th className="py-3 px-4">Ubicación</th>
                  <th className="py-3 px-4">Grupo / Tarifa</th>
                  <th className="py-3 px-4">Vendedor</th>
                  <th className="py-3 px-4 text-right">Dto.</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{c.tradeName}</p>
                      <p className="text-xs text-slate-500 font-mono">{c.clientCode || '—'} · {c.clientType || '—'}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{c.taxId || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {c.city || '—'}, {c.province || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {c.groupId ? groupMap.get(c.groupId) : 'Sin grupo'} · {c.tariffId ? tariffMap.get(c.tariffId) : 'Estándar'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {c.sellerId ? sellerMap.get(c.sellerId) : <span className="text-amber-700">Sin asignar</span>}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.discountPct || 0}%</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditId(c.id);
                          setClientForm({ ...c });
                          setModalOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteRecord('clients', c.id, c.tradeName).then(onRefresh)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'stores' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStores.map((s) => (
            <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <StoreIcon className="w-4 h-4 text-slate-500 shrink-0" />
                  <h3 className="font-semibold text-slate-900 truncate">{s.tradeName}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(s.id);
                      setStoreForm({ ...s });
                      setModalOpen(true);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRecord('stores', s.id, s.tradeName).then(onRefresh)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600">{s.address || '—'} · {s.city || '—'}, {s.province || '—'}</p>
              <p className="text-xs text-slate-500">
                Cadena: <strong className="text-slate-700">{s.chainName || 'Independiente'}</strong> · Matriz: {s.parentCompany || '—'}
              </p>
              <p className="text-xs text-slate-500">
                Horario: {s.openingHours || '—'} · Vendedor: {s.sellerId ? sellerMap.get(s.sellerId) : '—'}
              </p>
            </div>
          ))}
        </div>
      )}

      {tab === 'distributors' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDistributors.map((d) => (
            <div key={d.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-900">{d.tradeName}</h3>
                  <p className="text-xs text-slate-500">{d.legalName || '—'} · NIF: {d.taxId || '—'}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditId(d.id);
                      setDistForm({ ...d });
                      setModalOpen(true);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRecord('distributors', d.id, d.tradeName).then(onRefresh)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                Zonas: {(d.distributionZones || []).join(', ') || '—'} · Países: {(d.countries || []).join(', ') || '—'}
              </p>
              <p className="text-xs text-slate-500">
                Marcas: {(d.brandIds || []).length} · Productos distribuidos: {(d.productIds || []).length} · Dto.: {d.discountPct || 0}%
              </p>
              {d.commercialConditions && <p className="text-xs text-slate-600">{d.commercialConditions}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {dataset.clientGroups.map((g) => {
              const members = dataset.clients.filter((c) => c.groupId === g.id);
              return (
                <div
                  key={g.id}
                  onClick={() => setInspectGroupId(g.id)}
                  className={`bg-white border rounded-xl p-5 cursor-pointer space-y-2 ${
                    inspectGroupId === g.id ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-slate-500" />
                      <h3 className="font-semibold text-slate-900">{g.name}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteRecord('clientGroups', g.id, g.name).then(onRefresh);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Tipo: {g.groupType} · Descuento: {g.discountPct || 0}% · <strong className="tabular-nums">{members.length} integrantes</strong>
                  </p>
                  {g.description && <p className="text-xs text-slate-600">{g.description}</p>}
                </div>
              );
            })}
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Integrantes del grupo seleccionado</h3>
            {!inspectGroupId ? (
              <p className="text-xs text-slate-500">Haz clic en un grupo para ver sus clientes asignados.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {dataset.clients
                  .filter((c) => c.groupId === inspectGroupId)
                  .map((c) => (
                    <li key={c.id} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-900">{c.tradeName}</span>
                      <span className="text-xs text-slate-500">{c.city || '—'}</span>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'sellers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            {dataset.sellers.map((s) => {
              const cliCount = dataset.clients.filter((c) => c.sellerId === s.id).length;
              const strCount = dataset.stores.filter((st) => st.sellerId === s.id).length;
              const dstCount = dataset.distributors.filter((d) => d.sellerId === s.id).length;
              return (
                <div
                  key={s.id}
                  onClick={() => setInspectSellerId(s.id)}
                  className={`bg-white border rounded-xl p-4 cursor-pointer flex items-center justify-between gap-4 ${
                    inspectSellerId === s.id ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserCheck className="w-5 h-5 text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {s.firstName} {s.lastName} <span className="text-xs font-mono text-slate-500">({s.sellerCode})</span>
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        Zona: {s.commercialZone || '—'} · Provincias: {(s.provinces || []).join(', ') || '—'}
                      </p>
                      <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                        Cartera: {cliCount} clientes · {strCount} tiendas · {dstCount} distribuidores
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditId(s.id);
                        setSellerForm({ ...s });
                        setModalOpen(true);
                      }}
                      className="p-1.5 text-slate-500 hover:text-slate-900"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteRecord('sellers', s.id, `${s.firstName} ${s.lastName}`).then(onRefresh);
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Cartera asignada al vendedor</h3>
            {!inspectSellerId ? (
              <p className="text-xs text-slate-500">Selecciona un vendedor para consultar sus clientes, tiendas y distribuidores.</p>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Clientes</p>
                  {dataset.clients
                    .filter((c) => c.sellerId === inspectSellerId)
                    .map((c) => (
                      <p key={c.id} className="py-1 text-slate-800 border-b border-slate-100">{c.tradeName} · {c.city || '—'}</p>
                    ))}
                </div>
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Tiendas</p>
                  {dataset.stores
                    .filter((st) => st.sellerId === inspectSellerId)
                    .map((st) => (
                      <p key={st.id} className="py-1 text-slate-800 border-b border-slate-100">{st.tradeName} · {st.city || '—'}</p>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? 'Editar registro comercial' : 'Nuevo registro comercial'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {tab === 'clients' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nombre comercial *</label>
                <input type="text" required value={clientForm.tradeName} onChange={(e) => setClientForm({ ...clientForm, tradeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Razón social</label>
                <input type="text" value={clientForm.legalName || ''} onChange={(e) => setClientForm({ ...clientForm, legalName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">CIF/NIF</label>
                <input type="text" value={clientForm.taxId || ''} onChange={(e) => setClientForm({ ...clientForm, taxId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de cliente</label>
                <ConsistentSelect
                  value={clientForm.clientType || ''}
                  onChange={(val) => setClientForm({ ...clientForm, clientType: val })}
                  options={CLIENT_TYPES}
                  placeholder="Selecciona tipo..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">País</label>
                <ConsistentSelect
                  value={clientForm.country || ''}
                  onChange={(val) => setClientForm({ ...clientForm, country: val })}
                  options={COUNTRIES}
                  placeholder="Selecciona país..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Provincia</label>
                <ConsistentSelect
                  value={clientForm.province || ''}
                  onChange={(val) => setClientForm({ ...clientForm, province: val })}
                  options={PROVINCES_ES}
                  placeholder="Selecciona provincia..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Localidad</label>
                <input type="text" value={clientForm.city || ''} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={clientForm.email || ''} onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Condiciones de pago</label>
                <ConsistentSelect
                  value={clientForm.paymentTerms || ''}
                  onChange={(val) => setClientForm({ ...clientForm, paymentTerms: val })}
                  options={PAYMENT_TERMS}
                  placeholder="Selecciona plazo..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Grupo de clientes</label>
                <SearchableCreatableSelect
                  value={clientForm.groupId || ''}
                  onChange={(val) => setClientForm({ ...clientForm, groupId: val })}
                  options={dataset.clientGroups.map((g) => ({
                    value: g.id,
                    label: g.name,
                    sublabel: `Dto. ${g.discountPct || 0}%`,
                  }))}
                  emptyOptionLabel="Sin grupo"
                  placeholder="Buscar o crear grupo..."
                  searchPlaceholder="Nombre del grupo..."
                  createLabel="Crear grupo"
                  onCreateNew={handleQuickCreateGroup}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tarifa asignada</label>
                <SearchableCreatableSelect
                  value={clientForm.tariffId || ''}
                  onChange={(val) => setClientForm({ ...clientForm, tariffId: val })}
                  options={dataset.tariffs.map((t) => ({
                    value: t.id,
                    label: t.name,
                    sublabel: `${t.discountPct || 0}% dto · ${t.currency}`,
                  }))}
                  emptyOptionLabel="Tarifa general"
                  placeholder="Buscar o crear tarifa..."
                  searchPlaceholder="Nombre de tarifa..."
                  createLabel="Crear tarifa"
                  onCreateNew={handleQuickCreateTariff}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendedor responsable</label>
                <SearchableCreatableSelect
                  value={clientForm.sellerId || ''}
                  onChange={(val) => setClientForm({ ...clientForm, sellerId: val })}
                  options={dataset.sellers.map((s) => ({
                    value: s.id,
                    label: `${s.firstName} ${s.lastName}`,
                    sublabel: `${s.sellerCode} · ${s.commercialZone || 'General'}`,
                  }))}
                  emptyOptionLabel="Sin asignar"
                  placeholder="Buscar o crear vendedor..."
                  searchPlaceholder="Nombre y apellidos..."
                  createLabel="Crear vendedor"
                  onCreateNew={handleQuickCreateSeller}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                <select value={clientForm.status} onChange={(e) => setClientForm({ ...clientForm, status: e.target.value as Client['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">Activo</option>
                  <option value="inactive">Inactivo</option>
                  <option value="archived">Archivado</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'stores' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nombre comercial *</label>
                <input type="text" required value={storeForm.tradeName} onChange={(e) => setStoreForm({ ...storeForm, tradeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de establecimiento</label>
                <ConsistentSelect
                  value={storeForm.storeType || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, storeType: val })}
                  options={STORE_TYPES}
                  placeholder="Selecciona tipo..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cadena / Grupo</label>
                <input type="text" value={storeForm.chainName || ''} onChange={(e) => setStoreForm({ ...storeForm, chainName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Empresa matriz</label>
                <input type="text" value={storeForm.parentCompany || ''} onChange={(e) => setStoreForm({ ...storeForm, parentCompany: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Dirección</label>
                <input type="text" value={storeForm.address || ''} onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Localidad</label>
                <input type="text" value={storeForm.city || ''} onChange={(e) => setStoreForm({ ...storeForm, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Provincia</label>
                <ConsistentSelect
                  value={storeForm.province || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, province: val })}
                  options={PROVINCES_ES}
                  placeholder="Selecciona provincia..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">País</label>
                <ConsistentSelect
                  value={storeForm.country || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, country: val })}
                  options={COUNTRIES}
                  placeholder="Selecciona país..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Horario comercial</label>
                <ConsistentSelect
                  value={storeForm.openingHours || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, openingHours: val })}
                  options={OPENING_HOURS}
                  placeholder="Selecciona horario..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendedor asignado</label>
                <SearchableCreatableSelect
                  value={storeForm.sellerId || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, sellerId: val })}
                  options={dataset.sellers.map((s) => ({
                    value: s.id,
                    label: `${s.firstName} ${s.lastName}`,
                    sublabel: s.sellerCode,
                  }))}
                  emptyOptionLabel="Sin asignar"
                  placeholder="Buscar o crear vendedor..."
                  createLabel="Crear vendedor"
                  onCreateNew={handleQuickCreateSeller}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                <select value={storeForm.status} onChange={(e) => setStoreForm({ ...storeForm, status: e.target.value as Store['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">Activa</option>
                  <option value="inactive">Inactiva</option>
                  <option value="archived">Archivada</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'distributors' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nombre comercial *</label>
                <input type="text" required value={distForm.tradeName} onChange={(e) => setDistForm({ ...distForm, tradeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">CIF/NIF</label>
                <input type="text" value={distForm.taxId || ''} onChange={(e) => setDistForm({ ...distForm, taxId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase" />
              </div>
              <MultiSelectChips
                label="Zonas de distribución"
                values={distForm.distributionZones || []}
                onChange={(next) => setDistForm({ ...distForm, distributionZones: next })}
                options={DISTRIBUTION_ZONES}
                placeholder="+ Seleccionar zona..."
              />
              <MultiSelectChips
                label="Países asignados"
                values={distForm.countries || []}
                onChange={(next) => setDistForm({ ...distForm, countries: next })}
                options={COUNTRIES}
                placeholder="+ Seleccionar país..."
              />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Descuento (%)</label>
                <input type="number" value={distForm.discountPct ?? 0} onChange={(e) => setDistForm({ ...distForm, discountPct: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendedor asignado</label>
                <SearchableCreatableSelect
                  value={distForm.sellerId || ''}
                  onChange={(val) => setDistForm({ ...distForm, sellerId: val })}
                  options={dataset.sellers.map((s) => ({
                    value: s.id,
                    label: `${s.firstName} ${s.lastName}`,
                    sublabel: s.sellerCode,
                  }))}
                  emptyOptionLabel="Sin asignar"
                  placeholder="Buscar o crear vendedor..."
                  createLabel="Crear vendedor"
                  onCreateNew={handleQuickCreateSeller}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                <select value={distForm.status} onChange={(e) => setDistForm({ ...distForm, status: e.target.value as Distributor['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">Activo</option>
                  <option value="inactive">Inactivo</option>
                  <option value="archived">Archivado</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Condiciones comerciales</label>
                <textarea rows={2} value={distForm.commercialConditions || ''} onChange={(e) => setDistForm({ ...distForm, commercialConditions: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
            </div>
          )}

          {tab === 'groups' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nombre del grupo *</label>
                <input type="text" required value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Criterio de agrupación</label>
                <select value={groupForm.groupType} onChange={(e) => setGroupForm({ ...groupForm, groupType: e.target.value as ClientGroup['groupType'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="sector">Por sector</option>
                  <option value="size">Por tamaño</option>
                  <option value="location">Por ubicación</option>
                  <option value="volume">Por volumen comercial</option>
                  <option value="stores">Grupo de tiendas</option>
                  <option value="distributors">Grupo de distribuidores</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tarifa por defecto</label>
                <SearchableCreatableSelect
                  value={groupForm.tariffId || ''}
                  onChange={(val) => setGroupForm({ ...groupForm, tariffId: val })}
                  options={dataset.tariffs.map((t) => ({
                    value: t.id,
                    label: t.name,
                    sublabel: `${t.discountPct || 0}% dto`,
                  }))}
                  emptyOptionLabel="Tarifa general"
                  placeholder="Buscar o crear tarifa..."
                  createLabel="Crear tarifa"
                  onCreateNew={handleQuickCreateTariff}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Descuento grupo (%)</label>
                <input type="number" value={groupForm.discountPct ?? 0} onChange={(e) => setGroupForm({ ...groupForm, discountPct: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
            </div>
          )}

          {tab === 'sellers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Código vendedor *</label>
                <input type="text" required value={sellerForm.sellerCode} onChange={(e) => setSellerForm({ ...sellerForm, sellerCode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Zona comercial</label>
                <ConsistentSelect
                  value={sellerForm.commercialZone || ''}
                  onChange={(val) => setSellerForm({ ...sellerForm, commercialZone: val })}
                  options={COMMERCIAL_ZONES}
                  placeholder="Selecciona zona..."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nombre *</label>
                <input type="text" required value={sellerForm.firstName} onChange={(e) => setSellerForm({ ...sellerForm, firstName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Apellidos *</label>
                <input type="text" required value={sellerForm.lastName} onChange={(e) => setSellerForm({ ...sellerForm, lastName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={sellerForm.email || ''} onChange={(e) => setSellerForm({ ...sellerForm, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
                <select value={sellerForm.status} onChange={(e) => setSellerForm({ ...sellerForm, status: e.target.value as Seller['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">Activo</option>
                  <option value="inactive">Inactivo</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <MultiSelectChips
                  label="Provincias asignadas"
                  values={sellerForm.provinces || []}
                  onChange={(next) => setSellerForm({ ...sellerForm, provinces: next })}
                  options={PROVINCES_ES}
                  placeholder="+ Añadir provincia..."
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              Guardar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
