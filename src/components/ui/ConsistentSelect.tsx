import React from 'react';
import type { SelectOptionItem } from '../../constants/catalogOptions';
import { useI18n } from '../../i18n/I18nContext';

interface ConsistentSelectProps {
  value: string;
  onChange: (nextValue: string) => void;
  options: (string | SelectOptionItem)[];
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
}

/**
 * Renders a consistent <select> control using a curated list of standard values.
 * If an existing record has a legacy/custom value not present in the standard list,
 * it is preserved cleanly as an available option so no saved data is lost.
 */
export const ConsistentSelect: React.FC<ConsistentSelectProps> = ({
  value,
  onChange,
  options,
  placeholder,
  className = 'w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white',
  required = false,
  disabled = false,
}) => {
  const { tr } = useI18n();
  const resolvedPlaceholder = placeholder ?? tr('Selecciona...', 'Select...');
  const normalized: SelectOptionItem[] = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const hasCurrent =
    !value || normalized.some((item) => item.value.toLowerCase() === value.toLowerCase());

  const matchedValue =
    normalized.find((item) => item.value.toLowerCase() === value.toLowerCase())?.value ?? value;

  return (
    <select
      value={matchedValue}
      onChange={(e) => onChange(e.target.value)}
      required={required}
      disabled={disabled}
      className={className}
    >
      <option value="">{resolvedPlaceholder}</option>
      {!hasCurrent && value && <option value={value}>{value}</option>}
      {normalized.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
};
