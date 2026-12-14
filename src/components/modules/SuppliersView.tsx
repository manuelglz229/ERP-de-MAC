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
  toLocalizedOptions,
  translateCatalogOption,
} from '../../constants/catalogOptions';
import { useI18n } from '../../i18n/I18nContext';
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

const safeNum = (val: unknown, fallback = 0): number => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

export const SuppliersView: React.FC<SuppliersViewProps> = ({ dataset, onRefresh }) => {
  const { lang, tr } = useI18n();
  const [tab, setTab] = useState<'directory' | 'links' | 'missing'>('directory');
  const [search, setSearch] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [compareProductId, setCompareProductId] = useState<string>(dataset.products[0]?.id || '');
  const [actionError, setActionError] = useState('');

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

  const supplierTypeLabels: Record<Supplier['supplierType'], string> = {
    manufacturer: tr('Fabricante', 'Manufacturer'),
    wholesaler: tr('Mayorista', 'Wholesaler'),
    importer: tr('Importador', 'Importer'),
    distributor: tr('Distribuidor', 'Distributor'),
  };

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
    setActionError('');
    const payload = {
      tradeName: supForm.tradeName.trim().slice(0, 180),
      legalName: (supForm.legalName || '').trim().slice(0, 200),
      taxId: (supForm.taxId || '').trim().slice(0, 48),
      supplierCode: (supForm.supplierCode || '').trim().slice(0, 48),
      country: (supForm.country || '').trim().slice(0, 100),
      province: (supForm.province || '').trim().slice(0, 100),
      city: (supForm.city || '').trim().slice(0, 100),
      address: (supForm.address || '').trim().slice(0, 300),
      phone: (supForm.phone || '').trim().slice(0, 64),
      email: (supForm.email || '').trim().slice(0, 160),
      website: (supForm.website || '').trim().slice(0, 300),
      contactName: (supForm.contactName || '').trim().slice(0, 160),
      contactRole: (supForm.contactRole || '').trim().slice(0, 120),
      supplierType: supForm.supplierType || 'manufacturer',
      purchaseCurrency: (supForm.purchaseCurrency || 'EUR').trim().slice(0, 8) || 'EUR',
      paymentTerms: (supForm.paymentTerms || '').trim().slice(0, 160),
      deliveryDays: Math.max(0, safeNum(supForm.deliveryDays, 0)),
      minOrderAmount: Math.max(0, safeNum(supForm.minOrderAmount, 0)),
      discountPct: Math.max(0, Math.min(100, safeNum(supForm.discountPct, 0))),
      shippingCost: Math.max(0, safeNum(supForm.shippingCost, 0)),
      incoterms: (supForm.incoterms || '').trim().slice(0, 32),
      notes: (supForm.notes || '').trim().slice(0, 2000),
      status: supForm.status || 'active',
    };
    try {
      if (editingSup) {
        await updateRecord(
          'suppliers',
          editingSup.id,
          payload,
          payload.tradeName,
          tr('Ficha de proveedor actualizada', 'Supplier record updated')
        );
      } else {
        await createRecord(
          'suppliers',
          'sup',
          payload,
          payload.tradeName,
          `${tr('Nuevo proveedor', 'New supplier')}: ${payload.tradeName}`
        );
      }
      setSupModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar el proveedor.', 'Could not save supplier.'));
    }
  };

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkForm.productId || !linkForm.supplierId) return;
    setActionError('');
    const today = new Date().toISOString().slice(0, 10);
    const prod = productMap.get(linkForm.productId);
    const sup = supplierMap.get(linkForm.supplierId);
    const purchasePrice = Math.max(0, safeNum(linkForm.purchasePrice, 0));
    const discountPct = Math.max(0, Math.min(100, safeNum(linkForm.discountPct, 0)));
    const minOrderQty = Math.max(1, safeNum(linkForm.minOrderQty, 1));
    const deliveryDays = Math.max(0, safeNum(linkForm.deliveryDays, 0));

    try {
      if (editingLink) {
        const history = [...(editingLink.priceHistory || [])];
        if (editingLink.purchasePrice !== purchasePrice) {
          history.push({
            date: today,
            price: purchasePrice,
            note: linkForm.priceNote || tr('Actualización', 'Update'),
          });
        }
        await updateRecord(
          'productSuppliers',
          editingLink.id,
          {
            isPrimary: Boolean(linkForm.isPrimary),
            supplierRef: linkForm.supplierRef.trim().slice(0, 80),
            purchasePrice,
            discountPct,
            minOrderQty,
            deliveryDays,
            priceUpdatedAt: today,
            priceHistory: history.slice(-20),
          },
          `${prod?.name || ''} - ${sup?.tradeName || ''}`,
          `${tr('Condiciones de compra actualizadas', 'Purchase terms updated')} (${formatCurrency(purchasePrice)})`
        );
      } else {
        await createRecord(
          'productSuppliers',
          'ps',
          {
            productId: linkForm.productId,
            supplierId: linkForm.supplierId,
            isPrimary: Boolean(linkForm.isPrimary),
            supplierRef: linkForm.supplierRef.trim().slice(0, 80),
            purchasePrice,
            discountPct,
            minOrderQty,
            deliveryDays,
            priceUpdatedAt: today,
            priceHistory: [{ date: today, price: purchasePrice, note: linkForm.priceNote || tr('Alta inicial', 'Initial entry') }],
          },
          `${prod?.name || ''} - ${sup?.tradeName || ''}`,
          `${tr('Proveedor vinculado a', 'Supplier linked to')} ${prod?.name || ''}`
        );
      }
      setLinkModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar la relación.', 'Could not save relationship.'));
    }
  };

  const handleQuickCreateSupplierFromLink = async (tradeName: string): Promise<string | null> => {
    const cleanName = tradeName.trim().slice(0, 180);
    if (!cleanName) return null;
    const created = await createRecord(
      'suppliers',
      'sup',
      {
        ...emptySupplier(),
        tradeName: cleanName,
        supplierType: 'wholesaler',
      },
      cleanName,
      `${tr('Proveedor creado al vincular producto', 'Supplier created while linking product')}: ${cleanName}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateProductFromLink = async (name: string): Promise<string | null> => {
    const cleanName = name.trim().slice(0, 200);
    if (!cleanName) return null;
    const costPrice = Math.max(0, safeNum(linkForm.purchasePrice, 0));
    const salePrice = costPrice > 0 ? Number((costPrice * 1.4).toFixed(2)) : 0;
    const created = await createRecord(
      'products',
      'prd',
      {
        name: cleanName,
        status: 'active',
        sourcingType: 'purchased',
        costPrice,
        salePrice,
        vatRate: dataset.workspace?.defaultVat ?? 21,
        currency: dataset.workspace?.defaultCurrency || 'EUR',
      },
      cleanName,
      `${tr('Producto creado al vincular proveedor', 'Product created while linking supplier')}: ${cleanName}`
    );
    await onRefresh();
    return created.id;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Proveedores y Compras', 'Suppliers & Purchasing')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Directorio de proveedores, condiciones comerciales, enlaces producto-proveedor y comparativa de costes',
              'Supplier directory, commercial terms, product-supplier links, and cost comparison'
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ActionDropdown
            label={tr('Relaciones', 'Links')}
            icon={MoreHorizontal}
            groups={[
              {
                groupLabel: tr('Compras y tarifas', 'Purchasing & rates'),
                items: [
                  {
                    id: 'sup-link',
                    label: tr('Vincular producto a proveedor', 'Link product to supplier'),
                    description: tr('Asociar coste de compra y plazo', 'Attach purchase cost and lead time'),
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
                        priceNote: tr('Alta inicial', 'Initial entry'),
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
            {tr('Nuevo proveedor', 'New supplier')}
          </button>
        </div>
      </div>

      {actionError && (
        <div className="px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError('')} className="font-semibold hover:underline shrink-0">
            {tr('Cerrar', 'Close')}
          </button>
        </div>
      )}

      <ModuleGuideBanner
        title={tr('Gestión de compras y multitarifa de proveedores', 'Purchasing management & multi-supplier pricing')}
        summary={tr(
          'Un mismo artículo puede comprarse a varios proveedores distintos. Comparar su coste neto (precio menos descuento por volumen) y plazo de entrega te permite proteger el margen comercial.',
          'The same item can be sourced from multiple suppliers. Comparing net cost (price minus volume discount) and lead time helps protect your commercial margin.'
        )}
        takeaways={[
          tr(
            'Proveedor principal: Es el proveedor por defecto al reponer stock o calcular el coste base.',
            'Primary supplier: Default supplier used for restocking or base cost calculation.'
          ),
          tr(
            'Incoterms: Regulan quién paga transporte, seguro y aduanas (ej. EXW en fábrica vs DAP entregado en destino).',
            'Incoterms: Define who pays freight, insurance, and customs (e.g., EXW ex-works vs DAP delivered at place).'
          ),
          tr(
            'Histórico de precios: Registrar cambios de tarifa de compra ayuda a detectar subidas de costes antes de perder margen.',
            'Price history: Logging purchase rate updates helps spot cost increases before margin erodes.'
          ),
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
          {tr('Proveedores', 'Suppliers')} ({dataset.suppliers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('links')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'links' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {tr('Comparativa e Histórico', 'Comparison & History')} ({dataset.productSuppliers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('missing')}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'missing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          {tr('Productos sin proveedor', 'Products without supplier')} ({productsWithoutSupplier.length})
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
                placeholder={tr(
                  'Buscar proveedor por nombre, razón social, código o NIF...',
                  'Search supplier by name, legal name, code, or tax ID...'
                )}
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
              {filteredSuppliers.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  {tr('Sin proveedores registrados.', 'No registered suppliers.')}
                </div>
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
                          {supplierTypeLabels[s.supplierType] || s.supplierType} · {s.city || '—'},{' '}
                          {translateCatalogOption(s.country || '', lang) || '—'} · {tr('Plazo:', 'Lead time:')}{' '}
                          {s.deliveryDays ?? '—'} {tr('días', 'days')} ·{' '}
                          {translateCatalogOption(s.paymentTerms || '', lang) || '—'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {tr('Contacto:', 'Contact:')} {s.contactName || '—'} ({s.email || '—'}) ·{' '}
                          <strong className="text-slate-700 tabular-nums">
                            {suppliedCount} {tr('productos', 'products')}
                          </strong>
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
                              tr('Estado de proveedor actualizado', 'Supplier status updated'),
                              'archive'
                            )
                              .then(onRefresh)
                              .catch((err) =>
                                setActionError(err instanceof Error ? err.message : tr('Error al actualizar', 'Update error'))
                              );
                          }}
                          className="p-1.5 text-slate-500 hover:text-amber-700 rounded hover:bg-amber-50"
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteRecord('suppliers', s.id, s.tradeName)
                              .then(onRefresh)
                              .catch((err) =>
                                setActionError(err instanceof Error ? err.message : tr('Error al eliminar', 'Delete error'))
                              );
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
                {tr(
                  'Selecciona un proveedor para consultar sus condiciones, contacto y productos suministrados.',
                  'Select a supplier to inspect terms, contact details, and supplied products.'
                )}
              </div>
            ) : (() => {
              const sup = supplierMap.get(selectedSupplierId);
              if (!sup) return null;
              return (
                <>
                  <div className="border-b border-slate-100 pb-3">
                    <h2 className="text-base font-semibold text-slate-900">{sup.tradeName}</h2>
                    <p className="text-xs text-slate-500">
                      {sup.legalName || '—'} · {tr('NIF/VAT:', 'Tax ID/VAT:')} {sup.taxId || '—'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">{tr('Contacto', 'Contact')}</span>
                      <span className="text-slate-900 font-medium">
                        {sup.contactName || '—'} ({sup.contactRole || '—'})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{tr('Teléfono / Email', 'Phone / Email')}</span>
                      <span className="text-slate-900">
                        {sup.phone || '—'} · {sup.email || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{tr('Incoterms / Moneda', 'Incoterms / Currency')}</span>
                      <span className="text-slate-900">
                        {sup.incoterms || '—'} · {sup.purchaseCurrency || 'EUR'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{tr('Pedido mín. / Porte', 'Min. order / Shipping')}</span>
                      <span className="text-slate-900 font-mono tabular-nums">
                        {formatCurrency(sup.minOrderAmount)} / {formatCurrency(sup.shippingCost)}
                      </span>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-700">
                      {tr('Productos suministrados', 'Supplied products')} ({selectedSupplierLinks.length})
                    </h3>
                    {selectedSupplierLinks.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        {tr('Sin referencias vinculadas aún.', 'No linked products yet.')}
                      </p>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {selectedSupplierLinks.map((ps) => {
                          const p = productMap.get(ps.productId);
                          return (
                            <li key={ps.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="font-medium text-slate-900 truncate">{p?.name || ps.productId}</p>
                                <p className="text-slate-500 font-mono">
                                  {tr('Ref. prov:', 'Supp. ref:')} {ps.supplierRef || '—'}{' '}
                                  {ps.isPrimary ? `· ${tr('Principal', 'Primary')}` : ''}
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
                                      priceNote: tr('Actualización tarifa', 'Rate update'),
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
                <h2 className="text-base font-semibold text-slate-900">
                  {tr('Comparativa de precios entre proveedores', 'Supplier price comparison')}
                </h2>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Compara coste, descuentos, plazo y pedido mínimo por producto',
                    'Compare cost, discounts, lead time, and minimum order by product'
                  )}
                </p>
              </div>
              <div className="min-w-[280px]">
                <SearchableCreatableSelect
                  value={compareProductId}
                  onChange={setCompareProductId}
                  allowClear={false}
                  options={dataset.products.map((p) => ({
                    value: p.id,
                    label: p.name,
                    sublabel: p.sku || tr('Sin SKU', 'No SKU'),
                  }))}
                  placeholder={tr('Buscar producto a comparar...', 'Select product to compare...')}
                  searchPlaceholder={tr('Buscar por nombre o SKU...', 'Search by name or SKU...')}
                />
              </div>
            </div>

            {comparisonLinks.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                {tr('Este producto no tiene proveedores vinculados.', 'This product has no linked suppliers.')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">{tr('Proveedor', 'Supplier')}</th>
                      <th className="py-2.5 px-4">{tr('Ref. Proveedor', 'Supplier Ref.')}</th>
                      <th className="py-2.5 px-4 text-right">{tr('Precio compra', 'Purchase price')}</th>
                      <th className="py-2.5 px-4 text-right">{tr('Dto. %', 'Disc. %')}</th>
                      <th className="py-2.5 px-4 text-right">{tr('Coste neto', 'Net cost')}</th>
                      <th className="py-2.5 px-4 text-right">{tr('Ped. mín', 'Min. order')}</th>
                      <th className="py-2.5 px-4 text-right">{tr('Plazo', 'Lead time')}</th>
                      <th className="py-2.5 px-4">{tr('Histórico', 'History')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {comparisonLinks.map((ps) => {
                      const sup = supplierMap.get(ps.supplierId);
                      const netCost = ps.purchasePrice * (1 - (ps.discountPct || 0) / 100);
                      return (
                        <tr key={ps.id}>
                          <td className="py-3 px-4 font-medium text-slate-900">
                            {sup?.tradeName || ps.supplierId} {ps.isPrimary ? `· ${tr('Principal', 'Primary')}` : ''}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600">{ps.supplierRef || '—'}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCurrency(ps.purchasePrice)}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{ps.discountPct || 0}%</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatCurrency(netCost)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">{ps.minOrderQty || 1}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {ps.deliveryDays || 0} {tr('d', 'd')}
                          </td>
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
              <h3 className="text-sm font-semibold text-slate-900">
                {tr('Todas las relaciones Producto–Proveedor', 'All Product–Supplier links')}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">{tr('Producto', 'Product')}</th>
                    <th className="py-2.5 px-4">{tr('Proveedor', 'Supplier')}</th>
                    <th className="py-2.5 px-4">{tr('Actualización', 'Updated')}</th>
                    <th className="py-2.5 px-4 text-right">{tr('Precio compra', 'Purchase price')}</th>
                    <th className="py-2.5 px-4 text-right">{tr('Acciones', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataset.productSuppliers.map((ps) => (
                    <tr key={ps.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        {productMap.get(ps.productId)?.name || ps.productId}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {supplierMap.get(ps.supplierId)?.tradeName || ps.supplierId}{' '}
                        {ps.isPrimary ? `· ${tr('Principal', 'Primary')}` : ''}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-500">{ps.priceUpdatedAt || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatCurrency(ps.purchasePrice)}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void deleteRecord(
                              'productSuppliers',
                              ps.id,
                              tr('Relación producto-proveedor', 'Product-supplier link')
                            )
                              .then(onRefresh)
                              .catch((err) =>
                                setActionError(err instanceof Error ? err.message : tr('Error al eliminar', 'Delete error'))
                              )
                          }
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
              {tr('Productos sin proveedor asignado', 'Products without an assigned supplier')} ({productsWithoutSupplier.length})
            </h2>
          </div>
          {productsWithoutSupplier.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {tr('Todos los productos tienen al menos un proveedor vinculado.', 'All products have at least one linked supplier.')}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {productsWithoutSupplier.map((p) => (
                <li key={p.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{p.name}</p>
                    <p className="text-xs text-slate-500 font-mono">{p.sku || tr('Sin SKU', 'No SKU')}</p>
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
                        priceNote: tr('Asignación inicial', 'Initial assignment'),
                      });
                      setLinkModalOpen(true);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg"
                  >
                    {tr('Asignar proveedor', 'Assign supplier')}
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
        title={
          editingSup
            ? `${tr('Editar proveedor', 'Edit supplier')}: ${editingSup.tradeName}`
            : tr('Nuevo proveedor', 'New supplier')
        }
        size="lg"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Nombre comercial *', 'Trade name *')}
              </label>
              <input
                type="text"
                required
                value={supForm.tradeName}
                onChange={(e) => setSupForm({ ...supForm, tradeName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Razón social', 'Legal name')}
              </label>
              <input
                type="text"
                value={supForm.legalName || ''}
                onChange={(e) => setSupForm({ ...supForm, legalName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('CIF / NIF / VAT', 'Tax ID / VAT')}
              </label>
              <input
                type="text"
                value={supForm.taxId || ''}
                onChange={(e) => setSupForm({ ...supForm, taxId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Código proveedor', 'Supplier code')}
              </label>
              <input
                type="text"
                value={supForm.supplierCode || ''}
                onChange={(e) => setSupForm({ ...supForm, supplierCode: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tipo', 'Type')}</label>
              <select
                value={supForm.supplierType}
                onChange={(e) => setSupForm({ ...supForm, supplierType: e.target.value as Supplier['supplierType'] })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="manufacturer">{tr('Fabricante', 'Manufacturer')}</option>
                <option value="wholesaler">{tr('Mayorista', 'Wholesaler')}</option>
                <option value="importer">{tr('Importador', 'Importer')}</option>
                <option value="distributor">{tr('Distribuidor', 'Distributor')}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Estado', 'Status')}</label>
              <select
                value={supForm.status}
                onChange={(e) => setSupForm({ ...supForm, status: e.target.value as Supplier['status'] })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="active">{tr('Activo', 'Active')}</option>
                <option value="inactive">{tr('Inactivo', 'Inactive')}</option>
                <option value="archived">{tr('Archivado', 'Archived')}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('País', 'Country')}</label>
              <ConsistentSelect
                value={supForm.country || ''}
                onChange={(val) => setSupForm({ ...supForm, country: val })}
                options={toLocalizedOptions(COUNTRIES, lang)}
                placeholder={tr('Selecciona país...', 'Select country...')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Provincia', 'Province / State')}
              </label>
              <ConsistentSelect
                value={supForm.province || ''}
                onChange={(val) => setSupForm({ ...supForm, province: val })}
                options={toLocalizedOptions(PROVINCES_ES, lang)}
                placeholder={tr('Selecciona provincia...', 'Select province...')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Localidad', 'City')}</label>
              <input
                type="text"
                value={supForm.city || ''}
                onChange={(e) => setSupForm({ ...supForm, city: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Persona de contacto', 'Contact person')}
              </label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Teléfono', 'Phone')}</label>
              <input
                type="text"
                value={supForm.phone || ''}
                onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Moneda de compra', 'Purchase currency')}
              </label>
              <ConsistentSelect
                value={supForm.purchaseCurrency || 'EUR'}
                onChange={(val) => setSupForm({ ...supForm, purchaseCurrency: val || 'EUR' })}
                options={CURRENCY_OPTIONS}
                placeholder={tr('Selecciona moneda...', 'Select currency...')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Condiciones de pago', 'Payment terms')}
              </label>
              <ConsistentSelect
                value={supForm.paymentTerms || ''}
                onChange={(val) => setSupForm({ ...supForm, paymentTerms: val })}
                options={toLocalizedOptions(PAYMENT_TERMS, lang)}
                placeholder={tr('Selecciona plazo de pago...', 'Select payment terms...')}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Plazo entrega (días)', 'Lead time (days)')}
              </label>
              <input
                type="number"
                min="0"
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
                  explanation={tr(
                    'Términos internacionales de comercio que fijan dónde se entrega la mercancía y quién asume flete, seguro y riesgo.',
                    'International commercial terms defining delivery point and who bears freight, insurance, and risk.'
                  )}
                  example={tr('DAP = entregado en tu almacén sin despachar importación', 'DAP = delivered at your warehouse uncleared')}
                />
              </label>
              <ConsistentSelect
                value={supForm.incoterms || ''}
                onChange={(val) => setSupForm({ ...supForm, incoterms: val })}
                options={INCOTERMS}
                placeholder={tr('Selecciona Incoterm...', 'Select Incoterm...')}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSupModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              {tr('Cancelar', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              {tr('Guardar proveedor', 'Save supplier')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Link Product-Supplier Modal */}
      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title={
          editingLink
            ? tr('Editar condiciones de proveedor', 'Edit supplier terms')
            : tr('Asociar producto a proveedor', 'Link product to supplier')
        }
        size="md"
      >
        <form onSubmit={handleSaveLink} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Producto *', 'Product *')}</label>
              <SearchableCreatableSelect
                disabled={Boolean(editingLink)}
                value={linkForm.productId}
                onChange={(val) => setLinkForm({ ...linkForm, productId: val })}
                options={dataset.products.map((p) => ({
                  value: p.id,
                  label: p.name,
                  sublabel: p.sku || tr('Sin SKU', 'No SKU'),
                }))}
                placeholder={tr('Buscar o crear producto...', 'Search or create product...')}
                searchPlaceholder={tr('Nombre o SKU...', 'Name or SKU...')}
                createLabel={tr('Crear producto', 'Create product')}
                onCreateNew={editingLink ? undefined : handleQuickCreateProductFromLink}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Proveedor *', 'Supplier *')}</label>
              <SearchableCreatableSelect
                disabled={Boolean(editingLink)}
                value={linkForm.supplierId}
                onChange={(val) => setLinkForm({ ...linkForm, supplierId: val })}
                options={dataset.suppliers.map((s) => ({
                  value: s.id,
                  label: s.tradeName,
                  sublabel: s.supplierCode || s.city || undefined,
                }))}
                placeholder={tr('Buscar o crear proveedor...', 'Search or create supplier...')}
                searchPlaceholder={tr('Nombre del proveedor...', 'Supplier name...')}
                createLabel={tr('Crear proveedor', 'Create supplier')}
                onCreateNew={editingLink ? undefined : handleQuickCreateSupplierFromLink}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Referencia en proveedor', 'Supplier reference')}
              </label>
              <input
                type="text"
                value={linkForm.supplierRef}
                onChange={(e) => setLinkForm({ ...linkForm, supplierRef: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Precio compra *', 'Purchase price *')}
              </label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Descuento (%)', 'Discount (%)')}
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={linkForm.discountPct}
                onChange={(e) => setLinkForm({ ...linkForm, discountPct: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Pedido mínimo (uds.)', 'Minimum order (units)')}
              </label>
              <input
                type="number"
                min="1"
                value={linkForm.minOrderQty}
                onChange={(e) => setLinkForm({ ...linkForm, minOrderQty: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Plazo entrega (días)', 'Lead time (days)')}
              </label>
              <input
                type="number"
                min="0"
                value={linkForm.deliveryDays}
                onChange={(e) => setLinkForm({ ...linkForm, deliveryDays: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Nota histórico precio', 'Price history note')}
              </label>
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
            {tr('Establecer como proveedor principal de este producto', 'Set as primary supplier for this product')}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setLinkModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              {tr('Cancelar', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              {tr('Guardar relación', 'Save link')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

