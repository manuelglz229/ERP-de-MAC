import React, { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Camera,
  Cloud,
  HardDrive,
  LogOut,
  Package,
} from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../../i18n/I18nContext';
import type { CatalogDataset } from '../../types/catalog';

interface PortalLandingViewProps {
  dataset: CatalogDataset;
  loadingData: boolean;
  storageMode: 'local' | 'cloud';
  userEmail: string;
  onEnterManager: () => void;
  onEnterClient: () => void;
  onSwitchToGate: () => void;
  onSignOut?: () => Promise<void>;
}

export const PortalLandingView: React.FC<PortalLandingViewProps> = ({
  dataset,
  loadingData,
  storageMode,
  userEmail,
  onEnterManager,
  onEnterClient,
  onSwitchToGate,
  onSignOut,
}) => {
  const { tr } = useI18n();
  const [imgFailed, setImgFailed] = useState(false);

  const isLocal = storageMode === 'local';
  const companyName =
    dataset.workspace?.companyName ||
    (isLocal ? tr('Catálogo Local CatalogLab', 'CatalogLab Local Catalog') : tr('Catálogo CatalogLab', 'CatalogLab Catalog'));
  const activeProductCount = dataset.products.filter((p) => p.status !== 'archived').length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0">
              CatalogLab
            </span>
            <span className="px-2 py-0.5 text-[10px] font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded-md">
              v1.0.1
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
            {isLocal ? (
              <>
                <HardDrive className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                <span className="truncate font-medium text-slate-700">
                  {tr('Modo local (navegador)', 'Local mode (browser)')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{tr('Sin base de datos externa', 'No external database')}</span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span className="truncate font-medium text-slate-700">
                  {tr('Modo normal (nube)', 'Cloud mode')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{userEmail}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={onSwitchToGate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              {tr('Cambiar modo', 'Switch mode')}
            </button>

            {!isLocal && onSignOut && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                {tr('Cerrar sesión', 'Sign out')}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-16 flex flex-col justify-center gap-10">
        {/* Hero Proposition + Showroom Visual */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center gap-6">
            <div className="space-y-4">
              <p className="text-xs font-medium text-slate-500">
                {companyName}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">
                  {loadingData
                    ? tr('Cargando catálogo...', 'Loading catalog...')
                    : `${activeProductCount} ${tr('productos activos', 'active products')}`}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">
                  {dataset.categories.length} {tr('categorías', 'categories')}
                </span>
              </p>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-900 tracking-tight leading-[1.12] text-balance">
                {tr('Elige cómo quieres entrar a tu catálogo', 'Choose how you want to open your catalog')}
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                {isLocal
                  ? tr(
                      'Estás en modo local desde este navegador (sin permisos ni base de datos en la nube). Crea tus fichas, precios y códigos QR/EAN-13 desde cero como gestor o abre el escáner para leer con la cámara el código del producto.',
                      'You are in browser local mode (no external permissions or cloud database needed). Create product sheets, prices, and QR/EAN-13 codes from scratch as a manager, or open the scanner to read codes with your camera.'
                    )
                  : tr(
                      'Tu catálogo está conectado a Firebase con tu cuenta de Google. Entra como gestor de tienda para administrar productos y tarifas o abre el modo escáner para consultar cualquier ficha.',
                      'Your catalog is connected to Firebase with your Google account. Sign in as a store manager to administer products and pricing, or open scanner mode to look up any product sheet.'
                    )}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-56 sm:h-64 lg:h-full min-h-[220px] rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/hero_catalog_showroom_1797176686912.jpg"
                  alt={tr(
                    'Showroom comercial y punto de venta CatalogLab',
                    'CatalogLab retail showroom and point of sale'
                  )}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 p-6 text-center">
                  <Package className="w-8 h-8" />
                  <span className="text-xs font-medium text-slate-500">{companyName}</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Role Entry Cards */}
        <section
          aria-label={tr('Modos de acceso', 'Access modes')}
          className="grid grid-cols-1 md:grid-cols-2 gap-6"
        >
          {/* Card 1: Store Manager ERP */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-slate-500">
                  {tr('01 · Administración ERP y PIM', '01 · ERP & PIM Administration')}
                </span>
                <Building2 className="w-5 h-5 text-slate-700 shrink-0" />
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {tr('Gestor de la tienda', 'Store Manager')}
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed">
                {tr(
                  'Gestiona fichas completas de producto, códigos SKU, EAN-13 y QR descargable, categorías, marcas, proveedores de compra, tarifas comerciales y catálogos digitales.',
                  'Manage complete product sheets, SKU/EAN-13 codes and downloadable QR labels, categories, brands, suppliers, commercial price lists, and digital catalogs.'
                )}
              </p>

              <p className="text-xs text-slate-500 pt-1">
                {tr('Alta y edición de fichas', 'Product authoring')}
                <span aria-hidden="true"> · </span>
                {tr('Tarifas y márgenes', 'Pricing & margins')}
                <span aria-hidden="true"> · </span>
                {tr('Descarga QR y etiquetas', 'QR & label export')}
              </p>
            </div>

            <button
              type="button"
              onClick={onEnterManager}
              className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>{tr('Entrar como gestor', 'Enter as manager')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card 2: Customer Scanner */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-blue-700">
                  {tr('02 · Consulta rápida y escáner', '02 · Quick lookup & scanner')}
                </span>
                <Camera className="w-5 h-5 text-blue-700 shrink-0" />
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                {tr('Cliente · Escáner y Catálogos', 'Customer · Scanner & Catalogs')}
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed">
                {tr(
                  'Escanea con la cámara el código QR o EAN-13 de cualquier artículo, o accede con tu cuenta de cliente a los catálogos digitales online con tus tarifas y descarga directa en PDF.',
                  'Scan any product QR or EAN-13 barcode with your camera, or open online digital catalogs under your client account with personalized pricing and PDF download.'
                )}
              </p>

              <p className="text-xs text-slate-500 pt-1">
                {tr('Escáner QR y EAN-13', 'QR & EAN-13 scanner')}
                <span aria-hidden="true"> · </span>
                {tr('Catálogo online por cliente', 'Client-priced online catalog')}
                <span aria-hidden="true"> · </span>
                {tr('Descarga en PDF', 'PDF download')}
              </p>
            </div>

            <button
              type="button"
              onClick={onEnterClient}
              className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>{tr('Entrar como cliente', 'Enter as customer')}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
