import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Lock, Mail, Package, Search, UserCheck, X } from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../../i18n/I18nContext';
import type { PublicCatalog, PublicCatalogProductSnapshot } from '../../types/catalog';
import { exportCatalogToPdf } from '../../utils/catalogPdf';
import { computePriceWithVat, formatCurrency } from '../../utils/formatters';
import { sanitizeMediaSrc } from '../../utils/urlSecurity';

interface PublicCatalogPageProps {
  catalog: PublicCatalog;
  isPreview?: boolean;
  onExitPublicView?: () => void;
}

export const PublicCatalogPage: React.FC<PublicCatalogPageProps> = ({
  catalog,
  isPreview = false,
  onExitPublicView,
}) => {
  const { lang, tr } = useI18n();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSectionId, setActiveSectionId] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<PublicCatalogProductSnapshot | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [unlockedByCode, setUnlockedByCode] = useState(false);

  useEffect(() => {
    setPinInput('');
    setPinError('');
    setUnlockedByCode(false);
  }, [catalog.slug, catalog.accessCode]);

  const itemMap = useMemo(() => new Map(catalog.items.map((it) => [it.id, it])), [catalog.items]);

  const isDarkTemplate = catalog.template === 'premium';
  const fontClass =
    catalog.branding?.fontFamily === 'serif'
      ? 'font-serif'
      : catalog.branding?.fontFamily === 'mono'
        ? 'font-mono'
        : 'font-sans';

  const bgStyle: React.CSSProperties = {
    backgroundColor: isDarkTemplate ? '#0F172A' : catalog.branding?.bgColor || '#FAF9F6',
    color: isDarkTemplate ? '#F8FAFC' : '#0F172A',
  };

  const accentColor = catalog.branding?.accentColor || '#1D4ED8';
  const primaryColor = catalog.branding?.primaryColor || '#0F172A';

  const gridColsClass =
    catalog.branding?.columns === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : catalog.branding?.columns === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const visible = catalog.visibleFields;

  const sectionsToRender = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (catalog.sections || [])
      .filter((sec) => activeSectionId === 'all' || sec.id === activeSectionId)
      .map((sec) => {
        const products = sec.productIds
          .map((pid) => itemMap.get(pid))
          .filter((p): p is PublicCatalogProductSnapshot => Boolean(p))
          .filter((p) => {
            if (!q) return true;
            return (
              p.name.toLowerCase().includes(q) ||
              (p.sku || '').toLowerCase().includes(q) ||
              (p.internalRef || '').toLowerCase().includes(q) ||
              (p.brandName || '').toLowerCase().includes(q) ||
              (p.shortDescription || '').toLowerCase().includes(q)
            );
          });
        return { ...sec, products };
      })
      .filter((sec) => sec.products.length > 0);
  }, [catalog.sections, activeSectionId, searchTerm, itemMap]);

  const openProductDetail = (item: PublicCatalogProductSnapshot) => {
    setSelectedItem(item);
    setSelectedVariantId(item.variants?.[0]?.id || '');
  };

  const formatDisplayPrice = (basePrice: number, vatRate = 21, discountPct = 0, currency = 'EUR') => {
    const discounted = basePrice * (1 - (discountPct || 0) / 100);
    const final = visible.includeVat ? computePriceWithVat(basePrice, vatRate, discountPct) : discounted;
    return formatCurrency(final, currency);
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      await exportCatalogToPdf(catalog, lang);
    } finally {
      setPdfBusy(false);
    }
  };

  const requiredAccessCode = (catalog.accessCode || '').trim();
  const isLocked = !isPreview && requiredAccessCode.length > 0 && !unlockedByCode;

  if (isLocked) {
    return (
      <div style={bgStyle} className={`min-h-screen ${fontClass} flex flex-col justify-center items-center p-6`}>
        <div className="max-w-md w-full bg-white text-slate-900 border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 font-sans shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-700">
              <Lock className="w-4 h-4" />
              <span>{tr('Acceso privado de cliente', 'Private client access')}</span>
            </div>
            <LanguageSwitcher compact />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-slate-900">{catalog.coverTitle || catalog.name}</h1>
            {catalog.clientName && (
              <p className="text-sm text-slate-600">
                {tr('Catálogo asignado a:', 'Catalog assigned to:')}{' '}
                <strong className="text-slate-900">{catalog.clientName}</strong>
              </p>
            )}
            <p className="text-xs text-slate-500">
              {tr(
                'Introduce el código de acceso de tu cuenta de cliente para consultar tus precios y descargar el catálogo en PDF.',
                'Enter your client account access code to view your personalized pricing and download the PDF catalog.'
              )}
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pinInput.trim().toLowerCase() === requiredAccessCode.toLowerCase()) {
                setPinError('');
                setUnlockedByCode(true);
              } else {
                setPinError(tr('Código incorrecto. Revisa el código facilitado por tu comercial.', 'Invalid code. Check the access code provided by your account manager.'));
              }
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Código de cliente / Acceso', 'Client / Access code')}
              </label>
              <input
                type="text"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  if (pinError) setPinError('');
                }}
                placeholder={tr('Ej. CLI-001', 'E.g. CLI-001')}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {pinError && <p className="mt-1.5 text-xs text-rose-600">{pinError}</p>}
            </div>

            <button
              type="submit"
              style={{ backgroundColor: accentColor }}
              className="w-full min-h-[44px] px-4 py-2.5 text-sm font-semibold text-white rounded-xl hover:opacity-90 transition-opacity"
            >
              {tr('Entrar al catálogo', 'Open catalog')}
            </button>
          </form>

          {onExitPublicView && (
            <button
              type="button"
              onClick={onExitPublicView}
              className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              {tr('Volver a CatalogLab', 'Back to CatalogLab')}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={bgStyle} className={`min-h-screen ${fontClass} transition-colors`}>
      {/* Slim Top Promotional/Collection Banner */}
      {catalog.branding?.bannerText && (
        <div
          style={{ backgroundColor: primaryColor }}
          className="text-white text-xs text-center py-2 px-4 tracking-wide"
        >
          {catalog.branding.bannerText}
        </div>
      )}

      {/* Header */}
      {catalog.branding?.showHeader !== false && (
        <header
          className={`sticky top-0 z-30 backdrop-blur-md border-b ${
            isDarkTemplate ? 'bg-slate-900/90 border-slate-800' : 'bg-white/90 border-slate-200'
          }`}
        >
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              {onExitPublicView && !isPreview && (
                <button
                  type="button"
                  onClick={onExitPublicView}
                  className={`p-1.5 rounded-lg border text-xs ${
                    isDarkTemplate ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                  title={tr('Volver a CatalogLab', 'Back to CatalogLab')}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              {sanitizeMediaSrc(catalog.branding?.logoUrl) && (
                <img
                  src={sanitizeMediaSrc(catalog.branding?.logoUrl)}
                  alt={catalog.name}
                  referrerPolicy="no-referrer"
                  className="h-8 w-auto object-contain shrink-0"
                />
              )}
              <span className="text-lg font-bold tracking-tight truncate whitespace-nowrap">
                {catalog.name}
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-6 text-sm overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveSectionId('all')}
                className={`whitespace-nowrap shrink-0 hover:underline ${
                  activeSectionId === 'all' ? 'font-semibold underline underline-offset-4' : 'opacity-75'
                }`}
              >
                {tr('Todo el catálogo', 'Full catalog')}
              </button>
              {catalog.sections.slice(0, 4).map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSectionId(sec.id)}
                  className={`whitespace-nowrap shrink-0 hover:underline ${
                    activeSectionId === sec.id ? 'font-semibold underline underline-offset-4' : 'opacity-75'
                  }`}
                >
                  {sec.title}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {!isPreview && <LanguageSwitcher compact />}
              <button
                type="button"
                disabled={pdfBusy}
                onClick={() => void handleDownloadPdf()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                  isDarkTemplate
                    ? 'border-slate-700 text-slate-100 bg-slate-800 hover:bg-slate-700'
                    : 'border-slate-300 text-slate-800 bg-white hover:bg-slate-50'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>{pdfBusy ? tr('Generando PDF...', 'Generating PDF...') : tr('Descargar PDF', 'Download PDF')}</span>
              </button>
              <a
                href="#contacto-catalogo"
                style={{ backgroundColor: accentColor }}
                className="px-4 py-2 text-xs font-medium text-white rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                {tr('Solicitar información', 'Request info')}
              </a>
            </div>
          </div>
        </header>
      )}

      {/* Client Account & Personalized Tariff Strip */}
      {(catalog.clientName || catalog.tariffName) && (
        <div
          className={`border-b font-sans text-xs ${
            isDarkTemplate
              ? 'bg-slate-900/70 border-slate-800 text-slate-200'
              : 'bg-white/80 border-slate-200 text-slate-700'
          }`}
        >
          <div className="max-w-7xl mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <UserCheck className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                {catalog.clientName
                  ? `${tr('Cuenta de cliente:', 'Client account:')} ${catalog.clientName}`
                  : tr('Condiciones comerciales aplicadas', 'Applied commercial pricing')}
              </span>
              {catalog.clientCode && (
                <>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span className="font-mono opacity-80">{catalog.clientCode}</span>
                </>
              )}
              {catalog.tariffName && (
                <>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span>
                    {tr('Tarifa:', 'Rate list:')} <strong className="font-semibold">{catalog.tariffName}</strong>
                  </span>
                </>
              )}
            </div>
            <span className="text-[11px] opacity-70 whitespace-nowrap">
              {visible.includeVat ? tr('Precios con IVA incluido', 'Prices incl. VAT') : tr('Precios base sin IVA', 'Base prices excl. VAT')}
            </span>
          </div>
        </div>
      )}

      {/* Cover Hero */}
      <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
        {catalog.template === 'editorial' || catalog.template === 'magazine' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6 py-4">
              <div className="space-y-4">
                <p className="text-xs tracking-widest uppercase opacity-65 font-sans">
                  {catalog.catalogType === 'season'
                    ? tr('Edición Temporada', 'Seasonal Edition')
                    : catalog.catalogType === 'campaign'
                      ? tr('Campaña Comercial', 'Commercial Campaign')
                      : tr('Colección Oficial', 'Official Collection')}
                </p>
                <h1 className="text-4xl lg:text-5xl font-bold leading-tight text-balance">
                  {catalog.coverTitle || catalog.name}
                </h1>
                {catalog.coverSubtitle && (
                  <p className="text-base opacity-80 leading-relaxed font-sans">
                    {catalog.coverSubtitle}
                  </p>
                )}
              </div>
              {catalog.companyPresentation && (
                <p className={`text-sm leading-relaxed border-t pt-5 font-sans ${isDarkTemplate ? 'border-slate-800 text-slate-300' : 'border-slate-200 text-slate-600'}`}>
                  {catalog.companyPresentation}
                </p>
              )}
            </div>
            <div className="lg:col-span-7">
              {sanitizeMediaSrc(catalog.coverImageUrl) ? (
                <img
                  src={sanitizeMediaSrc(catalog.coverImageUrl)}
                  alt={catalog.coverTitle || catalog.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full min-h-[320px] max-h-[480px] object-cover rounded-xl"
                />
              ) : (
                <div className="w-full h-80 rounded-xl bg-slate-200/60 flex items-center justify-center">
                  <Package className="w-12 h-12 opacity-30" />
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="relative rounded-2xl overflow-hidden border border-black/10">
            {sanitizeMediaSrc(catalog.coverImageUrl) && (
              <img
                src={sanitizeMediaSrc(catalog.coverImageUrl)}
                alt={catalog.coverTitle || catalog.name}
                referrerPolicy="no-referrer"
                className="w-full h-72 sm:h-96 object-cover"
              />
            )}
            <div
              className={`${
                catalog.coverImageUrl
                  ? 'absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white flex flex-col justify-end p-8 sm:p-12'
                  : 'p-10 sm:p-14'
              }`}
            >
              <h1 className="text-3xl sm:text-5xl font-bold max-w-3xl text-balance">
                {catalog.coverTitle || catalog.name}
              </h1>
              {catalog.coverSubtitle && (
                <p className="mt-3 text-sm sm:text-base max-w-2xl opacity-90 font-sans">
                  {catalog.coverSubtitle}
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Search & Section Filter Bar */}
      <section className="max-w-7xl mx-auto px-6 pb-8">
        <div
          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 border-y font-sans ${
            isDarkTemplate ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveSectionId('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                activeSectionId === 'all'
                  ? 'text-white'
                  : isDarkTemplate
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-white border border-slate-200 text-slate-700'
              }`}
              style={activeSectionId === 'all' ? { backgroundColor: accentColor } : undefined}
            >
              {tr('Todas', 'All')} ({catalog.items.length})
            </button>
            {catalog.sections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSectionId(sec.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  activeSectionId === sec.id
                    ? 'text-white'
                    : isDarkTemplate
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-white border border-slate-200 text-slate-700'
                }`}
                style={activeSectionId === sec.id ? { backgroundColor: accentColor } : undefined}
              >
                {sec.title}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={tr('Buscar producto, SKU o marca...', 'Search product, SKU or brand...')}
              className={`w-full pl-9 pr-3 py-2 text-xs rounded-lg border focus:outline-none ${
                isDarkTemplate
                  ? 'bg-slate-800 border-slate-700 text-white placeholder:text-slate-400'
                  : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
          </div>
        </div>
      </section>

      {/* Product Sections */}
      <main className="max-w-7xl mx-auto px-6 pb-16 space-y-16">
        {sectionsToRender.length === 0 ? (
          <div className="py-16 text-center opacity-70 text-sm font-sans">
            {tr('No se encontraron productos en esta selección.', 'No products found in this selection.')}
          </div>
        ) : (
          sectionsToRender.map((sec, sIdx) => (
            <section key={sec.id} className="space-y-6">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold">
                  {String(sIdx + 1).padStart(2, '0')}. {sec.title}
                </h2>
                {sec.subtitle && <p className="text-sm opacity-75 font-sans">{sec.subtitle}</p>}
              </div>

              {catalog.template === 'commercial' ? (
                /* Structured Commercial Table + Thumbnails */
                <div className="bg-white text-slate-900 border border-slate-200 rounded-xl overflow-hidden font-sans">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                          {visible.photo && <th className="py-3 px-4">{tr('Imagen', 'Image')}</th>}
                          {visible.name && <th className="py-3 px-4">{tr('Producto', 'Product')}</th>}
                          {visible.brand && <th className="py-3 px-4">{tr('Marca', 'Brand')}</th>}
                          {(visible.sku || visible.internalRef || visible.ean13) && (
                            <th className="py-3 px-4">{tr('Códigos', 'Codes')}</th>
                          )}
                          {visible.salesUnit && <th className="py-3 px-4">{tr('Unidad', 'Unit')}</th>}
                          {visible.availability && <th className="py-3 px-4">{tr('Disponibilidad', 'Availability')}</th>}
                          {visible.price && <th className="py-3 px-4 text-right">{tr('Precio', 'Price')}</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sec.products.map((item) => (
                          <tr
                            key={item.id}
                            onClick={() => openProductDetail(item)}
                            className="hover:bg-slate-50 cursor-pointer"
                          >
                            {visible.photo && (
                              <td className="py-3 px-4 w-16">
                                {sanitizeMediaSrc(item.mainImageUrl) ? (
                                  <img
                                    src={sanitizeMediaSrc(item.mainImageUrl)}
                                    alt={item.name}
                                    referrerPolicy="no-referrer"
                                    className="w-12 h-12 rounded object-cover border border-slate-200"
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded bg-slate-100 flex items-center justify-center">
                                    <Package className="w-4 h-4 text-slate-400" />
                                  </div>
                                )}
                              </td>
                            )}
                            {visible.name && (
                              <td className="py-3 px-4">
                                <p className="font-semibold text-slate-900">{item.name}</p>
                                {visible.description && item.shortDescription && (
                                  <p className="text-xs text-slate-500 max-w-md">{item.shortDescription}</p>
                                )}
                              </td>
                            )}
                            {visible.brand && <td className="py-3 px-4 text-xs text-slate-600">{item.brandName || '—'}</td>}
                            {(visible.sku || visible.internalRef || visible.ean13) && (
                              <td className="py-3 px-4 font-mono text-xs text-slate-600">
                                {visible.sku && item.sku ? <div>SKU: {item.sku}</div> : null}
                                {visible.internalRef && item.internalRef ? <div>Ref: {item.internalRef}</div> : null}
                                {visible.ean13 && item.ean13 ? <div>EAN: {item.ean13}</div> : null}
                              </td>
                            )}
                            {visible.salesUnit && <td className="py-3 px-4 text-xs">{item.salesUnit || tr('Ud.', 'Unit')}</td>}
                            {visible.availability && (
                              <td className="py-3 px-4 text-xs">
                                {item.status === 'active'
                                  ? tr('Disponible', 'Available')
                                  : item.status === 'discontinued'
                                    ? tr('Descatalogado', 'Discontinued')
                                    : tr('Bajo pedido', 'On request')}
                              </td>
                            )}
                            {visible.price && (
                              <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                                {formatDisplayPrice(item.salePrice, item.vatRate, item.discountPct, item.currency)}
                                <span className="block text-[10px] font-normal text-slate-400">
                                  {visible.includeVat ? tr('IVA incl.', 'VAT incl.') : tr('Sin IVA', 'Excl. VAT')}
                                </span>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                /* Grid Cards across Editorial / Minimalist / Premium / Modern / Magazine / Ecommerce */
                <div className={`grid ${gridColsClass} gap-6`}>
                  {sec.products.map((item) => {
                    const cardClasses =
                      catalog.branding?.cardStyle === 'clean'
                        ? 'group cursor-pointer space-y-3'
                        : isDarkTemplate
                          ? 'group cursor-pointer bg-slate-900 border border-slate-800 rounded-xl overflow-hidden hover:border-slate-700 transition-transform duration-200 hover:-translate-y-0.5'
                          : 'group cursor-pointer bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-slate-300 transition-transform duration-200 hover:-translate-y-0.5';

                    return (
                      <article
                        key={item.id}
                        onClick={() => openProductDetail(item)}
                        className={cardClasses}
                      >
                        {visible.photo && (
                          <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                            {sanitizeMediaSrc(item.mainImageUrl) ? (
                              <img
                                src={sanitizeMediaSrc(item.mainImageUrl)}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <Package className="w-8 h-8 text-slate-300" />
                              </div>
                            )}
                          </div>
                        )}

                        <div className={`${catalog.branding?.cardStyle === 'clean' ? 'pt-2' : 'p-5'} space-y-2`}>
                          <div className="flex items-center justify-between gap-2 text-xs opacity-65 font-sans">
                            <span>
                              {visible.brand && item.brandName ? item.brandName : item.categoryName || ''}
                              {visible.sku && item.sku ? ` · ${item.sku}` : ''}
                            </span>
                            {visible.availability && (
                              <span>
                                {item.status === 'active'
                                  ? tr('Disponible', 'Available')
                                  : item.status === 'discontinued'
                                    ? tr('Descatalogado', 'Discontinued')
                                    : tr('Consultar', 'Inquire')}
                              </span>
                            )}
                          </div>

                          {visible.name && (
                            <h3 className="text-lg font-semibold leading-snug">{item.name}</h3>
                          )}

                          {visible.description && item.shortDescription && (
                            <p className="text-xs opacity-75 line-clamp-2 font-sans leading-relaxed">
                              {item.shortDescription}
                            </p>
                          )}

                          {(visible.internalRef || visible.ean13) && (
                            <p className="text-[11px] font-mono opacity-60">
                              {visible.internalRef && item.internalRef ? `Ref. ${item.internalRef}` : ''}{' '}
                              {visible.ean13 && item.ean13 ? `· EAN ${item.ean13}` : ''}
                            </p>
                          )}

                          {visible.specs && (item.material || item.dimensions) && (
                            <p className="text-xs opacity-75 font-sans">
                              {[item.material, item.dimensions].filter(Boolean).join(' · ')}
                            </p>
                          )}

                          {visible.variants && item.variants && item.variants.length > 0 && (
                            <p className="text-[11px] opacity-70 font-sans">
                              {item.variants.length} {tr('opciones disponibles', 'options available')}
                            </p>
                          )}

                          {visible.price && (
                            <div className="pt-2 flex items-baseline justify-between gap-2 border-t border-current/10 font-sans">
                              <div className="flex items-baseline gap-2">
                                <span className="text-base font-bold font-mono tabular-nums">
                                  {formatDisplayPrice(item.salePrice, item.vatRate, item.discountPct, item.currency)}
                                </span>
                                {visible.discount && item.discountPct && item.discountPct > 0 ? (
                                  <span className="text-xs line-through opacity-50 font-mono tabular-nums">
                                    {formatDisplayPrice(item.salePrice, item.vatRate, 0, item.currency)}
                                  </span>
                                ) : null}
                              </div>
                              <span className="text-[11px] opacity-65">
                                {visible.salesUnit ? `${item.salesUnit || tr('Ud.', 'Unit')} · ` : ''}
                                {visible.includeVat ? tr('IVA incl.', 'VAT incl.') : tr('Sin IVA', 'Excl. VAT')}
                              </span>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ))
        )}
      </main>

      {/* Footer with Company Contact & Commercial Terms */}
      {catalog.branding?.showFooter !== false && (
        <footer
          id="contacto-catalogo"
          className={`border-t py-12 px-6 font-sans ${
            isDarkTemplate ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
            <div className="space-y-2">
              <h4 className="font-bold text-base">{catalog.name}</h4>
              {catalog.companyPresentation && (
                <p className="text-xs opacity-75 leading-relaxed">{catalog.companyPresentation}</p>
              )}
            </div>
            <div className="space-y-2">
              <h4 className="font-semibold text-sm flex items-center gap-1.5">
                <Mail className="w-4 h-4" /> {tr('Contacto comercial', 'Sales contact')}
              </h4>
              <p className="text-xs opacity-75 whitespace-pre-line">
                {catalog.contactInfo ||
                  tr(
                    'Consulta disponibilidad y presupuestos con nuestro equipo comercial.',
                    'Check availability and quotes with our sales team.'
                  )}
              </p>
            </div>
            <div className="space-y-2">
              <h4 className="font-semibold text-sm">{tr('Condiciones comerciales', 'Commercial terms')}</h4>
              <p className="text-xs opacity-75 whitespace-pre-line">
                {catalog.commercialTerms ||
                  tr('Precios sujetos a confirmación de pedido.', 'Prices subject to order confirmation.')}
              </p>
            </div>
          </div>
        </footer>
      )}

      {/* Product Detail Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto font-sans">
          <div className="bg-white text-slate-900 rounded-2xl max-w-4xl w-full overflow-hidden border border-slate-200">
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="bg-slate-100 aspect-[4/3] md:aspect-auto">
                {(() => {
                  const activeVar = selectedItem.variants?.find((v) => v.id === selectedVariantId);
                  const img = sanitizeMediaSrc(activeVar?.imageUrl || selectedItem.mainImageUrl);
                  return img ? (
                    <img src={img} alt={selectedItem.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full min-h-[280px] flex items-center justify-center">
                      <Package className="w-12 h-12 text-slate-300" />
                    </div>
                  );
                })()}
              </div>
              <div className="p-6 sm:p-8 space-y-5 relative">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="absolute top-4 right-4 p-2 rounded-lg hover:bg-slate-100 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="space-y-1 pr-8">
                  {visible.brand && selectedItem.brandName && (
                    <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      {selectedItem.brandName}
                    </p>
                  )}
                  <h3 className="text-2xl font-bold text-slate-900">{selectedItem.name}</h3>
                  <p className="text-xs font-mono text-slate-500">
                    {visible.sku && selectedItem.sku ? `SKU: ${selectedItem.sku}` : ''}{' '}
                    {visible.internalRef && selectedItem.internalRef ? `· Ref: ${selectedItem.internalRef}` : ''}
                  </p>
                </div>

                {visible.price && (() => {
                  const activeVar = selectedItem.variants?.find((v) => v.id === selectedVariantId);
                  const base = activeVar ? activeVar.price : selectedItem.salePrice;
                  return (
                    <div className="text-2xl font-bold font-mono text-slate-900 tabular-nums">
                      {formatDisplayPrice(base, selectedItem.vatRate, selectedItem.discountPct, selectedItem.currency)}
                      <span className="text-xs font-normal text-slate-500 ml-2">
                        ({visible.includeVat ? tr('IVA incluido', 'VAT included') : tr('Sin IVA', 'Excl. VAT')} · {selectedItem.salesUnit || tr('Ud.', 'Unit')})
                      </span>
                    </div>
                  );
                })()}

                {visible.description && (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {selectedItem.longDescription || selectedItem.shortDescription}
                  </p>
                )}

                {visible.variants && selectedItem.variants && selectedItem.variants.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      {tr('Variantes disponibles', 'Available variants')}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedItem.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                            selectedVariantId === v.id
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {Object.values(v.attributes).join(' / ')}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {visible.specs && (
                  <div className="space-y-1.5 pt-3 border-t border-slate-100 text-xs">
                    {selectedItem.material && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">{tr('Material', 'Material')}</span>
                        <span className="font-medium text-slate-800">{selectedItem.material}</span>
                      </div>
                    )}
                    {selectedItem.dimensions && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">{tr('Dimensiones', 'Dimensions')}</span>
                        <span className="font-medium text-slate-800">{selectedItem.dimensions}</span>
                      </div>
                    )}
                    {(selectedItem.specifications || []).map((sp, i) => (
                      <div key={i} className="flex justify-between">
                        <span className="text-slate-500">{sp.key}</span>
                        <span className="font-medium text-slate-800">{sp.value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
