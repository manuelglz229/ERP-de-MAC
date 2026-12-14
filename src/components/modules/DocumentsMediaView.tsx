import React, { useMemo, useState } from 'react';
import { AlertCircle, Download, FileText, Image as ImageIcon, Plus, Trash2, Upload, X } from 'lucide-react';
import { createRecord, deleteRecord } from '../../services/catalogService';
import type { CatalogDataset, CatalogDocument } from '../../types/catalog';
import { useI18n } from '../../i18n/I18nContext';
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

export const DocumentsMediaView: React.FC<DocumentsMediaViewProps> = ({ dataset, onRefresh }) => {
  const { tr } = useI18n();
  const [typeFilter, setTypeFilter] = useState<'all' | CatalogDocument['docType']>('all');
  const [entityFilter, setEntityFilter] = useState<'all' | CatalogDocument['entityType']>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [actionError, setActionError] = useState('');

  const DOC_TYPE_LABELS: Record<CatalogDocument['docType'], string> = {
    photo: tr('Fotografía', 'Photo'),
    datasheet: tr('Ficha técnica', 'Datasheet'),
    catalog_pdf: tr('Catálogo PDF', 'PDF Catalog'),
    certificate: tr('Certificado', 'Certificate'),
    manual: tr('Manual', 'Manual'),
    supplier_doc: tr('Doc. proveedor', 'Supplier doc'),
  };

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
    if (!d.entityId) return tr('General', 'General');
    if (d.entityType === 'product') return dataset.products.find((p) => p.id === d.entityId)?.name || d.entityId;
    if (d.entityType === 'supplier') return dataset.suppliers.find((s) => s.id === d.entityId)?.tradeName || d.entityId;
    if (d.entityType === 'brand') return dataset.brands.find((b) => b.id === d.entityId)?.name || d.entityId;
    return tr('General', 'General');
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
        setUploadError(err instanceof Error ? err.message : tr('No se pudo procesar la imagen.', 'Could not process image.'));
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
      setUploadError(
        tr(
          'Formato no permitido por seguridad. Solo imágenes, PDF, CSV, TXT, Word o Excel.',
          'Unsupported file format for security. Only images, PDF, CSV, TXT, Word, or Excel allowed.'
        )
      );
      return;
    }

    if (file.size > 480000) {
      setUploadError(
        tr(
          'El archivo supera 480 KB para almacenamiento directo. Usa un archivo más ligero o pega una URL.',
          'File exceeds 480 KB limit for direct storage. Use a smaller file or paste an external URL.'
        )
      );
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
    setUploadError('');
    const title = form.title.trim().slice(0, 180);
    const fileName = form.fileName.trim().slice(0, 200);
    if (!title || !fileName) {
      setUploadError(tr('Indica título y selecciona un archivo o nombre de documento.', 'Enter a title and select a file or document name.'));
      return;
    }
    if (form.dataUrl && form.dataUrl.length > 750000) {
      setUploadError(tr('El archivo codificado supera el límite seguro (750 KB). Reduce el tamaño o usa una URL externa.', 'Encoded file exceeds the 750 KB safe limit. Reduce file size or use an external URL.'));
      return;
    }
    const payload = {
      title,
      docType: form.docType,
      entityType: form.entityType,
      entityId: form.entityType === 'general' ? '' : form.entityId.trim().slice(0, 128),
      fileName,
      mimeType: (form.mimeType || 'application/pdf').trim().slice(0, 120),
      sizeBytes: Number.isFinite(Number(form.sizeBytes)) ? Math.max(0, Number(form.sizeBytes)) : 0,
      dataUrl: form.dataUrl,
      notes: form.notes.trim().slice(0, 1000),
    };
    try {
      await createRecord('documents', 'doc', payload, title, `${tr('Documento subido', 'Uploaded document')}: ${title} (${DOC_TYPE_LABELS[form.docType]})`);
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : tr('No se pudo guardar el documento.', 'Could not save document.'));
    }
  };

  const handleDeleteDoc = async (docItem: CatalogDocument) => {
    setActionError('');
    try {
      await deleteRecord('documents', docItem.id, docItem.title);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo eliminar el documento.', 'Could not delete document.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Documentación y Multimedia', 'Documents & Media')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Galería comercial, fichas técnicas, manuales, certificados y catálogos vinculados a productos, marcas y proveedores',
              'Commercial gallery, technical datasheets, manuals, certificates, and catalogs linked to products, brands, and suppliers'
            )}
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
          {tr('Subir documento', 'Upload document')}
        </button>
      </div>

      <ModuleGuideBanner
        title={tr('Gestión documental centralizada (DAM)', 'Centralized Digital Asset Management (DAM)')}
        summary={tr(
          'Reúne fichas técnicas, certificados CE/ISO, manuales y fotos en un único repositorio vinculado por entidad para que ventas y compras siempre descarguen la versión vigente.',
          'Centralize datasheets, CE/ISO certificates, manuals, and photos linked per entity so sales and purchasing always use the latest version.'
        )}
        takeaways={[
          tr('Vinculación por entidad: asocia cada archivo a un producto, proveedor o marca concreta.', 'Entity linking: attach each file to a specific product, supplier, or brand.'),
          tr('Compresión automática: las fotografías subidas desde tu equipo se optimizan para la web.', 'Auto-compression: uploaded photos are optimized automatically for the web.'),
          tr('Filtro rápido: localiza certificados o catálogos PDF en segundos antes de enviar una oferta.', 'Quick filter: locate certificates or PDF catalogs in seconds before sending a quote.'),
        ]}
      />

      <div className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">{tr('Todos los tipos', 'All types')}</option>
          {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value as typeof entityFilter)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        >
          <option value="all">{tr('Todas las entidades', 'All entities')}</option>
          <option value="product">{tr('Productos', 'Products')}</option>
          <option value="supplier">{tr('Proveedores', 'Suppliers')}</option>
          <option value="brand">{tr('Marcas', 'Brands')}</option>
          <option value="general">{tr('General', 'General')}</option>
        </select>
        <span className="text-xs text-slate-500 ml-auto tabular-nums">
          {filteredDocs.length} {tr('archivos', 'files')}
        </span>
      </div>

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {actionError}
          </span>
          <button type="button" onClick={() => setActionError('')} className="p-0.5 text-rose-600 hover:text-rose-900">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">
          {tr('Galería de fotografías activas de productos', 'Active product photo gallery')}
        </h2>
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

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {tr(
              'No hay documentos cargados en la biblioteca todavía. Sube fichas técnicas, manuales o certificados.',
              'No documents uploaded yet. Upload technical datasheets, manuals, or certificates.'
            )}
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
                      {tr('Descargar', 'Download')}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteDoc(d)}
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={tr('Subir documentación o multimedia', 'Upload document or media')} size="md">
        <form onSubmit={handleSave} className="space-y-4">
          {uploadError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700">
              {uploadError}
            </div>
          )}
          <label className="flex flex-col items-center justify-center p-5 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:bg-slate-50">
            <Upload className="w-6 h-6 text-slate-400 mb-2" />
            <span className="text-xs font-medium text-slate-700">
              {form.fileName
                ? `${tr('Archivo', 'File')}: ${form.fileName}`
                : tr('Seleccionar foto (auto-optimizada) o PDF/manual (máx. 480 KB)', 'Select photo (auto-optimized) or PDF/manual (max 480 KB)')}
            </span>
            <input type="file" onChange={(e) => void handleFileChange(e)} className="hidden" />
          </label>
          {form.docType === 'photo' && form.dataUrl && (
            <div className="flex items-center gap-3 p-2 bg-slate-50 border border-slate-200 rounded-lg">
              <img src={form.dataUrl} alt={tr('Vista previa', 'Preview')} className="w-14 h-14 object-cover rounded border border-slate-200" />
              <span className="text-xs text-slate-600">{tr('Vista previa lista para guardar', 'Preview ready to save')}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Título *', 'Title *')}</label>
              <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Tipo de documento', 'Document type')}</label>
              <select value={form.docType} onChange={(e) => setForm({ ...form, docType: e.target.value as CatalogDocument['docType'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Asociar a', 'Link to')}</label>
              <select value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value as CatalogDocument['entityType'], entityId: '' })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg">
                <option value="product">{tr('Producto', 'Product')}</option>
                <option value="supplier">{tr('Proveedor', 'Supplier')}</option>
                <option value="brand">{tr('Marca', 'Brand')}</option>
                <option value="general">{tr('General', 'General')}</option>
              </select>
            </div>
            {form.entityType !== 'general' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Registro vinculado', 'Linked record')}</label>
                <SearchableCreatableSelect
                  value={form.entityId}
                  onChange={(val) => setForm({ ...form, entityId: val })}
                  placeholder={tr('Buscar registro...', 'Search record...')}
                  searchPlaceholder={tr('Buscar por nombre o código...', 'Search by name or code...')}
                  options={
                    form.entityType === 'product'
                      ? dataset.products.map((p) => ({
                          value: p.id,
                          label: p.name,
                          sublabel: p.sku || p.internalRef || tr('Producto', 'Product'),
                        }))
                      : form.entityType === 'supplier'
                        ? dataset.suppliers.map((s) => ({
                            value: s.id,
                            label: s.tradeName,
                            sublabel: s.taxId || s.supplierCode || tr('Proveedor', 'Supplier'),
                          }))
                        : dataset.brands.map((b) => ({
                            value: b.id,
                            label: b.name,
                            sublabel: b.country || tr('Marca', 'Brand'),
                          }))
                  }
                />
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('O URL externa / nombre de archivo', 'Or external URL / file name')}</label>
              <input
                type="text"
                value={form.fileName}
                onChange={(e) => setForm({ ...form, fileName: e.target.value })}
                placeholder={tr('ficha-tecnica.pdf', 'technical-datasheet.pdf')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">{tr('Cancelar', 'Cancel')}</button>
            <button type="submit" className="px-4 py-2 text-sm text-white bg-slate-900 rounded-lg">{tr('Guardar', 'Save')}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
