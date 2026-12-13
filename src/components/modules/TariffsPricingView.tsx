import React, { useMemo, useState } from 'react';
import { Calculator, Edit3, History, Plus, Tag, Trash2 } from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { CatalogDataset, Tariff, TariffOverride } from '../../types/catalog';
import { computeMarginAndMarkup, computePriceWithVat, formatCurrency } from '../../utils/formatters';
import { FieldHint, ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface TariffsPricingViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

const TARIFF_TYPE_LABELS: Record<Tariff['tariffType'], string> = {
  general: 'Tarifa General',
  distributors: 'Distribuidores',
  stores: 'Tiendas',
  client_group: 'Grupo de Clientes',
  client_specific: 'Específica por Cliente',
};

export const TariffsPricingView: React.FC<TariffsPricingViewProps> = ({ dataset, onRefresh }) => {
  const [selectedTariffId, setSelectedTariffId] = useState<string>(dataset.tariffs[0]?.id || '');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Tariff | null>(null);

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
      history: [{ date: new Date().toISOString().slice(0, 10), summary: 'Creación de tarifa' }],
      active: true,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const payload = {
      ...form,
      name: form.name.trim(),
      discountPct: Number(form.discountPct) || 0,
      minPriceFloor: Number(form.minPriceFloor) || 0,
      history: [
        ...(form.history || []),
        { date: today, summary: editing ? `Actualización (${form.discountPct}% dto)` : 'Creación inicial' },
      ].slice(-20),
    };
    if (editing) {
      await updateRecord('tariffs', editing.id, payload, payload.name, `Tarifa "${payload.name}" actualizada`);
    } else {
      await createRecord('tariffs', 'tar', payload, payload.name, `Nueva tarifa creada: ${payload.name}`);
    }
    setModalOpen(false);
    await onRefresh();
  };

  const handleOverrideChange = async (productId: string, customPrice: number) => {
    if (!activeTariff) return;
    const nextOverrides: TariffOverride[] = [
      ...(activeTariff.priceOverrides || []).filter((o) => o.productId !== productId || o.variantId),
      { productId, customPrice },
    ];
    await updateRecord(
      'tariffs',
      activeTariff.id,
      {
        priceOverrides: nextOverrides,
        history: [
          ...(activeTariff.history || []),
          { date: new Date().toISOString().slice(0, 10), summary: `Precio específico actualizado` },
        ].slice(-20),
      },
      activeTariff.name,
      `Precio específico actualizado en tarifa ${activeTariff.name}`
    );
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tarifas y Precios</h1>
          <p className="text-sm text-slate-500 mt-1">
            Listas de precios para canal general, distribuidores, tiendas, grupos y clientes con cálculo automático de márgenes e IVA
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Nueva tarifa
        </button>
      </div>

      <ModuleGuideBanner
        title="Política de tarifas, precios suelo y control de rentabilidad"
        summary="En lugar de duplicar productos para cada tipo de comprador, las empresas mantienen un PVP base único y aplican tarifas específicas por canal, grupo o cliente con precios mínimos protegidos."
        takeaways={[
          'Descuento lineal vs Override: Puedes aplicar un % global de tarifa o fijar un precio neto manual para un producto concreto.',
          'Precio mínimo suelo: Evita vender por debajo del umbral de rentabilidad aunque el descuento sea alto.',
          'Simulador en tiempo real: Modifica cualquier celda de "Precio Tarifa" para comprobar al instante cómo impacta en el margen.',
        ]}
      />

      {/* Tariffs Strip */}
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
                      setEditing(t);
                      setForm({ ...t });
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
                      void deleteRecord('tariffs', t.id, t.name).then(onRefresh);
                    }}
                    className="p-1 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                {TARIFF_TYPE_LABELS[t.tariffType]} · Dto.: <strong className="font-mono">{t.discountPct || 0}%</strong> · Mín.: {formatCurrency(t.minPriceFloor, t.currency)}
              </p>
              <p className="text-xs text-slate-400 font-mono">
                Vigencia: {t.validFrom || '—'} → {t.validTo || '—'} · {t.active ? 'Vigente' : 'Inactiva'}
              </p>
            </div>
          );
        })}
      </div>

      {/* Pricing Matrix & Margin Simulator */}
      {activeTariff && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-4 h-4 text-slate-700" />
              <h2 className="text-base font-semibold text-slate-900">
                Simulador y matriz de precios: {activeTariff.name}
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Edita el precio neto específico para sobrescribir la tarifa base del producto
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Producto / SKU</th>
                  <th className="py-3 px-4 text-right">Coste compra</th>
                  <th className="py-3 px-4 text-right">PVP Base</th>
                  <th className="py-3 px-4 text-right">Precio Tarifa (Neto)</th>
                  <th className="py-3 px-4 text-right">Con IVA</th>
                  <th className="py-3 px-4 text-right">Margen</th>
                  <th className="py-3 px-4 text-right">Recargo</th>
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
                <History className="w-3.5 h-3.5" /> Histórico de tarifa:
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

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar tarifa: ${editing.name}` : 'Nueva tarifa comercial'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre de la tarifa *</label>
              <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select value={form.tariffType} onChange={(e) => setForm({ ...form, tariffType: e.target.value as Tariff['tariffType'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                {Object.entries(TARIFF_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Moneda</label>
              <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
                <option value="GBP">GBP</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Descuento porcentual (%)</label>
              <input type="number" step="0.5" value={form.discountPct ?? 0} onChange={(e) => setForm({ ...form, discountPct: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Precio mínimo suelo
                <FieldHint
                  title="Precio mínimo suelo"
                  explanation="Importe mínimo por debajo del cual la tarifa nunca dejará caer el precio de venta calculado tras descuentos."
                />
              </label>
              <input type="number" step="0.01" value={form.minPriceFloor ?? 0} onChange={(e) => setForm({ ...form, minPriceFloor: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Válida desde</label>
              <input type="date" value={form.validFrom || ''} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Válida hasta</label>
              <input type="date" value={form.validTo || ''} onChange={(e) => setForm({ ...form, validTo: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            {form.tariffType === 'client_specific' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Cliente específico</label>
                <SearchableCreatableSelect
                  value={form.targetClientId || ''}
                  onChange={(val) => setForm({ ...form, targetClientId: val })}
                  options={dataset.clients.map((c) => ({
                    value: c.id,
                    label: c.tradeName,
                    sublabel: c.clientCode || c.city || undefined,
                  }))}
                  placeholder="Buscar o crear cliente..."
                  createLabel="Crear cliente"
                  onCreateNew={async (tradeName) => {
                    const created = await createRecord(
                      'clients',
                      'cli',
                      { tradeName, status: 'active', country: 'España' },
                      tradeName,
                      `Cliente creado desde tarifa: ${tradeName}`
                    );
                    await onRefresh();
                    return created.id;
                  }}
                />
              </div>
            )}
            {form.tariffType === 'client_group' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Grupo de clientes</label>
                <SearchableCreatableSelect
                  value={form.targetGroupId || ''}
                  onChange={(val) => setGroupTarget(val)}
                  options={dataset.clientGroups.map((g) => ({
                    value: g.id,
                    label: g.name,
                    sublabel: `Dto. ${g.discountPct || 0}%`,
                  }))}
                  placeholder="Buscar o crear grupo..."
                  createLabel="Crear grupo"
                  onCreateNew={async (name) => {
                    const created = await createRecord(
                      'clientGroups',
                      'grp',
                      { name, groupType: 'sector', discountPct: 0 },
                      name,
                      `Grupo creado desde tarifa: ${name}`
                    );
                    await onRefresh();
                    return created.id;
                  }}
                />
              </div>
            )}
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Tarifa activa y vigente
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">
              Guardar tarifa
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
