import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Mail,
  MessageCircle,
  Monitor,
  MoreHorizontal,
  Plus,
  QrCode,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  buildPublicCatalogSnapshot,
  createRecord,
  deleteRecord,
  publishOrSyncDigitalCatalog,
  updateRecord,
} from '../../services/catalogService';
import type {
  CatalogDataset,
  CatalogSection,
  CatalogTemplate,
  CatalogVisibleFields,
  DigitalCatalog,
} from '../../types/catalog';
import { slugify } from '../../utils/formatters';
import { ActionDropdown } from '../ui/ActionDropdown';
import { FieldHint, ModuleGuideBanner } from '../ui/DidacticComponents';
import { ImageField } from '../ui/ImageField';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';
import { PublicCatalogPage } from './PublicCatalogPage';

interface DigitalCatalogBuilderViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

const TEMPLATES: { id: CatalogTemplate; label: string; desc: string }[] = [
  { id: 'editorial', label: 'Editorial', desc: 'Split portada & tipografía serif curada' },
  { id: 'minimalist', label: 'Minimalista', desc: 'Máximo aire visual y fichas limpias' },
  { id: 'premium', label: 'Premium', desc: 'Lienzo oscuro de alto contraste' },
  { id: 'modern', label: 'Moderno', desc: 'Geométrico arquitectónico contemporáneo' },
  { id: 'commercial', label: 'Comercial B2B', desc: 'Tabla técnica rápida con SKU y unidades' },
  { id: 'magazine', label: 'Revista', desc: 'Narrativa visual tipo lookbook' },
  { id: 'ecommerce', label: 'Ecommerce', desc: 'Escaparate directo con variantes y precios' },
];

const VISIBLE_FIELD_LABELS: [keyof CatalogVisibleFields, string][] = [
  ['photo', 'Fotografía'],
  ['name', 'Nombre comercial'],
  ['description', 'Descripción'],
  ['brand', 'Marca'],
  ['internalRef', 'Referencia interna'],
  ['sku', 'SKU'],
  ['ean13', 'Código de barras EAN-13'],
  ['price', 'Precio'],
  ['includeVat', 'Mostrar precio con IVA'],
  ['discount', 'Descuento'],
  ['specs', 'Características técnicas'],
  ['variants', 'Variantes'],
  ['salesUnit', 'Unidad de venta'],
  ['availability', 'Disponibilidad'],
];

const defaultCatalog = (dataset: CatalogDataset): Omit<DigitalCatalog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => ({
  name: 'Nuevo Catálogo Digital 2026',
  slug: `catalogo-${Date.now().toString(36)}`,
  description: 'Selección comercial curada desde CatalogLab.',
  catalogType: 'collection',
  template: 'editorial',
  published: false,
  coverTitle: 'Catálogo Comercial 2026',
  coverSubtitle: 'Soluciones profesionales seleccionadas para tu empresa.',
  coverImageUrl: '/src/assets/images/hero_catalog_showroom_1797176686912.jpg',
  companyPresentation: dataset.workspace?.companyName
    ? `${dataset.workspace.companyName} — Presentación corporativa y propuesta de valor.`
    : '',
  contactInfo: dataset.workspace?.contactEmail || '',
  commercialTerms: 'Precios vigentes salvo error tipográfico. Consulta condiciones de volumen.',
  branding: {
    logoUrl: dataset.workspace?.logoUrl || '',
    primaryColor: '#0F172A',
    accentColor: '#1D4ED8',
    bgColor: '#FAF9F6',
    fontFamily: 'serif',
    columns: 3,
    cardStyle: 'editorial',
    showHeader: true,
    showFooter: true,
    bannerText: 'Catálogo Digital Interactivo 2026',
  },
  visibleFields: {
    photo: true,
    name: true,
    description: true,
    brand: true,
    internalRef: true,
    sku: true,
    ean13: false,
    price: true,
    includeVat: false,
    discount: true,
    specs: true,
    variants: true,
    salesUnit: true,
    availability: true,
  },
  sections: [
    {
      id: 'sec-1',
      title: 'Selección Principal',
      subtitle: 'Productos destacados',
      productIds: dataset.products.slice(0, 4).map((p) => p.id),
    },
  ],
  tariffId: dataset.tariffs[0]?.id || '',
});

export const DigitalCatalogBuilderView: React.FC<DigitalCatalogBuilderViewProps> = ({
  dataset,
  onRefresh,
}) => {
  const [selectedId, setSelectedId] = useState<string>(dataset.digitalCatalogs[0]?.id || '');
  const [draft, setDraft] = useState<DigitalCatalog | null>(
    dataset.digitalCatalogs[0] ? { ...dataset.digitalCatalogs[0] } : null
  );
  const [editorTab, setEditorTab] = useState<'content' | 'products' | 'design' | 'share'>('content');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  // Sync draft when dataset loads or selection changes
  useEffect(() => {
    const found = dataset.digitalCatalogs.find((c) => c.id === selectedId) || dataset.digitalCatalogs[0];
    if (found && (!draft || draft.id !== found.id)) {
      setSelectedId(found.id);
      setDraft({ ...found });
    }
  }, [dataset.digitalCatalogs, selectedId]);

  const publicUrl = useMemo(() => {
    if (!draft) return '';
    return `${window.location.origin}/?catalog=${draft.slug}`;
  }, [draft?.slug]);

  useEffect(() => {
    if (!publicUrl) return;
    void QRCode.toDataURL(publicUrl, { width: 280, margin: 2 }).then(setQrDataUrl).catch(() => {});
  }, [publicUrl]);

  const livePreviewSnapshot = useMemo(() => {
    if (!draft) return null;
    return buildPublicCatalogSnapshot(draft, dataset);
  }, [draft, dataset]);

  const handleCreateNew = async () => {
    const base = defaultCatalog(dataset);
    const created = await createRecord('digitalCatalogs', 'dcat', base, base.name, `Borrador de catálogo digital creado: ${base.name}`);
    await onRefresh();
    setSelectedId(created.id);
    setDraft(created as unknown as DigitalCatalog);
  };

  const handleQuickCreateTariff = async (rawName: string): Promise<string | null> => {
    const name = rawName.trim();
    if (!name) return null;
    const created = await createRecord(
      'tariffs',
      'trf',
      {
        name,
        tariffType: 'general',
        currency: dataset.workspace?.defaultCurrency || 'EUR',
        active: true,
        notes: 'Tarifa creada desde el generador de catálogos digitales.',
      },
      name,
      `Tarifa creada desde Catálogo Digital: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleDuplicate = async () => {
    if (!draft) return;
    const copySlug = `${draft.slug}-copia-${Date.now().toString(36).slice(-4)}`;
    const copyPayload = {
      ...draft,
      name: `${draft.name} (Copia)`,
      slug: copySlug,
      published: false,
    };
    delete (copyPayload as Partial<DigitalCatalog>).id;
    delete (copyPayload as Partial<DigitalCatalog>).ownerId;
    delete (copyPayload as Partial<DigitalCatalog>).createdAt;
    delete (copyPayload as Partial<DigitalCatalog>).updatedAt;
    const created = await createRecord('digitalCatalogs', 'dcat', copyPayload, copyPayload.name, `Catálogo duplicado desde ${draft.name}`);
    await onRefresh();
    setSelectedId(created.id);
    setDraft(created as unknown as DigitalCatalog);
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    const safeSlug = slugify(draft.slug) || draft.id;
    try {
      await updateRecord(
        'digitalCatalogs',
        draft.id,
        {
          name: draft.name,
          slug: safeSlug,
          description: draft.description,
          catalogType: draft.catalogType,
          template: draft.template,
          coverTitle: draft.coverTitle,
          coverSubtitle: draft.coverSubtitle,
          coverImageUrl: draft.coverImageUrl,
          companyPresentation: draft.companyPresentation,
          contactInfo: draft.contactInfo,
          commercialTerms: draft.commercialTerms,
          branding: draft.branding,
          visibleFields: draft.visibleFields,
          sections: draft.sections,
          tariffId: draft.tariffId,
        },
        draft.name,
        'Cambios guardados en catálogo digital'
      );
      if (draft.published) {
        await publishOrSyncDigitalCatalog({ ...draft, slug: safeSlug }, dataset, true);
      }
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (nextPublish: boolean) => {
    if (!draft) return;
    setSaving(true);
    const safeSlug = slugify(draft.slug) || draft.id;
    try {
      const normalized = { ...draft, slug: safeSlug };
      await updateRecord('digitalCatalogs', draft.id, {
        name: normalized.name,
        slug: normalized.slug,
        description: normalized.description,
        catalogType: normalized.catalogType,
        template: normalized.template,
        coverTitle: normalized.coverTitle,
        coverSubtitle: normalized.coverSubtitle,
        coverImageUrl: normalized.coverImageUrl,
        companyPresentation: normalized.companyPresentation,
        contactInfo: normalized.contactInfo,
        commercialTerms: normalized.commercialTerms,
        branding: normalized.branding,
        visibleFields: normalized.visibleFields,
        sections: normalized.sections,
        tariffId: normalized.tariffId,
      }, normalized.name, 'Actualización previa a publicación');
      await publishOrSyncDigitalCatalog(normalized, dataset, nextPublish);
      setDraft({ ...normalized, published: nextPublish });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const addProductsByGroup = (sectionIndex: number, idsToAdd: string[]) => {
    if (!draft) return;
    const nextSections = [...draft.sections];
    const current = new Set(nextSections[sectionIndex].productIds);
    idsToAdd.forEach((id) => current.add(id));
    nextSections[sectionIndex] = { ...nextSections[sectionIndex], productIds: Array.from(current) };
    setDraft({ ...draft, sections: nextSections });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const target = idx + dir;
    if (target < 0 || target >= draft.sections.length) return;
    const next = [...draft.sections];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, sections: next });
  };

  const moveProductInSection = (secIdx: number, prodIdx: number, dir: -1 | 1) => {
    if (!draft) return;
    const list = [...draft.sections[secIdx].productIds];
    const target = prodIdx + dir;
    if (target < 0 || target >= list.length) return;
    [list[prodIdx], list[target]] = [list[target], list[prodIdx]];
    const nextSections = [...draft.sections];
    nextSections[secIdx] = { ...nextSections[secIdx], productIds: list };
    setDraft({ ...draft, sections: nextSections });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Generador de Catálogos Digitales</h1>
          <p className="text-sm text-slate-500 mt-1">
            Transforma tus productos en páginas web comerciales interactivas, personalizables y compartibles mediante URL pública o QR
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={draft?.id || ''}
            onChange={(e) => {
              const found = dataset.digitalCatalogs.find((c) => c.id === e.target.value);
              if (found) {
                setSelectedId(found.id);
                setDraft({ ...found });
              }
            }}
            className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg max-w-xs"
          >
            {dataset.digitalCatalogs.length === 0 && <option value="">Sin catálogos</option>}
            {dataset.digitalCatalogs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.published ? '· Publicado' : '· Borrador'}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleCreateNew()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nuevo catálogo
          </button>
          {draft && (
            <ActionDropdown
              label="Opciones"
              icon={MoreHorizontal}
              groups={[
                {
                  groupLabel: 'Acciones del catálogo actual',
                  items: [
                    {
                      id: 'dup-catalog',
                      label: 'Duplicar catálogo',
                      description: 'Crea un borrador idéntico para otra campaña o tarifa',
                      icon: Copy,
                      onClick: () => void handleDuplicate(),
                    },
                    {
                      id: 'del-catalog',
                      label: 'Eliminar catálogo',
                      description: 'Borra este catálogo digital de tu espacio',
                      icon: Trash2,
                      danger: true,
                      onClick: () => {
                        void deleteRecord('digitalCatalogs', draft.id, draft.name).then(() => {
                          setDraft(null);
                          return onRefresh();
                        });
                      },
                    },
                  ],
                },
              ]}
            />
          )}
        </div>
      </div>

      <ModuleGuideBanner
        title="¿Cómo funciona el Generador de Catálogos Digitales?"
        summary="En el entorno comercial actual, los PDFs estáticos se sustituyen por microsites B2B conectados al PIM: si cambia un precio o una tarifa, el catálogo publicado se sincroniza."
        takeaways={[
          'Portada y Tarifa: decide la presentación y qué tarifa B2B/PVP aplica a todos los precios mostrados.',
          'Secciones: añade productos en bloque por categoría o marca, o búscalos uno a uno por SKU.',
          'Publicar y QR: genera un enlace público único sin registro y código QR descargable para ferias o WhatsApp.',
        ]}
      />

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <Globe className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-600">
            Crea tu primer catálogo digital para publicarlo como web comercial con URL única y código QR.
          </p>
          <button
            type="button"
            onClick={() => void handleCreateNew()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Crear catálogo digital
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Builder Studio */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            {/* Builder Sub-Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
              {[
                ['content', 'Portada'],
                ['products', 'Secciones'],
                ['design', 'Diseño'],
                ['share', 'Publicar'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditorTab(id as typeof editorTab)}
                  className={`py-1.5 rounded-md transition-colors whitespace-nowrap ${
                    editorTab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {editorTab === 'content' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Nombre del catálogo</label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
                    <select
                      value={draft.catalogType}
                      onChange={(e) => setDraft({ ...draft, catalogType: e.target.value as DigitalCatalog['catalogType'] })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="collection">Por colección</option>
                      <option value="season">Por temporada</option>
                      <option value="campaign">Por campaña</option>
                      <option value="general">Catálogo general</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Enlace público (slug)
                    <FieldHint
                      title="Slug de URL pública"
                      explanation="Identificador legible al final de la dirección web. Evita espacios y acentos para que se comparta limpio por email o WhatsApp."
                      example="tarifa-hosteleria-2026"
                    />
                  </label>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => setDraft({ ...draft, slug: slugify(e.target.value) })}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Título de portada</label>
                  <input
                    type="text"
                    value={draft.coverTitle || ''}
                    onChange={(e) => setDraft({ ...draft, coverTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Subtítulo / Descripción</label>
                  <textarea
                    rows={2}
                    value={draft.coverSubtitle || ''}
                    onChange={(e) => setDraft({ ...draft, coverSubtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <ImageField
                    label="Imagen de portada / Banner"
                    value={draft.coverImageUrl || ''}
                    onChange={(nextUrl) => setDraft({ ...draft, coverImageUrl: nextUrl })}
                    uploadOptions={{ maxDimension: 1080, maxDataUrlLength: 160000 }}
                    presets={[
                      { label: 'Showroom', url: '/src/assets/images/hero_catalog_showroom_1797176686912.jpg' },
                      ...dataset.documents
                        .filter((d) => d.docType === 'photo' && d.dataUrl)
                        .slice(0, 4)
                        .map((d) => ({ label: d.title, url: d.dataUrl! })),
                    ]}
                    helperText="Sube una foto de portada desde tu dispositivo o pega una URL."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tarifa aplicada a precios
                    <FieldHint
                      title="Tarifa del catálogo"
                      explanation="Permite publicar el mismo catálogo con precios distintos según el canal (ej. Distribuidores vs PVP) sin duplicar productos."
                    />
                  </label>
                  <SearchableCreatableSelect
                    value={draft.tariffId || ''}
                    onChange={(val) => setDraft({ ...draft, tariffId: val })}
                    emptyOptionLabel="Precio base del producto"
                    searchPlaceholder="Buscar o crear nueva tarifa..."
                    createLabel="Crear tarifa"
                    onCreateNew={handleQuickCreateTariff}
                    options={dataset.tariffs.map((t) => ({
                      value: t.id,
                      label: t.name,
                      sublabel: `${t.tariffType} · ${t.currency}`,
                    }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Presentación de empresa</label>
                  <textarea
                    rows={2}
                    value={draft.companyPresentation || ''}
                    onChange={(e) => setDraft({ ...draft, companyPresentation: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Información de contacto</label>
                  <textarea
                    rows={2}
                    value={draft.contactInfo || ''}
                    onChange={(e) => setDraft({ ...draft, contactInfo: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Condiciones comerciales</label>
                  <textarea
                    rows={2}
                    value={draft.commercialTerms || ''}
                    onChange={(e) => setDraft({ ...draft, commercialTerms: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}

            {editorTab === 'products' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Secciones del catálogo ({draft.sections.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSec: CatalogSection = {
                        id: `sec-${Date.now().toString(36)}`,
                        title: `Nueva sección ${draft.sections.length + 1}`,
                        subtitle: '',
                        productIds: [],
                      };
                      setDraft({ ...draft, sections: [...draft.sections, nextSec] });
                    }}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    + Añadir sección
                  </button>
                </div>

                <div className="space-y-4 max-h-[520px] overflow-y-auto pr-1">
                  {draft.sections.map((sec, sIdx) => (
                    <div key={sec.id} className="border border-slate-200 rounded-lg p-3.5 space-y-3 bg-slate-50/50">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) => {
                            const next = [...draft.sections];
                            next[sIdx] = { ...next[sIdx], title: e.target.value };
                            setDraft({ ...draft, sections: next });
                          }}
                          className="flex-1 px-2.5 py-1 text-sm font-semibold border border-slate-300 rounded bg-white"
                        />
                        <div className="flex items-center gap-1">
                          <button type="button" onClick={() => moveSection(sIdx, -1)} className="p-1 text-slate-500 hover:text-slate-900">
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => moveSection(sIdx, 1)} className="p-1 text-slate-500 hover:text-slate-900">
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({ ...draft, sections: draft.sections.filter((_, i) => i !== sIdx) })
                            }
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        placeholder="Subtítulo de la sección..."
                        value={sec.subtitle || ''}
                        onChange={(e) => {
                          const next = [...draft.sections];
                          next[sIdx] = { ...next[sIdx], subtitle: e.target.value };
                          setDraft({ ...draft, sections: next });
                        }}
                        className="w-full px-2.5 py-1 text-xs border border-slate-200 rounded bg-white"
                      />

                      {/* Quick Bulk Add by Category / Brand / Line */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <SearchableCreatableSelect
                          compact
                          allowClear={false}
                          value=""
                          placeholder="+ Añadir por categoría/línea"
                          searchPlaceholder="Buscar nodo..."
                          onChange={(catId) => {
                            if (!catId) return;
                            const ids = dataset.products
                              .filter(
                                (p) =>
                                  p.categoryId === catId ||
                                  p.subcategoryId === catId ||
                                  p.familyId === catId ||
                                  p.lineId === catId
                              )
                              .map((p) => p.id);
                            addProductsByGroup(sIdx, ids);
                          }}
                          options={dataset.categories.map((c) => ({
                            value: c.id,
                            label: c.name,
                            sublabel: c.nodeType,
                          }))}
                        />

                        <SearchableCreatableSelect
                          compact
                          allowClear={false}
                          value=""
                          placeholder="+ Añadir por marca"
                          searchPlaceholder="Buscar marca..."
                          onChange={(brandId) => {
                            if (!brandId) return;
                            const ids = dataset.products.filter((p) => p.brandId === brandId).map((p) => p.id);
                            addProductsByGroup(sIdx, ids);
                          }}
                          options={dataset.brands.map((b) => ({
                            value: b.id,
                            label: b.name,
                            sublabel: b.country || 'Marca',
                          }))}
                        />
                      </div>

                      {/* Individual product add */}
                      <SearchableCreatableSelect
                        compact
                        allowClear={false}
                        value=""
                        placeholder="+ Buscar y añadir producto individual..."
                        searchPlaceholder="Buscar por nombre o SKU..."
                        onChange={(prodId) => {
                          if (!prodId) return;
                          addProductsByGroup(sIdx, [prodId]);
                        }}
                        options={dataset.products.map((p) => ({
                          value: p.id,
                          label: p.name,
                          sublabel: p.sku || p.internalRef || 'Sin SKU',
                        }))}
                      />

                      {/* Selected products orderable list */}
                      <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded">
                        {sec.productIds.length === 0 ? (
                          <p className="p-2.5 text-[11px] text-slate-400 text-center">Sección sin productos</p>
                        ) : (
                          sec.productIds.map((pid, pIdx) => {
                            const prod = dataset.products.find((p) => p.id === pid);
                            return (
                              <div key={pid} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                                <span className="truncate font-medium text-slate-800">{prod?.name || pid}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button type="button" onClick={() => moveProductInSection(sIdx, pIdx, -1)} className="p-0.5 text-slate-400 hover:text-slate-900">
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button type="button" onClick={() => moveProductInSection(sIdx, pIdx, 1)} className="p-0.5 text-slate-400 hover:text-slate-900">
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextSecs = [...draft.sections];
                                      nextSecs[sIdx] = {
                                        ...nextSecs[sIdx],
                                        productIds: nextSecs[sIdx].productIds.filter((id) => id !== pid),
                                      };
                                      setDraft({ ...draft, sections: nextSecs });
                                    }}
                                    className="p-0.5 text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {editorTab === 'design' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">Plantilla visual (7 estilos)</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setDraft({ ...draft, template: tpl.id })}
                        className={`text-left p-2.5 rounded-lg border transition-colors ${
                          draft.template === tpl.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <p className="text-xs font-semibold">{tpl.label}</p>
                        <p className={`text-[11px] mt-0.5 ${draft.template === tpl.id ? 'text-slate-300' : 'text-slate-500'}`}>
                          {tpl.desc}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Color principal</label>
                    <input
                      type="color"
                      value={draft.branding.primaryColor}
                      onChange={(e) =>
                        setDraft({ ...draft, branding: { ...draft.branding, primaryColor: e.target.value } })
                      }
                      className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Color acento</label>
                    <input
                      type="color"
                      value={draft.branding.accentColor}
                      onChange={(e) =>
                        setDraft({ ...draft, branding: { ...draft.branding, accentColor: e.target.value } })
                      }
                      className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Color fondo</label>
                    <input
                      type="color"
                      value={draft.branding.bgColor}
                      onChange={(e) =>
                        setDraft({ ...draft, branding: { ...draft.branding, bgColor: e.target.value } })
                      }
                      className="w-full h-9 rounded border border-slate-200 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Tipografía</label>
                    <select
                      value={draft.branding.fontFamily}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          branding: { ...draft.branding, fontFamily: e.target.value as 'sans' | 'serif' | 'mono' },
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                    >
                      <option value="serif">Editorial Serif</option>
                      <option value="sans">Moderna Sans</option>
                      <option value="mono">Técnica Mono</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Columnas</label>
                    <select
                      value={draft.branding.columns}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          branding: { ...draft.branding, columns: Number(e.target.value) as 2 | 3 | 4 },
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                    >
                      <option value={2}>2 columnas</option>
                      <option value={3}>3 columnas</option>
                      <option value={4}>4 columnas</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Tarjetas</label>
                    <select
                      value={draft.branding.cardStyle}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          branding: { ...draft.branding, cardStyle: e.target.value as 'clean' | 'bordered' | 'editorial' },
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                    >
                      <option value="editorial">Editorial</option>
                      <option value="bordered">Enmarcada</option>
                      <option value="clean">Limpia</option>
                    </select>
                  </div>
                </div>

                <div>
                  <ImageField
                    label="Logotipo de marca / empresa"
                    value={draft.branding.logoUrl || ''}
                    onChange={(nextUrl) =>
                      setDraft({ ...draft, branding: { ...draft.branding, logoUrl: nextUrl } })
                    }
                    aspectClass="w-16 h-16"
                    uploadOptions={{ maxDimension: 480, maxDataUrlLength: 90000, preserveTransparency: true }}
                    helperText="Sube el logotipo de cabecera (PNG, JPG, WebP o SVG) o pega una URL."
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Banner superior</label>
                  <input
                    type="text"
                    value={draft.branding.bannerText || ''}
                    onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, bannerText: e.target.value } })}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex gap-4 text-xs">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={draft.branding.showHeader}
                      onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, showHeader: e.target.checked } })}
                    />
                    Mostrar cabecera
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={draft.branding.showFooter}
                      onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, showFooter: e.target.checked } })}
                    />
                    Mostrar pie de página
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-2">Campos visibles en cada producto</p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {VISIBLE_FIELD_LABELS.map(([key, label]) => (
                      <label key={key} className="inline-flex items-center gap-2 text-slate-700">
                        <input
                          type="checkbox"
                          checked={Boolean(draft.visibleFields[key])}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              visibleFields: { ...draft.visibleFields, [key]: e.target.checked },
                            })
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {editorTab === 'share' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Estado web: {draft.published ? 'Publicado públicamente' : 'Borrador privado'}
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleTogglePublish(!draft.published)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg text-white ${
                        draft.published ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-700 hover:bg-emerald-800'
                      }`}
                    >
                      {draft.published ? 'Despublicar' : 'Publicar web'}
                    </button>
                  </div>

                  {draft.published && (
                    <div className="space-y-2">
                      <label className="block text-[11px] text-slate-500">URL pública única (sin registro requerido)</label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={publicUrl}
                          className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(publicUrl);
                            setCopied(true);
                            setTimeout(() => setCopied(false), 1800);
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded inline-flex items-center gap-1"
                        >
                          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copied ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <a
                          href={publicUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Abrir web
                        </a>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`Consulta nuestro catálogo digital "${draft.name}": ${publicUrl}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                        <a
                          href={`mailto:?subject=${encodeURIComponent(draft.name)}&body=${encodeURIComponent(`Te compartimos nuestro catálogo digital interactivo:\n${publicUrl}`)}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200 rounded-lg"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* QR Code */}
                <div className="p-4 border border-slate-200 rounded-xl flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4" /> Código QR del catálogo
                    </p>
                    <p className="text-xs text-slate-500">
                      Escaneable desde móvil o tablet para abrir el catálogo sin registro.
                    </p>
                    {qrDataUrl && (
                      <a
                        href={qrDataUrl}
                        download={`qr-${draft.slug}.png`}
                        className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Descargar QR (PNG)
                      </a>
                    )}
                  </div>
                  {qrDataUrl && (
                    <img src={qrDataUrl} alt="QR catálogo" className="w-28 h-28 border border-slate-200 rounded-lg shrink-0" />
                  )}
                </div>
              </div>
            )}

            {/* Save Actions Bar */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveDraft()}
                className="flex-1 px-4 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                {saving ? 'Guardando...' : 'Guardar borrador'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleTogglePublish(true)}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                {draft.published ? 'Actualizar publicado' : 'Publicar catálogo'}
              </button>
            </div>
          </div>

          {/* Right Live Responsive Preview */}
          <div className="xl:col-span-7 space-y-3">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-900">Vista previa en vivo</span>
                <span>· {TEMPLATES.find((t) => t.id === draft.template)?.label}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  className={`p-1.5 rounded ${viewport === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  title="Ordenador"
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('tablet')}
                  className={`p-1.5 rounded ${viewport === 'tablet' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  title="Tablet"
                >
                  <Tablet className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  className={`p-1.5 rounded ${viewport === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  title="Móvil"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullPreviewOpen(true)}
                  className="ml-2 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Pantalla completa
                </button>
              </div>
            </div>

            <div className="bg-slate-200/70 border border-slate-200 rounded-xl p-4 flex justify-center overflow-hidden">
              <div
                className={`bg-white rounded-lg overflow-y-auto shadow-sm border border-slate-300 transition-all max-h-[760px] ${
                  viewport === 'mobile'
                    ? 'w-[375px]'
                    : viewport === 'tablet'
                      ? 'w-[768px]'
                      : 'w-full'
                }`}
              >
                {livePreviewSnapshot && <PublicCatalogPage catalog={livePreviewSnapshot} isPreview />}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Preview Modal */}
      <Modal
        open={fullPreviewOpen}
        onClose={() => setFullPreviewOpen(false)}
        title={draft?.name || 'Vista previa'}
        size="full"
      >
        {livePreviewSnapshot && <PublicCatalogPage catalog={livePreviewSnapshot} isPreview />}
      </Modal>
    </div>
  );
};
