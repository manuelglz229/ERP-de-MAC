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
  toLocalizedOptions,
  translateCatalogOption,
} from '../../constants/catalogOptions';
import { useI18n } from '../../i18n/I18nContext';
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

const safeStr = (val: unknown, maxLen: number): string =>
  typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

const clampNum = (val: unknown, min: number, max: number, fallback = 0): number => {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
};

export const CommercialNetworkView: React.FC<CommercialNetworkViewProps> = ({
  dataset,
  onRefresh,
}) => {
  const { lang, tr } = useI18n();
  const [tab, setTab] = useState<NetTab>('clients');
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('all');
  const [sellerFilter, setSellerFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);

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

  const localizedClientTypes = useMemo(() => toLocalizedOptions(CLIENT_TYPES, lang), [lang]);
  const localizedCountries = useMemo(() => toLocalizedOptions(COUNTRIES, lang), [lang]);
  const localizedProvinces = useMemo(() => toLocalizedOptions(PROVINCES_ES, lang), [lang]);
  const localizedPaymentTerms = useMemo(() => toLocalizedOptions(PAYMENT_TERMS, lang), [lang]);
  const localizedStoreTypes = useMemo(() => toLocalizedOptions(STORE_TYPES, lang), [lang]);
  const localizedOpeningHours = useMemo(() => toLocalizedOptions(OPENING_HOURS, lang), [lang]);
  const localizedDistZones = useMemo(() => toLocalizedOptions(DISTRIBUTION_ZONES, lang), [lang]);
  const localizedCommercialZones = useMemo(() => toLocalizedOptions(COMMERCIAL_ZONES, lang), [lang]);

  const GROUP_TYPE_LABELS: Record<ClientGroup['groupType'], string> = {
    sector: tr('Por sector', 'By sector'),
    size: tr('Por tamaño', 'By company size'),
    location: tr('Por ubicación', 'By location'),
    volume: tr('Por volumen comercial', 'By purchase volume'),
    stores: tr('Grupo de tiendas', 'Store group'),
    distributors: tr('Grupo de distribuidores', 'Distributor group'),
  };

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
    setActionError('');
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
    setActionError('');
    setSaving(true);
    try {
      if (tab === 'clients') {
        const tradeName = safeStr(clientForm.tradeName, 180);
        if (!tradeName) {
          setActionError(tr('El nombre comercial del cliente es obligatorio.', 'Client trade name is required.'));
          return;
        }
        const payload = {
          clientCode: safeStr(clientForm.clientCode, 48),
          legalName: safeStr(clientForm.legalName, 200),
          tradeName,
          taxId: safeStr(clientForm.taxId, 48),
          fiscalAddress: safeStr(clientForm.fiscalAddress, 300),
          commercialAddress: safeStr(clientForm.commercialAddress, 300),
          country: safeStr(clientForm.country, 100),
          province: safeStr(clientForm.province, 100),
          city: safeStr(clientForm.city, 100),
          phone: safeStr(clientForm.phone, 64),
          email: safeStr(clientForm.email, 160),
          website: safeStr(clientForm.website, 300),
          contactName: safeStr(clientForm.contactName, 160),
          clientType: safeStr(clientForm.clientType, 80),
          businessActivity: safeStr(clientForm.businessActivity, 160),
          paymentTerms: safeStr(clientForm.paymentTerms, 160),
          commercialConditions: safeStr(clientForm.commercialConditions, 500),
          tariffId: safeStr(clientForm.tariffId, 128),
          groupId: safeStr(clientForm.groupId, 128),
          discountPct: clampNum(clientForm.discountPct, 0, 100, 0),
          sellerId: safeStr(clientForm.sellerId, 128),
          notes: safeStr(clientForm.notes, 2000),
          status: (['active', 'inactive', 'archived'].includes(clientForm.status) ? clientForm.status : 'active') as Client['status'],
        };
        if (editId) {
          await updateRecord('clients', editId, payload, tradeName, tr('Cliente actualizado', 'Client updated'));
        } else {
          await createRecord('clients', 'cli', payload, tradeName, `${tr('Nuevo cliente', 'New client')}: ${tradeName}`);
        }
      } else if (tab === 'stores') {
        const tradeName = safeStr(storeForm.tradeName, 180);
        if (!tradeName) {
          setActionError(tr('El nombre comercial de la tienda es obligatorio.', 'Store trade name is required.'));
          return;
        }
        const payload = {
          tradeName,
          address: safeStr(storeForm.address, 300),
          city: safeStr(storeForm.city, 100),
          province: safeStr(storeForm.province, 100),
          country: safeStr(storeForm.country, 100),
          phone: safeStr(storeForm.phone, 64),
          email: safeStr(storeForm.email, 160),
          openingHours: safeStr(storeForm.openingHours, 160),
          storeType: safeStr(storeForm.storeType, 80),
          parentCompany: safeStr(storeForm.parentCompany, 180),
          commercialGroup: safeStr(storeForm.commercialGroup, 160),
          chainName: safeStr(storeForm.chainName, 160),
          sellerId: safeStr(storeForm.sellerId, 128),
          groupId: safeStr(storeForm.groupId, 128),
          status: (['active', 'inactive', 'archived'].includes(storeForm.status) ? storeForm.status : 'active') as Store['status'],
        };
        if (editId) {
          await updateRecord('stores', editId, payload, tradeName, tr('Tienda actualizada', 'Store updated'));
        } else {
          await createRecord('stores', 'str', payload, tradeName, `${tr('Nueva tienda', 'New store')}: ${tradeName}`);
        }
      } else if (tab === 'distributors') {
        const tradeName = safeStr(distForm.tradeName, 180);
        if (!tradeName) {
          setActionError(tr('El nombre comercial del distribuidor es obligatorio.', 'Distributor trade name is required.'));
          return;
        }
        const payload = {
          tradeName,
          legalName: safeStr(distForm.legalName, 200),
          taxId: safeStr(distForm.taxId, 48),
          contactName: safeStr(distForm.contactName, 160),
          email: safeStr(distForm.email, 160),
          phone: safeStr(distForm.phone, 64),
          distributionZones: (distForm.distributionZones || []).map((z) => safeStr(z, 80)).filter(Boolean).slice(0, 30),
          countries: (distForm.countries || []).map((c) => safeStr(c, 100)).filter(Boolean).slice(0, 30),
          geographicCoverage: safeStr(distForm.geographicCoverage, 500),
          brandIds: (distForm.brandIds || []).map((id) => safeStr(id, 128)).filter(Boolean).slice(0, 40),
          productIds: (distForm.productIds || []).map((id) => safeStr(id, 128)).filter(Boolean).slice(0, 80),
          discountPct: clampNum(distForm.discountPct, 0, 100, 0),
          commercialConditions: safeStr(distForm.commercialConditions, 1000),
          tariffId: safeStr(distForm.tariffId, 128),
          sellerId: safeStr(distForm.sellerId, 128),
          status: (['active', 'inactive', 'archived'].includes(distForm.status) ? distForm.status : 'active') as Distributor['status'],
        };
        if (editId) {
          await updateRecord('distributors', editId, payload, tradeName, tr('Distribuidor actualizado', 'Distributor updated'));
        } else {
          await createRecord('distributors', 'dst', payload, tradeName, `${tr('Nuevo distribuidor', 'New distributor')}: ${tradeName}`);
        }
      } else if (tab === 'groups') {
        const name = safeStr(groupForm.name, 160);
        if (!name) {
          setActionError(tr('El nombre del grupo es obligatorio.', 'Group name is required.'));
          return;
        }
        const payload = {
          name,
          groupType: (['sector', 'size', 'location', 'volume', 'stores', 'distributors'].includes(groupForm.groupType)
            ? groupForm.groupType
            : 'sector') as ClientGroup['groupType'],
          description: safeStr(groupForm.description, 1000),
          tariffId: safeStr(groupForm.tariffId, 128),
          discountPct: clampNum(groupForm.discountPct, 0, 100, 0),
        };
        if (editId) {
          await updateRecord('clientGroups', editId, payload, name, tr('Grupo actualizado', 'Group updated'));
        } else {
          await createRecord('clientGroups', 'grp', payload, name, `${tr('Nuevo grupo', 'New group')}: ${name}`);
        }
      } else {
        const sellerCode = safeStr(sellerForm.sellerCode, 48) || `VND-${String(dataset.sellers.length + 1).padStart(2, '0')}`;
        const firstName = safeStr(sellerForm.firstName, 100);
        const lastName = safeStr(sellerForm.lastName, 120);
        if (!firstName || !lastName) {
          setActionError(tr('El nombre y los apellidos del vendedor son obligatorios.', 'Sales rep first and last name are required.'));
          return;
        }
        const payload = {
          sellerCode,
          firstName,
          lastName,
          email: safeStr(sellerForm.email, 160),
          phone: safeStr(sellerForm.phone, 64),
          commercialZone: safeStr(sellerForm.commercialZone, 120),
          provinces: (sellerForm.provinces || []).map((p) => safeStr(p, 80)).filter(Boolean).slice(0, 25),
          territories: (sellerForm.territories || []).map((t) => safeStr(t, 80)).filter(Boolean).slice(0, 25),
          status: (sellerForm.status === 'inactive' ? 'inactive' : 'active') as Seller['status'],
        };
        const fullName = `${firstName} ${lastName}`;
        if (editId) {
          await updateRecord('sellers', editId, payload, fullName, tr('Vendedor actualizado', 'Sales rep updated'));
        } else {
          await createRecord('sellers', 'sel', payload, fullName, `${tr('Nuevo vendedor', 'New sales rep')}: ${fullName}`);
        }
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar el registro comercial.', 'Could not save commercial record.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (col: string, id: string, label: string) => {
    setActionError('');
    try {
      await deleteRecord(col, id, label);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo eliminar el registro.', 'Could not delete record.'));
    }
  };

  const handleQuickCreateGroup = async (rawName: string): Promise<string | null> => {
    const name = safeStr(rawName, 160);
    if (!name) return null;
    try {
      const created = await createRecord(
        'clientGroups',
        'grp',
        { name, groupType: 'sector', discountPct: 0 },
        name,
        `${tr('Grupo creado al vuelo', 'Quick-created group')}: ${name}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo crear el grupo.', 'Could not create group.'));
      return null;
    }
  };

  const handleQuickCreateTariff = async (rawName: string): Promise<string | null> => {
    const name = safeStr(rawName, 160);
    if (!name) return null;
    try {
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
        `${tr('Tarifa creada al vuelo', 'Quick-created rate list')}: ${name}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo crear la tarifa.', 'Could not create rate list.'));
      return null;
    }
  };

  const handleQuickCreateSeller = async (rawFullName: string): Promise<string | null> => {
    const fullName = safeStr(rawFullName, 200);
    if (!fullName) return null;
    const parts = fullName.split(/\s+/);
    const firstName = safeStr(parts[0] || fullName, 100);
    const lastName = safeStr(parts.slice(1).join(' ') || tr('Comercial', 'Sales Rep'), 120);
    const sellerCode = `VND-${String(dataset.sellers.length + 1).padStart(2, '0')}`;
    try {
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
        `${tr('Vendedor creado al vuelo', 'Quick-created sales rep')}: ${fullName}`
      );
      await onRefresh();
      return created.id;
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo crear el vendedor.', 'Could not create sales rep.'));
      return null;
    }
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
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Red Comercial y Clientes', 'Commercial Network & Clients')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Clientes, tiendas y establecimientos, distribuidores, grupos comerciales y vendedores',
              'Clients, retail stores & showrooms, distributors, commercial groups, and sales reps'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {tab === 'clients'
            ? tr('Nuevo cliente', 'New client')
            : tab === 'stores'
              ? tr('Nueva tienda', 'New store')
              : tab === 'distributors'
                ? tr('Nuevo distribuidor', 'New distributor')
                : tab === 'groups'
                  ? tr('Nuevo grupo', 'New group')
                  : tr('Nuevo vendedor', 'New sales rep')}
        </button>
      </div>

      {actionError && !modalOpen && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="font-semibold hover:underline shrink-0">
            {tr('Cerrar', 'Close')}
          </button>
        </div>
      )}

      {/* Tabs */}
      <ModuleGuideBanner
        title={tr('Cómo organiza una empresa su red de ventas', 'How a company structures its sales network')}
        summary={tr(
          'La red comercial conecta a tus vendedores con clientes B2B, tiendas físicas y distribuidores. Agrupar clientes permite aplicar tarifas y descuentos masivos en segundos.',
          'Your sales network connects sales reps with B2B clients, brick-and-mortar stores, and distributors. Grouping accounts applies rate lists and discounts in seconds.'
        )}
        takeaways={[
          tr('Grupos de clientes: Segmentan por sector o volumen (ej. Hostelería, Grandes Cuentas) para heredar tarifa.', 'Client groups: segment by sector or volume (e.g., HoReCa, Key Accounts) to inherit pricing.'),
          tr('Cartera de vendedores: Cada comercial tiene zonas o provincias asignadas para seguimiento de objetivos.', 'Sales rep portfolios: assign regions and provinces per rep for clear account ownership.'),
          tr('Creación al vuelo: Si al crear un cliente falta su vendedor, grupo o tarifa, créalos desde el propio selector.', 'On-the-fly creation: create a missing rep, group, or rate list right from the dropdown.'),
        ]}
      />

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['clients', `${tr('Clientes', 'Clients')} (${dataset.clients.length})`],
            ['stores', `${tr('Tiendas', 'Stores')} (${dataset.stores.length})`],
            ['distributors', `${tr('Distribuidores', 'Distributors')} (${dataset.distributors.length})`],
            ['groups', `${tr('Grupos', 'Groups')} (${dataset.clientGroups.length})`],
            ['sellers', `${tr('Vendedores', 'Sales Reps')} (${dataset.sellers.length})`],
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
            placeholder={tr('Buscar por nombre, código, cadena o localidad...', 'Search by name, code, chain, or city...')}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">{tr('Todas las localidades', 'All cities')}</option>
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
          <option value="all">{tr('Todos los vendedores', 'All sales reps')}</option>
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
                  <th className="py-3 px-4">{tr('Cliente', 'Client')}</th>
                  <th className="py-3 px-4">{tr('CIF/NIF', 'Tax ID')}</th>
                  <th className="py-3 px-4">{tr('Ubicación', 'Location')}</th>
                  <th className="py-3 px-4">{tr('Grupo / Tarifa', 'Group / Rate list')}</th>
                  <th className="py-3 px-4">{tr('Vendedor', 'Sales rep')}</th>
                  <th className="py-3 px-4 text-right">{tr('Dto.', 'Disc.')}</th>
                  <th className="py-3 px-4 text-right">{tr('Acciones', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClients.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{c.tradeName}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {c.clientCode || '—'} · {c.clientType ? translateCatalogOption(c.clientType, lang) : '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{c.taxId || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {c.city || '—'}, {c.province ? translateCatalogOption(c.province, lang) : '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {c.groupId ? groupMap.get(c.groupId) : tr('Sin grupo', 'No group')} · {c.tariffId ? tariffMap.get(c.tariffId) : tr('Estándar', 'Standard')}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">
                      {c.sellerId ? sellerMap.get(c.sellerId) : <span className="text-amber-700">{tr('Sin asignar', 'Unassigned')}</span>}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{c.discountPct || 0}%</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setActionError('');
                          setEditId(c.id);
                          setClientForm({
                            tradeName: c.tradeName,
                            legalName: c.legalName || '',
                            clientCode: c.clientCode || '',
                            taxId: c.taxId || '',
                            fiscalAddress: c.fiscalAddress || '',
                            commercialAddress: c.commercialAddress || '',
                            country: c.country || 'España',
                            province: c.province || '',
                            city: c.city || '',
                            phone: c.phone || '',
                            email: c.email || '',
                            website: c.website || '',
                            contactName: c.contactName || '',
                            clientType: c.clientType || 'Empresa',
                            businessActivity: c.businessActivity || '',
                            paymentTerms: c.paymentTerms || '30 días',
                            commercialConditions: c.commercialConditions || '',
                            tariffId: c.tariffId || '',
                            groupId: c.groupId || '',
                            discountPct: c.discountPct || 0,
                            sellerId: c.sellerId || '',
                            notes: c.notes || '',
                            status: c.status,
                          });
                          setModalOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete('clients', c.id, c.tradeName)}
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
                      setActionError('');
                      setEditId(s.id);
                      setStoreForm({
                        tradeName: s.tradeName,
                        address: s.address || '',
                        city: s.city || '',
                        province: s.province || '',
                        country: s.country || 'España',
                        phone: s.phone || '',
                        email: s.email || '',
                        openingHours: s.openingHours || '',
                        storeType: s.storeType || 'Tienda Propia',
                        parentCompany: s.parentCompany || '',
                        commercialGroup: s.commercialGroup || '',
                        chainName: s.chainName || '',
                        sellerId: s.sellerId || '',
                        groupId: s.groupId || '',
                        status: s.status,
                      });
                      setModalOpen(true);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete('stores', s.id, s.tradeName)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                {s.address || '—'} · {s.city || '—'}, {s.province ? translateCatalogOption(s.province, lang) : '—'}
              </p>
              <p className="text-xs text-slate-500">
                {tr('Cadena:', 'Chain:')} <strong className="text-slate-700">{s.chainName || tr('Independiente', 'Independent')}</strong> · {tr('Matriz:', 'Parent co.:')} {s.parentCompany || '—'}
              </p>
              <p className="text-xs text-slate-500">
                {tr('Horario:', 'Hours:')} {s.openingHours ? translateCatalogOption(s.openingHours, lang) : '—'} · {tr('Vendedor:', 'Sales rep:')} {s.sellerId ? sellerMap.get(s.sellerId) : '—'}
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
                  <p className="text-xs text-slate-500">{d.legalName || '—'} · {tr('NIF:', 'Tax ID:')} {d.taxId || '—'}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActionError('');
                      setEditId(d.id);
                      setDistForm({
                        tradeName: d.tradeName,
                        legalName: d.legalName || '',
                        taxId: d.taxId || '',
                        contactName: d.contactName || '',
                        email: d.email || '',
                        phone: d.phone || '',
                        distributionZones: d.distributionZones || [],
                        countries: d.countries || [],
                        geographicCoverage: d.geographicCoverage || '',
                        brandIds: d.brandIds || [],
                        productIds: d.productIds || [],
                        discountPct: d.discountPct ?? 15,
                        commercialConditions: d.commercialConditions || '',
                        tariffId: d.tariffId || '',
                        sellerId: d.sellerId || '',
                        status: d.status,
                      });
                      setModalOpen(true);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete('distributors', d.id, d.tradeName)}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-600">
                {tr('Zonas:', 'Zones:')} {(d.distributionZones || []).map((z) => translateCatalogOption(z, lang)).join(', ') || '—'} · {tr('Países:', 'Countries:')} {(d.countries || []).map((c) => translateCatalogOption(c, lang)).join(', ') || '—'}
              </p>
              <p className="text-xs text-slate-500">
                {tr('Marcas:', 'Brands:')} {(d.brandIds || []).length} · {tr('Productos distribuidos:', 'Distributed products:')} {(d.productIds || []).length} · {tr('Dto.:', 'Disc.:')} {d.discountPct || 0}%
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
                        void handleDelete('clientGroups', g.id, g.name);
                      }}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    {tr('Tipo:', 'Type:')} {GROUP_TYPE_LABELS[g.groupType] || g.groupType} · {tr('Descuento:', 'Discount:')} {g.discountPct || 0}% · <strong className="tabular-nums">{members.length} {tr('integrantes', 'members')}</strong>
                  </p>
                  {g.description && <p className="text-xs text-slate-600">{g.description}</p>}
                </div>
              );
            })}
          </div>
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              {tr('Integrantes del grupo seleccionado', 'Members in selected group')}
            </h3>
            {!inspectGroupId ? (
              <p className="text-xs text-slate-500">
                {tr('Haz clic en un grupo para ver sus clientes asignados.', 'Click a group card to inspect its assigned accounts.')}
              </p>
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
                        {tr('Zona:', 'Territory:')} {s.commercialZone ? translateCatalogOption(s.commercialZone, lang) : '—'} · {tr('Provincias:', 'Regions:')} {(s.provinces || []).map((p) => translateCatalogOption(p, lang)).join(', ') || '—'}
                      </p>
                      <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                        {tr('Cartera:', 'Portfolio:')} {cliCount} {tr('clientes', 'clients')} · {strCount} {tr('tiendas', 'stores')} · {dstCount} {tr('distribuidores', 'distributors')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActionError('');
                        setEditId(s.id);
                        setSellerForm({
                          sellerCode: s.sellerCode,
                          firstName: s.firstName,
                          lastName: s.lastName,
                          email: s.email || '',
                          phone: s.phone || '',
                          commercialZone: s.commercialZone || '',
                          provinces: s.provinces || [],
                          territories: s.territories || [],
                          status: s.status,
                        });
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
                        void handleDelete('sellers', s.id, `${s.firstName} ${s.lastName}`);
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
            <h3 className="text-sm font-semibold text-slate-900">
              {tr('Cartera asignada al vendedor', 'Assigned rep portfolio')}
            </h3>
            {!inspectSellerId ? (
              <p className="text-xs text-slate-500">
                {tr('Selecciona un vendedor para consultar sus clientes, tiendas y distribuidores.', 'Select a sales rep to inspect their clients, stores, and distributors.')}
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <div>
                  <p className="font-semibold text-slate-700 mb-1">{tr('Clientes', 'Clients')}</p>
                  {dataset.clients
                    .filter((c) => c.sellerId === inspectSellerId)
                    .map((c) => (
                      <p key={c.id} className="py-1 text-slate-800 border-b border-slate-100">{c.tradeName} · {c.city || '—'}</p>
                    ))}
                </div>
                <div>
                  <p className="font-semibold text-slate-700 mb-1">{tr('Tiendas', 'Stores')}</p>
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
        title={editId ? tr('Editar registro comercial', 'Edit commercial record') : tr('Nuevo registro comercial', 'New commercial record')}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
              {actionError}
            </div>
          )}

          {tab === 'clients' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre comercial *', 'Trade name *')}</label>
                <input type="text" required value={clientForm.tradeName} onChange={(e) => setClientForm({ ...clientForm, tradeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Razón social', 'Legal name')}</label>
                <input type="text" value={clientForm.legalName || ''} onChange={(e) => setClientForm({ ...clientForm, legalName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('CIF/NIF', 'Tax ID')}</label>
                <input type="text" value={clientForm.taxId || ''} onChange={(e) => setClientForm({ ...clientForm, taxId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tipo de cliente', 'Client type')}</label>
                <ConsistentSelect
                  value={clientForm.clientType || ''}
                  onChange={(val) => setClientForm({ ...clientForm, clientType: val })}
                  options={localizedClientTypes}
                  placeholder={tr('Selecciona tipo...', 'Select type...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('País', 'Country')}</label>
                <ConsistentSelect
                  value={clientForm.country || ''}
                  onChange={(val) => setClientForm({ ...clientForm, country: val })}
                  options={localizedCountries}
                  placeholder={tr('Selecciona país...', 'Select country...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Provincia', 'Province / Region')}</label>
                <ConsistentSelect
                  value={clientForm.province || ''}
                  onChange={(val) => setClientForm({ ...clientForm, province: val })}
                  options={localizedProvinces}
                  placeholder={tr('Selecciona provincia...', 'Select region...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Localidad', 'City')}</label>
                <input type="text" value={clientForm.city || ''} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={clientForm.email || ''} onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Condiciones de pago', 'Payment terms')}</label>
                <ConsistentSelect
                  value={clientForm.paymentTerms || ''}
                  onChange={(val) => setClientForm({ ...clientForm, paymentTerms: val })}
                  options={localizedPaymentTerms}
                  placeholder={tr('Selecciona plazo...', 'Select terms...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Grupo de clientes', 'Client group')}</label>
                <SearchableCreatableSelect
                  value={clientForm.groupId || ''}
                  onChange={(val) => setClientForm({ ...clientForm, groupId: val })}
                  options={dataset.clientGroups.map((g) => ({
                    value: g.id,
                    label: g.name,
                    sublabel: `${tr('Dto.', 'Disc.')} ${g.discountPct || 0}%`,
                  }))}
                  emptyOptionLabel={tr('Sin grupo', 'No group')}
                  placeholder={tr('Buscar o crear grupo...', 'Search or create group...')}
                  searchPlaceholder={tr('Nombre del grupo...', 'Group name...')}
                  createLabel={tr('Crear grupo', 'Create group')}
                  onCreateNew={handleQuickCreateGroup}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tarifa asignada', 'Assigned rate list')}</label>
                <SearchableCreatableSelect
                  value={clientForm.tariffId || ''}
                  onChange={(val) => setClientForm({ ...clientForm, tariffId: val })}
                  options={dataset.tariffs.map((t) => ({
                    value: t.id,
                    label: t.name,
                    sublabel: `${t.discountPct || 0}% ${tr('dto', 'disc')} · ${t.currency}`,
                  }))}
                  emptyOptionLabel={tr('Tarifa general', 'Standard rate')}
                  placeholder={tr('Buscar o crear tarifa...', 'Search or create rate list...')}
                  searchPlaceholder={tr('Nombre de tarifa...', 'Rate list name...')}
                  createLabel={tr('Crear tarifa', 'Create rate list')}
                  onCreateNew={handleQuickCreateTariff}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Vendedor responsable', 'Assigned sales rep')}</label>
                <SearchableCreatableSelect
                  value={clientForm.sellerId || ''}
                  onChange={(val) => setClientForm({ ...clientForm, sellerId: val })}
                  options={dataset.sellers.map((s) => ({
                    value: s.id,
                    label: `${s.firstName} ${s.lastName}`,
                    sublabel: `${s.sellerCode} · ${s.commercialZone ? translateCatalogOption(s.commercialZone, lang) : tr('General', 'General')}`,
                  }))}
                  emptyOptionLabel={tr('Sin asignar', 'Unassigned')}
                  placeholder={tr('Buscar o crear vendedor...', 'Search or create sales rep...')}
                  searchPlaceholder={tr('Nombre y apellidos...', 'First and last name...')}
                  createLabel={tr('Crear vendedor', 'Create sales rep')}
                  onCreateNew={handleQuickCreateSeller}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Estado', 'Status')}</label>
                <select value={clientForm.status} onChange={(e) => setClientForm({ ...clientForm, status: e.target.value as Client['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">{tr('Activo', 'Active')}</option>
                  <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
                  <option value="archived">{tr('Archivado', 'Archived')}</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'stores' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre comercial *', 'Trade name *')}</label>
                <input type="text" required value={storeForm.tradeName} onChange={(e) => setStoreForm({ ...storeForm, tradeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tipo de establecimiento', 'Store type')}</label>
                <ConsistentSelect
                  value={storeForm.storeType || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, storeType: val })}
                  options={localizedStoreTypes}
                  placeholder={tr('Selecciona tipo...', 'Select type...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Cadena / Grupo', 'Chain / Group')}</label>
                <input type="text" value={storeForm.chainName || ''} onChange={(e) => setStoreForm({ ...storeForm, chainName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Empresa matriz', 'Parent company')}</label>
                <input type="text" value={storeForm.parentCompany || ''} onChange={(e) => setStoreForm({ ...storeForm, parentCompany: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Dirección', 'Street address')}</label>
                <input type="text" value={storeForm.address || ''} onChange={(e) => setStoreForm({ ...storeForm, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Localidad', 'City')}</label>
                <input type="text" value={storeForm.city || ''} onChange={(e) => setStoreForm({ ...storeForm, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Provincia', 'Province / Region')}</label>
                <ConsistentSelect
                  value={storeForm.province || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, province: val })}
                  options={localizedProvinces}
                  placeholder={tr('Selecciona provincia...', 'Select region...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('País', 'Country')}</label>
                <ConsistentSelect
                  value={storeForm.country || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, country: val })}
                  options={localizedCountries}
                  placeholder={tr('Selecciona país...', 'Select country...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Horario comercial', 'Opening hours')}</label>
                <ConsistentSelect
                  value={storeForm.openingHours || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, openingHours: val })}
                  options={localizedOpeningHours}
                  placeholder={tr('Selecciona horario...', 'Select hours...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Vendedor asignado', 'Assigned sales rep')}</label>
                <SearchableCreatableSelect
                  value={storeForm.sellerId || ''}
                  onChange={(val) => setStoreForm({ ...storeForm, sellerId: val })}
                  options={dataset.sellers.map((s) => ({
                    value: s.id,
                    label: `${s.firstName} ${s.lastName}`,
                    sublabel: s.sellerCode,
                  }))}
                  emptyOptionLabel={tr('Sin asignar', 'Unassigned')}
                  placeholder={tr('Buscar o crear vendedor...', 'Search or create sales rep...')}
                  createLabel={tr('Crear vendedor', 'Create sales rep')}
                  onCreateNew={handleQuickCreateSeller}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Estado', 'Status')}</label>
                <select value={storeForm.status} onChange={(e) => setStoreForm({ ...storeForm, status: e.target.value as Store['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">{tr('Activa', 'Active')}</option>
                  <option value="inactive">{tr('Inactiva', 'Inactive')}</option>
                  <option value="archived">{tr('Archivada', 'Archived')}</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'distributors' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre comercial *', 'Trade name *')}</label>
                <input type="text" required value={distForm.tradeName} onChange={(e) => setDistForm({ ...distForm, tradeName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('CIF/NIF', 'Tax ID')}</label>
                <input type="text" value={distForm.taxId || ''} onChange={(e) => setDistForm({ ...distForm, taxId: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase" />
              </div>
              <MultiSelectChips
                label={tr('Zonas de distribución', 'Distribution zones')}
                values={distForm.distributionZones || []}
                onChange={(next) => setDistForm({ ...distForm, distributionZones: next })}
                options={localizedDistZones}
                placeholder={tr('+ Seleccionar zona...', '+ Select zone...')}
              />
              <MultiSelectChips
                label={tr('Países asignados', 'Assigned countries')}
                values={distForm.countries || []}
                onChange={(next) => setDistForm({ ...distForm, countries: next })}
                options={localizedCountries}
                placeholder={tr('+ Seleccionar país...', '+ Select country...')}
              />
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Descuento (%)', 'Discount (%)')}</label>
                <input type="number" min="0" max="100" value={distForm.discountPct ?? 0} onChange={(e) => setDistForm({ ...distForm, discountPct: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Vendedor asignado', 'Assigned sales rep')}</label>
                <SearchableCreatableSelect
                  value={distForm.sellerId || ''}
                  onChange={(val) => setDistForm({ ...distForm, sellerId: val })}
                  options={dataset.sellers.map((s) => ({
                    value: s.id,
                    label: `${s.firstName} ${s.lastName}`,
                    sublabel: s.sellerCode,
                  }))}
                  emptyOptionLabel={tr('Sin asignar', 'Unassigned')}
                  placeholder={tr('Buscar o crear vendedor...', 'Search or create sales rep...')}
                  createLabel={tr('Crear vendedor', 'Create sales rep')}
                  onCreateNew={handleQuickCreateSeller}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Estado', 'Status')}</label>
                <select value={distForm.status} onChange={(e) => setDistForm({ ...distForm, status: e.target.value as Distributor['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">{tr('Activo', 'Active')}</option>
                  <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
                  <option value="archived">{tr('Archivado', 'Archived')}</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Condiciones comerciales', 'Commercial terms')}</label>
                <textarea rows={2} value={distForm.commercialConditions || ''} onChange={(e) => setDistForm({ ...distForm, commercialConditions: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
            </div>
          )}

          {tab === 'groups' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre del grupo *', 'Group name *')}</label>
                <input type="text" required value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Criterio de agrupación', 'Grouping criterion')}</label>
                <select value={groupForm.groupType} onChange={(e) => setGroupForm({ ...groupForm, groupType: e.target.value as ClientGroup['groupType'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="sector">{GROUP_TYPE_LABELS.sector}</option>
                  <option value="size">{GROUP_TYPE_LABELS.size}</option>
                  <option value="location">{GROUP_TYPE_LABELS.location}</option>
                  <option value="volume">{GROUP_TYPE_LABELS.volume}</option>
                  <option value="stores">{GROUP_TYPE_LABELS.stores}</option>
                  <option value="distributors">{GROUP_TYPE_LABELS.distributors}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tarifa por defecto', 'Default rate list')}</label>
                <SearchableCreatableSelect
                  value={groupForm.tariffId || ''}
                  onChange={(val) => setGroupForm({ ...groupForm, tariffId: val })}
                  options={dataset.tariffs.map((t) => ({
                    value: t.id,
                    label: t.name,
                    sublabel: `${t.discountPct || 0}% ${tr('dto', 'disc')}`,
                  }))}
                  emptyOptionLabel={tr('Tarifa general', 'Standard rate')}
                  placeholder={tr('Buscar o crear tarifa...', 'Search or create rate list...')}
                  createLabel={tr('Crear tarifa', 'Create rate list')}
                  onCreateNew={handleQuickCreateTariff}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Descuento grupo (%)', 'Group discount (%)')}</label>
                <input type="number" min="0" max="100" value={groupForm.discountPct ?? 0} onChange={(e) => setGroupForm({ ...groupForm, discountPct: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
            </div>
          )}

          {tab === 'sellers' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Código vendedor *', 'Rep code *')}</label>
                <input type="text" required value={sellerForm.sellerCode} onChange={(e) => setSellerForm({ ...sellerForm, sellerCode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Zona comercial', 'Sales territory')}</label>
                <ConsistentSelect
                  value={sellerForm.commercialZone || ''}
                  onChange={(val) => setSellerForm({ ...sellerForm, commercialZone: val })}
                  options={localizedCommercialZones}
                  placeholder={tr('Selecciona zona...', 'Select territory...')}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre *', 'First name *')}</label>
                <input type="text" required value={sellerForm.firstName} onChange={(e) => setSellerForm({ ...sellerForm, firstName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Apellidos *', 'Last name *')}</label>
                <input type="text" required value={sellerForm.lastName} onChange={(e) => setSellerForm({ ...sellerForm, lastName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input type="email" value={sellerForm.email || ''} onChange={(e) => setSellerForm({ ...sellerForm, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Estado', 'Status')}</label>
                <select value={sellerForm.status} onChange={(e) => setSellerForm({ ...sellerForm, status: e.target.value as Seller['status'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                  <option value="active">{tr('Activo', 'Active')}</option>
                  <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <MultiSelectChips
                  label={tr('Provincias asignadas', 'Assigned provinces / regions')}
                  values={sellerForm.provinces || []}
                  onChange={(next) => setSellerForm({ ...sellerForm, provinces: next })}
                  options={localizedProvinces}
                  placeholder={tr('+ Añadir provincia...', '+ Add region...')}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              {tr('Cancelar', 'Cancel')}
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg disabled:opacity-50">
              {saving ? tr('Guardando...', 'Saving...') : tr('Guardar', 'Save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
