import React, { useMemo, useState } from 'react';
import { AlertCircle, Award, Building2, Edit3, ExternalLink, Plus, Trash2, X } from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { Brand, CatalogDataset, Manufacturer } from '../../types/catalog';
import { COUNTRIES, toLocalizedOptions, translateCatalogOption } from '../../constants/catalogOptions';
import { useI18n } from '../../i18n/I18nContext';
import { formatCurrency } from '../../utils/formatters';
import { sanitizeExternalHref, sanitizeMediaSrc } from '../../utils/urlSecurity';
import { ConsistentSelect } from '../ui/ConsistentSelect';
import { ModuleGuideBanner } from '../ui/DidacticComponents';
import { ImageField } from '../ui/ImageField';
import { Modal } from '../ui/Modal';

interface BrandsManufacturersViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

export const BrandsManufacturersView: React.FC<BrandsManufacturersViewProps> = ({
  dataset,
  onRefresh,
}) => {
  const { lang, tr } = useI18n();
  const [tab, setTab] = useState<'brands' | 'manufacturers'>('brands');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [editingMfg, setEditingMfg] = useState<Manufacturer | null>(null);
  const [actionError, setActionError] = useState('');

  const localizedCountries = useMemo(() => toLocalizedOptions(COUNTRIES, lang), [lang]);

  const [brandForm, setBrandForm] = useState({
    name: '',
    description: '',
    country: '',
    website: '',
    contactEmail: '',
    contactPhone: '',
    logoUrl: '',
  });

  const [mfgForm, setMfgForm] = useState({
    name: '',
    country: '',
    website: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    notes: '',
  });

  const relatedProducts = useMemo(() => {
    if (!selectedId) return [];
    return tab === 'brands'
      ? dataset.products.filter((p) => p.brandId === selectedId)
      : dataset.products.filter((p) => p.manufacturerId === selectedId);
  }, [selectedId, tab, dataset.products]);

  const openNew = () => {
    setActionError('');
    if (tab === 'brands') {
      setEditingBrand(null);
      setBrandForm({ name: '', description: '', country: '', website: '', contactEmail: '', contactPhone: '', logoUrl: '' });
    } else {
      setEditingMfg(null);
      setMfgForm({ name: '', country: '', website: '', contactName: '', contactEmail: '', contactPhone: '', notes: '' });
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    try {
      if (tab === 'brands') {
        const name = brandForm.name.trim().slice(0, 160);
        if (!name) return;
        const payload = {
          name,
          description: brandForm.description.trim().slice(0, 2000),
          country: brandForm.country.trim().slice(0, 100),
          website: brandForm.website.trim().slice(0, 300),
          contactEmail: brandForm.contactEmail.trim().slice(0, 160),
          contactPhone: brandForm.contactPhone.trim().slice(0, 64),
          logoUrl: brandForm.logoUrl.trim().slice(0, 150000),
        };
        if (editingBrand) {
          await updateRecord('brands', editingBrand.id, payload, name, tr('Marca actualizada', 'Brand updated'));
        } else {
          await createRecord('brands', 'brd', payload, name, `${tr('Nueva marca registrada', 'Registered new brand')}: ${name}`);
        }
      } else {
        const name = mfgForm.name.trim().slice(0, 160);
        if (!name) return;
        const payload = {
          name,
          country: mfgForm.country.trim().slice(0, 100),
          website: mfgForm.website.trim().slice(0, 300),
          contactName: mfgForm.contactName.trim().slice(0, 160),
          contactEmail: mfgForm.contactEmail.trim().slice(0, 160),
          contactPhone: mfgForm.contactPhone.trim().slice(0, 64),
          notes: mfgForm.notes.trim().slice(0, 2000),
        };
        if (editingMfg) {
          await updateRecord('manufacturers', editingMfg.id, payload, name, tr('Fabricante actualizado', 'Manufacturer updated'));
        } else {
          await createRecord('manufacturers', 'mfg', payload, name, `${tr('Nuevo fabricante registrado', 'Registered new manufacturer')}: ${name}`);
        }
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar el registro.', 'Could not save record.'));
    }
  };

  const handleDeleteEntity = async (col: 'brands' | 'manufacturers', id: string, name: string) => {
    setActionError('');
    try {
      await deleteRecord(col, id, name);
      if (selectedId === id) setSelectedId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo eliminar el registro.', 'Could not delete record.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Marcas y Fabricantes', 'Brands & Manufacturers')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Directorio de marcas comerciales, logotipos, fabricantes y consulta de su catálogo vinculado',
              'Directory of commercial brands, logos, manufacturers, and their linked product catalog'
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {tab === 'brands' ? tr('Nueva marca', 'New brand') : tr('Nuevo fabricante', 'New manufacturer')}
        </button>
      </div>

      <ModuleGuideBanner
        title={tr('Diferencia entre Marca y Fabricante en una empresa', 'Difference between Brand and Manufacturer')}
        summary={tr(
          'Separar la marca comercial del fabricante real evita problemas legales, logísticos y de etiquetado cuando varias marcas comparten fábrica o un fabricante produce marca blanca.',
          'Separating the commercial brand from the actual manufacturer prevents legal, logistics, and labeling issues when brands share factories or produce private-label goods.'
        )}
        takeaways={[
          tr('Marca: identidad visible para el cliente final (logotipo, catálogo digital y posicionamiento).', 'Brand: customer-facing identity (logo, digital catalog, and positioning).'),
          tr('Fabricante: entidad industrial responsable de la producción, garantías y homologaciones.', 'Manufacturer: industrial entity responsible for production, warranties, and certifications.'),
          tr('Consulta rápida: selecciona cualquier tarjeta para auditar todos sus SKUs y PVP vinculados.', 'Quick inspection: click any card to inspect all linked SKUs and base prices.'),
        ]}
      />

      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => {
            setTab('brands');
            setSelectedId(null);
          }}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'brands' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {tr('Marcas', 'Brands')} ({dataset.brands.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('manufacturers');
            setSelectedId(null);
          }}
          className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'manufacturers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {tr('Fabricantes', 'Manufacturers')} ({dataset.manufacturers.length})
        </button>
      </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {tab === 'brands' ? (
            dataset.brands.length === 0 ? (
              <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                {tr('No hay marcas registradas.', 'No brands registered yet.')}
              </div>
            ) : (
              dataset.brands.map((b) => {
                const count = dataset.products.filter((p) => p.brandId === b.id).length;
                const active = selectedId === b.id;
                return (
                  <div
                    key={b.id}
                    onClick={() => setSelectedId(b.id)}
                    className={`bg-white border rounded-xl p-5 cursor-pointer transition-colors space-y-3 ${
                      active ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {sanitizeMediaSrc(b.logoUrl) ? (
                          <img src={sanitizeMediaSrc(b.logoUrl)} alt={b.name} referrerPolicy="no-referrer" className="w-10 h-10 rounded-lg object-contain border border-slate-200 bg-white p-1 shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                            <Award className="w-5 h-5 text-slate-500" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-slate-900 truncate">{b.name}</h3>
                          <p className="text-xs text-slate-500 truncate">
                            {b.country ? translateCatalogOption(b.country, lang) : tr('País sin definir', 'Country not set')} · <span className="tabular-nums">{count} {tr('productos', 'products')}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingBrand(b);
                            setBrandForm({
                              name: b.name,
                              description: b.description || '',
                              country: b.country || '',
                              website: b.website || '',
                              contactEmail: b.contactEmail || '',
                              contactPhone: b.contactPhone || '',
                              logoUrl: b.logoUrl || '',
                            });
                            setModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteEntity('brands', b.id, b.name);
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    {b.description && <p className="text-xs text-slate-600 line-clamp-2">{b.description}</p>}
                    <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1 pt-1">
                      {b.contactEmail && <span>{b.contactEmail}</span>}
                      {sanitizeExternalHref(b.website) && (
                        <a
                          href={sanitizeExternalHref(b.website)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-blue-700 hover:underline"
                        >
                          {tr('Web', 'Website')} <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : dataset.manufacturers.length === 0 ? (
            <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              {tr('No hay fabricantes registrados.', 'No manufacturers registered yet.')}
            </div>
          ) : (
            dataset.manufacturers.map((m) => {
              const count = dataset.products.filter((p) => p.manufacturerId === m.id).length;
              const active = selectedId === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedId(m.id)}
                  className={`bg-white border rounded-xl p-5 cursor-pointer transition-colors space-y-3 ${
                    active ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                        <Building2 className="w-5 h-5 text-slate-500" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 truncate">{m.name}</h3>
                        <p className="text-xs text-slate-500 truncate">
                          {m.country ? translateCatalogOption(m.country, lang) : tr('País sin definir', 'Country not set')} · <span className="tabular-nums">{count} {tr('productos', 'products')}</span>
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingMfg(m);
                          setMfgForm({
                            name: m.name,
                            country: m.country || '',
                            website: m.website || '',
                            contactName: m.contactName || '',
                            contactEmail: m.contactEmail || '',
                            contactPhone: m.contactPhone || '',
                            notes: m.notes || '',
                          });
                          setModalOpen(true);
                        }}
                        className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeleteEntity('manufacturers', m.id, m.name);
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">
                    {tr('Contacto:', 'Contact:')} {m.contactName || '—'} · {m.contactEmail || '—'}
                  </p>
                </div>
              );
            })
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              {selectedId
                ? `${tr('Catálogo vinculado', 'Linked catalog')} (${relatedProducts.length})`
                : tab === 'brands'
                  ? tr('Selecciona una marca para ver sus productos', 'Select a brand to inspect its products')
                  : tr('Selecciona un fabricante para ver sus productos', 'Select a manufacturer to inspect its products')}
            </h2>
          </div>
          {!selectedId ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {tr('Haz clic en cualquier tarjeta para inspeccionar su catálogo de referencias.', 'Click any card to inspect its linked product SKUs.')}
            </div>
          ) : relatedProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {tr('Sin productos vinculados actualmente.', 'No linked products yet.')}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {relatedProducts.map((p) => (
                <li key={p.id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 font-mono truncate">
                      {p.sku || '—'} · {p.model || '—'}
                    </p>
                  </div>
                  <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatCurrency(p.salePrice, p.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          tab === 'brands'
            ? editingBrand
              ? tr('Editar marca', 'Edit brand')
              : tr('Nueva marca comercial', 'New commercial brand')
            : editingMfg
              ? tr('Editar fabricante', 'Edit manufacturer')
              : tr('Nuevo fabricante', 'New manufacturer')
        }
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {actionError}
            </div>
          )}
          {tab === 'brands' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre comercial *', 'Brand name *')}</label>
                  <input
                    type="text"
                    required
                    value={brandForm.name}
                    onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('País de origen', 'Country of origin')}</label>
                  <ConsistentSelect
                    value={brandForm.country}
                    onChange={(val) => setBrandForm({ ...brandForm, country: val })}
                    options={localizedCountries}
                    placeholder={tr('Selecciona país...', 'Select country...')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Página web', 'Website')}</label>
                  <input
                    type="text"
                    value={brandForm.website}
                    onChange={(e) => setBrandForm({ ...brandForm, website: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Email de contacto', 'Contact email')}</label>
                  <input
                    type="email"
                    value={brandForm.contactEmail}
                    onChange={(e) => setBrandForm({ ...brandForm, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Teléfono', 'Phone')}</label>
                  <input
                    type="text"
                    value={brandForm.contactPhone}
                    onChange={(e) => setBrandForm({ ...brandForm, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <ImageField
                    label={tr('Logotipo de marca', 'Brand logo')}
                    value={brandForm.logoUrl}
                    onChange={(next) => setBrandForm({ ...brandForm, logoUrl: next })}
                    aspectClass="w-16 h-16"
                    uploadOptions={{ maxDimension: 480, maxDataUrlLength: 95000, preserveTransparency: true }}
                    helperText={tr('Sube el logotipo desde tu equipo (PNG, JPG, WebP o SVG) o pega una URL.', 'Upload logo from your device (PNG, JPG, WebP, or SVG) or paste a URL.')}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Descripción', 'Description')}</label>
                <textarea
                  rows={3}
                  value={brandForm.description}
                  onChange={(e) => setBrandForm({ ...brandForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre fabricante *', 'Manufacturer name *')}</label>
                  <input
                    type="text"
                    required
                    value={mfgForm.name}
                    onChange={(e) => setMfgForm({ ...mfgForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('País', 'Country')}</label>
                  <ConsistentSelect
                    value={mfgForm.country}
                    onChange={(val) => setMfgForm({ ...mfgForm, country: val })}
                    options={localizedCountries}
                    placeholder={tr('Selecciona país...', 'Select country...')}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Persona de contacto', 'Contact person')}</label>
                  <input
                    type="text"
                    value={mfgForm.contactName}
                    onChange={(e) => setMfgForm({ ...mfgForm, contactName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Email', 'Email')}</label>
                  <input
                    type="email"
                    value={mfgForm.contactEmail}
                    onChange={(e) => setMfgForm({ ...mfgForm, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Teléfono', 'Phone')}</label>
                  <input
                    type="text"
                    value={mfgForm.contactPhone}
                    onChange={(e) => setMfgForm({ ...mfgForm, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Página web', 'Website')}</label>
                  <input
                    type="text"
                    value={mfgForm.website}
                    onChange={(e) => setMfgForm({ ...mfgForm, website: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Notas', 'Notes')}</label>
                <textarea
                  rows={3}
                  value={mfgForm.notes}
                  onChange={(e) => setMfgForm({ ...mfgForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              {tr('Cancelar', 'Cancel')}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              {tr('Guardar', 'Save')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
