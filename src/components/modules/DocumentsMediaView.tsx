import React, { useMemo, useState } from 'react';
import { Download, FileText, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import { createRecord, deleteRecord } from '../../services/catalogService';
import type { CatalogDataset, CatalogDocument } from '../../types/catalog';
import { formatDate } from '../../utils/formatters';
import { compressImageFileToDataUrl } from '../../utils/imageUpload';
import { sanitizeDownloadHref, sanitizeMediaSrc } from '../../utils/urlSecurity';
import { ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface DocumentsMediaViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

const DOC_TYPE_LABELS: Record<CatalogDocument['docType'], string> = {
  photo: 'Fotografía',
  datasheet: 'Ficha técnica',
  catalog_pdf: 'Catálogo PDF',
  certificate: 'Certificado',
  manual: 'Manual',
  supplier_doc: 'Doc. proveedor',
};

export const DocumentsMediaView: React.FC<DocumentsMediaViewProps> = ({ dataset, onRefresh }) => {
  const [typeFilter, setTypeFilter] = useState<'all' | CatalogDocument['docType']>('all');
  const [entityFilter, setEntityFilter] = useState<'all' | CatalogDocument['entityType']>('all');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    docType: 'datasheet' as CatalogDocument['docType'],
    entityType: 'product' as CatalogDocument['entityType'],
    entityId: '',
    fileName: '',
    mimeType: 'application/pdf',
    sizeBytes: 0,
    dataUrl: '',
    notes: '',
  });
  const [uploadError, setUploadError] = useState('');

  const filteredDocs = useMemo(() => {
    return dataset.documents.filter((d) => {
      if (typeFilter !== 'all' && d.docType !== typeFilter) return false;
      if (entityFilter !== 'all' && d.entityType !== entityFilter) return false;
      return true;
    });
  }, [dataset.documents, typeFilter, entityFilter]);

  const resolveEntityName = (d: CatalogDocument): string => {
    if (!d.entityId) return 'General';
    if (d.entityType === 'product') return dataset.products.find((p) => p.id === d.entityId)?.name || d.entityId;
    if (d.entityType === 'supplier') return dataset.suppliers.find((s) => s.id === d.entityId)?.tradeName || d.entityId;
    if (d.entityType === 'brand') return dataset.brands.find((b) => b.id === d.entityId)?.name || d.entityId;
    return 'General';
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name)) {
      try {
        const compressed = await compressImageFileToDataUrl(file, {
          maxDimension: 1200,
          maxDataUrlLength: 420000,
          preserveTransparency: file.type === 'image/png' || file.type === 'image/webp',
        });
        setForm((prev) => ({
          ...prev,
          docType: 'photo',
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          sizeBytes: compressed.length,
          dataUrl: compressed,
        }));
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
      }
      return;
    }

    const allowedDocMimes = new Set([
      'application/pdf',
      'text/plain',
      'text/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ]);
    if (!allowedDocMimes.has(file.type) && !/\.(pdf|txt|csv|xlsx?|docx?)$/i.test(file.name)) {
      setUploadError('Formato no permitido por seguridad. Solo imágenes, PDF, CSV, TXT, Word o Excel.');
      return;
    }

    if (file.size > 480000) {
      setUploadError('El archivo supera 480 KB para almacenamiento directo. Usa un archivo más ligero o pega una URL.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        title: prev.title || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl: typeof reader.result === 'string' ? reader.result : '',
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.fileName.trim()) {
      setUploadError('Indica título y selecciona un archivo o nombre de documento.');
      return;
    }
    await createRecord('documents', 'doc', form, form.title, `Documento subido: ${form.title} (${DOC_TYPE_LABELS[form.docType]})`);
    setModalOpen(false);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Documentación y Multimedia</h1>
          <p className="text-sm text-slate-500 mt-1">
            Galería comercial, fichas técnicas, manuales, certificados y catálogos vinculados a productos, marcas y proveedores
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setUploadError('');
            setForm({
              title: '',
              docType: 'datasheet',
              entityType: 'product',
              entityId: dataset.products[0]?.id || '',
              fileName: '',
              mimeType: 'application/pdf',
              sizeBytes: 0,
              dataUrl: '',
              notes: '',
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Subir documento
        </button>
      </div>

      <ModuleGuideBanner
        title="Gestión documental centralizada (DAM)"
        summary="Reúne fichas técnicas, certificados CE/ISO, manuales y fotos en un único repositorio vinculado por entidad para que ventas y compras siempre descarguen la versión vigente."
        takeaways={[
          'Vinculación por entidad: asocia cada archivo a un producto, proveedor o marca concreta.',
          'Compresión automática: las fotografías subidas desde tu equipo se optimizan para la web.',
          'Filtro rápido: localiza certificados o catálogos PDF en segundos antes de enviar una oferta.',
        ]}
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">Todos los tipos</option>
          {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value as typeof entityFilter)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">Todas las entidades</option>
          <option value="product">Productos</option>
          <option value="supplier">Proveedores</option>
          <option value="brand">Marcas</option>
          <option value="general">General</option>
        </select>
        <span className="text-xs text-slate-500 ml-auto tabular-nums">{filteredDocs.length} archivos</span>
      </div>

      {/* Product Gallery Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Galería de fotografías activas de productos</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {dataset.products
            .filter((p) => sanitizeMediaSrc(p.mainImageUrl))
            .map((p) => (
              <div key={p.id} className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                <img
                  src={sanitizeMediaSrc(p.mainImageUrl)}
                  alt={p.name}
                  referrerPolicy="no-referrer"
                  className="w-full aspect-[4/3] object-cover"
                />
                <p className="p-2 text-[11px] font-medium text-slate-800 truncate">{p.name}</p>
              </div>
            ))}
        </div>
      </div>

      {/* Documents List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No hay documentos cargados en la biblioteca todavía. Sube fichas técnicas, manuales o certificados.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredDocs.map((d) => {
              const safeThumb = d.docType === 'photo' ? sanitizeMediaSrc(d.dataUrl) : undefined;
              const safeDownload = sanitizeDownloadHref(d.dataUrl);
              return (
              <div key={d.id} className="p-4 flex items-center justify-between gap-4 hover:bg-slate-50">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 overflow-hidden">
                    {safeThumb ? (
                      <img src={safeThumb} alt={d.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    ) : d.docType === 'photo' ? (
                      <ImageIcon className="w-5 h-5 text-slate-600" />
                    ) : (
                      <FileText className="w-5 h-5 text-slate-600" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{d.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {DOC_TYPE_LABELS[d.docType]} · {resolveEntityName(d)} · {d.fileName} · {formatDate(d.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {safeDownload && (
                    <a
                      href={safeDownload}
                      download={d.fileName}
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void deleteRecord('documents', d.id, d.title).then(onRefresh)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Subir documentación o multimedia" size="md">
        <form onSubmit={handleSave} className="space-y-4">
          {uploadError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
              {uploadError}
            </div>
          )}
          <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50">
            <Upload className="w-6 h-6 text-slate-400 mb-2" />
            <span className="text-xs font-medium text-slate-700">
              {form.fileName ? `Archivo: ${form.fileName}` : 'Seleccionar foto (auto-optimizada) o PDF/manual (máx. 480 KB)'}
            </span>
            <input type="file" onChange={(e) => void handleFileChange(e)} className="hidden" />
          </label>
          {form.docType === 'photo' && form.dataUrl && (
            <div className="flex items-center gap-3 p-2 bg-slate-50 border border-slate-200 rounded-lg">
              <img src={form.dataUrl} alt="Vista previa" className="w-14 h-14 object-cover rounded border border-slate-200" />
              <span className="text-xs text-slate-600">Vista previa lista para guardar</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Título *</label>
              <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de documento</label>
              <select value={form.docType} onChange={(e) => setForm({ ...form, docType: e.target.value as CatalogDocument['docType'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Asociar a</label>
              <select value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value as CatalogDocument['entityType'], entityId: '' })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                <option value="product">Producto</option>
                <option value="supplier">Proveedor</option>
                <option value="brand">Marca</option>
                <option value="general">General</option>
              </select>
            </div>
            {form.entityType !== 'general' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Registro vinculado</label>
                <SearchableCreatableSelect
                  value={form.entityId}
                  onChange={(val) => setForm({ ...form, entityId: val })}
                  placeholder="Buscar registro..."
                  searchPlaceholder="Buscar por nombre o código..."
                  options={
                    form.entityType === 'product'
                      ? dataset.products.map((p) => ({
                          value: p.id,
                          label: p.name,
                          sublabel: p.sku || p.internalRef || 'Producto',
                        }))
                      : form.entityType === 'supplier'
                        ? dataset.suppliers.map((s) => ({
                            value: s.id,
                            label: s.tradeName,
                            sublabel: s.taxId || s.supplierCode || 'Proveedor',
                          }))
                        : dataset.brands.map((b) => ({
                            value: b.id,
                            label: b.name,
                            sublabel: b.country || 'Marca',
                          }))
                  }
                />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">O URL externa / nombre de archivo</label>
              <input
                type="text"
                value={form.fileName}
                onChange={(e) => setForm({ ...form, fileName: e.target.value })}
                placeholder="ficha-tecnica.pdf"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">Guardar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
