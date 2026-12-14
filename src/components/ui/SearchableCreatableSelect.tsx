import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

export interface SelectableOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableCreatableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectableOption[];
  placeholder?: string;
  emptyOptionLabel?: string;
  searchPlaceholder?: string;
  createLabel?: string;
  onCreateNew?: (query: string) => Promise<string | null>;
  disabled?: boolean;
  compact?: boolean;
  allowClear?: boolean;
}

export const SearchableCreatableSelect: React.FC<SearchableCreatableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder,
  emptyOptionLabel,
  searchPlaceholder,
  createLabel,
  onCreateNew,
  disabled = false,
  compact = false,
  allowClear = true,
}) => {
  const { tr } = useI18n();
  const resolvedPlaceholder = placeholder ?? tr('Seleccionar...', 'Select...');
  const resolvedSearchPlaceholder =
    searchPlaceholder ?? tr('Buscar o escribir para crear...', 'Search or type to create...');
  const resolvedCreateLabel = createLabel ?? tr('Crear', 'Create');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setCreateError('');
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel || '').toLowerCase().includes(q)
    );
  }, [options, query]);

  const trimmedQuery = query.trim();
  const exactExists = useMemo(
    () =>
      trimmedQuery.length > 0 &&
      options.some((opt) => opt.label.toLowerCase() === trimmedQuery.toLowerCase()),
    [options, trimmedQuery]
  );

  const handleCreate = async () => {
    if (!onCreateNew || !trimmedQuery || creating) return;
    setCreating(true);
    setCreateError('');
    try {
      const createdId = await onCreateNew(trimmedQuery);
      if (createdId) {
        onChange(createdId);
        setOpen(false);
        setQuery('');
      }
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : tr('No se pudo crear el registro.', 'Could not create record.')
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((prev) => !prev)}
          className={`w-full text-left flex items-center justify-between gap-2 border border-slate-300 rounded-lg bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-50 disabled:text-slate-500 ${
            compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
          }`}
        >
          <span className={`truncate ${selectedOption ? 'text-slate-900' : 'text-slate-400'}`}>
            {selectedOption ? selectedOption.label : emptyOptionLabel || resolvedPlaceholder}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            {allowClear && value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.stopPropagation();
                  onChange('');
                }}
                className="p-0.5 text-slate-400 hover:text-slate-700 rounded"
                title={tr('Quitar selección', 'Clear selection')}
              >
                <X className="w-3.5 h-3.5" />
              </span>
            )}
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </button>
      </div>

      {open && (
        <div className="absolute z-50 mt-1 w-full min-w-[240px] bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
          <div className="p-2 border-b border-slate-100 bg-slate-50/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && onCreateNew && trimmedQuery && !exactExists && filteredOptions.length === 0) {
                    e.preventDefault();
                    void handleCreate();
                  }
                }}
                placeholder={resolvedSearchPlaceholder}
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
            {emptyOptionLabel && !trimmedQuery && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
                className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 ${
                  !value ? 'bg-slate-50 font-medium text-slate-900' : 'text-slate-500'
                }`}
              >
                <span>{emptyOptionLabel}</span>
                {!value && <Check className="w-3.5 h-3.5 text-blue-600" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-400 text-center">
                {trimmedQuery
                  ? tr(`Sin coincidencias para "${trimmedQuery}".`, `No matches for "${trimmedQuery}".`)
                  : tr('No hay registros disponibles.', 'No records available.')}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-slate-50 ${
                      isSelected ? 'bg-blue-50/60 text-blue-900 font-medium' : 'text-slate-700'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate">{opt.label}</p>
                      {opt.sublabel && (
                        <p className="text-[11px] text-slate-400 truncate">{opt.sublabel}</p>
                      )}
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          {onCreateNew && trimmedQuery && !exactExists && (
            <div className="p-2 border-t border-slate-100 bg-blue-50/40">
              {createError && (
                <p className="text-[11px] text-rose-700 mb-1.5 px-1">{createError}</p>
              )}
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreate()}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {creating ? tr('Creando...', 'Creating...') : `${resolvedCreateLabel} "${trimmedQuery}"`}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
