import React, { useEffect, useState } from 'react';
import { Check, Database, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { hasDemoDatasetItems, saveWorkspaceConfig } from '../../services/catalogService';
import type { CatalogDataset } from '../../types/catalog';
import { Modal } from '../ui/Modal';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  dataset: CatalogDataset;
  storageMode: 'local' | 'cloud';
  onRefresh: () => Promise<void>;
  onSeedDemo: () => Promise<void>;
  onDeleteDemo: () => Promise<void>;
  onResetAllLocal: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  dataset,
  storageMode,
  onRefresh,
  onSeedDemo,
  onDeleteDemo,
  onResetAllLocal,
}) => {
  const { tr } = useI18n();
  const [companyName, setCompanyName] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('CLB');
  const [skuPattern, setSkuPattern] = useState('{PREFIX}-{CAT}-{SEQ}');
  const [defaultCurrency, setDefaultCurrency] = useState('EUR');
  const [defaultVat, setDefaultVat] = useState(21);

  const [savingWs, setSavingWs] = useState(false);
  const [wsSavedMsg, setWsSavedMsg] = useState('');
  const [busyDemo, setBusyDemo] = useState<'seed' | 'delete' | 'wipe' | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setCompanyName(
      dataset.workspace?.companyName ||
        (storageMode === 'local'
          ? tr('Mi Catálogo Local', 'My Local Catalog')
          : 'CatalogLab')
    );
    setSkuPrefix(dataset.workspace?.skuPrefix || 'CLB');
    setSkuPattern(dataset.workspace?.skuPattern || '{PREFIX}-{CAT}-{SEQ}');
    setDefaultCurrency(dataset.workspace?.defaultCurrency || 'EUR');
    setDefaultVat(dataset.workspace?.defaultVat ?? 21);
    setWsSavedMsg('');
    setFeedback('');
    setErrorMsg('');
    setConfirmWipe(false);
  }, [open, dataset.workspace, storageMode, tr]);

  const hasDemo = hasDemoDatasetItems(dataset);
  const hasAnyData =
    dataset.products.length > 0 ||
    dataset.categories.length > 0 ||
    dataset.brands.length > 0 ||
    dataset.suppliers.length > 0 ||
    dataset.clients.length > 0 ||
    dataset.tariffs.length > 0;

  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setSavingWs(true);
    setErrorMsg('');
    setWsSavedMsg('');
    try {
      const parsedVat = Number(defaultVat);
      await saveWorkspaceConfig(
        {
          companyName: companyName.trim().slice(0, 160),
          skuPrefix: (skuPrefix.trim().toUpperCase() || 'CLB').slice(0, 32),
          skuPattern: (skuPattern.trim() || '{PREFIX}-{CAT}-{SEQ}').slice(0, 64),
          defaultCurrency: (defaultCurrency.trim().toUpperCase() || 'EUR').slice(0, 8),
          defaultVat: Number.isFinite(parsedVat) ? Math.max(0, Math.min(100, parsedVat)) : 21,
          contactEmail: dataset.workspace?.contactEmail,
          contactPhone: dataset.workspace?.contactPhone,
          address: dataset.workspace?.address,
        },
        Boolean(dataset.workspace)
      );
      await onRefresh();
      setWsSavedMsg(tr('Configuración guardada.', 'Settings saved.'));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('No se pudo guardar la configuración.', 'Could not save settings.')
      );
    } finally {
      setSavingWs(false);
    }
  };

  const handleSeed = async () => {
    setBusyDemo('seed');
    setErrorMsg('');
    setFeedback('');
    setConfirmWipe(false);
    try {
      await onSeedDemo();
      setFeedback(tr('Datos de prueba cargados correctamente.', 'Sample data loaded successfully.'));
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Error al cargar datos de prueba.', 'Error loading sample data.')
      );
    } finally {
      setBusyDemo(null);
    }
  };

  const handleDeleteDemo = async () => {
    setBusyDemo('delete');
    setErrorMsg('');
    setFeedback('');
    setConfirmWipe(false);
    try {
      await onDeleteDemo();
      setFeedback(
        tr(
          'Datos de prueba eliminados. Los registros propios se mantienen.',
          'Sample data deleted. Your own records have been kept.'
        )
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Error al eliminar los datos de prueba.', 'Error deleting sample data.')
      );
    } finally {
      setBusyDemo(null);
    }
  };

  const handleWipeAllLocal = async () => {
    if (!confirmWipe) {
      setConfirmWipe(true);
      return;
    }
    setBusyDemo('wipe');
    setErrorMsg('');
    setFeedback('');
    try {
      await onResetAllLocal();
      setConfirmWipe(false);
      setFeedback(
        tr(
          'Entorno local vaciado por completo (0 registros).',
          'Local workspace completely cleared (0 records).'
        )
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('Error al vaciar el entorno local.', 'Error clearing local workspace.')
      );
    } finally {
      setBusyDemo(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr('Configuración del entorno', 'Workspace settings')}
      subtitle={
        storageMode === 'local'
          ? tr(
              'Ajustes generales y datos de prueba en modo local',
              'General settings and sample data in local mode'
            )
          : tr(
              'Ajustes generales y datos de prueba en la nube',
              'General settings and sample data in cloud mode'
            )
      }
      size="lg"
    >
      <div className="space-y-6">
        {errorMsg && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
            {errorMsg}
          </div>
        )}
        {feedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Section 1: Demo / Classroom Test Data */}
        <section className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-semibold text-slate-900">
                {tr('Datos de prueba (Demostración y aula)', 'Sample data (Demo & classroom)')}
              </h4>
              <span className="text-xs font-medium text-slate-600 tabular-nums">
                {dataset.products.length} {tr('productos', 'products')} · {dataset.categories.length}{' '}
                {tr('categorías', 'categories')}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {tr(
                'El modo local arranca vacío para que el alumnado construya el catálogo desde cero. Puedes cargar productos, marcas, proveedores y tarifas de prueba y eliminarlos después sin borrar lo que hayan creado.',
                'Local mode starts empty so students can build the catalog from scratch. You can load sample products, brands, suppliers, and price lists and delete them later without removing what students created.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busyDemo !== null}
              onClick={() => void handleSeed()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" />
              {busyDemo === 'seed'
                ? tr('Cargando datos...', 'Loading data...')
                : tr('Cargar datos de prueba', 'Load sample data')}
            </button>

            {hasDemo && (
              <button
                type="button"
                disabled={busyDemo !== null}
                onClick={() => void handleDeleteDemo()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {busyDemo === 'delete'
                  ? tr('Eliminando...', 'Deleting...')
                  : tr('Eliminar datos de prueba', 'Delete sample data')}
              </button>
            )}

            {storageMode === 'local' && hasAnyData && (
              <button
                type="button"
                disabled={busyDemo !== null}
                onClick={() => void handleWipeAllLocal()}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border transition-colors disabled:opacity-60 ${
                  confirmWipe
                    ? 'bg-rose-700 text-white border-rose-700 hover:bg-rose-800'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {busyDemo === 'wipe'
                  ? tr('Vaciando...', 'Clearing...')
                  : confirmWipe
                    ? tr('Confirmar vaciado total (0 datos)', 'Confirm full wipe (0 records)')
                    : tr('Vaciar todo el entorno local', 'Clear all local data')}
              </button>
            )}
          </div>
        </section>

        {/* Section 2: Workspace & SKU Parameters */}
        <form
          onSubmit={(e) => void handleSaveWorkspace(e)}
          className="p-4 sm:p-5 bg-white border border-slate-200 rounded-xl space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-semibold text-slate-900">
              {tr('Empresa y patrón de SKU', 'Company & SKU pattern')}
            </h4>
            {wsSavedMsg && (
              <span className="text-xs font-medium text-emerald-700">{wsSavedMsg}</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Nombre de la empresa o tienda', 'Company or store name')}
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Prefijo SKU', 'SKU prefix')}
              </label>
              <input
                type="text"
                value={skuPrefix}
                onChange={(e) => setSkuPrefix(e.target.value.toUpperCase())}
                maxLength={12}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Patrón SKU automático', 'Automatic SKU pattern')}
              </label>
              <input
                type="text"
                value={skuPattern}
                onChange={(e) => setSkuPattern(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Moneda por defecto', 'Default currency')}
              </label>
              <select
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('IVA por defecto (%)', 'Default VAT (%)')}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={defaultVat}
                onChange={(e) => setDefaultVat(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingWs}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingWs
                ? tr('Guardando...', 'Saving...')
                : tr('Guardar configuración', 'Save settings')}
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};
