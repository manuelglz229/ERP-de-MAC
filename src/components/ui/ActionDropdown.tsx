import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface ActionDropdownItem {
  id: string;
  label: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface ActionDropdownGroup {
  groupLabel?: string;
  items: ActionDropdownItem[];
}

interface ActionDropdownProps {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  groups: ActionDropdownGroup[];
  variant?: 'secondary' | 'primary';
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
  disabled?: boolean;
}

export const ActionDropdown: React.FC<ActionDropdownProps> = ({
  label,
  icon: TriggerIcon,
  groups,
  variant = 'secondary',
  align = 'right',
  size = 'md',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const btnSizeClass = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-sm';
  const btnVariantClass =
    variant === 'primary'
      ? 'text-white bg-slate-900 hover:bg-slate-800 border border-slate-900'
      : 'text-slate-700 bg-white hover:bg-slate-50 border border-slate-200';

  const nonEmptyGroups = groups.filter((g) => g.items.length > 0);

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-2 font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${btnSizeClass} ${btnVariantClass}`}
      >
        {TriggerIcon && <TriggerIcon className="w-4 h-4 shrink-0" />}
        <span>{label}</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-40 mt-1.5 w-64 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {nonEmptyGroups.map((group, gIdx) => (
            <div
              key={group.groupLabel || gIdx}
              className={gIdx > 0 ? 'mt-1 pt-1 border-t border-slate-100' : ''}
            >
              {group.groupLabel && (
                <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  {group.groupLabel}
                </div>
              )}
              {group.items.map((item) => {
                const ItemIcon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(false);
                      item.onClick();
                    }}
                    className={`w-full text-left px-3 py-2 flex items-start gap-2.5 text-sm transition-colors disabled:opacity-45 ${
                      item.danger
                        ? 'text-rose-700 hover:bg-rose-50'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {ItemIcon && (
                      <ItemIcon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          item.danger ? 'text-rose-600' : 'text-slate-400'
                        }`}
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-medium leading-tight">{item.label}</p>
                      {item.description && (
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
