/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Camera,
  Cloud,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Globe,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SettingsModal } from './components/modals/SettingsModal';
import { BrandsManufacturersView } from './components/modules/BrandsManufacturersView';
import { CategoriesView } from './components/modules/CategoriesView';
import { ClientScannerView } from './components/modules/ClientScannerView';
import { CommercialNetworkView } from './components/modules/CommercialNetworkView';
import { DashboardView } from './components/modules/DashboardView';
import { DataQualityAuditView } from './components/modules/DataQualityAuditView';
import { DigitalCatalogBuilderView } from './components/modules/DigitalCatalogBuilderView';
import { DocumentsMediaView } from './components/modules/DocumentsMediaView';
import { GlobalSearchView } from './components/modules/GlobalSearchView';
import { ImportExportView } from './components/modules/ImportExportView';
import { PortalLandingView } from './components/modules/PortalLandingView';
import { ProductsView } from './components/modules/ProductsView';
import { PublicCatalogPage } from './components/modules/PublicCatalogPage';
import { SuppliersView } from './components/modules/SuppliersView';
import { TariffsPricingView } from './components/modules/TariffsPricingView';
import { ActionDropdown } from './components/ui/ActionDropdown';
import { DidacticProvider, useDidacticMode } from './components/ui/DidacticComponents';
import { auth, googleProvider, testConnection } from './firebase';
import {
  deleteDemoDataset,
  fetchPublicCatalogBySlug,
  loadAllCatalogData,
  resetLocalCatalogData,
  seedCommercialDataset,
  setCatalogStorageMode,
} from './services/catalogService';
import type { CatalogDataset, ModuleId, PublicCatalog } from './types/catalog';
import { isValidCatalogSlug } from './utils/urlSecurity';

const LOCAL_USER_EMAIL = 'gestor@cataloglab.local';

const EMPTY_DATASET: CatalogDataset = {
  workspace: null,
  products: [],
  categories: [],
  brands: [],
  manufacturers: [],
  suppliers: [],
  productSuppliers: [],
  sellers: [],
  clientGroups: [],
  clients: [],
  stores: [],
  distributors: [],
  tariffs: [],
  documents: [],
  savedFilters: [],
  auditLogs: [],
  digitalCatalogs: [],
};

interface NavItem {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  groupLabel: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupLabel: 'Visión general',
    items: [
      { id: 'dashboard', label: 'Panel de Control', icon: LayoutDashboard },
      { id: 'search', label: 'Buscador Global', icon: Search },
    ],
  },
  {
    groupLabel: 'Catálogo maestro (PIM)',
    items: [
      { id: 'products', label: 'Productos', icon: Package },
      { id: 'categories', label: 'Categorías y Líneas', icon: FolderTree },
      { id: 'brands', label: 'Marcas y Fabricantes', icon: Award },
      { id: 'documents', label: 'Documentación', icon: FileText },
    ],
  },
  {
    groupLabel: 'Compras y Ventas',
    items: [
      { id: 'suppliers', label: 'Proveedores', icon: Truck },
      { id: 'tariffs', label: 'Tarifas y Precios', icon: Tag },
      { id: 'commercial', label: 'Red Comercial', icon: Building2 },
    ],
  },
  {
    groupLabel: 'Canales y Datos',
    items: [
      { id: 'digital_catalogs', label: 'Catálogos Digitales', icon: Globe },
      { id: 'import_export', label: 'Importar / Exportar', icon: FileSpreadsheet },
      { id: 'quality_reports', label: 'Calidad e Informes', icon: BarChart3 },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) =>
  g.items.map((item) => ({ ...item, groupLabel: g.groupLabel }))
);

function extractPublicCatalogSlug(): string | null {
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get('catalog')?.trim();
  if (querySlug && isValidCatalogSlug(querySlug)) return querySlug;
  const hash = window.location.hash;
  if (hash.startsWith('#/c/')) {
    const hashSlug = hash.slice(4).trim();
    if (isValidCatalogSlug(hashSlug)) return hashSlug;
  }
  return null;
}

function CatalogLabShell() {
  const { didacticMode, setDidacticMode } = useDidacticMode();
  const [publicSlug, setPublicSlug] = useState<string | null>(() => extractPublicCatalogSlug());
  const [publicCatalog, setPublicCatalog] = useState<PublicCatalog | null>(null);
  const [publicLoading, setPublicLoading] = useState<boolean>(Boolean(publicSlug));
  const [publicNotFound, setPublicNotFound] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [storageMode, setStorageMode] = useState<'none' | 'local' | 'cloud'>('none');
  const [dataset, setDataset] = useState<CatalogDataset>(EMPTY_DATASET);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [appMode, setAppMode] = useState<'landing' | 'manager' | 'client'>('landing');
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const syncSlug = () => setPublicSlug(extractPublicCatalogSlug());
    window.addEventListener('popstate', syncSlug);
    window.addEventListener('hashchange', syncSlug);
    return () => {
      window.removeEventListener('popstate', syncSlug);
      window.removeEventListener('hashchange', syncSlug);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!publicSlug) {
      setPublicCatalog(null);
      setPublicLoading(false);
      setPublicNotFound(false);
      return;
    }
    setPublicLoading(true);
    setPublicNotFound(false);
    void fetchPublicCatalogBySlug(publicSlug)
      .then((cat) => {
        if (cat) {
          setPublicCatalog(cat);
        } else {
          setPublicNotFound(true);
        }
      })
      .catch(() => setPublicNotFound(true))
      .finally(() => setPublicLoading(false));
  }, [publicSlug]);

  const refreshDataset = useCallback(async () => {
    if (storageMode === 'none') return;
    if (storageMode === 'cloud' && !user) return;

    setCatalogStorageMode(storageMode);
    setLoadingData(true);
    setDataError('');
    try {
      const targetUid = storageMode === 'cloud' && user ? user.uid : 'local_sandbox';
      const loaded = await loadAllCatalogData(targetUid);
      setDataset(loaded);
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'No se pudieron cargar los datos del catálogo.'
      );
    } finally {
      setLoadingData(false);
    }
  }, [storageMode, user]);

  useEffect(() => {
    if (!publicSlug && storageMode !== 'none') {
      void refreshDataset();
    }
  }, [publicSlug, storageMode, refreshDataset]);

  const enterLocalMode = () => {
    setAuthError('');
    setDataError('');
    setCatalogStorageMode('local');
    setStorageMode('local');
    setAppMode('landing');
  };

  const enterCloudWithUser = async (signedUser: User) => {
    if (!signedUser.emailVerified) {
      setAuthError(
        'Tu cuenta de Google aún no tiene el correo verificado. Verifica tu cuenta o entra en modo local.'
      );
      return;
    }
    setAuthError('');
    setDataError('');
    setCatalogStorageMode('cloud');
    setStorageMode('cloud');
    setAppMode('landing');
    void testConnection();
  };

  const handleCloudSignIn = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setUser(cred.user);
      await enterCloudWithUser(cred.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión con Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setStorageMode('none');
    setDataset(EMPTY_DATASET);
    setAppMode('landing');
  };

  const handleSeed = async () => {
    await seedCommercialDataset();
    await refreshDataset();
  };

  const handleDeleteDemo = async () => {
    await deleteDemoDataset(dataset);
    await refreshDataset();
  };

  const handleResetDemo = async () => {
    setCatalogStorageMode('local');
    setLoadingData(true);
    try {
      const fresh = await resetLocalCatalogData();
      setDataset(fresh);
    } finally {
      setLoadingData(false);
    }
  };

  const exitPublicView = () => {
    window.history.replaceState({}, '', window.location.pathname);
    setPublicSlug(null);
  };

  // 1. Public Digital Catalog Route (Local preview or Cloud Firestore)
  if (publicSlug) {
    if (publicLoading) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="text-sm text-slate-600">Cargando catálogo digital...</div>
        </div>
      );
    }
    if (publicNotFound || !publicCatalog) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
            <Globe className="w-8 h-8 text-slate-400 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">Catálogo no disponible</h1>
            <p className="text-sm text-slate-600">
              Este catálogo digital no existe o ha sido despublicado.
            </p>
            <button
              type="button"
              onClick={exitPublicView}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg"
            >
              Ir a CatalogLab
            </button>
          </div>
        </div>
      );
    }
    return <PublicCatalogPage catalog={publicCatalog} onExitPublicView={exitPublicView} />;
  }

  // 2. Dual-Mode Access Gate (Shows BOTH Cloud Auth Mode & Local Sandbox Mode)
  if (storageMode === 'none') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-6">
            <span className="text-lg font-bold tracking-tight text-slate-900 font-display">
              CatalogLab
            </span>
            <span className="text-xs text-slate-500">
              PIM Comercial · Código EAN-13 · Escáner QR
            </span>
          </div>
        </header>

        <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 lg:py-16 flex flex-col justify-center gap-8">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-medium text-slate-500">
              Selección de entorno de trabajo
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight text-balance">
              Elige cómo quieres iniciar CatalogLab
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Puedes acceder con tu cuenta de Google en modo nube para compartir catálogo entre ordenador y móvil, o entrar en modo local desde este navegador sin permisos externos.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Option A: Normal Cloud Auth Mode */}
            <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-blue-700">
                    Opción 1 · Modo normal (Con cuenta)
                  </span>
                  <Cloud className="w-5 h-5 text-blue-700 shrink-0" />
                </div>

                <h2 className="text-xl font-bold text-slate-900">
                  Cuenta Google · Base de datos nube
                </h2>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Guarda tus productos, tarifas y códigos en Firestore bajo tu usuario para poder escanear desde otro dispositivo o teléfono móvil con datos sincronizados.
                </p>

                <p className="text-xs text-slate-500 pt-1">
                  Autenticación Google
                  <span aria-hidden="true"> · </span>
                  Persistencia en la nube
                  <span aria-hidden="true"> · </span>
                  Multidispositivo
                </p>

                {authError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800">
                    {authError}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                {authLoading ? (
                  <div className="w-full min-h-[48px] flex items-center justify-center text-xs text-slate-500 border border-slate-200 rounded-xl">
                    Comprobando sesión de Google...
                  </div>
                ) : user ? (
                  <>
                    <div className="px-3.5 py-2.5 bg-blue-50/70 border border-blue-200 rounded-xl flex items-center gap-2 text-xs text-blue-950">
                      <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                      <span className="truncate">
                        Sesión detectada: <strong>{user.email}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void enterCloudWithUser(user)}
                      className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors"
                    >
                      Entrar en modo nube con esta cuenta
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleCloudSignIn()}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        Cambiar de cuenta
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        Cerrar sesión
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleCloudSignIn()}
                    className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-xl transition-colors disabled:opacity-60"
                  >
                    {authBusy ? 'Abriendo Google...' : 'Iniciar sesión con Google (Modo nube)'}
                  </button>
                )}
              </div>
            </section>

            {/* Option B: Local Browser Sandbox Mode */}
            <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-500">
                    Opción 2 · Modo local (Demo rápida)
                  </span>
                  <HardDrive className="w-5 h-5 text-slate-700 shrink-0" />
                </div>

                <h2 className="text-xl font-bold text-slate-900">
                  Entorno local en este navegador
                </h2>

                <p className="text-sm text-slate-600 leading-relaxed">
                  Entra directo sin cuenta ni base de datos externa para crear fichas, generar SKU, EAN-13 y QR descargables sin errores de permisos. Ideal para pruebas en un mismo equipo.
                </p>

                <p className="text-xs text-slate-500 pt-1">
                  Acceso inmediato
                  <span aria-hidden="true"> · </span>
                  Datos guardados en localStorage
                  <span aria-hidden="true"> · </span>
                  Escáner QR por webcam
                </p>
              </div>

              <button
                type="button"
                onClick={enterLocalMode}
                className="w-full min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors"
              >
                Entrar en modo local (sin cuenta)
              </button>
            </section>
          </div>
        </main>
      </div>
    );
  }

  const activeUserEmail =
    storageMode === 'cloud' ? user?.email || 'usuario@cataloglab.app' : LOCAL_USER_EMAIL;

  // 3. Role Landing Page (Store Manager ERP vs Client Scanner)
  if (appMode === 'landing') {
    return (
      <PortalLandingView
        dataset={dataset}
        loadingData={loadingData}
        storageMode={storageMode}
        userEmail={activeUserEmail}
        onEnterManager={() => setAppMode('manager')}
        onEnterClient={() => setAppMode('client')}
        onSwitchToGate={() => {
          setStorageMode('none');
          setAppMode('landing');
        }}
        onSignOut={storageMode === 'cloud' ? handleSignOut : undefined}
      />
    );
  }

  // 4. Customer Barcode & QR Scanner + Product Sheet View
  if (appMode === 'client') {
    return (
      <ClientScannerView
        dataset={dataset}
        loadingData={loadingData}
        storageMode={storageMode}
        onBackToLanding={() => setAppMode('landing')}
        onSwitchToManager={() => setAppMode('manager')}
      />
    );
  }

  const activeNav = ALL_NAV_ITEMS.find((n) => n.id === activeModule) || ALL_NAV_ITEMS[0];

  const renderNavGroups = (onAfterClick?: () => void) => (
    <div className="space-y-5">
      {NAV_GROUPS.map((group) => (
        <div key={group.groupLabel}>
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
            {group.groupLabel}
          </p>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveModule(item.id);
                    onAfterClick?.();
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  const renderDidacticToggle = () => (
    <button
      type="button"
      onClick={() => setDidacticMode(!didacticMode)}
      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs transition-colors ${
        didacticMode
          ? 'bg-blue-50/70 border-blue-200 text-blue-900'
          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
      }`}
    >
      <span className="inline-flex items-center gap-2 font-medium">
        <BookOpen className="w-3.5 h-3.5 shrink-0" />
        Modo didáctico
      </span>
      <span className={`font-semibold ${didacticMode ? 'text-blue-700' : 'text-slate-400'}`}>
        {didacticMode ? 'Activo' : 'Oculto'}
      </span>
    </button>
  );

  const renderSidebarFooter = (onCloseDrawer?: () => void) => (
    <div className="p-4 border-t border-slate-200 space-y-2.5">
      {renderDidacticToggle()}
      <button
        type="button"
        onClick={() => {
          onCloseDrawer?.();
          setSettingsOpen(true);
        }}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <Settings className="w-3.5 h-3.5 shrink-0" />
          Configuración
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          onCloseDrawer?.();
          setAppMode('client');
        }}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-blue-800 bg-blue-50/70 hover:bg-blue-100/70 border border-blue-200 rounded-lg transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          <Camera className="w-3.5 h-3.5 shrink-0" />
          Modo cliente (Escáner)
        </span>
      </button>

      <div className="min-w-0 pt-1">
        <p className="text-xs font-medium text-slate-900 truncate">
          {storageMode === 'cloud' ? 'Modo normal (Nube)' : 'Modo local (Navegador)'}
        </p>
        <p className="text-[11px] text-slate-500 truncate">{activeUserEmail}</p>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            onCloseDrawer?.();
            setAppMode('landing');
          }}
          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors truncate"
        >
          Roles
        </button>
        <button
          type="button"
          onClick={() => {
            onCloseDrawer?.();
            setStorageMode('none');
            setAppMode('landing');
          }}
          className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors truncate"
        >
          <ArrowLeftRight className="w-3 h-3 shrink-0" />
          Modo
        </button>
      </div>

      {storageMode === 'cloud' && (
        <button
          type="button"
          onClick={() => {
            onCloseDrawer?.();
            void handleSignOut();
          }}
          className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          Cerrar sesión
        </button>
      )}
    </div>
  );

  // 5. ERP / PIM Workspace
  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-white border-r border-slate-200 shrink-0 sticky top-0 h-screen">
        <div className="px-6 py-4 border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap block">
            CatalogLab
          </span>
          <span className="text-[11px] text-slate-400 block truncate">
            {dataset.workspace?.companyName ||
              (storageMode === 'local' ? 'Modo local · Navegador' : activeUserEmail)}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 overflow-y-auto">{renderNavGroups()}</nav>

        {renderSidebarFooter()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col z-10 border-r border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <span className="text-lg font-bold text-slate-900 font-display">CatalogLab</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 overflow-y-auto">
              {renderNavGroups(() => setMobileMenuOpen(false))}
            </nav>
            {renderSidebarFooter(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-6 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 whitespace-nowrap hidden sm:inline">{activeNav.groupLabel}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ActionDropdown
              label="Ir a módulo"
              icon={Compass}
              size="sm"
              groups={[
                {
                  groupLabel: 'Consultas rápidas',
                  items: [
                    {
                      id: 'nav-search',
                      label: 'Buscador global',
                      description: 'Localiza SKU, marcas o clientes',
                      icon: Search,
                      onClick: () => setActiveModule('search'),
                    },
                    {
                      id: 'nav-audit',
                      label: 'Calidad y auditoría',
                      description: 'Revisa fichas incompletas y log',
                      icon: BarChart3,
                      onClick: () => setActiveModule('quality_reports'),
                    },
                  ],
                },
                {
                  groupLabel: 'Datos y canales',
                  items: [
                    {
                      id: 'nav-import',
                      label: 'Importar / Exportar',
                      description: 'Carga masiva o descargas Excel',
                      icon: FileSpreadsheet,
                      onClick: () => setActiveModule('import_export'),
                    },
                    {
                      id: 'nav-catalogs',
                      label: 'Catálogos digitales',
                      description: 'Publicar web comercial y QR',
                      icon: Globe,
                      onClick: () => setActiveModule('digital_catalogs'),
                    },
                  ],
                },
              ]}
            />
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {dataError && (
            <div className="mb-4 px-4 py-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between gap-3">
              <span>{dataError}</span>
              <button
                type="button"
                onClick={() => void refreshDataset()}
                className="font-semibold hover:underline shrink-0"
              >
                Reintentar
              </button>
            </div>
          )}
          {loadingData && dataset.products.length === 0 && dataset.categories.length === 0 ? (
            <div className="py-20 text-center text-sm text-slate-500">
              {storageMode === 'cloud'
                ? 'Cargando entorno en la nube...'
                : 'Cargando entorno local...'}
            </div>
          ) : (
            <>
              {activeModule === 'dashboard' && (
                <DashboardView
                  dataset={dataset}
                  onNavigate={setActiveModule}
                  onOpenSettings={() => setSettingsOpen(true)}
                  onRefresh={refreshDataset}
                />
              )}
              {activeModule === 'products' && (
                <ProductsView
                  dataset={dataset}
                  userEmail={activeUserEmail}
                  onRefresh={refreshDataset}
                  onNavigate={setActiveModule}
                />
              )}
              {activeModule === 'categories' && (
                <CategoriesView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'brands' && (
                <BrandsManufacturersView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'suppliers' && (
                <SuppliersView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'commercial' && (
                <CommercialNetworkView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'tariffs' && (
                <TariffsPricingView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'documents' && (
                <DocumentsMediaView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'search' && (
                <GlobalSearchView dataset={dataset} onRefresh={refreshDataset} />
              )}
              {activeModule === 'import_export' && (
                <ImportExportView
                  dataset={dataset}
                  userEmail={activeUserEmail}
                  onRefresh={refreshDataset}
                />
              )}
              {activeModule === 'quality_reports' && <DataQualityAuditView dataset={dataset} />}
              {activeModule === 'digital_catalogs' && (
                <DigitalCatalogBuilderView dataset={dataset} onRefresh={refreshDataset} />
              )}
            </>
          )}
        </main>
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        dataset={dataset}
        storageMode={storageMode}
        onRefresh={refreshDataset}
        onSeedDemo={handleSeed}
        onDeleteDemo={handleDeleteDemo}
        onResetAllLocal={handleResetDemo}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DidacticProvider>
        <CatalogLabShell />
      </DidacticProvider>
    </ErrorBoundary>
  );
}
