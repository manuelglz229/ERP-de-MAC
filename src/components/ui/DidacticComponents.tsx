import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, HelpCircle } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface DidacticContextValue {
  didacticMode: boolean;
  setDidacticMode: (next: boolean) => void;
}

const DidacticContext = createContext<DidacticContextValue>({
  didacticMode: true,
  setDidacticMode: () => {},
});

const STORAGE_KEY = 'cataloglab_didactic_mode';

export const DidacticProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [didacticMode, setDidacticModeState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const setDidacticMode = (next: boolean) => {
    setDidacticModeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // ignore storage quota errors
    }
  };

  return (
    <DidacticContext.Provider value={{ didacticMode, setDidacticMode }}>
      {children}
    </DidacticContext.Provider>
  );
};

export function useDidacticMode() {
  return useContext(DidacticContext);
}

interface ModuleGuideBannerProps {
  title: string;
  summary: string;
  takeaways: string[];
  workplaceTip?: string;
}

export const ModuleGuideBanner: React.FC<ModuleGuideBannerProps> = ({
  title,
  summary,
  takeaways,
  workplaceTip,
}) => {
  const { tr } = useI18n();
  const { didacticMode } = useDidacticMode();
  const [collapsed, setCollapsed] = useState(false);

  if (!didacticMode) return null;

  return (
    <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="w-4 h-4 text-blue-700 shrink-0" />
          <span className="font-semibold text-slate-900 truncate">{title}</span>
          {collapsed && <span className="text-xs text-slate-500 truncate hidden sm:inline">— {summary}</span>}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
        >
          {collapsed ? (
            <>
              {tr('Ver guía', 'Show guide')} <ChevronDown className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              {tr('Ocultar', 'Hide')} <ChevronUp className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-2">
          <p className="text-xs text-slate-600 leading-relaxed">{summary}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            {takeaways.map((tip, idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-700 leading-snug">
                <span className="font-mono text-[11px] font-semibold text-blue-700 mr-1.5">
                  0{idx + 1}.
                </span>
                {tip}
              </div>
            ))}
          </div>
          {workplaceTip && (
            <p className="text-[11px] text-slate-500">
              <strong className="text-slate-700">{tr('En empresa real:', 'In practice:')}</strong> {workplaceTip}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

interface FieldHintProps {
  title: string;
  explanation: string;
  example?: string;
}

export const FieldHint: React.FC<FieldHintProps> = ({ title, explanation, example }) => {
  const { tr } = useI18n();
  const { didacticMode } = useDidacticMode();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleDown);
    return () => document.removeEventListener('mousedown', handleDown);
  }, [open]);

  if (!didacticMode) return null;

  return (
    <span ref={ref} className="relative inline-flex items-center ml-1 align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title={tr(`¿Qué es ${title}?`, `What is ${title}?`)}
        className="text-slate-400 hover:text-blue-700 transition-colors focus:outline-none"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute z-50 left-0 bottom-full mb-1.5 w-64 p-3 bg-slate-900 text-white rounded-xl shadow-lg text-left">
          <p className="text-xs font-semibold text-white">{title}</p>
          <p className="text-[11px] text-slate-200 mt-1 leading-relaxed">{explanation}</p>
          {example && (
            <p className="text-[11px] font-mono text-blue-300 mt-1.5">
              {tr('Ej.:', 'Ex:')} {example}
            </p>
          )}
        </div>
      )}
    </span>
  );
};
