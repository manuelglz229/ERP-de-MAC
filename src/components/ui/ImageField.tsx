import React, { useId, useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Trash2, Upload } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { compressImageFileToDataUrl, type ImageUploadOptions } from '../../utils/imageUpload';
import { sanitizeMediaSrc } from '../../utils/urlSecurity';

export interface ImagePresetOption {
  label: string;
  url: string;
}

interface ImageFieldProps {
  label?: string;
  value: string;
  onChange: (nextUrl: string) => void;
  presets?: ImagePresetOption[];
  uploadOptions?: ImageUploadOptions;
  compact?: boolean;
  aspectClass?: string;
  placeholder?: string;
  helperText?: string;
}

export const ImageField: React.FC<ImageFieldProps> = ({
  label,
  value,
  onChange,
  presets,
  uploadOptions,
  compact = false,
  aspectClass = 'w-20 h-20',
  placeholder,
  helperText,
}) => {
  const { tr } = useI18n();
  const resolvedPlaceholder = placeholder ?? tr('https://... o /src/assets/images/...', 'https://... or /src/assets/images/...');
  const resolvedHelperText =
    helperText ??
    tr(
      'Sube una fotografía desde tu equipo (JPG, PNG, WebP) o pega una URL.',
      'Upload a photo from your device (JPG, PNG, WebP) or paste a URL.'
    );
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFiles = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, uploadOptions);
      onChange(dataUrl);
      setShowUrlInput(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('No se pudo cargar la fotografía.', 'Could not load the image.')
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (compact) {
    return (
      <div className="space-y-1.5">
        {label && <label className="block text-xs font-medium text-slate-700">{label}</label>}
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-md border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
            {sanitizeMediaSrc(value) ? (
              <img
                src={sanitizeMediaSrc(value)}
                alt={tr('Vista previa', 'Preview')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-4 h-4 text-slate-400" />
            )}
          </div>
          <label
            htmlFor={inputId}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading
              ? tr('Procesando...', 'Processing...')
              : value
                ? tr('Cambiar foto', 'Change photo')
                : tr('Subir foto', 'Upload photo')}
          </label>
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFiles(e.target.files?.[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => setShowUrlInput((s) => !s)}
            title={tr('Usar enlace URL', 'Use URL link')}
            className={`p-1.5 rounded-md border text-xs ${
              showUrlInput
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              title={tr('Quitar imagen', 'Remove image')}
              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-rose-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {showUrlInput && (
          <input
            type="text"
            value={value.startsWith('data:') ? '' : value}
            onChange={(e) => {
              const raw = e.target.value;
              if (!raw.trim()) {
                setError('');
                onChange('');
                return;
              }
              const safe = sanitizeMediaSrc(raw);
              if (safe || raw.startsWith('http') || raw.startsWith('/')) {
                setError('');
                onChange(raw);
              } else {
                setError(tr('Solo se permiten enlaces http(s):// válidos.', 'Only valid http(s):// links are allowed.'));
              }
            }}
            placeholder={resolvedPlaceholder}
            className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-white"
          />
        )}
        {error && <p className="text-[11px] text-rose-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {label && <label className="block text-xs font-medium text-slate-700">{label}</label>}

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFiles(f);
        }}
        className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 border border-slate-200 rounded-xl bg-slate-50/70"
      >
        <div
          className={`${aspectClass} rounded-lg border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0`}
        >
          {sanitizeMediaSrc(value) ? (
            <img
              src={sanitizeMediaSrc(value)}
              alt={label || tr('Imagen seleccionada', 'Selected image')}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ImageIcon className="w-6 h-6 text-slate-300" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor={inputId}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {uploading
                ? tr('Optimizando imagen...', 'Optimizing image...')
                : value
                  ? tr('Subir otra foto', 'Upload another photo')
                  : tr('Subir archivo de foto', 'Upload photo file')}
            </label>
            <input
              ref={fileRef}
              id={inputId}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFiles(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setShowUrlInput((s) => !s)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              {showUrlInput ? tr('Ocultar URL', 'Hide URL') : tr('Usar enlace URL', 'Use URL link')}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {tr('Quitar', 'Remove')}
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-500">{resolvedHelperText}</p>
        </div>
      </div>

      {showUrlInput && (
        <input
          type="text"
          value={value}
          onChange={(e) => {
            const raw = e.target.value;
            if (!raw.trim()) {
              setError('');
              onChange('');
              return;
            }
            const safe = sanitizeMediaSrc(raw);
            if (safe || raw.startsWith('http') || raw.startsWith('/')) {
              setError('');
              onChange(raw);
            } else {
              setError(tr('Solo se permiten enlaces http(s):// válidos.', 'Only valid http(s):// links are allowed.'));
            }
          }}
          placeholder={resolvedPlaceholder}
          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        />
      )}

      {presets && presets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-500 mr-1">
            {tr('Galería sugerida:', 'Suggested gallery:')}
          </span>
          {presets.map((img) => (
            <button
              key={img.url}
              type="button"
              onClick={() => onChange(img.url)}
              className={`px-2 py-1 text-[11px] border rounded-md transition-colors ${
                value === img.url
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 hover:bg-slate-100 text-slate-700 bg-white'
              }`}
            >
              {img.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
          {error}
        </p>
      )}
    </div>
  );
};
