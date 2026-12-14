import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl' | 'full';
  compactHeader?: boolean;
  bodyClassName?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'lg',
  compactHeader = false,
  bodyClassName,
  children,
}) => {
  const { tr } = useI18n();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const widthClass =
    size === 'md'
      ? 'max-w-xl'
      : size === 'lg'
        ? 'max-w-3xl'
        : size === 'xl'
          ? 'max-w-5xl'
          : 'max-w-7xl';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div
        className={`bg-white border border-slate-200 rounded-xl w-full ${widthClass} max-h-[94vh] flex flex-col overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div
          className={`flex items-center justify-between gap-4 border-b border-slate-200 shrink-0 ${
            compactHeader ? 'px-5 py-3' : 'px-6 py-4'
          }`}
        >
          <div className="min-w-0">
            <h3 className={`${compactHeader ? 'text-base' : 'text-lg'} font-semibold text-slate-900 truncate`}>
              {title}
            </h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Cerrar', 'Close')}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={bodyClassName || 'p-6 overflow-y-auto flex-1'}>{children}</div>
      </div>
    </div>
  );
};
