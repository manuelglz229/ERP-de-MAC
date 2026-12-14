import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Languages } from 'lucide-react';

export type Language = 'es' | 'en';

const STORAGE_KEY = 'cataloglab_lang';

function readInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'es') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'es';
}

let currentLanguageRef: Language = typeof window !== 'undefined' ? readInitialLanguage() : 'es';

export function getCurrentLanguage(): Language {
  return currentLanguageRef;
}

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  tr: (es: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'es',
  setLang: () => undefined,
  toggleLang: () => undefined,
  tr: (es) => es,
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => readInitialLanguage());

  useEffect(() => {
    currentLanguageRef = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage write errors
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      document.title =
        lang === 'en'
          ? 'CatalogLab — Product & Catalog Management (PIM)'
          : 'CatalogLab — Gestión de Catálogo y Productos (PIM)';
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    currentLanguageRef = next;
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => {
      const next = prev === 'es' ? 'en' : 'es';
      currentLanguageRef = next;
      return next;
    });
  }, []);

  const tr = useCallback((es: string, en: string) => (lang === 'en' ? en : es), [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang, tr }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  compact = false,
  className = '',
}) => {
  const { lang, setLang, tr } = useI18n();

  return (
    <div
      role="group"
      aria-label={tr('Selector de idioma', 'Language selector')}
      className={`inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0 ${className}`}
    >
      {!compact && (
        <span className="pl-2 pr-1 text-slate-500 inline-flex items-center" aria-hidden="true">
          <Languages className="w-3.5 h-3.5" />
        </span>
      )}
      <button
        type="button"
        onClick={() => setLang('es')}
        aria-pressed={lang === 'es'}
        className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors leading-none ${
          lang === 'es'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        ES
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        aria-pressed={lang === 'en'}
        className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors leading-none ${
          lang === 'en'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
    </div>
  );
};
