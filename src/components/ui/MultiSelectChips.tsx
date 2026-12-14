import React from 'react';
import { X } from 'lucide-react';
import type { SelectOptionItem } from '../../constants/catalogOptions';
import { useI18n } from '../../i18n/I18nContext';

interface MultiSelectChipsProps {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  options: (string | SelectOptionItem)[];
  placeholder?: string;
}

export const MultiSelectChips: React.FC<MultiSelectChipsProps> = ({
  label,
  values,
  onChange,
  options,
  placeholder,
}) => {
  const { tr } = useI18n();
  const resolvedPlaceholder = placeholder ?? tr('+ Añadir desde lista...', '+ Add from list...');
  const normalized: SelectOptionItem[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );
  const labelMap = new Map(normalized.map((opt) => [opt.value.toLowerCase(), opt.label]));
  const available = normalized.filter(
    (opt) => !values.some((v) => v.toLowerCase() === opt.value.toLowerCase())
  );

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-medium text-slate-700">{label}</label>
      <select
        value=""
        onChange={(e) => {
          const picked = e.target.value;
          if (!picked) return;
          if (!values.some((v) => v.toLowerCase() === picked.toLowerCase())) {
            onChange([...values, picked]);
          }
        }}
        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
      >
        <option value="">{resolvedPlaceholder}</option>
        {available.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((val) => {
            const displayLabel = labelMap.get(val.toLowerCase()) || val;
            return (
              <span
                key={val}
                className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-slate-100 text-slate-800 border border-slate-200 rounded-md"
              >
                {displayLabel}
                <button
                  type="button"
                  onClick={() => onChange(values.filter((v) => v !== val))}
                  className="text-slate-400 hover:text-rose-600"
                  title={tr(`Quitar ${displayLabel}`, `Remove ${displayLabel}`)}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
};
