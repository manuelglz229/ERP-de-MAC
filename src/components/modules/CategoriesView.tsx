import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderTree,
  Plus,
  Trash2,
} from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { CatalogDataset, CategoryNode, CategoryNodeType, Product } from '../../types/catalog';
import { ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface CategoriesViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

const NODE_LABELS: Record<CategoryNodeType, string> = {
  category: 'Categoría principal',
  subcategory: 'Subcategoría',
  family: 'Familia',
  subfamily: 'Subfamilia',
  line: 'Línea de producto',
};

export const CategoriesView: React.FC<CategoriesViewProps> = ({ dataset, onRefresh }) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(dataset.categories.map((c) => c.id)));
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryNode | null>(null);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [targetMoveCategoryId, setTargetMoveCategoryId] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());

  const [form, setForm] = useState<{
    name: string;
    nodeType: CategoryNodeType;
    parentId: string;
    code: string;
    description: string;
  }>({
    name: '',
    nodeType: 'category',
    parentId: '',
    code: '',
    description: '',
  });

  const childrenMap = useMemo(() => {
    const map = new Map<string, CategoryNode[]>();
    dataset.categories.forEach((c) => {
      const key = c.parentId || 'ROOT';
      const arr = map.get(key) || [];
      arr.push(c);
      map.set(key, arr);
    });
    return map;
  }, [dataset.categories]);

  const countProductsForNode = (nodeId: string): number => {
    return dataset.products.filter(
      (p) =>
        p.categoryId === nodeId ||
        p.subcategoryId === nodeId ||
        p.familyId === nodeId ||
        p.subfamilyId === nodeId ||
        p.lineId === nodeId
    ).length;
  };

  const emptyCategories = useMemo(
    () =>
      dataset.categories.filter((c) => {
        const direct = countProductsForNode(c.id);
        const hasChildren = (childrenMap.get(c.id) || []).length > 0;
        return direct === 0 && !hasChildren;
      }),
    [dataset.categories, dataset.products, childrenMap]
  );

  const uncategorizedProducts = useMemo(
    () => dataset.products.filter((p) => !p.categoryId),
    [dataset.products]
  );

  const displayedProducts = useMemo(() => {
    if (selectedId === 'UNCATEGORIZED') return uncategorizedProducts;
    if (!selectedId) return dataset.products;
    return dataset.products.filter(
      (p) =>
        p.categoryId === selectedId ||
        p.subcategoryId === selectedId ||
        p.familyId === selectedId ||
        p.subfamilyId === selectedId ||
        p.lineId === selectedId
    );
  }, [selectedId, dataset.products, uncategorizedProducts]);

  const openCreate = (parentId = '', defaultType: CategoryNodeType = 'category') => {
    setEditing(null);
    setForm({ name: '', nodeType: defaultType, parentId, code: '', description: '' });
    setModalOpen(true);
  };

  const openEdit = (node: CategoryNode) => {
    setEditing(node);
    setForm({
      name: node.name,
      nodeType: node.nodeType,
      parentId: node.parentId || '',
      code: node.code || '',
      description: node.description || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const payload = {
      name: form.name.trim(),
      nodeType: form.nodeType,
      ...(form.parentId ? { parentId: form.parentId } : {}),
      ...(form.code.trim() ? { code: form.code.trim().toUpperCase() } : {}),
      ...(form.description.trim() ? { description: form.description.trim() } : {}),
      sortOrder: editing?.sortOrder ?? dataset.categories.length + 1,
    };
    if (editing) {
      await updateRecord('categories', editing.id, payload, form.name, `Nodo de clasificación actualizado (${NODE_LABELS[form.nodeType]})`);
    } else {
      await createRecord('categories', 'cat', payload, form.name, `Creado nodo ${NODE_LABELS[form.nodeType]}: ${form.name}`);
    }
    setModalOpen(false);
    await onRefresh();
  };

  const handleDelete = async (node: CategoryNode) => {
    await deleteRecord('categories', node.id, node.name, `Eliminado nodo ${node.name}`);
    if (selectedId === node.id) setSelectedId(null);
    await onRefresh();
  };

  const handleMoveProducts = async () => {
    if (!targetMoveCategoryId || selectedProductIds.size === 0) return;
    const node = dataset.categories.find((c) => c.id === targetMoveCategoryId);
    if (!node) return;

    const patch: Partial<Product> = {};
    if (node.nodeType === 'category') patch.categoryId = node.id;
    else if (node.nodeType === 'subcategory') patch.subcategoryId = node.id;
    else if (node.nodeType === 'family') patch.familyId = node.id;
    else if (node.nodeType === 'subfamily') patch.subfamilyId = node.id;
    else if (node.nodeType === 'line') patch.lineId = node.id;

    // Ensure root categoryId is also set if moving to a child node
    if (node.nodeType !== 'category') {
      let cur: CategoryNode | undefined = node;
      while (cur?.parentId) {
        const parent = dataset.categories.find((c) => c.id === cur?.parentId);
        if (!parent) break;
        if (parent.nodeType === 'category') patch.categoryId = parent.id;
        if (parent.nodeType === 'subcategory') patch.subcategoryId = parent.id;
        if (parent.nodeType === 'family') patch.familyId = parent.id;
        if (parent.nodeType === 'subfamily') patch.subfamilyId = parent.id;
        cur = parent;
      }
    }

    await Promise.all(
      Array.from(selectedProductIds).map((pid) => {
        const prod = dataset.products.find((p) => p.id === pid);
        return updateRecord(
          'products',
          pid,
          patch,
          prod?.name || pid,
          `Producto movido a ${node.name}`
        );
      })
    );
    setSelectedProductIds(new Set());
    setMoveModalOpen(false);
    await onRefresh();
  };

  const renderTreeNodes = (parentId: string, depth = 0): React.ReactNode => {
    const nodes = childrenMap.get(parentId) || [];
    return nodes.map((node) => {
      const children = childrenMap.get(node.id) || [];
      const isExpanded = expanded.has(node.id);
      const count = countProductsForNode(node.id);
      const isSelected = selectedId === node.id;

      return (
        <div key={node.id}>
          <div
            className={`group flex items-center justify-between gap-2 py-2 px-3 rounded-lg text-sm cursor-pointer transition-colors ${
              isSelected ? 'bg-slate-900 text-white' : 'hover:bg-slate-100 text-slate-700'
            }`}
            style={{ paddingLeft: `${12 + depth * 18}px` }}
            onClick={() => setSelectedId(node.id)}
          >
            <div className="flex items-center gap-2 min-w-0">
              {children.length > 0 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = new Set(expanded);
                    if (next.has(node.id)) next.delete(node.id);
                    else next.add(node.id);
                    setExpanded(next);
                  }}
                  className="p-0.5 rounded hover:bg-black/10"
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              <span className="font-medium truncate">{node.name}</span>
              <span className={`text-[11px] truncate ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                · {NODE_LABELS[node.nodeType]}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className={`text-xs font-mono tabular-nums ${isSelected ? 'text-slate-200' : 'text-slate-500'}`}>
                {count}
              </span>
              <button
                type="button"
                title="Añadir subnivel"
                onClick={(e) => {
                  e.stopPropagation();
                  const nextType: CategoryNodeType =
                    node.nodeType === 'category'
                      ? 'subcategory'
                      : node.nodeType === 'subcategory'
                        ? 'family'
                        : node.nodeType === 'family'
                          ? 'subfamily'
                          : 'line';
                  openCreate(node.id, nextType);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/10"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Editar"
                onClick={(e) => {
                  e.stopPropagation();
                  openEdit(node);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-black/10"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Eliminar"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDelete(node);
                }}
                className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-rose-500"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          {isExpanded && children.length > 0 && renderTreeNodes(node.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Categorías, Familias y Líneas</h1>
          <p className="text-sm text-slate-500 mt-1">
            Taxonomía comercial multinivel (Categoría, Subcategoría, Familia, Subfamilia y Línea)
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate('', 'category')}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nueva categoría
        </button>
      </div>

      <ModuleGuideBanner
        title="¿Para qué sirve la taxonomía comercial multinivel?"
        summary="En un PIM profesional, las categorías organizan tanto el almacén interno como los menús de tu web y catálogos PDF sin duplicar productos."
        takeaways={[
          'Jerarquía de hasta 5 niveles: Categoría → Subcategoría → Familia → Subfamilia → Línea.',
          'Detección de calidad: localiza al instante nodos vacíos o productos huérfanos sin categoría.',
          'Reasignación en lote: marca varios productos a la derecha y muévelos a otra rama en un clic.',
        ]}
      />

      {/* Detectors Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">Nodos en taxonomía</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{dataset.categories.length}</p>
          </div>
          <FolderTree className="w-5 h-5 text-slate-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">Categorías vacías detectadas</p>
            <p className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">{emptyCategories.length}</p>
          </div>
          <AlertCircle className="w-5 h-5 text-amber-500" />
        </div>
        <button
          type="button"
          onClick={() => setSelectedId('UNCATEGORIZED')}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-4 flex items-center justify-between transition-colors"
        >
          <div>
            <p className="text-xs text-slate-500">Productos sin categorizar</p>
            <p className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">
              {uncategorizedProducts.length}
            </p>
          </div>
          <span className="text-xs font-medium text-blue-700">Filtrar</span>
        </button>
      </div>

      {/* Split Tree + Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Tree */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <span className="text-xs font-semibold text-slate-500">Estructura jerárquica</span>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Ver todos ({dataset.products.length})
            </button>
          </div>

          {dataset.categories.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Sin categorías creadas. Crea la primera categoría principal.
            </p>
          ) : (
            <div className="space-y-0.5">{renderTreeNodes('ROOT')}</div>
          )}

          {emptyCategories.length > 0 && (
            <div className="pt-3 mt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-amber-700 mb-1">Nodos vacíos:</p>
              <p className="text-xs text-slate-600">
                {emptyCategories.map((c) => c.name).join(' · ')}
              </p>
            </div>
          )}
        </div>

        {/* Right Products in Selected Node */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {selectedId === 'UNCATEGORIZED'
                  ? 'Productos sin categorizar'
                  : selectedId
                    ? `Productos en: ${dataset.categories.find((c) => c.id === selectedId)?.name || ''}`
                    : 'Todos los productos'}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">{displayedProducts.length} referencias</p>
            </div>
            {selectedProductIds.size > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTargetMoveCategoryId(dataset.categories[0]?.id || '');
                  setMoveModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Mover {selectedProductIds.size} a categoría
              </button>
            )}
          </div>

          {displayedProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No hay productos asignados en este nivel.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayedProducts.map((p) => {
                const checked = selectedProductIds.has(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = new Set(selectedProductIds);
                          if (next.has(p.id)) next.delete(p.id);
                          else next.add(p.id);
                          setSelectedProductIds(next);
                        }}
                        className="rounded border-slate-300 text-slate-900 focus:ring-blue-600"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs text-slate-500 font-mono truncate">
                          {p.sku || 'Sin SKU'} · {p.internalRef || 'Sin Ref'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                      {dataset.categories.find((c) => c.id === p.categoryId)?.name || 'Sin categoría'}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Category Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar nodo de clasificación' : 'Nuevo nodo de clasificación'}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nivel jerárquico</label>
              <select
                value={form.nodeType}
                onChange={(e) => setForm({ ...form, nodeType: e.target.value as CategoryNodeType })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {Object.entries(NODE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nodo padre</label>
              <SearchableCreatableSelect
                value={form.parentId}
                onChange={(val) => setForm({ ...form, parentId: val })}
                emptyOptionLabel="Ninguno (nivel raíz)"
                searchPlaceholder="Buscar nodo padre..."
                options={dataset.categories
                  .filter((c) => c.id !== editing?.id)
                  .map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: NODE_LABELS[c.nodeType],
                  }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código SKU (ej. MOB)</label>
              <input
                type="text"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descripción</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
            >
              Guardar
            </button>
          </div>
        </form>
      </Modal>

      {/* Move Products Modal */}
      <Modal
        open={moveModalOpen}
        onClose={() => setMoveModalOpen(false)}
        title="Mover productos de categoría"
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Selecciona el nodo de clasificación al que deseas asignar los {selectedProductIds.size} productos marcados.
          </p>
          <SearchableCreatableSelect
            value={targetMoveCategoryId}
            onChange={setTargetMoveCategoryId}
            placeholder="Seleccionar destino..."
            searchPlaceholder="Buscar o crear categoría..."
            createLabel="Crear categoría"
            onCreateNew={async (rawName) => {
              const name = rawName.trim();
              if (!name) return null;
              const created = await createRecord(
                'categories',
                'cat',
                { name, nodeType: 'category', sortOrder: dataset.categories.length + 1 },
                name,
                `Categoría creada al mover productos: ${name}`
              );
              await onRefresh();
              return created.id;
            }}
            options={dataset.categories.map((c) => ({
              value: c.id,
              label: c.name,
              sublabel: NODE_LABELS[c.nodeType],
            }))}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMoveModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleMoveProducts}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800"
            >
              Confirmar movimiento
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
