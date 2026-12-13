import React from 'react';
import { X } from 'lucide-react';

interface MultiSelectChipsProps {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  options: string[];
  placeholder?: string;
}

export const MultiSelectChips: React.FC<MultiSelectChipsProps> = ({
  label,
  values,
  onChange,
  options,
  placeholder = '+ Añadir desde lista...',
}) => {
  const available = options.filter(
    (opt) => !values.some((v) => v.toLowerCase() === opt.toLowerCase())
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
        <option value="">{placeholder}</option>
        {available.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {values.map((val) => (
            <span
              key={val}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-slate-100 text-slate-800 border border-slate-200 rounded-md"
            >
              {val}
              <button
                type="button"
                onClick={() => onChange(values.filter((v) => v !== val))}
                className="text-slate-400 hover:text-rose-600"
                title={`Quitar ${val}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
