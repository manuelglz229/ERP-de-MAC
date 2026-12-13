import React, { useMemo, useState } from 'react';
import { Award, Building2, Edit3, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { Brand, CatalogDataset, Manufacturer } from '../../types/catalog';
import { COUNTRIES } from '../../constants/catalogOptions';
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
  const [tab, setTab] = useState<'brands' | 'manufacturers'>('brands');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBrand, setEditingBrand] = useState<Brand | null>(null);
  const [editingMfg, setEditingMfg] = useState<Manufacturer | null>(null);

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
    if (tab === 'brands') {
      if (!brandForm.name.trim()) return;
      if (editingBrand) {
        await updateRecord('brands', editingBrand.id, brandForm, brandForm.name, 'Marca actualizada');
      } else {
        await createRecord('brands', 'brd', brandForm, brandForm.name, `Nueva marca registrada: ${brandForm.name}`);
      }
    } else {
      if (!mfgForm.name.trim()) return;
      if (editingMfg) {
        await updateRecord('manufacturers', editingMfg.id, mfgForm, mfgForm.name, 'Fabricante actualizado');
      } else {
        await createRecord('manufacturers', 'mfg', mfgForm, mfgForm.name, `Nuevo fabricante registrado: ${mfgForm.name}`);
      }
    }
    setModalOpen(false);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Marcas y Fabricantes</h1>
          <p className="text-sm text-slate-500 mt-1">
            Directorio de marcas comerciales, logotipos, fabricantes y consulta de su catálogo vinculado
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {tab === 'brands' ? 'Nueva marca' : 'Nuevo fabricante'}
        </button>
      </div>

      <ModuleGuideBanner
        title="Diferencia entre Marca y Fabricante en una empresa"
        summary="Separar la marca comercial del fabricante real evita problemas legales, logísticos y de etiquetado cuando varias marcas comparten fábrica o un fabricante produce marca blanca."
        takeaways={[
          'Marca: identidad visible para el cliente final (logotipo, catálogo digital y posicionamiento).',
          'Fabricante: entidad industrial responsable de la producción, garantías y homologaciones.',
          'Consulta rápida: selecciona cualquier tarjeta para auditar todos sus SKUs y PVP vinculados.',
        ]}
      />

      {/* Segmented Control */}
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
          Marcas ({dataset.brands.length})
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
          Fabricantes ({dataset.manufacturers.length})
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {tab === 'brands' ? (
            dataset.brands.length === 0 ? (
              <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                No hay marcas registradas.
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
                            {b.country || 'País sin definir'} · <span className="tabular-nums">{count} productos</span>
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
                            void deleteRecord('brands', b.id, b.name).then(onRefresh);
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
                          Web <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : dataset.manufacturers.length === 0 ? (
            <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No hay fabricantes registrados.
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
                          {m.country || 'País sin definir'} · <span className="tabular-nums">{count} productos</span>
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
                          void deleteRecord('manufacturers', m.id, m.name).then(onRefresh);
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">
                    Contacto: {m.contactName || '—'} · {m.contactEmail || '—'}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Linked Catalog Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              {selectedId
                ? `Catálogo vinculado (${relatedProducts.length})`
                : `Selecciona ${tab === 'brands' ? 'una marca' : 'un fabricante'} para ver sus productos`}
            </h2>
          </div>
          {!selectedId ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Haz clic en cualquier tarjeta para inspeccionar su catálogo de referencias.
            </div>
          ) : relatedProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Sin productos vinculados actualmente.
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

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          tab === 'brands'
            ? editingBrand
              ? 'Editar marca'
              : 'Nueva marca comercial'
            : editingMfg
              ? 'Editar fabricante'
              : 'Nuevo fabricante'
        }
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {tab === 'brands' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nombre comercial *</label>
                  <input
                    type="text"
                    required
                    value={brandForm.name}
                    onChange={(e) => setBrandForm({ ...brandForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">País de origen</label>
                  <ConsistentSelect
                    value={brandForm.country}
                    onChange={(val) => setBrandForm({ ...brandForm, country: val })}
                    options={COUNTRIES}
                    placeholder="Selecciona país..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Página web</label>
                  <input
                    type="text"
                    value={brandForm.website}
                    onChange={(e) => setBrandForm({ ...brandForm, website: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email de contacto</label>
                  <input
                    type="email"
                    value={brandForm.contactEmail}
                    onChange={(e) => setBrandForm({ ...brandForm, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    value={brandForm.contactPhone}
                    onChange={(e) => setBrandForm({ ...brandForm, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <ImageField
                    label="Logotipo de marca"
                    value={brandForm.logoUrl}
                    onChange={(next) => setBrandForm({ ...brandForm, logoUrl: next })}
                    aspectClass="w-16 h-16"
                    uploadOptions={{ maxDimension: 480, maxDataUrlLength: 95000, preserveTransparency: true }}
                    helperText="Sube el logotipo desde tu equipo (PNG, JPG, WebP o SVG) o pega una URL."
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Descripción</label>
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nombre fabricante *</label>
                  <input
                    type="text"
                    required
                    value={mfgForm.name}
                    onChange={(e) => setMfgForm({ ...mfgForm, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">País</label>
                  <ConsistentSelect
                    value={mfgForm.country}
                    onChange={(val) => setMfgForm({ ...mfgForm, country: val })}
                    options={COUNTRIES}
                    placeholder="Selecciona país..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Persona de contacto</label>
                  <input
                    type="text"
                    value={mfgForm.contactName}
                    onChange={(e) => setMfgForm({ ...mfgForm, contactName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={mfgForm.contactEmail}
                    onChange={(e) => setMfgForm({ ...mfgForm, contactEmail: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Teléfono</label>
                  <input
                    type="text"
                    value={mfgForm.contactPhone}
                    onChange={(e) => setMfgForm({ ...mfgForm, contactPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Página web</label>
                  <input
                    type="text"
                    value={mfgForm.website}
                    onChange={(e) => setMfgForm({ ...mfgForm, website: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notas</label>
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
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
