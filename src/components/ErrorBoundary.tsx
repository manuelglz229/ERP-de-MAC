import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { getCurrentLanguage } from '../i18n/I18nContext';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    const isEn = getCurrentLanguage() === 'en';
    return {
      hasError: true,
      errorMessage:
        error.message || (isEn ? 'Unexpected application error' : 'Error inesperado en la aplicación'),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      const isEn = getCurrentLanguage() === 'en';
      let displayMsg = isEn
        ? 'An unexpected error occurred while syncing with the database.'
        : 'Ocurrió un error inesperado al sincronizar con la base de datos.';
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed?.operationType) {
          displayMsg = isEn
            ? 'Could not complete the requested operation. Please check your session and try again.'
            : 'No se pudo completar la operación solicitada. Verifica tu sesión e inténtalo de nuevo.';
        }
      } catch {
        displayMsg = isEn
          ? 'An unexpected interface error occurred. Reload the app to continue.'
          : 'Ocurrió un error inesperado en la interfaz. Recarga la aplicación para continuar.';
      }

      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold text-slate-900">
                {isEn ? 'A synchronization problem occurred' : 'Se ha producido un problema de sincronización'}
              </h2>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed break-words">{displayMsg}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              {isEn ? 'Reload CatalogLab' : 'Recargar CatalogLab'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
