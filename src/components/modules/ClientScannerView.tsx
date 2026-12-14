import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Camera,
  ChevronRight,
  Download,
  FileText,
  Globe,
  Package,
  Search,
  UserCheck,
} from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../../i18n/I18nContext';
import {
  buildPublicCatalogSnapshot,
  describeClientTariffSummary,
  searchProductAcrossPublicCatalogs,
} from '../../services/catalogService';
import type { CatalogDataset, Product, ProductVariant, PublicCatalog } from '../../types/catalog';
import { exportCatalogToPdf } from '../../utils/catalogPdf';
import { computePriceWithVat, formatCurrency } from '../../utils/formatters';
import { sanitizeDownloadHref, sanitizeMediaSrc } from '../../utils/urlSecurity';
import { BarcodeDisplay, BarcodeScannerModal } from '../ui/BarcodeDisplay';
import { PublicCatalogPage } from './PublicCatalogPage';

interface ClientScannerViewProps {
  dataset: CatalogDataset;
  loadingData: boolean;
  storageMode: 'local' | 'cloud';
  onBackToLanding: () => void;
  onSwitchToManager: () => void;
}

export const ClientScannerView: React.FC<ClientScannerViewProps> = ({
  dataset,
  loadingData,
  storageMode,
  onBackToLanding,
  onSwitchToManager,
}) => {
  const { lang, tr } = useI18n();
  const [clientTab, setClientTab] = useState<'scanner' | 'catalogs'>('scanner');
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [activeCatalogSnapshot, setActiveCatalogSnapshot] = useState<PublicCatalog | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string>('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState('');
  const [lastScannedCode, setLastScannedCode] = useState('');
  const [notFoundCode, setNotFoundCode] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [activeImageUrl, setActiveImageUrl] = useState<string>('');
  const [showBarcodeCard, setShowBarcodeCard] = useState(false);

  const brandMap = useMemo(() => new Map(dataset.brands.map((b) => [b.id, b.name])), [dataset.brands]);
  const manufacturerMap = useMemo(
    () => new Map(dataset.manufacturers.map((m) => [m.id, m.name])),
    [dataset.manufacturers]
  );
  const categoryMap = useMemo(
    () => new Map(dataset.categories.map((c) => [c.id, c.name])),
    [dataset.categories]
  );

  const visibleProducts = useMemo(
    () => dataset.products.filter((p) => p.status !== 'archived'),
    [dataset.products]
  );

  const selectedProduct = useMemo(
    () => visibleProducts.find((p) => p.id === selectedProductId) || null,
    [visibleProducts, selectedProductId]
  );

  const activeVariants = useMemo(
    () => (selectedProduct?.variants || []).filter((v) => v.active),
    [selectedProduct]
  );

  const selectedVariant: ProductVariant | null = useMemo(() => {
    if (!selectedProduct || activeVariants.length === 0) return null;
    return activeVariants.find((v) => v.id === selectedVariantId) || null;
  }, [selectedProduct, activeVariants, selectedVariantId]);

  const openProductSheet = (product: Product, matchedVariant?: ProductVariant | null, scannedCode = '') => {
    setNotFoundCode('');
    setSelectedProductId(product.id);
    setSelectedVariantId(matchedVariant?.id || null);
    setLastScannedCode(scannedCode);
    setActiveImageUrl(matchedVariant?.imageUrl || product.mainImageUrl || product.galleryUrls?.[0] || '');
    setShowBarcodeCard(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resolveCodeOrSearch = async (rawInput: string) => {
    const clean = rawInput.trim();
    if (!clean) return;
    const needle = clean.toLowerCase();

    // 1. Exact product code match (EAN-13, SKU, Internal Ref, ID)
    for (const p of visibleProducts) {
      if (
        (p.ean13 || '').trim().toLowerCase() === needle ||
        (p.sku || '').trim().toLowerCase() === needle ||
        (p.internalRef || '').trim().toLowerCase() === needle ||
        p.id.toLowerCase() === needle
      ) {
        openProductSheet(p, null, clean);
        return;
      }
      // 2. Exact variant code match
      const matchedVar = (p.variants || []).find(
        (v) =>
          v.active &&
          ((v.ean13 || '').trim().toLowerCase() === needle ||
            (v.sku || '').trim().toLowerCase() === needle)
      );
      if (matchedVar) {
        openProductSheet(p, matchedVar, clean);
        return;
      }
    }

    // 3. Name / partial match if unambiguous or first match when searching manually
    const partialMatches = visibleProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(needle) ||
        (p.model || '').toLowerCase().includes(needle) ||
        (p.sku || '').toLowerCase().includes(needle) ||
        (p.ean13 || '').toLowerCase().includes(needle)
    );
    if (partialMatches.length === 1) {
      openProductSheet(partialMatches[0], null, clean);
      return;
    }

    // 4. Fallback: Search across public catalogs in Firestore for unauthenticated users scanning any store product
    try {
      const publicHit = await searchProductAcrossPublicCatalogs(clean);
      if (publicHit) {
        openProductSheet(publicHit.product, publicHit.variant, clean);
        return;
      }
    } catch {
      // ignore
    }

    setSelectedProductId(null);
    setNotFoundCode(clean);
  };

  const filteredQuickList = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return visibleProducts;
    return visibleProducts.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.ean13 || '').toLowerCase().includes(q) ||
        (p.internalRef || '').toLowerCase().includes(q) ||
        (p.brandId ? (brandMap.get(p.brandId) || '').toLowerCase().includes(q) : false)
    );
  }, [visibleProducts, manualQuery, brandMap]);

  // Gallery photos for active product sheet
  const productGallery = useMemo(() => {
    if (!selectedProduct) return [];
    const list: string[] = [];
    const pushUnique = (u?: string) => {
      const safe = sanitizeMediaSrc(u);
      if (safe && !list.includes(safe)) list.push(safe);
    };
    pushUnique(selectedVariant?.imageUrl);
    pushUnique(selectedProduct.mainImageUrl);
    (selectedProduct.galleryUrls || []).forEach(pushUnique);
    return list;
  }, [selectedProduct, selectedVariant]);

  const displayImage = sanitizeMediaSrc(activeImageUrl) || productGallery[0] || '';

  if (activeCatalogSnapshot) {
    return (
      <PublicCatalogPage
        catalog={activeCatalogSnapshot}
        onExitPublicView={() => setActiveCatalogSnapshot(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Mobile-first compact Top Bar (<= 56px, respects 15% mobile sticky cap) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={selectedProduct ? () => setSelectedProductId(null) : onBackToLanding}
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>
              {selectedProduct ? tr('Escáner', 'Scanner') : tr('Cambiar modo', 'Switch mode')}
            </span>
          </button>

          {!selectedProduct ? (
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg text-xs font-medium shrink-0">
              <button
                type="button"
                onClick={() => setClientTab('scanner')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  clientTab === 'scanner' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tr('Escáner', 'Scanner')}
              </button>
              <button
                type="button"
                onClick={() => setClientTab('catalogs')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                  clientTab === 'catalogs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tr('Catálogos online', 'Online catalogs')}
              </button>
            </div>
          ) : (
            <span className="text-base font-bold tracking-tight text-slate-900 font-display whitespace-nowrap truncate">
              CatalogLab
            </span>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={onSwitchToManager}
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{tr('Ir al Gestor', 'Go to Manager')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 ${selectedProduct ? 'pb-24' : 'pb-10'}`}>
        {!selectedProduct && clientTab === 'catalogs' ? (
          <div className="space-y-6">
            {/* Client Account Pricing Selector */}
            <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-blue-700 inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5" />
                  {tr('Cuenta de cliente y precios personalizados', 'Client account & personalized pricing')}
                </p>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {tr('Catálogos digitales online y PDF', 'Online digital catalogs & PDF')}
                </h1>
                <p className="text-xs text-slate-600">
                  {tr(
                    'Selecciona una cuenta de cliente para consultar cada catálogo con su tarifa negociada y descargarlo en PDF.',
                    'Select a client account to open each catalog with its negotiated pricing and download it as a PDF.'
                  )}
                </p>
              </div>

              <div className="w-full md:w-72 shrink-0 space-y-1">
                <label className="block text-xs font-medium text-slate-700">
                  {tr('Acceder con cuenta de cliente', 'Sign in as client account')}
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
                >
                  <option value="">{tr('Catálogo general (tarifa estándar)', 'General catalog (standard pricing)')}</option>
                  {dataset.clients.map((c) => {
                    const summary = describeClientTariffSummary(dataset, c.id);
                    return (
                      <option key={c.id} value={c.id}>
                        {c.tradeName}
                        {summary.discountPct > 0 ? ` (-${summary.discountPct}%)` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </section>

            {/* Published / Available Digital Catalogs */}
            {dataset.digitalCatalogs.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
                <Globe className="w-9 h-9 text-slate-300 mx-auto" />
                <p className="text-sm font-medium text-slate-800">
                  {tr('Aún no hay catálogos digitales creados', 'No digital catalogs created yet')}
                </p>
                <p className="text-xs text-slate-500">
                  {tr(
                    'Entra como Gestor > Catálogos Digitales para crear y publicar un catálogo con enlace web y PDF.',
                    'Go to Manager > Digital Catalogs to create and publish a catalog with web link and PDF.'
                  )}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {dataset.digitalCatalogs.map((cat) => {
                  const snapshot = buildPublicCatalogSnapshot(
                    cat,
                    dataset,
                    selectedClientId ? { clientId: selectedClientId } : undefined
                  );
                  const isPdfBusy = pdfBusyId === cat.id;
                  return (
                    <article
                      key={cat.id}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between"
                    >
                      {sanitizeMediaSrc(cat.coverImageUrl) && (
                        <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                          <img
                            src={sanitizeMediaSrc(cat.coverImageUrl)}
                            alt={cat.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <p className="text-xs text-slate-500">
                            {cat.published ? tr('Publicado online', 'Published online') : tr('Vista previa', 'Preview')}
                            {' · '}
                            {snapshot.items.length} {tr('artículos', 'items')}
                            {snapshot.tariffName ? ` · ${snapshot.tariffName}` : ''}
                          </p>
                          <h2 className="text-lg font-bold text-slate-900">{cat.coverTitle || cat.name}</h2>
                          {(cat.coverSubtitle || cat.description) && (
                            <p className="text-xs text-slate-600 line-clamp-2">
                              {cat.coverSubtitle || cat.description}
                            </p>
                          )}
                          {snapshot.clientName && (
                            <p className="text-xs font-medium text-blue-700 pt-1">
                              {tr('Precios para:', 'Prices for:')} {snapshot.clientName}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => setActiveCatalogSnapshot(snapshot)}
                            className="flex-1 min-h-[40px] px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>{tr('Ver catálogo online', 'View online catalog')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isPdfBusy}
                            onClick={() => {
                              setPdfBusyId(cat.id);
                              void exportCatalogToPdf(snapshot, lang).finally(() => setPdfBusyId(''));
                            }}
                            className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{isPdfBusy ? tr('Generando...', 'Generating...') : tr('Descargar PDF', 'Download PDF')}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : !selectedProduct ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary Scan CTA Column */}
            <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-medium text-blue-700">
                  {dataset.workspace?.companyName || tr('Consulta en tienda', 'In-store lookup')}
                  {' · '}
                  {storageMode === 'local'
                    ? tr('Modo local (navegador)', 'Local mode (browser)')
                    : tr('Modo nube', 'Cloud mode')}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                  {tr('Escanea un producto para ver su ficha', 'Scan a product to view its sheet')}
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {tr(
                    'Apunta hacia la cámara el código QR descargado en tu móvil o un código de barras EAN-13 para abrir al instante su precio, variantes y datos técnicos.',
                    'Point the downloaded QR code on your phone or an EAN-13 barcode at the camera to open its price, variants, and technical specs instantly.'
                  )}
                </p>
                {storageMode === 'local' && (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                    {tr(
                      'En modo local lee los productos guardados en este navegador: puedes descargar el QR del producto desde el Gestor, abrirlo en tu móvil y enseñárselo a la webcam de este ordenador.',
                      'In local mode it reads products stored in this browser: you can download a product QR from the Manager, open it on your phone, and show it to this computer’s webcam.'
                    )}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="w-full min-h-[56px] px-5 py-3.5 text-base font-semibold text-white bg-blue-700 hover:bg-blue-800 active:scale-[0.99] rounded-xl transition-all inline-flex items-center justify-center gap-2.5 shadow-sm"
              >
                <Camera className="w-5 h-5" />
                <span>{tr('Escanear QR o código de barras', 'Scan QR or barcode')}</span>
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  resolveCodeOrSearch(manualQuery);
                }}
                className="space-y-2 pt-3 border-t border-slate-100"
              >
                <label htmlFor="client-code-search" className="block text-xs font-medium text-slate-700">
                  {tr(
                    'O introduce el código o nombre del artículo',
                    'Or enter the product code or name'
                  )}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="client-code-search"
                      type="text"
                      value={manualQuery}
                      onChange={(e) => {
                        setManualQuery(e.target.value);
                        if (notFoundCode) setNotFoundCode('');
                      }}
                      placeholder={tr('EAN-13, SKU o nombre...', 'EAN-13, SKU or name...')}
                      className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl whitespace-nowrap shrink-0"
                  >
                    {tr('Ver ficha', 'View sheet')}
                  </button>
                </div>
              </form>

              {notFoundCode && (
                <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl space-y-2">
                  <p className="text-xs font-semibold text-rose-900">
                    {tr(
                      `Producto no encontrado para «${notFoundCode}»`,
                      `No product found for "${notFoundCode}"`
                    )}
                  </p>
                  <p className="text-xs text-rose-700">
                    {tr(
                      'Comprueba que el código EAN-13 o SKU esté dado de alta en la tienda o prueba con otro producto de la lista.',
                      'Check that the EAN-13 or SKU code is registered in the store or select another product from the list.'
                    )}
                  </p>
                </div>
              )}
            </section>

            {/* Quick-Tap Catalog List */}
            <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">
                    {tr('Artículos en tienda', 'Store items')}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {tr('Toca cualquier producto para abrir su ficha móvil', 'Tap any product to open its mobile sheet')}
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-500 tabular-nums shrink-0">
                  {filteredQuickList.length} {tr('disponibles', 'available')}
                </span>
              </div>

              {loadingData && visibleProducts.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500">
                  {tr('Cargando catálogo de la tienda...', 'Loading store catalog...')}
                </div>
              ) : filteredQuickList.length === 0 ? (
                <div className="p-8 text-center space-y-4">
                  <Package className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-medium text-slate-800">
                      {visibleProducts.length === 0
                        ? tr(
                            'Aún no hay productos publicados en esta tienda',
                            'There are no products published in this store yet'
                          )
                        : tr(
                            'Ningún producto coincide con tu búsqueda',
                            'No products match your search'
                          )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {visibleProducts.length === 0
                        ? tr(
                            'Entra como gestor para dar de alta tu primer artículo o carga datos de prueba en Configuración.',
                            'Enter as manager to create your first item or load sample data in Settings.'
                          )
                        : tr(
                            'Prueba a borrar el filtro o escanear otro código.',
                            'Try clearing the filter or scanning another code.'
                          )}
                    </p>
                  </div>
                  {visibleProducts.length === 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={onSwitchToManager}
                        className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                      >
                        {tr('Ir al gestor ERP', 'Go to ERP manager')}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                  {filteredQuickList.map((p) => {
                    const thumb = sanitizeMediaSrc(p.mainImageUrl);
                    const pvpWithVat = computePriceWithVat(p.salePrice, p.vatRate, p.discountPct);
                    const brandName = p.brandId ? brandMap.get(p.brandId) : undefined;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => openProductSheet(p)}
                        className="w-full min-h-[68px] px-5 py-3 flex items-center gap-3.5 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors"
                      >
                        <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                          <p className="text-xs text-slate-500 truncate">
                            {brandName || tr('Sin marca', 'No brand')}
                            {p.ean13 ? ` · EAN ${p.ean13}` : p.sku ? ` · SKU ${p.sku}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold text-slate-900 tabular-nums">
                            {formatCurrency(pvpWithVat, p.currency)}
                          </p>
                          <p className="text-[11px] text-slate-400">{tr('IVA incl.', 'VAT incl.')}</p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* Mobile-First Product Sheet View */
          (() => {
            const brandName = selectedProduct.brandId ? brandMap.get(selectedProduct.brandId) : undefined;
            const manufacturerName = selectedProduct.manufacturerId
              ? manufacturerMap.get(selectedProduct.manufacturerId)
              : undefined;
            const categoryPath = [
              selectedProduct.categoryId ? categoryMap.get(selectedProduct.categoryId) : '',
              selectedProduct.subcategoryId ? categoryMap.get(selectedProduct.subcategoryId) : '',
              selectedProduct.familyId ? categoryMap.get(selectedProduct.familyId) : '',
              selectedProduct.lineId ? categoryMap.get(selectedProduct.lineId) : '',
            ]
              .filter(Boolean)
              .join(' / ');

            const basePrice = selectedVariant ? selectedVariant.price : selectedProduct.salePrice;
            const vatRate = selectedProduct.vatRate ?? 21;
            const discountPct = selectedProduct.discountPct ?? 0;
            const pvpWithVat = computePriceWithVat(basePrice, vatRate, discountPct);
            const displaySku = selectedVariant?.sku || selectedProduct.sku || '—';
            const displayEan = selectedVariant?.ean13 || selectedProduct.ean13 || '';

            const statusText =
              selectedProduct.status === 'active'
                ? tr('Disponible en tienda', 'Available in store')
                : selectedProduct.status === 'discontinued'
                  ? tr('Descatalogado', 'Discontinued')
                  : tr('Consultar disponibilidad', 'Check availability');

            const techRows: { label: string; value: string }[] = [
              { label: tr('Modelo', 'Model'), value: selectedProduct.model || '' },
              { label: tr('Tipo', 'Type'), value: selectedProduct.productType || '' },
              { label: tr('Fabricante', 'Manufacturer'), value: manufacturerName || '' },
              { label: tr('Peso', 'Weight'), value: selectedProduct.weight || '' },
              { label: tr('Dimensiones', 'Dimensions'), value: selectedProduct.dimensions || '' },
              { label: tr('Material', 'Material'), value: selectedProduct.material || '' },
              { label: tr('Color', 'Color'), value: selectedProduct.color || '' },
              { label: tr('Unidad de medida', 'Unit of measure'), value: selectedProduct.unitOfMeasure || '' },
              { label: tr('Garantía', 'Warranty'), value: selectedProduct.warranty || '' },
              { label: tr('Origen', 'Origin'), value: selectedProduct.originCountry || '' },
              { label: tr('Fabricación', 'Manufacturing country'), value: selectedProduct.manufacturingCountry || '' },
            ].filter((row) => row.value.trim().length > 0);

            const safeAttachments = (selectedProduct.attachments || [])
              .map((att) => ({ ...att, safeHref: sanitizeDownloadHref(att.url) }))
              .filter((att): att is typeof att & { safeHref: string } => Boolean(att.safeHref));

            return (
              <article className="space-y-6">
                {lastScannedCode && (
                  <p className="text-xs text-slate-500 font-mono">
                    {tr('Código consultado:', 'Scanned code:')}{' '}
                    <span className="text-slate-900 font-semibold">{lastScannedCode}</span>
                  </p>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                  {/* Left: Product Photography */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="aspect-[4/3] sm:aspect-square bg-white border border-slate-200 rounded-2xl overflow-hidden flex items-center justify-center">
                      {displayImage ? (
                        <img
                          src={displayImage}
                          alt={selectedProduct.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-2 text-slate-400 p-6 text-center">
                          <Package className="w-10 h-10" />
                          <span className="text-xs text-slate-500">{selectedProduct.name}</span>
                        </div>
                      )}
                    </div>

                    {productGallery.length > 1 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {productGallery.map((imgUrl, idx) => (
                          <button
                            key={imgUrl}
                            type="button"
                            onClick={() => setActiveImageUrl(imgUrl)}
                            aria-label={tr(`Ver foto ${idx + 1}`, `View photo ${idx + 1}`)}
                            className={`w-14 h-14 rounded-xl border overflow-hidden shrink-0 transition-all ${
                              displayImage === imgUrl
                                ? 'border-slate-900 ring-2 ring-slate-900/20'
                                : 'border-slate-200 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={imgUrl}
                              alt={`${selectedProduct.name} ${tr('miniatura', 'thumbnail')} ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right: Product Sheet Details */}
                  <div className="lg:col-span-7 space-y-5">
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                      {/* Zero-Pill Metadata */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {brandName || tr('Marca propia', 'House brand')}
                        </span>
                        {categoryPath && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{categoryPath}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            selectedProduct.status === 'active'
                              ? 'text-emerald-700 font-medium'
                              : selectedProduct.status === 'discontinued'
                                ? 'text-rose-700 font-medium'
                                : 'text-amber-700 font-medium'
                          }
                        >
                          {statusText}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                          {selectedProduct.name}
                        </h1>
                        {selectedProduct.shortDescription && (
                          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                            {selectedProduct.shortDescription}
                          </p>
                        )}
                      </div>

                      {/* Price Display */}
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-baseline justify-between gap-4">
                        <div>
                          <p className="text-xs text-slate-500">
                            {tr('Precio venta al público (IVA incl.)', 'Retail price (VAT incl.)')}
                          </p>
                          <div className="flex items-baseline gap-2.5 mt-0.5">
                            <span className="text-3xl font-bold text-slate-900 tabular-nums">
                              {formatCurrency(pvpWithVat, selectedProduct.currency)}
                            </span>
                            {selectedProduct.salesUnit && (
                              <span className="text-xs text-slate-500">/ {selectedProduct.salesUnit}</span>
                            )}
                          </div>
                        </div>

                        <div className="text-xs text-slate-500 tabular-nums space-y-0.5 sm:text-right">
                          <p>
                            {tr('Base sin IVA:', 'Excl. VAT:')} {formatCurrency(basePrice, selectedProduct.currency)} ({vatRate}% {tr('IVA', 'VAT')})
                          </p>
                          {discountPct > 0 && (
                            <p className="text-emerald-700 font-medium">
                              {tr(
                                `Incluye ${discountPct}% de descuento aplicado`,
                                `Includes ${discountPct}% applied discount`
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Variant Selector */}
                      {activeVariants.length > 0 && (
                        <div className="pt-3 border-t border-slate-100 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {tr('Opciones y acabados', 'Options & finishes')} ({activeVariants.length})
                            </span>
                            {selectedVariant && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedVariantId(null);
                                  setActiveImageUrl(selectedProduct.mainImageUrl || '');
                                }}
                                className="text-xs font-medium text-blue-700 hover:underline"
                              >
                                {tr('Ver modelo base', 'View base model')}
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {activeVariants.map((variant) => {
                              const isSelected = selectedVariant?.id === variant.id;
                              const label = Object.entries(variant.attributes)
                                .map(([k, val]) => `${k}: ${val}`)
                                .join(' · ');
                              const varPvp = computePriceWithVat(variant.price, vatRate, discountPct);
                              return (
                                <button
                                  key={variant.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedVariantId(variant.id);
                                    if (variant.imageUrl) setActiveImageUrl(variant.imageUrl);
                                  }}
                                  className={`min-h-[48px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                                    isSelected
                                      ? 'border-slate-900 bg-slate-900 text-white'
                                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-300'
                                  }`}
                                >
                                  <span className="text-xs font-medium truncate">{label || variant.sku}</span>
                                  <span className="text-xs font-semibold tabular-nums shrink-0">
                                    {formatCurrency(varPvp, selectedProduct.currency)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Long Description & Technical Features */}
                    {(selectedProduct.longDescription || selectedProduct.technicalFeatures) && (
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
                        {selectedProduct.longDescription && (
                          <div className="space-y-1.5">
                            <h2 className="text-sm font-semibold text-slate-900">
                              {tr('Información del producto', 'Product details')}
                            </h2>
                            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                              {selectedProduct.longDescription}
                            </p>
                          </div>
                        )}
                        {selectedProduct.technicalFeatures && (
                          <div className="pt-3 border-t border-slate-100 space-y-1.5">
                            <h3 className="text-xs font-semibold text-slate-900">
                              {tr('Prestaciones destacadas', 'Key features')}
                            </h3>
                            <p className="text-sm text-slate-600 leading-relaxed">
                              {selectedProduct.technicalFeatures}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Technical Specifications Grid */}
                    {(techRows.length > 0 || (selectedProduct.specifications || []).length > 0) && (
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
                        <h2 className="text-sm font-semibold text-slate-900">
                          {tr('Ficha técnica y logística', 'Technical & logistics specs')}
                        </h2>
                        <dl className="divide-y divide-slate-100 text-sm">
                          {techRows.map((row) => (
                            <div key={row.label} className="py-2.5 flex items-center justify-between gap-4">
                              <dt className="text-xs text-slate-500">{row.label}</dt>
                              <dd className="text-xs font-medium text-slate-900 text-right">{row.value}</dd>
                            </div>
                          ))}
                          {(selectedProduct.specifications || []).map((spec, idx) => (
                            <div key={`${spec.key}-${idx}`} className="py-2.5 flex items-center justify-between gap-4">
                              <dt className="text-xs text-slate-500">{spec.key}</dt>
                              <dd className="text-xs font-medium text-slate-900 text-right">{spec.value}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}

                    {/* Volume Tiers */}
                    {(selectedProduct.volumePrices || []).length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
                        <h2 className="text-sm font-semibold text-slate-900">
                          {tr('Descuentos por cantidad (sin IVA)', 'Volume discounts (excl. VAT)')}
                        </h2>
                        <div className="divide-y divide-slate-100 text-xs">
                          {(selectedProduct.volumePrices || []).map((tier, idx) => (
                            <div key={idx} className="py-2 flex items-center justify-between">
                              <span className="text-slate-600 tabular-nums">
                                {tr(`A partir de ${tier.minQty} uds.`, `From ${tier.minQty} units`)}
                              </span>
                              <span className="font-semibold text-slate-900 font-mono tabular-nums">
                                {formatCurrency(tier.price, selectedProduct.currency)} / {tr('ud.', 'unit')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Product Codes & Optional Barcode Visual */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3">
                      <div className="flex items-center justify-between gap-4">
                        <h2 className="text-sm font-semibold text-slate-900">
                          {tr('Identificación y códigos', 'Identification & codes')}
                        </h2>
                        {(displayEan || displaySku !== '—') && (
                          <button
                            type="button"
                            onClick={() => setShowBarcodeCard((prev) => !prev)}
                            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                          >
                            {showBarcodeCard
                              ? tr('Ocultar códigos', 'Hide codes')
                              : tr('Ver QR y código de barras', 'View QR & barcode')}
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-slate-500 block">{tr('SKU interno', 'Internal SKU')}</span>
                          <span className="font-mono font-semibold text-slate-900 break-all">{displaySku}</span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-slate-500 block">EAN-13</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {displayEan || tr('No asignado', 'Not assigned')}
                          </span>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                          <span className="text-slate-500 block">{tr('Ref. interna', 'Internal ref.')}</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {selectedProduct.internalRef || '—'}
                          </span>
                        </div>
                      </div>

                      {showBarcodeCard && (displayEan || displaySku !== '—') && (
                        <div className="pt-2">
                          <BarcodeDisplay
                            value={displayEan || displaySku}
                            label={selectedProduct.name}
                            sku={displaySku !== '—' ? displaySku : undefined}
                            priceLabel={formatCurrency(pvpWithVat, selectedProduct.currency)}
                            isTestBarcode={selectedProduct.isTestBarcode}
                          />
                        </div>
                      )}
                    </div>

                    {/* Technical Documents / Manuals */}
                    {safeAttachments.length > 0 && (
                      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-2.5">
                        <h2 className="text-sm font-semibold text-slate-900">
                          {tr('Documentación y manuales', 'Documentation & manuals')}
                        </h2>
                        <div className="divide-y divide-slate-100">
                          {safeAttachments.map((att) => (
                            <a
                              key={att.id}
                              href={att.safeHref}
                              download={att.safeHref.startsWith('data:') ? `${att.name}.pdf` : undefined}
                              className="min-h-[44px] py-2.5 flex items-center justify-between gap-3 text-xs text-slate-800 hover:text-blue-700"
                            >
                              <span className="inline-flex items-center gap-2 font-medium truncate">
                                <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                                <span className="truncate">{att.name}</span>
                              </span>
                              <span className="text-blue-700 font-medium whitespace-nowrap shrink-0">
                                {tr('Abrir documento', 'Open document')}
                              </span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })()
        )}
      </main>

      {/* Sticky Thumb-Zone CTA Bar when viewing a product sheet (<= 68px height) */}
      {selectedProduct && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-3 bg-white/95 backdrop-blur-md border-t border-slate-200">
          <div className="max-w-5xl mx-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="flex-1 min-h-[48px] px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 active:scale-[0.99] rounded-xl inline-flex items-center justify-center gap-2 transition-all"
            >
              <Camera className="w-4 h-4" />
              <span>{tr('Escanear otro producto', 'Scan another product')}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedProductId(null)}
              className="min-h-[48px] px-4 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap shrink-0"
            >
              {tr('Ver lista', 'View list')}
            </button>
          </div>
        </div>
      )}

      {/* Camera Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => {
          setManualQuery(code);
          resolveCodeOrSearch(code);
        }}
      />
    </div>
  );
};
