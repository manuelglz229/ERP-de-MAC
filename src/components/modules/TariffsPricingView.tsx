import React, { useMemo, useState } from 'react';
import { AlertCircle, Calculator, Edit3, History, Plus, Tag, Trash2, X } from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { CatalogDataset, Tariff, TariffOverride } from '../../types/catalog';
import { useI18n } from '../../i18n/I18nContext';
import { computeMarginAndMarkup, computePriceWithVat, formatCurrency } from '../../utils/formatters';
import { FieldHint, ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface TariffsPricingViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

const VALID_TARIFF_TYPES: Tariff['tariffType'][] = [
  'general',
  'distributors',
  'stores',
  'client_group',
  'client_specific',
];

export const TariffsPricingView: React.FC<TariffsPricingViewProps> = ({ dataset, onRefresh }) => {
  const { tr } = useI18n();
  const [selectedTariffId, setSelectedTariffId] = useState<string>(dataset.tariffs[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Tariff | null>(null);
  const [actionError, setActionError] = useState('');

  const TARIFF_TYPE_LABELS: Record<Tariff['tariffType'], string> = {
    general: tr('Tarifa General', 'General Rate'),
    distributors: tr('Distribuidores', 'Distributors'),
    stores: tr('Tiendas', 'Stores'),
    client_group: tr('Grupo de Clientes', 'Client Group'),
    client_specific: tr('Específica por Cliente', 'Client-Specific'),
  };

  const [form, setForm] = useState<Omit<Tariff, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>({
    name: '',
    tariffType: 'general',
    currency: 'EUR',
    discountPct: 0,
    minPriceFloor: 0,
    validFrom: '2026-01-01',
    validTo: '2026-12-31',
    targetClientId: '',
    targetGroupId: '',
    priceOverrides: [],
    history: [],
    active: true,
  });

  const activeTariff = useMemo(
    () => dataset.tariffs.find((t) => t.id === selectedTariffId) || dataset.tariffs[0] || null,
    [dataset.tariffs, selectedTariffId]
  );

  const openCreate = () => {
    setActionError('');
    setEditing(null);
    setForm({
      name: '',
      tariffType: 'general',
      currency: dataset.workspace?.defaultCurrency || 'EUR',
      discountPct: 0,
      minPriceFloor: 0,
      validFrom: '2026-01-01',
      validTo: '2026-12-31',
      targetClientId: '',
      targetGroupId: '',
      priceOverrides: [],
      history: [{ date: new Date().toISOString().slice(0, 10), summary: tr('Creación de tarifa', 'Rate list created') }],
      active: true,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim().slice(0, 160);
    if (!cleanName) return;
    setActionError('');
    const today = new Date().toISOString().slice(0, 10);
    const rawDiscount = Number(form.discountPct);
    const discountPct = Number.isFinite(rawDiscount) ? Math.max(0, Math.min(100, rawDiscount)) : 0;
    const rawFloor = Number(form.minPriceFloor);
    const minPriceFloor = Number.isFinite(rawFloor) ? Math.max(0, rawFloor) : 0;
    const tariffType = VALID_TARIFF_TYPES.includes(form.tariffType) ? form.tariffType : 'general';
    const currency = (form.currency || 'EUR').trim().toUpperCase().slice(0, 8) || 'EUR';

    const payload: Omit<Tariff, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
      name: cleanName,
      tariffType,
      currency,
      discountPct,
      minPriceFloor,
      validFrom: (form.validFrom || '').trim().slice(0, 32),
      validTo: (form.validTo || '').trim().slice(0, 32),
      targetClientId: (form.targetClientId || '').trim().slice(0, 128),
      targetGroupId: (form.targetGroupId || '').trim().slice(0, 128),
      priceOverrides: (form.priceOverrides || []).slice(0, 60).map((o) => ({
        productId: String(o.productId || '').slice(0, 128),
        ...(o.variantId ? { variantId: String(o.variantId).slice(0, 128) } : {}),
        customPrice: Number.isFinite(Number(o.customPrice)) ? Math.max(0, Number(o.customPrice)) : 0,
      })),
      history: [
        ...(form.history || []).slice(-24).map((h) => ({
          date: String(h.date || today).slice(0, 32),
          summary: String(h.summary || '').slice(0, 200),
        })),
        {
          date: today,
          summary: editing
            ? tr(`Actualización (${discountPct}% dto)`, `Updated (${discountPct}% disc.)`)
            : tr('Creación inicial', 'Initial creation'),
        },
      ].slice(-25),
      active: Boolean(form.active),
    };

    try {
      if (editing) {
        await updateRecord('tariffs', editing.id, payload, payload.name, `${tr('Tarifa actualizada', 'Updated rate list')}: "${payload.name}"`);
      } else {
        await createRecord('tariffs', 'tar', payload, payload.name, `${tr('Nueva tarifa creada', 'Created new rate list')}: ${payload.name}`);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar la tarifa.', 'Could not save rate list.'));
    }
  };

  const handleOverrideChange = async (productId: string, customPrice: number) => {
    if (!activeTariff || !Number.isFinite(customPrice) || customPrice < 0) return;
    setActionError('');
    const nextOverrides: TariffOverride[] = [
      ...(activeTariff.priceOverrides || []).filter((o) => o.productId !== productId || o.variantId),
      { productId: productId.slice(0, 128), customPrice: Math.max(0, customPrice) },
    ].slice(0, 60);
    try {
      await updateRecord(
        'tariffs',
        activeTariff.id,
        {
          priceOverrides: nextOverrides,
          history: [
            ...(activeTariff.history || []).slice(-24),
            { date: new Date().toISOString().slice(0, 10), summary: tr('Precio específico actualizado', 'Custom price override updated') },
          ].slice(-25),
        },
        activeTariff.name,
        `${tr('Precio específico actualizado en tarifa', 'Custom price updated in rate list')} ${activeTariff.name}`
      );
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo actualizar el precio.', 'Could not update price override.'));
    }
  };

  const handleDeleteTariff = async (t: Tariff) => {
    setActionError('');
    try {
      await deleteRecord('tariffs', t.id, t.name);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo eliminar la tarifa.', 'Could not delete rate list.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Tarifas y Precios', 'Rate Lists & Pricing')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Listas de precios para canal general, distribuidores, tiendas, grupos y clientes con cálculo automático de márgenes e IVA',
              'Price lists for general channel, distributors, stores, groups, and clients with automatic margin & VAT calculation'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {tr('Nueva tarifa', 'New rate list')}
        </button>
      </div>

      <ModuleGuideBanner
        title={tr('Política de tarifas, precios suelo y control de rentabilidad', 'Pricing policy, floor prices & margin control')}
        summary={tr(
          'En lugar de duplicar productos para cada tipo de comprador, las empresas mantienen un PVP base único y aplican tarifas específicas por canal, grupo o cliente con precios mínimos protegidos.',
          'Instead of duplicating products for each buyer segment, companies maintain a single base RRP and apply channel, group, or client rate lists with protected minimum prices.'
        )}
        takeaways={[
          tr('Descuento lineal vs Override: Puedes aplicar un % global de tarifa o fijar un precio neto manual para un producto concreto.', 'Linear discount vs Override: apply a global rate % or set a manual net price for a specific item.'),
          tr('Precio mínimo suelo: Evita vender por debajo del umbral de rentabilidad aunque el descuento sea alto.', 'Minimum floor price: prevents selling below profitability thresholds regardless of discount.'),
          tr('Simulador en tiempo real: Modifica cualquier celda de "Precio Tarifa" para comprobar al instante cómo impacta en el margen.', 'Live simulator: edit any "Rate Price" cell to see instant margin impact.'),
        ]}
      />

      {actionError && !modalOpen && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {actionError}
          </span>
          <button type="button" onClick={() => setActionError('')} className="p-0.5 text-rose-600 hover:text-rose-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {dataset.tariffs.map((t) => {
          const isSelected = activeTariff?.id === t.id;
          return (
            <div
              key={t.id}
              onClick={() => setSelectedTariffId(t.id)}
              className={`bg-white border rounded-xl p-5 cursor-pointer transition-colors space-y-2 ${
                isSelected ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Tag className="w-4 h-4 text-slate-500 shrink-0" />
                  <h3 className="font-semibold text-slate-900 truncate">{t.name}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActionError('');
                      setEditing(t);
                      setForm({
                        name: t.name,
                        tariffType: t.tariffType,
                        currency: t.currency || 'EUR',
                        discountPct: t.discountPct ?? 0,
                        minPriceFloor: t.minPriceFloor ?? 0,
                        validFrom: t.validFrom || '',
                        validTo: t.validTo || '',
                        targetClientId: t.targetClientId || '',
                        targetGroupId: t.targetGroupId || '',
                        priceOverrides: (t.priceOverrides || []).slice(0, 60),
                        history: (t.history || []).slice(-25),
                        active: Boolean(t.active),
                      });
                      setModalOpen(true);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-900"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteTariff(t);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                {TARIFF_TYPE_LABELS[t.tariffType]} · {tr('Dto.', 'Disc.')}: <strong className="font-mono">{t.discountPct || 0}%</strong> · {tr('Mín.', 'Min.')}: {formatCurrency(t.minPriceFloor, t.currency)}
              </p>
              <p className="text-xs text-slate-400 font-mono">
                {tr('Vigencia', 'Valid')}: {t.validFrom || '—'} → {t.validTo || '—'} · {t.active ? tr('Vigente', 'Active') : tr('Inactiva', 'Inactive')}
              </p>
            </div>
          );
        })}
      </div>

      {activeTariff && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">
                {tr('Simulador y matriz de precios:', 'Pricing simulator & matrix:')} {activeTariff.name}
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              {tr('Edita el precio neto específico para sobrescribir la tarifa base del producto', 'Edit the specific net price to override the base product rate')}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">{tr('Producto / SKU', 'Product / SKU')}</th>
                  <th className="py-3 px-4 text-right">{tr('Coste compra', 'Purchase cost')}</th>
                  <th className="py-3 px-4 text-right">{tr('PVP Base', 'Base Price')}</th>
                  <th className="py-3 px-4 text-right">{tr('Precio Tarifa (Neto)', 'Rate Price (Net)')}</th>
                  <th className="py-3 px-4 text-right">{tr('Con IVA', 'Incl. VAT')}</th>
                  <th className="py-3 px-4 text-right">{tr('Margen', 'Margin')}</th>
                  <th className="py-3 px-4 text-right">{tr('Recargo', 'Markup')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dataset.products.map((p) => {
                  const override = activeTariff.priceOverrides?.find((o) => o.productId === p.id && !o.variantId);
                  const computed = override
                    ? override.customPrice
                    : Math.max(
                        activeTariff.minPriceFloor || 0,
                        Number((p.salePrice * (1 - (activeTariff.discountPct || 0) / 100)).toFixed(2))
                      );
                  const withVat = computePriceWithVat(computed, p.vatRate ?? 21, 0);
                  const { marginPct, markupPct } = computeMarginAndMarkup(p.costPrice || 0, computed);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{p.name}</p>
                        <p className="text-xs text-slate-500 font-mono">{p.sku || '—'}</p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatCurrency(p.costPrice, activeTariff.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatCurrency(p.salePrice, activeTariff.currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <input
                          type="number"
                          step="0.01"
                          defaultValue={computed}
                          onBlur={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val) && val !== computed) {
                              void handleOverrideChange(p.id, val);
                            }
                          }}
                          className="w-28 px-2 py-1 text-right text-sm font-mono font-semibold border border-slate-300 rounded tabular-nums"
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {formatCurrency(withVat, activeTariff.currency)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono text-xs tabular-nums ${marginPct < 15 ? 'text-rose-700 font-semibold' : 'text-emerald-700'}`}>
                        {marginPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {markupPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {(activeTariff.history || []).length > 0 && (
            <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                <History className="w-3.5 h-3.5" /> {tr('Histórico de tarifa:', 'Rate history:')}
              </span>
              {activeTariff.history!.map((h, i) => (
                <span key={i} className="font-mono">
                  {h.date} — {h.summary}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `${tr('Editar tarifa:', 'Edit rate list:')} ${editing.name}` : tr('Nueva tarifa comercial', 'New commercial rate list')}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {actionError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre de la tarifa *', 'Rate list name *')}</label>
              <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tipo', 'Type')}</label>
              <select value={form.tariffType} onChange={(e) => setForm({ ...form, tariffType: e.target.value as Tariff['tariffType'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                {Object.entries(TARIFF_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Moneda', 'Currency')}</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Descuento porcentual (%)', 'Percentage discount (%)')}</label>
              <input type="number" step="0.5" value={form.discountPct ?? 0} onChange={(e) => setForm({ ...form, discountPct: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Precio mínimo suelo', 'Minimum floor price')}
                <FieldHint
                  title={tr('Precio mínimo suelo', 'Minimum floor price')}
                  explanation={tr(
                    'Importe mínimo por debajo del cual la tarifa nunca dejará caer el precio de venta calculado tras descuentos.',
                    'Minimum threshold below which the rate list will never drop the calculated selling price after discounts.'
                  )}
                />
              </label>
              <input type="number" step="0.01" value={form.minPriceFloor ?? 0} onChange={(e) => setForm({ ...form, minPriceFloor: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Válida desde', 'Valid from')}</label>
              <input type="date" value={form.validFrom || ''} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Válida hasta', 'Valid to')}</label>
              <input type="date" value={form.validTo || ''} onChange={(e) => setForm({ ...form, validTo: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            {form.tariffType === 'client_specific' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Cliente específico', 'Specific client')}</label>
                <SearchableCreatableSelect
                  value={form.targetClientId || ''}
                  onChange={(val) => setForm({ ...form, targetClientId: val })}
                  options={dataset.clients.map((c) => ({
                    value: c.id,
                    label: c.tradeName,
                    sublabel: c.clientCode || c.city || undefined,
                  }))}
                  placeholder={tr('Buscar o crear cliente...', 'Search or create client...')}
                  createLabel={tr('Crear cliente', 'Create client')}
                  onCreateNew={async (rawTradeName) => {
                    const tradeName = rawTradeName.trim().slice(0, 180);
                    if (!tradeName) return null;
                    try {
                      const created = await createRecord(
                        'clients',
                        'cli',
                        { tradeName, status: 'active', country: 'España' },
                        tradeName,
                        `${tr('Cliente creado desde tarifa', 'Client created from rate list')}: ${tradeName}`
                      );
                      await onRefresh();
                      return created.id;
                    } catch (err) {
                      setActionError(err instanceof Error ? err.message : tr('No se pudo crear el cliente.', 'Could not create client.'));
                      return null;
                    }
                  }}
                />
              </div>
            )}
            {form.tariffType === 'client_group' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Grupo de clientes', 'Client group')}</label>
                <SearchableCreatableSelect
                  value={form.targetGroupId || ''}
                  onChange={(val) => setGroupTarget(val)}
                  options={dataset.clientGroups.map((g) => ({
                    value: g.id,
                    label: g.name,
                    sublabel: `${tr('Dto.', 'Disc.')} ${g.discountPct || 0}%`,
                  }))}
                  placeholder={tr('Buscar o crear grupo...', 'Search or create group...')}
                  createLabel={tr('Crear grupo', 'Create group')}
                  onCreateNew={async (rawName) => {
                    const name = rawName.trim().slice(0, 160);
                    if (!name) return null;
                    try {
                      const created = await createRecord(
                        'clientGroups',
                        'grp',
                        { name, groupType: 'sector', discountPct: 0 },
                        name,
                        `${tr('Grupo creado desde tarifa', 'Group created from rate list')}: ${name}`
                      );
                      await onRefresh();
                      return created.id;
                    } catch (err) {
                      setActionError(err instanceof Error ? err.message : tr('No se pudo crear el grupo.', 'Could not create group.'));
                      return null;
                    }
                  }}
                />
              </div>
            )}
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            {tr('Tarifa activa y vigente', 'Active & valid rate list')}
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              {tr('Cancelar', 'Cancel')}
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              {tr('Guardar tarifa', 'Save rate list')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );

  function setGroupTarget(targetGroupId: string) {
    setForm((prev) => ({ ...prev, targetGroupId }));
  }
};
