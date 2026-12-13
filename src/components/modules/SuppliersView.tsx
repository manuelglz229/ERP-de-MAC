import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Edit3,
  History,
  Link2,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { CatalogDataset, ProductSupplier, Supplier } from '../../types/catalog';
import {
  COUNTRIES,
  CURRENCY_OPTIONS,
  INCOTERMS,
  PAYMENT_TERMS,
  PROVINCES_ES,
} from '../../constants/catalogOptions';
import { formatCurrency } from '../../utils/formatters';
import { ActionDropdown } from '../ui/ActionDropdown';
import { ConsistentSelect } from '../ui/ConsistentSelect';
import { FieldHint, ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface SuppliersViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

const emptySupplier = (): Omit<Supplier, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => ({
  tradeName: '',
  legalName: '',
  taxId: '',
  supplierCode: '',
  country: 'España',
  province: '',
  city: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  contactName: '',
  contactRole: '',
  supplierType: 'manufacturer',
  purchaseCurrency: 'EUR',
  paymentTerms: '30 días',
  deliveryDays: 7,
  minOrderAmount: 0,
  discountPct: 0,
  shippingCost: 0,
  incoterms: 'DAP',
  notes: '',
  status: 'active',
});

export const SuppliersView: React.FC<SuppliersViewProps> = ({ dataset, onRefresh }) => {
  const [tab, setTab] = useState<'directory' | 'links' | 'missing'>('directory');
  const [search, setSearch] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [compareProductId, setCompareProductId] = useState<string>(dataset.products[0]?.id || '');

  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSup, setEditingSup] = useState<Supplier | null>(null);
  const [supForm, setSupForm] = useState(emptySupplier);

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingLink, setEditingLink] = useState<ProductSupplier | null>(null);
  const [linkForm, setLinkForm] = useState({
    productId: '',
    supplierId: '',
    isPrimary: true,
    supplierRef: '',
    purchasePrice: 0,
    discountPct: 0,
    minOrderQty: 1,
    deliveryDays: 7,
    priceNote: 'Actualización tarifa',
  });

  const productMap = useMemo(() => new Map(dataset.products.map((p) => [p.id, p])), [dataset.products]);
  const supplierMap = useMemo(() => new Map(dataset.suppliers.map((s) => [s.id, s])), [dataset.suppliers]);

  const productsWithoutSupplier = useMemo(() => {
    const linked = new Set(dataset.productSuppliers.map((ps) => ps.productId));
    return dataset.products.filter((p) => !linked.has(p.id));
  }, [dataset.products, dataset.productSuppliers]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dataset.suppliers.filter(
      (s) =>
        !q ||
        s.tradeName.toLowerCase().includes(q) ||
        (s.legalName || '').toLowerCase().includes(q) ||
        (s.supplierCode || '').toLowerCase().includes(q) ||
        (s.taxId || '').toLowerCase().includes(q)
    );
  }, [dataset.suppliers, search]);

  const selectedSupplierLinks = useMemo(() => {
    if (!selectedSupplierId) return [];
    return dataset.productSuppliers.filter((ps) => ps.supplierId === selectedSupplierId);
  }, [selectedSupplierId, dataset.productSuppliers]);

  const comparisonLinks = useMemo(() => {
    const pid = compareProductId || dataset.products[0]?.id || '';
    return dataset.productSuppliers
      .filter((ps) => ps.productId === pid)
      .sort((a, b) => a.purchasePrice - b.purchasePrice);
  }, [compareProductId, dataset.products, dataset.productSuppliers]);

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supForm.tradeName.trim()) return;
    const payload = {
      ...supForm,
      tradeName: supForm.tradeName.trim(),
      deliveryDays: Number(supForm.deliveryDays) || 0,
      minOrderAmount: Number(supForm.minOrderAmount) || 0,
      discountPct: Number(supForm.discountPct) || 0,
      shippingCost: Number(supForm.shippingCost) || 0,
    };
    if (editingSup) {
      await updateRecord('suppliers', editingSup.id, payload, payload.tradeName, 'Ficha de proveedor actualizada');
    } else {
      await createRecord('suppliers', 'sup', payload, payload.tradeName, `Nuevo proveedor: ${payload.tradeName}`);
    }
    setSupModalOpen(false);
    await onRefresh();
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkForm.productId || !linkForm.supplierId) return;
    const today = new Date().toISOString().slice(0, 10);
    const prod = productMap.get(linkForm.productId);
    const sup = supplierMap.get(linkForm.supplierId);

    if (editingLink) {
      const history = [...(editingLink.priceHistory || [])];
      if (editingLink.purchasePrice !== Number(linkForm.purchasePrice)) {
        history.push({
          date: today,
          price: Number(linkForm.purchasePrice),
          note: linkForm.priceNote || 'Actualización',
        });
      }
      await updateRecord(
        'productSuppliers',
        editingLink.id,
        {
          isPrimary: linkForm.isPrimary,
          supplierRef: linkForm.supplierRef,
          purchasePrice: Number(linkForm.purchasePrice),
          discountPct: Number(linkForm.discountPct),
          minOrderQty: Number(linkForm.minOrderQty),
          deliveryDays: Number(linkForm.deliveryDays),
          priceUpdatedAt: today,
          priceHistory: history.slice(-20),
        },
        `${prod?.name || ''} - ${sup?.tradeName || ''}`,
        `Condiciones de compra actualizadas (${formatCurrency(Number(linkForm.purchasePrice))})`
      );
    } else {
      await createRecord(
        'productSuppliers',
        'ps',
        {
          productId: linkForm.productId,
          supplierId: linkForm.supplierId,
          isPrimary: linkForm.isPrimary,
          supplierRef: linkForm.supplierRef,
          purchasePrice: Number(linkForm.purchasePrice),
          discountPct: Number(linkForm.discountPct),
          minOrderQty: Number(linkForm.minOrderQty),
          deliveryDays: Number(linkForm.deliveryDays),
          priceUpdatedAt: today,
          priceHistory: [{ date: today, price: Number(linkForm.purchasePrice), note: linkForm.priceNote }],
        },
        `${prod?.name || ''} - ${sup?.tradeName || ''}`,
        `Proveedor vinculado a ${prod?.name || ''}`
      );
    }
    setLinkModalOpen(false);
    await onRefresh();
  };

  const handleQuickCreateSupplierFromLink = async (tradeName: string): Promise<string | null> => {
    const created = await createRecord(
      'suppliers',
      'sup',
      {
        ...emptySupplier(),
        tradeName,
        supplierType: 'wholesaler',
      },
      tradeName,
      `Proveedor creado al vincular producto: ${tradeName}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateProductFromLink = async (name: string): Promise<string | null> => {
    const created = await createRecord(
      'products',
      'prd',
      {
        name,
        status: 'active',
        costPrice: Number(linkForm.purchasePrice) || 0,
        salePrice: Number(linkForm.purchasePrice) ? Number((linkForm.purchasePrice * 1.4).toFixed(2)) : 0,
        vatRate: dataset.workspace?.defaultVat ?? 21,
        currency: dataset.workspace?.defaultCurrency || 'EUR',
      },
      name,
      `Producto creado al vincular proveedor: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Proveedores y Compras</h1>
          <p className="text-sm text-slate-500 mt-1">
            Directorio de proveedores, condiciones comerciales, enlaces producto-proveedor y comparativa de costes
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ActionDropdown
            label="Relaciones"
            icon={MoreHorizontal}
            groups={[
              {
                groupLabel: 'Compras y tarifas',
                items: [
                  {
                    id: 'sup-link',
                    label: 'Vincular producto a proveedor',
                    description: 'Asociar coste de compra y plazo',
                    icon: Link2,
                    onClick: () => {
                      setEditingLink(null);
                      setLinkForm({
                        productId: dataset.products[0]?.id || '',
                        supplierId: dataset.suppliers[0]?.id || '',
                        isPrimary: true,
                        supplierRef: '',
                        purchasePrice: 0,
                        discountPct: 0,
                        minOrderQty: 1,
                        deliveryDays: 7,
                        priceNote: 'Alta inicial',
                      });
                      setLinkModalOpen(true);
                    },
                  },
                ],
              },
            ]}
          />
          <button
            type="button"
            onClick={() => {
              setEditingSup(null);
              setSupForm(emptySupplier());
              setSupModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nuevo proveedor
          </button>
        </div>
      </div>

      <ModuleGuideBanner
        title="Gestión de compras y multitarifa de proveedores"
        summary="Un mismo artículo puede comprarse a varios proveedores distintos. Comparar su coste neto (precio menos descuento por volumen) y plazo de entrega te permite proteger el margen comercial."
        takeaways={[
          'Proveedor principal: Es el proveedor por defecto al reponer stock o calcular el coste base.',
          'Incoterms: Regulan quién paga transporte, seguro y aduanas (ej. EXW en fábrica vs DAP entregado en destino).',
          'Histórico de precios: Registrar cambios de tarifa de compra ayuda a detectar subidas de costes antes de perder margen.',
        ]}
      />

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => setTab('directory')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'directory' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Proveedores ({dataset.suppliers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('links')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'links' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Comparativa e Histórico ({dataset.productSuppliers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('missing')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'missing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Productos sin proveedor ({productsWithoutSupplier.length})
        </button>
      </div>

      {tab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar proveedor por nombre, razón social, código o NIF..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
              {filteredSuppliers.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">Sin proveedores registrados.</div>
              ) : (
                filteredSuppliers.map((s) => {
                  const suppliedCount = dataset.productSuppliers.filter((ps) => ps.supplierId === s.id).length;
                  const active = selectedSupplierId === s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setSelectedSupplierId(s.id)}
                      className={`p-4 cursor-pointer transition-colors flex items-start justify-between gap-4 ${
                        active ? 'bg-slate-50' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">{s.tradeName}</span>
                          <span className="text-xs font-mono text-slate-500">{s.supplierCode || '—'}</span>
                        </div>
                        <p className="text-xs text-slate-500">
                          {s.supplierType} · {s.city || '—'}, {s.country || '—'} · Plazo: {s.deliveryDays ?? '—'} días · {s.paymentTerms || '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                          Contacto: {s.contactName || '—'} ({s.email || '—'}) · <strong className="text-slate-700 tabular-nums">{suppliedCount} productos</strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingSup(s);
                            setSupForm({ ...emptySupplier(), ...s });
                            setSupModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-200/60"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void updateRecord(
                              'suppliers',
                              s.id,
                              { status: s.status === 'archived' ? 'active' : 'archived' },
                              s.tradeName,
                              'Estado de proveedor actualizado',
                              'archive'
                            ).then(onRefresh);
                          }}
                          className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteRecord('suppliers', s.id, s.tradeName).then(onRefresh);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Supplier Detail & Supplied Products */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            {!selectedSupplierId ? (
              <div className="py-10 text-center text-sm text-slate-500">
                <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                Selecciona un proveedor para consultar sus condiciones, contacto y productos suministrados.
              </div>
            ) : (() => {
              const sup = supplierMap.get(selectedSupplierId);
              if (!sup) return null;
              return (
                <>
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-semibold text-slate-900">{sup.tradeName}</h2>
                    <p className="text-xs text-slate-500">
                      {sup.legalName || '—'} · NIF/VAT: {sup.taxId || '—'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">Contacto</span>
                      <span className="text-slate-900 font-medium">{sup.contactName || '—'} ({sup.contactRole || '—'})</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Teléfono / Email</span>
                      <span className="text-slate-900">{sup.phone || '—'} · {sup.email || '—'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Incoterms / Moneda</span>
                      <span className="text-slate-900">{sup.incoterms || '—'} · {sup.purchaseCurrency || 'EUR'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Pedido mín. / Porte</span>
                      <span className="text-slate-900 font-mono tabular-nums">
                        {formatCurrency(sup.minOrderAmount)} / {formatCurrency(sup.shippingCost)}
                      </span>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Productos suministrados ({selectedSupplierLinks.length})
                    </h3>
                    {selectedSupplierLinks.length === 0 ? (
                      <p className="text-xs text-slate-500">Sin referencias vinculadas aún.</p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {selectedSupplierLinks.map((ps) => {
                          const p = productMap.get(ps.productId);
                          return (
                            <li key={ps.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="font-medium text-slate-900 truncate">{p?.name || ps.productId}</p>
                                <p className="text-slate-500 font-mono">
                                  Ref. prov: {ps.supplierRef || '—'} {ps.isPrimary ? '· Principal' : ''}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {formatCurrency(ps.purchasePrice)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingLink(ps);
                                    setLinkForm({
                                      productId: ps.productId,
                                      supplierId: ps.supplierId,
                                      isPrimary: ps.isPrimary,
                                      supplierRef: ps.supplierRef || '',
                                      purchasePrice: ps.purchasePrice,
                                      discountPct: ps.discountPct || 0,
                                      minOrderQty: ps.minOrderQty || 1,
                                      deliveryDays: ps.deliveryDays || 7,
                                      priceNote: 'Actualización tarifa',
                                    });
                                    setLinkModalOpen(true);
                                  }}
                                  className="p-1 text-slate-500 hover:text-slate-900"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {tab === 'links' && (
        <div className="space-y-6">
          {/* Price Comparison Selector */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Comparativa de precios entre proveedores</h2>
                <p className="text-xs text-slate-500">Compara coste, descuentos, plazo y pedido mínimo por producto</p>
              </div>
              <div className="min-w-[280px]">
                <SearchableCreatableSelect
                  value={compareProductId}
                  onChange={setCompareProductId}
                  allowClear={false}
                  options={dataset.products.map((p) => ({
                    value: p.id,
                    label: p.name,
                    sublabel: p.sku || 'Sin SKU',
                  }))}
                  placeholder="Buscar producto a comparar..."
                  searchPlaceholder="Buscar por nombre o SKU..."
                />
              </div>
            </div>

            {comparisonLinks.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">Este producto no tiene proveedores vinculados.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Proveedor</th>
                      <th className="py-2.5 px-4">Ref. Proveedor</th>
                      <th className="py-2.5 px-4 text-right">Precio compra</th>
                      <th className="py-2.5 px-4 text-right">Dto. %</th>
                      <th className="py-2.5 px-4 text-right">Coste neto</th>
                      <th className="py-2.5 px-4 text-right">Ped. mín</th>
                      <th className="py-2.5 px-4 text-right">Plazo</th>
                      <th className="py-2.5 px-4">Histórico</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {comparisonLinks.map((ps) => {
                      const sup = supplierMap.get(ps.supplierId);
                      const netCost = ps.purchasePrice * (1 - (ps.discountPct || 0) / 100);
                      return (
                        <tr key={ps.id}>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {sup?.tradeName || ps.supplierId} {ps.isPrimary ? '· Principal' : ''}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600">{ps.supplierRef || '—'}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(ps.purchasePrice)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{ps.discountPct || 0}%</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(netCost)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{ps.minOrderQty || 1}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{ps.deliveryDays || 0} d</td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {(ps.priceHistory || []).map((h, i) => (
                              <div key={i} className="inline-flex items-center gap-1 mr-2">
                                <History className="w-3 h-3" />
                                {h.date}: {formatCurrency(h.price)}
                              </div>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* All Links Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Todas las relaciones Producto–Proveedor</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Producto</th>
                    <th className="py-2.5 px-4">Proveedor</th>
                    <th className="py-2.5 px-4">Actualización</th>
                    <th className="py-2.5 px-4 text-right">Precio compra</th>
                    <th className="py-2.5 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataset.productSuppliers.map((ps) => (
                    <tr key={ps.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {productMap.get(ps.productId)?.name || ps.productId}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {supplierMap.get(ps.supplierId)?.tradeName || ps.supplierId} {ps.isPrimary ? '· Principal' : ''}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-500">{ps.priceUpdatedAt || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatCurrency(ps.purchasePrice)}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void deleteRecord('productSuppliers', ps.id, 'Relación producto-proveedor').then(onRefresh)}
                          className="p-1 text-slate-400 hover:text-rose-600"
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
        </div>
      )}

      {tab === 'missing' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Productos sin proveedor asignado ({productsWithoutSupplier.length})
            </h2>
          </div>
          {productsWithoutSupplier.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Todos los productos tienen al menos un proveedor vinculado.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {productsWithoutSupplier.map((p) => (
                <li key={p.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500 font-mono">{p.sku || 'Sin SKU'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingLink(null);
                      setLinkForm({
                        productId: p.id,
                        supplierId: dataset.suppliers[0]?.id || '',
                        isPrimary: true,
                        supplierRef: '',
                        purchasePrice: p.costPrice || 0,
                        discountPct: 0,
                        minOrderQty: 1,
                        deliveryDays: 7,
                        priceNote: 'Asignación inicial',
                      });
                      setLinkModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg"
                  >
                    Asignar proveedor
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Supplier Modal */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSup ? `Editar proveedor: ${editingSup.tradeName}` : 'Nuevo proveedor'}
        size="lg"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre comercial *</label>
              <input
                type="text"
                required
                value={supForm.tradeName}
                onChange={(e) => setSupForm({ ...supForm, tradeName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Razón social</label>
              <input
                type="text"
                value={supForm.legalName || ''}
                onChange={(e) => setSupForm({ ...supForm, legalName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CIF / NIF / VAT</label>
              <input
                type="text"
                value={supForm.taxId || ''}
                onChange={(e) => setSupForm({ ...supForm, taxId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código proveedor</label>
              <input
                type="text"
                value={supForm.supplierCode || ''}
                onChange={(e) => setSupForm({ ...supForm, supplierCode: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={supForm.supplierType}
                onChange={(e) => setSupForm({ ...supForm, supplierType: e.target.value as Supplier['supplierType'] })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="manufacturer">Fabricante</option>
                <option value="wholesaler">Mayorista</option>
                <option value="importer">Importador</option>
                <option value="distributor">Distribuidor</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
              <select
                value={supForm.status}
                onChange={(e) => setSupForm({ ...supForm, status: e.target.value as Supplier['status'] })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="active">Activo</option>
                <option value="inactive">Inactivo</option>
                <option value="archived">Archivado</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">País</label>
              <ConsistentSelect
                value={supForm.country || ''}
                onChange={(val) => setSupForm({ ...supForm, country: val })}
                options={COUNTRIES}
                placeholder="Selecciona país..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Provincia</label>
              <ConsistentSelect
                value={supForm.province || ''}
                onChange={(val) => setSupForm({ ...supForm, province: val })}
                options={PROVINCES_ES}
                placeholder="Selecciona provincia..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Localidad</label>
              <input
                type="text"
                value={supForm.city || ''}
                onChange={(e) => setSupForm({ ...supForm, city: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Persona de contacto</label>
              <input
                type="text"
                value={supForm.contactName || ''}
                onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={supForm.email || ''}
                onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={supForm.phone || ''}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Moneda de compra</label>
              <ConsistentSelect
                value={supForm.purchaseCurrency || 'EUR'}
                onChange={(val) => setSupForm({ ...supForm, purchaseCurrency: val || 'EUR' })}
                options={CURRENCY_OPTIONS}
                placeholder="Selecciona moneda..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Condiciones de pago</label>
              <ConsistentSelect
                value={supForm.paymentTerms || ''}
                onChange={(val) => setSupForm({ ...supForm, paymentTerms: val })}
                options={PAYMENT_TERMS}
                placeholder="Selecciona plazo de pago..."
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plazo entrega (días)</label>
              <input
                type="number"
                value={supForm.deliveryDays ?? 0}
                onChange={(e) => setSupForm({ ...supForm, deliveryDays: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Incoterms
                <FieldHint
                  title="Incoterms"
                  explanation="Términos internacionales de comercio que fijan dónde se entrega la mercancía y quién asume flete, seguro y riesgo."
                  example="DAP = entregado en tu almacén sin despachar importación"
                />
              </label>
              <ConsistentSelect
                value={supForm.incoterms || ''}
                onChange={(val) => setSupForm({ ...supForm, incoterms: val })}
                options={INCOTERMS}
                placeholder="Selecciona Incoterm..."
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSupModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              Guardar proveedor
            </button>
          </div>
        </form>
      </Modal>

      {/* Link Product-Supplier Modal */}
      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={editingLink ? 'Editar condiciones de proveedor' : 'Asociar producto a proveedor'}
        size="md"
      >
        <form onSubmit={handleSaveLink} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Producto *</label>
              <SearchableCreatableSelect
                disabled={Boolean(editingLink)}
                value={linkForm.productId}
                onChange={(val) => setLinkForm({ ...linkForm, productId: val })}
                options={dataset.products.map((p) => ({
                  value: p.id,
                  label: p.name,
                  sublabel: p.sku || 'Sin SKU',
                }))}
                placeholder="Buscar o crear producto..."
                searchPlaceholder="Nombre o SKU..."
                createLabel="Crear producto"
                onCreateNew={editingLink ? undefined : handleQuickCreateProductFromLink}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Proveedor *</label>
              <SearchableCreatableSelect
                disabled={Boolean(editingLink)}
                value={linkForm.supplierId}
                onChange={(val) => setLinkForm({ ...linkForm, supplierId: val })}
                options={dataset.suppliers.map((s) => ({
                  value: s.id,
                  label: s.tradeName,
                  sublabel: s.supplierCode || s.city || undefined,
                }))}
                placeholder="Buscar o crear proveedor..."
                searchPlaceholder="Nombre del proveedor..."
                createLabel="Crear proveedor"
                onCreateNew={editingLink ? undefined : handleQuickCreateSupplierFromLink}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Referencia en proveedor</label>
              <input
                type="text"
                value={linkForm.supplierRef}
                onChange={(e) => setLinkForm({ ...linkForm, supplierRef: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Precio compra *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={linkForm.purchasePrice}
                onChange={(e) => setLinkForm({ ...linkForm, purchasePrice: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Descuento (%)</label>
              <input
                type="number"
                step="0.5"
                value={linkForm.discountPct}
                onChange={(e) => setLinkForm({ ...linkForm, discountPct: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pedido mínimo (uds.)</label>
              <input
                type="number"
                min="1"
                value={linkForm.minOrderQty}
                onChange={(e) => setLinkForm({ ...linkForm, minOrderQty: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plazo entrega (días)</label>
              <input
                type="number"
                min="0"
                value={linkForm.deliveryDays}
                onChange={(e) => setLinkForm({ ...linkForm, deliveryDays: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nota histórico precio</label>
              <input
                type="text"
                value={linkForm.priceNote}
                onChange={(e) => setLinkForm({ ...linkForm, priceNote: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={linkForm.isPrimary}
              onChange={(e) => setLinkForm({ ...linkForm, isPrimary: e.target.checked })}
            />
            Establecer como proveedor principal de este producto
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLinkModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              Guardar relación
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
