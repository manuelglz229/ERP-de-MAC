import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Link2,
  Mail,
  MessageCircle,
  Monitor,
  MoreHorizontal,
  Plus,
  QrCode,
  Smartphone,
  Tablet,
  Trash2,
  UserCheck,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useI18n } from '../../i18n/I18nContext';
import {
  buildPublicCatalogSnapshot,
  createRecord,
  deleteRecord,
  describeClientTariffSummary,
  listPublishedCatalogLinks,
  publishClientCatalogLink,
  publishOrSyncDigitalCatalog,
  unpublishCatalogLinkBySlug,
  updateRecord,
} from '../../services/catalogService';
import type {
  CatalogDataset,
  CatalogSection,
  CatalogTemplate,
  CatalogVisibleFields,
  DigitalCatalog,
  PublicCatalog,
} from '../../types/catalog';
import { exportCatalogToPdf } from '../../utils/catalogPdf';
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

export const DigitalCatalogBuilderView: React.FC<DigitalCatalogBuilderViewProps> = ({
  dataset,
  onRefresh,
}) => {
  const { lang, tr } = useI18n();
  const [selectedId, setSelectedId] = useState<string>(dataset.digitalCatalogs[0]?.id || '');
  const [draft, setDraft] = useState<DigitalCatalog | null>(
    dataset.digitalCatalogs[0] ? { ...dataset.digitalCatalogs[0] } : null
  );
  const [editorTab, setEditorTab] = useState<'content' | 'products' | 'design' | 'share'>('content');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [previewClientId, setPreviewClientId] = useState<string>('');
  const [shareClientId, setShareClientId] = useState<string>(dataset.clients[0]?.id || '');
  const [shareClientCode, setShareClientCode] = useState<string>('');
  const [clientLinkBusy, setClientLinkBusy] = useState(false);
  const [publishedLinks, setPublishedLinks] = useState<PublicCatalog[]>([]);

  const templates: { id: CatalogTemplate; label: string; desc: string }[] = useMemo(
    () => [
      { id: 'editorial', label: 'Editorial', desc: tr('Split portada & tipografía serif curada', 'Split cover & curated serif typography') },
      { id: 'minimalist', label: tr('Minimalista', 'Minimalist'), desc: tr('Máximo aire visual y fichas limpias', 'Maximum whitespace and clean product cards') },
      { id: 'premium', label: 'Premium', desc: tr('Lienzo oscuro de alto contraste', 'High-contrast dark canvas') },
      { id: 'modern', label: tr('Moderno', 'Modern'), desc: tr('Geométrico arquitectónico contemporáneo', 'Contemporary architectural grid') },
      { id: 'commercial', label: tr('Comercial B2B', 'B2B Commercial'), desc: tr('Tabla técnica rápida con SKU y unidades', 'Fast technical table with SKU & sales units') },
      { id: 'magazine', label: tr('Revista', 'Magazine'), desc: tr('Narrativa visual tipo lookbook', 'Visual lookbook storytelling') },
      { id: 'ecommerce', label: tr('Ecommerce', 'Ecommerce'), desc: tr('Escaparate directo con variantes y precios', 'Direct storefront with variants & pricing') },
    ],
    [tr]
  );

  const visibleFieldLabels: [keyof CatalogVisibleFields, string][] = useMemo(
    () => [
      ['photo', tr('Fotografía', 'Photo')],
      ['name', tr('Nombre comercial', 'Commercial name')],
      ['description', tr('Descripción', 'Description')],
      ['brand', tr('Marca', 'Brand')],
      ['internalRef', tr('Referencia interna', 'Internal reference')],
      ['sku', 'SKU'],
      ['ean13', tr('Código de barras EAN-13', 'EAN-13 barcode')],
      ['price', tr('Precio', 'Price')],
      ['includeVat', tr('Mostrar precio con IVA', 'Show price incl. VAT')],
      ['discount', tr('Descuento', 'Discount')],
      ['specs', tr('Características técnicas', 'Technical specs')],
      ['variants', tr('Variantes', 'Variants')],
      ['salesUnit', tr('Unidad de venta', 'Sales unit')],
      ['availability', tr('Disponibilidad', 'Availability')],
    ],
    [tr]
  );

  const buildDefaultCatalog = (): Omit<DigitalCatalog, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> => ({
    name: tr('Nuevo Catálogo Digital 2026', 'New Digital Catalog 2026'),
    slug: `catalogo-${Date.now().toString(36)}`,
    description: tr('Selección comercial curada desde CatalogLab.', 'Curated commercial selection from CatalogLab.'),
    catalogType: 'collection',
    template: 'editorial',
    published: false,
    coverTitle: tr('Catálogo Comercial 2026', 'Commercial Catalog 2026'),
    coverSubtitle: tr('Soluciones profesionales seleccionadas para tu empresa.', 'Professional solutions curated for your business.'),
    coverImageUrl: '/src/assets/images/hero_catalog_showroom_1797176686912.jpg',
    companyPresentation: dataset.workspace?.companyName
      ? `${dataset.workspace.companyName} — ${tr('Presentación corporativa y propuesta de valor.', 'Corporate profile and value proposition.')}`
      : '',
    contactInfo: dataset.workspace?.contactEmail || '',
    commercialTerms: tr(
      'Precios vigentes salvo error tipográfico. Consulta condiciones de volumen.',
      'Prices valid barring typographical error. Contact us for volume terms.'
    ),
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
      bannerText: tr('Catálogo Digital Interactivo 2026', 'Interactive Digital Catalog 2026'),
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
        title: tr('Selección Principal', 'Main Selection'),
        subtitle: tr('Productos destacados', 'Featured products'),
        productIds: dataset.products.slice(0, 4).map((p) => p.id),
      },
    ],
    tariffId: dataset.tariffs[0]?.id || '',
    clientId: '',
    accessCode: '',
  });

  const refreshPublishedLinks = useCallback(async (catalogId?: string) => {
    if (!catalogId) {
      setPublishedLinks([]);
      return;
    }
    try {
      const links = await listPublishedCatalogLinks(catalogId);
      setPublishedLinks(links);
    } catch {
      // ignore background link listing failures
    }
  }, []);

  // Sync draft when dataset loads or selection changes
  useEffect(() => {
    const found = dataset.digitalCatalogs.find((c) => c.id === selectedId) || dataset.digitalCatalogs[0];
    if (found && (!draft || draft.id !== found.id)) {
      setSelectedId(found.id);
      setDraft({ ...found });
      setPreviewClientId(found.clientId || '');
    }
  }, [dataset.digitalCatalogs, selectedId]);

  useEffect(() => {
    void refreshPublishedLinks(draft?.id);
  }, [draft?.id, refreshPublishedLinks]);

  useEffect(() => {
    if (!shareClientId && dataset.clients.length > 0) {
      setShareClientId(dataset.clients[0].id);
    }
  }, [dataset.clients, shareClientId]);

  const publicUrl = useMemo(() => {
    if (!draft) return '';
    return `${window.location.origin}/?catalog=${draft.slug}`;
  }, [draft?.slug]);

  useEffect(() => {
    if (!publicUrl) return;
    void QRCode.toDataURL(publicUrl, { width: 280, margin: 2 }).then(setQrDataUrl).catch(() => {});
  }, [publicUrl]);

  const effectivePreviewClientId = previewClientId || draft?.clientId || undefined;

  const livePreviewSnapshot = useMemo(() => {
    if (!draft) return null;
    return buildPublicCatalogSnapshot(
      draft,
      dataset,
      effectivePreviewClientId ? { clientId: effectivePreviewClientId } : undefined
    );
  }, [draft, dataset, effectivePreviewClientId]);

  const copyWithFeedback = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(''), 1800);
  };

  const handleCreateNew = async () => {
    setActionError('');
    try {
      const base = buildDefaultCatalog();
      const created = await createRecord(
        'digitalCatalogs',
        'dcat',
        base,
        base.name,
        `${tr('Borrador de catálogo digital creado', 'Digital catalog draft created')}: ${base.name}`
      );
      await onRefresh();
      setSelectedId(created.id);
      setDraft(created as unknown as DigitalCatalog);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo crear el catálogo digital.', 'Could not create digital catalog.'));
    }
  };

  const handleQuickCreateTariff = async (rawName: string): Promise<string | null> => {
    const name = rawName.trim().slice(0, 160);
    if (!name) return null;
    const created = await createRecord(
      'tariffs',
      'trf',
      {
        name,
        tariffType: 'general',
        currency: dataset.workspace?.defaultCurrency || 'EUR',
        discountPct: 0,
        minPriceFloor: 0,
        active: true,
      },
      name,
      `${tr('Tarifa creada desde Catálogo Digital', 'Rate list created from Digital Catalog')}: ${name}`
    );
    await onRefresh();
    return created.id;
  };

  const handleQuickCreateClient = async (rawName: string): Promise<string | null> => {
    const tradeName = rawName.trim().slice(0, 180);
    if (!tradeName) return null;
    const created = await createRecord(
      'clients',
      'cli',
      {
        tradeName,
        clientCode: `CLI-${String(dataset.clients.length + 1).padStart(3, '0')}`,
        status: 'active',
        discountPct: 0,
      },
      tradeName,
      `${tr('Cliente creado desde Catálogo Digital', 'Client created from Digital Catalog')}: ${tradeName}`
    );
    await onRefresh();
    return created.id;
  };

  const handleDuplicate = async () => {
    if (!draft) return;
    setActionError('');
    try {
      const baseSlug = slugify(draft.slug) || draft.id;
      const copySlug = `${baseSlug.slice(0, 95)}-copia-${Date.now().toString(36).slice(-4)}`;
      const copyPayload = {
        ...draft,
        name: `${draft.name} (${tr('Copia', 'Copy')})`.slice(0, 180),
        slug: copySlug,
        published: false,
      };
      delete (copyPayload as Partial<DigitalCatalog>).id;
      delete (copyPayload as Partial<DigitalCatalog>).ownerId;
      delete (copyPayload as Partial<DigitalCatalog>).createdAt;
      delete (copyPayload as Partial<DigitalCatalog>).updatedAt;
      const created = await createRecord(
        'digitalCatalogs',
        'dcat',
        copyPayload,
        copyPayload.name,
        `${tr('Catálogo duplicado desde', 'Catalog duplicated from')} ${draft.name}`
      );
      await onRefresh();
      setSelectedId(created.id);
      setDraft(created as unknown as DigitalCatalog);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo duplicar el catálogo.', 'Could not duplicate catalog.'));
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    setActionError('');
    const safeSlug = (slugify(draft.slug) || draft.id).slice(0, 120);
    try {
      await updateRecord(
        'digitalCatalogs',
        draft.id,
        {
          name: (draft.name || tr('Catálogo', 'Catalog')).trim().slice(0, 180),
          slug: safeSlug,
          description: (draft.description || '').slice(0, 1500),
          catalogType: draft.catalogType || 'collection',
          template: draft.template || 'editorial',
          coverTitle: (draft.coverTitle || '').slice(0, 200),
          coverSubtitle: (draft.coverSubtitle || '').slice(0, 400),
          coverImageUrl: (draft.coverImageUrl || '').slice(0, 250000),
          companyPresentation: (draft.companyPresentation || '').slice(0, 2500),
          contactInfo: (draft.contactInfo || '').slice(0, 1000),
          commercialTerms: (draft.commercialTerms || '').slice(0, 1500),
          branding: draft.branding,
          visibleFields: draft.visibleFields,
          sections: draft.sections.slice(0, 20),
          tariffId: draft.tariffId || '',
          clientId: draft.clientId || '',
          accessCode: (draft.accessCode || '').trim().slice(0, 48),
        },
        draft.name,
        tr('Cambios guardados en catálogo digital', 'Digital catalog changes saved')
      );
      if (draft.published) {
        await publishOrSyncDigitalCatalog({ ...draft, slug: safeSlug }, dataset, true);
      }
      await refreshPublishedLinks(draft.id);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar el catálogo.', 'Could not save catalog.'));
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (nextPublish: boolean) => {
    if (!draft) return;
    setSaving(true);
    setActionError('');
    const safeSlug = (slugify(draft.slug) || draft.id).slice(0, 120);
    try {
      const normalized = {
        ...draft,
        name: (draft.name || tr('Catálogo', 'Catalog')).trim().slice(0, 180),
        slug: safeSlug,
        sections: draft.sections.slice(0, 20),
      };
      await updateRecord(
        'digitalCatalogs',
        draft.id,
        {
          name: normalized.name,
          slug: normalized.slug,
          description: (normalized.description || '').slice(0, 1500),
          catalogType: normalized.catalogType || 'collection',
          template: normalized.template || 'editorial',
          coverTitle: (normalized.coverTitle || '').slice(0, 200),
          coverSubtitle: (normalized.coverSubtitle || '').slice(0, 400),
          coverImageUrl: (normalized.coverImageUrl || '').slice(0, 250000),
          companyPresentation: (normalized.companyPresentation || '').slice(0, 2500),
          contactInfo: (normalized.contactInfo || '').slice(0, 1000),
          commercialTerms: (normalized.commercialTerms || '').slice(0, 1500),
          branding: normalized.branding,
          visibleFields: normalized.visibleFields,
          sections: normalized.sections,
          tariffId: normalized.tariffId || '',
          clientId: normalized.clientId || '',
          accessCode: (normalized.accessCode || '').trim().slice(0, 48),
        },
        normalized.name,
        tr('Actualización previa a publicación', 'Pre-publish update')
      );
      await publishOrSyncDigitalCatalog(normalized, dataset, nextPublish);
      setDraft({ ...normalized, published: nextPublish });
      await refreshPublishedLinks(draft.id);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo publicar el catálogo.', 'Could not publish catalog.'));
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateClientLink = async () => {
    if (!draft || !shareClientId) return;
    const client = dataset.clients.find((c) => c.id === shareClientId);
    if (!client) return;
    setClientLinkBusy(true);
    setActionError('');
    try {
      const safeSlug = (slugify(draft.slug) || draft.id).slice(0, 120);
      await publishClientCatalogLink({ ...draft, slug: safeSlug }, dataset, client, shareClientCode);
      await refreshPublishedLinks(draft.id);
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : tr('No se pudo generar el enlace personalizado del cliente.', 'Could not generate personalized client link.')
      );
    } finally {
      setClientLinkBusy(false);
    }
  };

  const handleDownloadSnapshotPdf = async (snapshot: PublicCatalog | null) => {
    if (!snapshot) return;
    setPdfBusy(true);
    setActionError('');
    try {
      await exportCatalogToPdf(snapshot, lang);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : tr('No se pudo exportar el PDF.', 'Could not export PDF.')
      );
    } finally {
      setPdfBusy(false);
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
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Generador de Catálogos Digitales', 'Digital Catalog Builder')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Transforma tus productos en páginas web comerciales interactivas, personalizables y compartibles mediante URL pública o QR',
              'Turn your products into interactive, customizable commercial web catalogs shareable via public URL or QR code'
            )}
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
            {dataset.digitalCatalogs.length === 0 && (
              <option value="">{tr('Sin catálogos', 'No catalogs')}</option>
            )}
            {dataset.digitalCatalogs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.published ? `· ${tr('Publicado', 'Published')}` : `· ${tr('Borrador', 'Draft')}`}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleCreateNew()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {tr('Nuevo catálogo', 'New catalog')}
          </button>
          {draft && (
            <ActionDropdown
              label={tr('Opciones', 'Options')}
              icon={MoreHorizontal}
              groups={[
                {
                  groupLabel: tr('Acciones del catálogo actual', 'Current catalog actions'),
                  items: [
                    {
                      id: 'dup-catalog',
                      label: tr('Duplicar catálogo', 'Duplicate catalog'),
                      description: tr('Crea un borrador idéntico para otra campaña o tarifa', 'Create a copy for another campaign or rate list'),
                      icon: Copy,
                      onClick: () => void handleDuplicate(),
                    },
                    {
                      id: 'del-catalog',
                      label: tr('Eliminar catálogo', 'Delete catalog'),
                      description: tr('Borra este catálogo digital de tu espacio', 'Remove this digital catalog from your workspace'),
                      icon: Trash2,
                      danger: true,
                      onClick: () => {
                        void deleteRecord('digitalCatalogs', draft.id, draft.name)
                          .then(() => {
                            setDraft(null);
                            return onRefresh();
                          })
                          .catch((err) =>
                            setActionError(err instanceof Error ? err.message : tr('Error al eliminar', 'Delete error'))
                          );
                      },
                    },
                  ],
                },
              ]}
            />
          )}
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
        title={tr('¿Cómo funciona el Generador de Catálogos Digitales?', 'How does the Digital Catalog Builder work?')}
        summary={tr(
          'En el entorno comercial actual, los PDFs estáticos se sustituyen por microsites B2B conectados al PIM: si cambia un precio o una tarifa, el catálogo publicado se sincroniza.',
          'In modern B2B commerce, static PDFs are replaced by PIM-connected microsites: when a price or tariff changes, the published catalog stays synchronized.'
        )}
        takeaways={[
          tr(
            'Portada y Tarifa: decide la presentación y qué tarifa B2B/PVP aplica a todos los precios mostrados.',
            'Cover & Rate List: configure branding and which B2B/retail price list applies to shown prices.'
          ),
          tr(
            'Secciones: añade productos en bloque por categoría o marca, o búscalos uno a uno por SKU.',
            'Sections: bulk-add products by category or brand, or pick items individually by SKU.'
          ),
          tr(
            'Publicar y QR: genera un enlace público único sin registro y código QR descargable para ferias o WhatsApp.',
            'Publish & QR: generate a unique sign-in-free public link and downloadable QR code for trade shows or messaging.'
          ),
        ]}
      />

      {!draft ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <Globe className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm text-slate-600">
            {tr(
              'Crea tu primer catálogo digital para publicarlo como web comercial con URL única y código QR.',
              'Create your first digital catalog to publish it as a commercial microsite with a unique URL and QR code.'
            )}
          </p>
          <button
            type="button"
            onClick={() => void handleCreateNew()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg"
          >
            <Plus className="w-4 h-4" />
            {tr('Crear catálogo digital', 'Create digital catalog')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Builder Studio */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            {/* Builder Sub-Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
              {[
                ['content', tr('Portada', 'Cover')],
                ['products', tr('Secciones', 'Sections')],
                ['design', tr('Diseño', 'Design')],
                ['share', tr('Publicar', 'Publish')],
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
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {tr('Nombre del catálogo', 'Catalog name')}
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tipo', 'Type')}</label>
                    <select
                      value={draft.catalogType}
                      onChange={(e) => setDraft({ ...draft, catalogType: e.target.value as DigitalCatalog['catalogType'] })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    >
                      <option value="collection">{tr('Por colección', 'By collection')}</option>
                      <option value="season">{tr('Por temporada', 'By season')}</option>
                      <option value="campaign">{tr('Por campaña', 'By campaign')}</option>
                      <option value="general">{tr('Catálogo general', 'General catalog')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Enlace público (slug)', 'Public link (slug)')}
                    <FieldHint
                      title={tr('Slug de URL pública', 'Public URL slug')}
                      explanation={tr(
                        'Identificador legible al final de la dirección web. Evita espacios y acentos para que se comparta limpio por email o WhatsApp.',
                        'URL-friendly identifier appended to your link. Avoids spaces and accents so it shares cleanly.'
                      )}
                      example={lang === 'en' ? 'hospitality-collection-2026' : 'tarifa-hosteleria-2026'}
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Título de portada', 'Cover title')}
                  </label>
                  <input
                    type="text"
                    value={draft.coverTitle || ''}
                    onChange={(e) => setDraft({ ...draft, coverTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Subtítulo / Descripción', 'Subtitle / Description')}
                  </label>
                  <textarea
                    rows={2}
                    value={draft.coverSubtitle || ''}
                    onChange={(e) => setDraft({ ...draft, coverSubtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <ImageField
                    label={tr('Imagen de portada / Banner', 'Cover image / Banner')}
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
                    helperText={tr(
                      'Sube una foto de portada desde tu dispositivo o pega una URL.',
                      'Upload a cover image from your device or paste a URL.'
                    )}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Tarifa base aplicada a precios', 'Base price list applied')}
                    <FieldHint
                      title={tr('Tarifa del catálogo', 'Catalog rate list')}
                      explanation={tr(
                        'Permite publicar el mismo catálogo con precios distintos según el canal (ej. Distribuidores vs PVP) sin duplicar productos.',
                        'Publish the same catalog with different channel prices (e.g. Distributors vs Retail) without duplicating products.'
                      )}
                    />
                  </label>
                  <SearchableCreatableSelect
                    value={draft.tariffId || ''}
                    onChange={(val) => setDraft({ ...draft, tariffId: val })}
                    emptyOptionLabel={tr('Precio base del producto', 'Product base price')}
                    searchPlaceholder={tr('Buscar o crear nueva tarifa...', 'Search or create new rate list...')}
                    createLabel={tr('Crear tarifa', 'Create rate list')}
                    onCreateNew={handleQuickCreateTariff}
                    options={dataset.tariffs.map((t) => ({
                      value: t.id,
                      label: t.name,
                      sublabel: `${t.tariffType} · ${t.currency}`,
                    }))}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {tr('Cuenta de cliente (opcional)', 'Client account (optional)')}
                    </label>
                    <SearchableCreatableSelect
                      value={draft.clientId || ''}
                      onChange={(val) => {
                        setDraft({ ...draft, clientId: val });
                        setPreviewClientId(val);
                      }}
                      emptyOptionLabel={tr('Catálogo general (sin cliente)', 'General catalog (no fixed client)')}
                      searchPlaceholder={tr('Buscar o crear cliente...', 'Search or create client...')}
                      createLabel={tr('Crear cliente', 'Create client')}
                      onCreateNew={handleQuickCreateClient}
                      options={dataset.clients.map((c) => ({
                        value: c.id,
                        label: c.tradeName,
                        sublabel: c.clientCode || c.city || tr('Cliente', 'Client'),
                      }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {tr('Código de acceso cliente', 'Client access code')}
                    </label>
                    <input
                      type="text"
                      value={draft.accessCode || ''}
                      onChange={(e) => setDraft({ ...draft, accessCode: e.target.value.slice(0, 48) })}
                      placeholder={tr('Opcional (ej. CLI-001)', 'Optional (e.g. CLI-001)')}
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                {(draft.clientId || draft.tariffId) && (() => {
                  const summary = describeClientTariffSummary(dataset, draft.clientId, draft.tariffId);
                  return (
                    <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <UserCheck className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                        <span className="truncate">
                          {summary.tariffName
                            ? `${tr('Tarifa activa:', 'Active rate:')} ${summary.tariffName}`
                            : tr('Precios base de catálogo', 'Base catalog pricing')}
                        </span>
                      </span>
                      {summary.discountPct > 0 && (
                        <span className="font-semibold text-emerald-700 tabular-nums shrink-0">
                          -{summary.discountPct}%
                        </span>
                      )}
                    </div>
                  );
                })()}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Presentación de empresa', 'Company presentation')}
                  </label>
                  <textarea
                    rows={2}
                    value={draft.companyPresentation || ''}
                    onChange={(e) => setDraft({ ...draft, companyPresentation: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Información de contacto', 'Contact information')}
                  </label>
                  <textarea
                    rows={2}
                    value={draft.contactInfo || ''}
                    onChange={(e) => setDraft({ ...draft, contactInfo: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Condiciones comerciales', 'Commercial terms')}
                  </label>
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
                  <span className="text-xs font-semibold text-slate-700">
                    {tr('Secciones del catálogo', 'Catalog sections')} ({draft.sections.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSec: CatalogSection = {
                        id: `sec-${Date.now().toString(36)}`,
                        title: `${tr('Nueva sección', 'New section')} ${draft.sections.length + 1}`,
                        subtitle: '',
                        productIds: [],
                      };
                      setDraft({ ...draft, sections: [...draft.sections, nextSec] });
                    }}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    {tr('+ Añadir sección', '+ Add section')}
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
                        placeholder={tr('Subtítulo de la sección...', 'Section subtitle...')}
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
                          placeholder={tr('+ Añadir por categoría/línea', '+ Add by category/line')}
                          searchPlaceholder={tr('Buscar nodo...', 'Search node...')}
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
                          placeholder={tr('+ Añadir por marca', '+ Add by brand')}
                          searchPlaceholder={tr('Buscar marca...', 'Search brand...')}
                          onChange={(brandId) => {
                            if (!brandId) return;
                            const ids = dataset.products.filter((p) => p.brandId === brandId).map((p) => p.id);
                            addProductsByGroup(sIdx, ids);
                          }}
                          options={dataset.brands.map((b) => ({
                            value: b.id,
                            label: b.name,
                            sublabel: b.country || tr('Marca', 'Brand'),
                          }))}
                        />
                      </div>

                      {/* Individual product add */}
                      <SearchableCreatableSelect
                        compact
                        allowClear={false}
                        value=""
                        placeholder={tr('+ Buscar y añadir producto individual...', '+ Search & add individual product...')}
                        searchPlaceholder={tr('Buscar por nombre o SKU...', 'Search by name or SKU...')}
                        onChange={(prodId) => {
                          if (!prodId) return;
                          addProductsByGroup(sIdx, [prodId]);
                        }}
                        options={dataset.products.map((p) => ({
                          value: p.id,
                          label: p.name,
                          sublabel: p.sku || p.internalRef || tr('Sin SKU', 'No SKU'),
                        }))}
                      />

                      {/* Selected products orderable list */}
                      <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded">
                        {sec.productIds.length === 0 ? (
                          <p className="p-2.5 text-[11px] text-slate-400 text-center">
                            {tr('Sección sin productos', 'Empty section')}
                          </p>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    {tr('Plantilla visual (7 estilos)', 'Visual template (7 styles)')}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {templates.map((tpl) => (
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
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {tr('Color principal', 'Primary color')}
                    </label>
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
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {tr('Color acento', 'Accent color')}
                    </label>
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
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {tr('Color fondo', 'Background color')}
                    </label>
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
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {tr('Tipografía', 'Typography')}
                    </label>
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
                      <option value="serif">{tr('Editorial Serif', 'Editorial Serif')}</option>
                      <option value="sans">{tr('Moderna Sans', 'Modern Sans')}</option>
                      <option value="mono">{tr('Técnica Mono', 'Technical Mono')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {tr('Columnas', 'Columns')}
                    </label>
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
                      <option value={2}>{tr('2 columnas', '2 columns')}</option>
                      <option value={3}>{tr('3 columnas', '3 columns')}</option>
                      <option value={4}>{tr('4 columnas', '4 columns')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      {tr('Tarjetas', 'Cards')}
                    </label>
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
                      <option value="bordered">{tr('Enmarcada', 'Bordered')}</option>
                      <option value="clean">{tr('Limpia', 'Clean')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <ImageField
                    label={tr('Logotipo de marca / empresa', 'Brand / Company logo')}
                    value={draft.branding.logoUrl || ''}
                    onChange={(nextUrl) =>
                      setDraft({ ...draft, branding: { ...draft.branding, logoUrl: nextUrl } })
                    }
                    aspectClass="w-16 h-16"
                    uploadOptions={{ maxDimension: 480, maxDataUrlLength: 90000, preserveTransparency: true }}
                    helperText={tr(
                      'Sube el logotipo de cabecera (PNG, JPG, WebP o SVG) o pega una URL.',
                      'Upload header logo (PNG, JPG, WebP, or SVG) or paste a URL.'
                    )}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {tr('Banner superior', 'Top banner')}
                  </label>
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
                    {tr('Mostrar cabecera', 'Show header')}
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={draft.branding.showFooter}
                      onChange={(e) => setDraft({ ...draft, branding: { ...draft.branding, showFooter: e.target.checked } })}
                    />
                    {tr('Mostrar pie de página', 'Show footer')}
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    {tr('Campos visibles en cada producto', 'Visible fields per product')}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {visibleFieldLabels.map(([key, label]) => (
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
                {/* 1. General Web Catalog & PDF */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {tr('Estado web:', 'Web status:')}{' '}
                      {draft.published ? tr('Publicado públicamente', 'Publicly published') : tr('Borrador privado', 'Private draft')}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={pdfBusy}
                        onClick={() => void handleDownloadSnapshotPdf(livePreviewSnapshot)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {pdfBusy ? tr('Generando...', 'Generating...') : tr('Descargar PDF', 'Download PDF')}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleTogglePublish(!draft.published)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg text-white whitespace-nowrap ${
                          draft.published ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-700 hover:bg-emerald-800'
                        }`}
                      >
                        {draft.published ? tr('Despublicar', 'Unpublish') : tr('Publicar web', 'Publish web')}
                      </button>
                    </div>
                  </div>

                  {draft.published && (
                    <div className="space-y-2">
                      <label className="block text-[11px] text-slate-500">
                        {tr('Enlace del catálogo online (se abre como catálogo web y permite descargar PDF)', 'Online catalog link (opens as web catalog with PDF download)')}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          readOnly
                          value={publicUrl}
                          className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          onClick={() => copyWithFeedback('general', publicUrl)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-900 text-white rounded inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          {copiedKey === 'general' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedKey === 'general' ? tr('Copiado', 'Copied') : tr('Copiar', 'Copy')}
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
                          {tr('Abrir catálogo online', 'Open online catalog')}
                        </a>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`${tr('Consulta nuestro catálogo digital', 'Check out our digital catalog')} "${draft.name}": ${publicUrl}`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                        <a
                          href={`mailto:?subject=${encodeURIComponent(draft.name)}&body=${encodeURIComponent(`${tr('Te compartimos nuestro catálogo digital interactivo:', 'We share our interactive digital catalog with you:')}\n${publicUrl}`)}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200 rounded-lg"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          Email
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Per-Client Account Links */}
                <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Link2 className="w-4 h-4 text-blue-700" />
                      {tr('Enlaces por cuenta de cliente (con sus tarifas y precios)', 'Per-client account links (personalized pricing)')}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {tr(
                        'Genera un enlace exclusivo para cada cliente con su tarifa negociada, descuento y descarga directa en PDF.',
                        'Generate a dedicated online link for any client with their negotiated rate list, discount, and direct PDF download.'
                      )}
                    </p>
                  </div>

                  {dataset.clients.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">
                      {tr(
                        'Aún no hay clientes registrados. Crea clientes en Red Comercial o desde Portada para generar enlaces con sus tarifas.',
                        'No clients registered yet. Create clients in Commercial Network or from the Cover tab to generate personalized links.'
                      )}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {tr('Cliente', 'Client')}
                          </label>
                          <SearchableCreatableSelect
                            compact
                            allowClear={false}
                            value={shareClientId}
                            onChange={(cid) => setShareClientId(cid)}
                            searchPlaceholder={tr('Buscar cliente...', 'Search client...')}
                            options={dataset.clients.map((c) => ({
                              value: c.id,
                              label: c.tradeName,
                              sublabel: c.clientCode || c.city || tr('Cliente', 'Client'),
                            }))}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {tr('Código de acceso (opcional)', 'Access code (optional)')}
                          </label>
                          <input
                            type="text"
                            value={shareClientCode}
                            onChange={(e) => setShareClientCode(e.target.value.slice(0, 48))}
                            placeholder={tr('Vacío = acceso directo', 'Blank = direct access')}
                            className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                          />
                        </div>
                      </div>

                      {shareClientId && (() => {
                        const info = describeClientTariffSummary(dataset, shareClientId, draft.tariffId);
                        return (
                          <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
                            <span className="truncate">
                              {tr('Tarifa resuelta:', 'Resolved rate:')}{' '}
                              <strong>{info.tariffName || tr('Precio base', 'Base price')}</strong>
                            </span>
                            {info.discountPct > 0 && (
                              <span className="font-semibold text-emerald-700 tabular-nums shrink-0">
                                -{info.discountPct}%
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        disabled={clientLinkBusy || !shareClientId}
                        onClick={() => void handleGenerateClientLink()}
                        className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
                      >
                        {clientLinkBusy
                          ? tr('Generando enlace personalizado...', 'Generating client link...')
                          : tr('Generar enlace para este cliente', 'Generate link for this client')}
                      </button>

                      {publishedLinks.filter((l) => l.slug !== draft.slug || Boolean(l.clientName)).length > 0 && (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                          {publishedLinks
                            .filter((l) => l.slug !== draft.slug || Boolean(l.clientName))
                            .map((link) => {
                              const url = `${window.location.origin}/?catalog=${link.slug}`;
                              return (
                                <div key={link.slug} className="p-2.5 bg-slate-50/60 space-y-1.5 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="font-semibold text-slate-900 truncate">
                                        {link.clientName || link.name}
                                        {link.clientCode ? ` · ${link.clientCode}` : ''}
                                      </p>
                                      <p className="text-[11px] text-slate-500 truncate">
                                        {link.tariffName || tr('Precio base', 'Base price')}
                                        {link.accessCode ? ` · PIN: ${link.accessCode}` : ` · ${tr('Acceso directo', 'Direct access')}`}
                                      </p>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => copyWithFeedback(link.slug, url)}
                                        className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded hover:bg-slate-100"
                                        title={tr('Copiar enlace', 'Copy link')}
                                      >
                                        {copiedKey === link.slug ? tr('Copiado', 'Copied') : tr('Copiar', 'Copy')}
                                      </button>
                                      <a
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded hover:bg-slate-100"
                                      >
                                        {tr('Abrir', 'Open')}
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => void handleDownloadSnapshotPdf(link)}
                                        className="px-2 py-1 text-[11px] font-medium bg-white border border-slate-200 rounded hover:bg-slate-100"
                                        title={tr('Descargar PDF de este cliente', 'Download PDF for this client')}
                                      >
                                        PDF
                                      </button>
                                      {link.slug !== draft.slug && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void unpublishCatalogLinkBySlug(link.slug).then(() =>
                                              refreshPublishedLinks(draft.id)
                                            );
                                          }}
                                          className="p-1 text-slate-400 hover:text-rose-600"
                                          title={tr('Revocar enlace', 'Revoke link')}
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="font-mono text-[10px] text-slate-500 truncate">{url}</p>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 3. QR Code */}
                <div className="p-4 border border-slate-200 rounded-xl flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4" /> {tr('Código QR del catálogo', 'Catalog QR code')}
                    </p>
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Escaneable desde móvil o tablet para abrir el catálogo sin registro.',
                        'Scannable from phone or tablet to open the catalog without login.'
                      )}
                    </p>
                    {qrDataUrl && (
                      <a
                        href={qrDataUrl}
                        download={`qr-${draft.slug}.png`}
                        className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {tr('Descargar QR (PNG)', 'Download QR (PNG)')}
                      </a>
                    )}
                  </div>
                  {qrDataUrl && (
                    <img src={qrDataUrl} alt={tr('QR catálogo', 'Catalog QR')} className="w-28 h-28 border border-slate-200 rounded-lg shrink-0" />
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
                {saving ? tr('Guardando...', 'Saving...') : tr('Guardar borrador', 'Save draft')}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleTogglePublish(true)}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
              >
                {draft.published ? tr('Actualizar publicado', 'Update published') : tr('Publicar catálogo', 'Publish catalog')}
              </button>
            </div>
          </div>

          {/* Right Live Responsive Preview */}
          <div className="xl:col-span-7 space-y-3">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 min-w-0">
                <span className="font-semibold text-slate-900 whitespace-nowrap">{tr('Vista previa en vivo', 'Live preview')}</span>
                <span className="hidden sm:inline whitespace-nowrap">· {templates.find((t) => t.id === draft.template)?.label}</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {dataset.clients.length > 0 && (
                  <select
                    value={previewClientId}
                    onChange={(e) => setPreviewClientId(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md max-w-[180px]"
                    title={tr('Simular precios según cuenta de cliente', 'Simulate prices for a client account')}
                  >
                    <option value="">{tr('Vista general (sin cliente)', 'General view (no client)')}</option>
                    {dataset.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {tr('Como:', 'As:')} {c.tradeName}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  disabled={pdfBusy || !livePreviewSnapshot}
                  onClick={() => void handleDownloadSnapshotPdf(livePreviewSnapshot)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{pdfBusy ? tr('PDF...', 'PDF...') : 'PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setViewport('desktop')}
                  className={`p-1.5 rounded ${viewport === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  title={tr('Ordenador', 'Desktop')}
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('tablet')}
                  className={`p-1.5 rounded ${viewport === 'tablet' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  title={tr('Tablet', 'Tablet')}
                >
                  <Tablet className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport('mobile')}
                  className={`p-1.5 rounded ${viewport === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  title={tr('Móvil', 'Mobile')}
                >
                  <Smartphone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setFullPreviewOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {tr('Pantalla completa', 'Fullscreen')}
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
        title={draft?.name || tr('Vista previa', 'Preview')}
        size="full"
      >
        {livePreviewSnapshot && <PublicCatalogPage catalog={livePreviewSnapshot} isPreview />}
      </Modal>
    </div>
  );
};

