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
  const [imgFailed, setImgFailed] = useState(false);

  const isLocal = storageMode === 'local';
  const companyName =
    dataset.workspace?.companyName ||
    (isLocal ? 'Catálogo Local CatalogLab' : 'Catálogo CatalogLab');
  const activeProductCount = dataset.products.filter((p) => p.status !== 'archived').length;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0">
            CatalogLab
          </span>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 min-w-0 truncate">
            {isLocal ? (
              <>
                <HardDrive className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                <span className="truncate font-medium text-slate-700">Modo local (navegador)</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">Sin base de datos externa</span>
              </>
            ) : (
              <>
                <Cloud className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                <span className="truncate font-medium text-slate-700">Modo normal (nube)</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{userEmail}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToGate}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Cambiar modo
            </button>

            {!isLocal && onSignOut && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Cerrar sesión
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
                  {loadingData ? 'Cargando catálogo...' : `${activeProductCount} productos activos`}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums">{dataset.categories.length} categorías</span>
              </p>

              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-900 tracking-tight leading-[1.12] text-balance">
                Elige cómo quieres entrar a tu catálogo
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                {isLocal
                  ? 'Estás en modo local desde este navegador (sin permisos ni base de datos en la nube). Crea tus fichas, precios y códigos QR/EAN-13 desde cero como gestor o abre el escáner para leer con la cámara el código del producto.'
                  : 'Tu catálogo está conectado a Firebase con tu cuenta de Google. Entra como gestor de tienda para administrar productos y tarifas o abre el modo escáner para consultar cualquier ficha.'}
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-56 sm:h-64 lg:h-full min-h-[220px] rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/hero_catalog_showroom_1797176686912.jpg"
                  alt="Showroom comercial y punto de venta CatalogLab"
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
        <section aria-label="Modos de acceso" className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Store Manager ERP */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-slate-500">01 · Administración ERP y PIM</span>
                <Building2 className="w-5 h-5 text-slate-700 shrink-0" />
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                Gestor de la tienda
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed">
                Gestiona fichas completas de producto, códigos SKU, EAN-13 y QR descargable, categorías, marcas, proveedores de compra, tarifas comerciales y catálogos digitales.
              </p>

              <p className="text-xs text-slate-500 pt-1">
                Alta y edición de fichas
                <span aria-hidden="true"> · </span>
                Tarifas y márgenes
                <span aria-hidden="true"> · </span>
                Descarga QR y etiquetas
              </p>
            </div>

            <button
              type="button"
              onClick={onEnterManager}
              className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>Entrar como gestor</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card 2: Customer Scanner */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-blue-700">02 · Consulta rápida y escáner</span>
                <Camera className="w-5 h-5 text-blue-700 shrink-0" />
              </div>

              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                Cliente · Escáner de producto
              </h2>

              <p className="text-sm text-slate-600 leading-relaxed">
                Escanea con la cámara el código QR o EAN-13 de cualquier artículo (puedes enseñar el QR descargado en tu móvil frente a la webcam del ordenador) para abrir al instante su ficha completa.
              </p>

              <p className="text-xs text-slate-500 pt-1">
                Lectura QR y EAN-13 por cámara
                <span aria-hidden="true"> · </span>
                Ficha comercial
                <span aria-hidden="true"> · </span>
                Selector de variantes
              </p>
            </div>

            <button
              type="button"
              onClick={onEnterClient}
              className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>Escanear producto</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
