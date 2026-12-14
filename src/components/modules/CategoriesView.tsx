import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderTree,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { createRecord, deleteRecord, updateRecord } from '../../services/catalogService';
import type { CatalogDataset, CategoryNode, CategoryNodeType, Product } from '../../types/catalog';
import { useI18n } from '../../i18n/I18nContext';
import { suggestTaxonomyCode } from '../../utils/barcode';
import { ModuleGuideBanner } from '../ui/DidacticComponents';
import { Modal } from '../ui/Modal';
import { SearchableCreatableSelect } from '../ui/SearchableCreatableSelect';

interface CategoriesViewProps {
  dataset: CatalogDataset;
  onRefresh: () => Promise<void>;
}

function getNextChildType(nodeType: CategoryNodeType): CategoryNodeType | null {
  if (nodeType === 'category') return 'subcategory';
  if (nodeType === 'subcategory') return 'family';
  if (nodeType === 'family') return 'subfamily';
  if (nodeType === 'subfamily') return 'line';
  return null;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({ dataset, onRefresh }) => {
  const { tr } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(dataset.categories.map((c) => c.id)));
  const knownIdsRef = useRef<Set<string>>(new Set(dataset.categories.map((c) => c.id)));
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryNode | null>(null);
  const [codeTouched, setCodeTouched] = useState(false);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [targetMoveCategoryId, setTargetMoveCategoryId] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);

  const NODE_LABELS: Record<CategoryNodeType, string> = {
    category: tr('Categoría principal', 'Main Category'),
    subcategory: tr('Subcategoría', 'Subcategory'),
    family: tr('Familia', 'Family'),
    subfamily: tr('Subfamilia', 'Subfamily'),
    line: tr('Línea de producto', 'Product Line'),
  };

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

  // Automatically expand any newly added nodes and their parent branches so new children are never hidden
  useEffect(() => {
    const newIds: string[] = [];
    const parentsToExpand: string[] = [];
    dataset.categories.forEach((c) => {
      if (!knownIdsRef.current.has(c.id)) {
        knownIdsRef.current.add(c.id);
        newIds.push(c.id);
        if (c.parentId) parentsToExpand.push(c.parentId);
      }
    });
    if (newIds.length > 0 || parentsToExpand.length > 0) {
      setExpanded((prev) => {
        const next = new Set(prev);
        newIds.forEach((id) => next.add(id));
        parentsToExpand.forEach((id) => next.add(id));
        return next;
      });
    }
  }, [dataset.categories]);

  const categoryById = useMemo(
    () => new Map(dataset.categories.map((c) => [c.id, c])),
    [dataset.categories]
  );

  const { childrenMap, orphanParentNodes } = useMemo(() => {
    const map = new Map<string, CategoryNode[]>();
    const orphans: CategoryNode[] = [];

    dataset.categories.forEach((c) => {
      if (!c.parentId) {
        const arr = map.get('ROOT') || [];
        arr.push(c);
        map.set('ROOT', arr);
        return;
      }
      if (!categoryById.has(c.parentId) || c.parentId === c.id) {
        orphans.push(c);
        return;
      }
      // Guard against indirect cycles
      const visited = new Set<string>([c.id]);
      let cur: CategoryNode | undefined = categoryById.get(c.parentId);
      let cyclic = false;
      while (cur) {
        if (visited.has(cur.id)) {
          cyclic = true;
          break;
        }
        visited.add(cur.id);
        cur = cur.parentId ? categoryById.get(cur.parentId) : undefined;
      }
      if (cyclic) {
        orphans.push(c);
        return;
      }
      const arr = map.get(c.parentId) || [];
      arr.push(c);
      map.set(c.parentId, arr);
    });

    return { childrenMap: map, orphanParentNodes: orphans };
  }, [dataset.categories, categoryById]);

  const getDescendantIds = (rootId: string): Set<string> => {
    const result = new Set<string>();
    const stack = [...(childrenMap.get(rootId) || [])];
    while (stack.length > 0) {
      const node = stack.pop()!;
      if (result.has(node.id)) continue;
      result.add(node.id);
      const kids = childrenMap.get(node.id) || [];
      kids.forEach((k) => stack.push(k));
    }
    return result;
  };

  const getAncestors = (startParentId: string): CategoryNode[] => {
    const chain: CategoryNode[] = [];
    const seen = new Set<string>();
    let curId = startParentId;
    while (curId && !seen.has(curId)) {
      const parent = categoryById.get(curId);
      if (!parent) break;
      seen.add(curId);
      chain.unshift(parent);
      curId = parent.parentId || '';
    }
    return chain;
  };

  const productMatchesBranch = (p: Product, branchIds: Set<string>): boolean => {
    return (
      (Boolean(p.categoryId) && branchIds.has(p.categoryId!)) ||
      (Boolean(p.subcategoryId) && branchIds.has(p.subcategoryId!)) ||
      (Boolean(p.familyId) && branchIds.has(p.familyId!)) ||
      (Boolean(p.subfamilyId) && branchIds.has(p.subfamilyId!)) ||
      (Boolean(p.lineId) && branchIds.has(p.lineId!))
    );
  };

  const countProductsForNode = (nodeId: string): number => {
    const branchIds = getDescendantIds(nodeId);
    branchIds.add(nodeId);
    return dataset.products.filter((p) => productMatchesBranch(p, branchIds)).length;
  };

  const emptyCategories = useMemo(
    () =>
      dataset.categories.filter((c) => {
        const branchCount = countProductsForNode(c.id);
        const hasChildren = (childrenMap.get(c.id) || []).length > 0;
        return branchCount === 0 && !hasChildren;
      }),
    [dataset.categories, dataset.products, childrenMap]
  );

  const uncategorizedProducts = useMemo(
    () =>
      dataset.products.filter(
        (p) => !p.categoryId && !p.subcategoryId && !p.familyId && !p.subfamilyId && !p.lineId
      ),
    [dataset.products]
  );

  const selectedNode = useMemo(
    () => (selectedId && selectedId !== 'UNCATEGORIZED' ? categoryById.get(selectedId) || null : null),
    [selectedId, categoryById]
  );

  const displayedProducts = useMemo(() => {
    if (selectedId === 'UNCATEGORIZED') return uncategorizedProducts;
    if (!selectedId) return dataset.products;
    const branchIds = getDescendantIds(selectedId);
    branchIds.add(selectedId);
    return dataset.products.filter((p) => productMatchesBranch(p, branchIds));
  }, [selectedId, dataset.products, uncategorizedProducts, childrenMap]);

  const existingCodesExcludingEditing = useMemo(
    () =>
      dataset.categories
        .filter((c) => c.id !== editing?.id)
        .map((c) => c.code || '')
        .filter(Boolean),
    [dataset.categories, editing]
  );

  const openCreate = (parentId = '', defaultType?: CategoryNodeType) => {
    setActionError('');
    setEditing(null);
    setCodeTouched(false);
    const parentNode = parentId ? categoryById.get(parentId) : undefined;
    const resolvedType: CategoryNodeType =
      defaultType || (parentNode ? getNextChildType(parentNode.nodeType) || 'line' : 'category');
    setForm({
      name: '',
      nodeType: resolvedType,
      parentId: parentNode ? parentNode.id : parentId,
      code: '',
      description: '',
    });
    setModalOpen(true);
  };

  const openEdit = (node: CategoryNode) => {
    setActionError('');
    setEditing(node);
    setCodeTouched(Boolean(node.code?.trim()));
    setForm({
      name: node.name,
      nodeType: node.nodeType,
      parentId: node.parentId || '',
      code: node.code || '',
      description: node.description || '',
    });
    setModalOpen(true);
  };

  const handleNameChange = (nextName: string) => {
    setForm((prev) => ({
      ...prev,
      name: nextName,
      code: codeTouched ? prev.code : suggestTaxonomyCode(nextName, existingCodesExcludingEditing),
    }));
  };

  const handleParentChange = (nextParentId: string) => {
    setForm((prev) => {
      if (!editing) {
        const parentNode = nextParentId ? categoryById.get(nextParentId) : undefined;
        const suggestedType: CategoryNodeType = parentNode
          ? getNextChildType(parentNode.nodeType) || 'line'
          : 'category';
        return {
          ...prev,
          parentId: nextParentId,
          nodeType: suggestedType,
        };
      }
      return { ...prev, parentId: nextParentId };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = form.name.trim().slice(0, 160);
    if (!cleanName) return;
    setActionError('');
    setSaving(true);

    const cleanParent = form.parentId.trim().slice(0, 128);
    const autoOrManualCode = (
      form.code.trim() || suggestTaxonomyCode(cleanName, existingCodesExcludingEditing)
    )
      .toUpperCase()
      .slice(0, 48);
    const cleanDesc = form.description.trim().slice(0, 1000);

    try {
      if (editing) {
        await updateRecord(
          'categories',
          editing.id,
          {
            name: cleanName,
            nodeType: form.nodeType,
            parentId: cleanParent,
            code: autoOrManualCode,
            description: cleanDesc,
            sortOrder: editing.sortOrder ?? dataset.categories.length + 1,
          },
          cleanName,
          `${tr('Nodo actualizado', 'Node updated')} (${NODE_LABELS[form.nodeType]})`
        );
      } else {
        const created = await createRecord(
          'categories',
          'cat',
          {
            name: cleanName,
            nodeType: form.nodeType,
            ...(cleanParent ? { parentId: cleanParent } : {}),
            ...(autoOrManualCode ? { code: autoOrManualCode } : {}),
            ...(cleanDesc ? { description: cleanDesc } : {}),
            sortOrder: dataset.categories.length + 1,
          },
          cleanName,
          `${tr('Creado nodo', 'Created node')} ${NODE_LABELS[form.nodeType]}: ${cleanName}`
        );
        setExpanded((prev) => {
          const next = new Set(prev);
          if (cleanParent) next.add(cleanParent);
          next.add(created.id);
          return next;
        });
        setSelectedId(created.id);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo guardar la categoría.', 'Could not save category.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (node: CategoryNode) => {
    setActionError('');
    const directChildren = childrenMap.get(node.id) || [];
    try {
      // Re-parent direct children before deleting so none are left orphaned
      if (directChildren.length > 0) {
        const targetParentId = node.parentId || '';
        await Promise.all(
          directChildren.map((child) =>
            updateRecord(
              'categories',
              child.id,
              { parentId: targetParentId },
              child.name,
              `${tr('Reasignado al eliminar padre', 'Re-parented after parent deletion')}: ${node.name}`
            )
          )
        );
      }
      await deleteRecord('categories', node.id, node.name, `${tr('Eliminado nodo', 'Deleted node')} ${node.name}`);
      if (selectedId === node.id) setSelectedId(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudo eliminar la categoría.', 'Could not delete category.'));
    }
  };

  const handleMoveProducts = async () => {
    if (!targetMoveCategoryId || selectedProductIds.size === 0) return;
    const node = categoryById.get(targetMoveCategoryId);
    if (!node) return;
    setActionError('');

    const patch: Partial<Product> = {
      categoryId: '',
      subcategoryId: '',
      familyId: '',
      subfamilyId: '',
      lineId: '',
    };
    if (node.nodeType === 'category') patch.categoryId = node.id;
    else if (node.nodeType === 'subcategory') patch.subcategoryId = node.id;
    else if (node.nodeType === 'family') patch.familyId = node.id;
    else if (node.nodeType === 'subfamily') patch.subfamilyId = node.id;
    else if (node.nodeType === 'line') patch.lineId = node.id;

    getAncestors(node.parentId || '').forEach((ancestor) => {
      if (ancestor.nodeType === 'category') patch.categoryId = ancestor.id;
      else if (ancestor.nodeType === 'subcategory') patch.subcategoryId = ancestor.id;
      else if (ancestor.nodeType === 'family') patch.familyId = ancestor.id;
      else if (ancestor.nodeType === 'subfamily') patch.subfamilyId = ancestor.id;
    });

    try {
      await Promise.all(
        Array.from(selectedProductIds).map((pid) => {
          const prod = dataset.products.find((p) => p.id === pid);
          return updateRecord(
            'products',
            pid,
            patch,
            prod?.name || pid,
            `${tr('Producto movido a', 'Product moved to')} ${node.name}`
          );
        })
      );
      setSelectedProductIds(new Set());
      setMoveModalOpen(false);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : tr('No se pudieron mover los productos.', 'Could not move products.'));
    }
  };

  const renderTreeNodes = (parentId: string, depth = 0): React.ReactNode => {
    const nodes = childrenMap.get(parentId) || [];
    return nodes.map((node) => {
      const children = childrenMap.get(node.id) || [];
      const isExpanded = expanded.has(node.id);
      const count = countProductsForNode(node.id);
      const isSelected = selectedId === node.id;
      const nextChildType = getNextChildType(node.nodeType);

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
                  className="p-0.5 rounded hover:bg-black/10 shrink-0"
                  title={isExpanded ? tr('Contraer', 'Collapse') : tr('Expandir', 'Expand')}
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              <span className="font-medium truncate">{node.name}</span>
              <span className={`text-[11px] truncate ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}>
                · {NODE_LABELS[node.nodeType]}
                {node.code ? ` · ${node.code}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className={`text-xs font-mono tabular-nums mr-1 ${isSelected ? 'text-slate-200' : 'text-slate-500'}`}>
                {count}
              </span>
              {nextChildType && (
                <button
                  type="button"
                  title={`${tr('Añadir', 'Add')} ${NODE_LABELS[nextChildType]} ${tr('dentro de', 'inside')} ${node.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openCreate(node.id, nextChildType);
                  }}
                  className={`p-1.5 rounded-md transition-opacity ${
                    isSelected
                      ? 'opacity-100 text-slate-200 hover:bg-white/15'
                      : 'opacity-70 sm:opacity-40 group-hover:opacity-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                title={tr('Editar nodo', 'Edit node')}
                onClick={(e) => {
                  e.stopPropagation();
                  openEdit(node);
                }}
                className={`p-1.5 rounded-md transition-opacity ${
                  isSelected
                    ? 'opacity-100 text-slate-200 hover:bg-white/15'
                    : 'opacity-70 sm:opacity-40 group-hover:opacity-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title={tr('Eliminar nodo', 'Delete node')}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleDelete(node);
                }}
                className={`p-1.5 rounded-md transition-opacity ${
                  isSelected
                    ? 'opacity-100 text-rose-300 hover:bg-rose-500/25'
                    : 'opacity-70 sm:opacity-40 group-hover:opacity-100 text-rose-500 hover:bg-rose-50'
                }`}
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

  const modalExcludedParentIds = useMemo(() => {
    if (!editing) return new Set<string>();
    const excluded = getDescendantIds(editing.id);
    excluded.add(editing.id);
    return excluded;
  }, [editing, childrenMap]);

  const modalParentAncestors = useMemo(
    () => (form.parentId ? getAncestors(form.parentId) : []),
    [form.parentId, categoryById]
  );

  const modalParentMissing = Boolean(form.parentId && !categoryById.has(form.parentId));
  const modalDirectChildren = useMemo(
    () => (editing ? childrenMap.get(editing.id) || [] : []),
    [editing, childrenMap]
  );

  const selectedNextChildType = selectedNode ? getNextChildType(selectedNode.nodeType) : null;
  const selectedNodeAncestors = selectedNode?.parentId ? getAncestors(selectedNode.parentId) : [];
  const selectedNodeChildren = selectedNode ? childrenMap.get(selectedNode.id) || [] : [];
  const allExpanded = dataset.categories.length > 0 && dataset.categories.every((c) => expanded.has(c.id));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {tr('Categorías, Familias y Líneas', 'Categories, Families & Lines')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {tr(
              'Taxonomía comercial multinivel (Categoría, Subcategoría, Familia, Subfamilia y Línea)',
              'Multi-level commercial taxonomy (Category, Subcategory, Family, Subfamily, and Line)'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {selectedNode && selectedNextChildType && (
            <button
              type="button"
              onClick={() => openCreate(selectedNode.id, selectedNextChildType)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {tr('Añadir en', 'Add inside')} {selectedNode.name}
            </button>
          )}
          <button
            type="button"
            onClick={() => openCreate('', 'category')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {tr('Nueva categoría', 'New category')}
          </button>
        </div>
      </div>

      <ModuleGuideBanner
        title={tr('¿Para qué sirve la taxonomía comercial multinivel?', 'Why use a multi-level commercial taxonomy?')}
        summary={tr(
          'En un PIM profesional, las categorías organizan tanto el almacén interno como los menús de tu web y catálogos PDF sin duplicar productos.',
          'In a professional PIM, categories organize both warehouse operations and web/PDF catalog navigation without duplicating items.'
        )}
        takeaways={[
          tr('Jerarquía de hasta 5 niveles: Categoría → Subcategoría → Familia → Subfamilia → Línea.', 'Up to 5 hierarchy levels: Category → Subcategory → Family → Subfamily → Line.'),
          tr('Código automático en cada nivel: se sugiere al escribir el nombre y alimenta la fórmula SKU ({CAT}, {SUBCAT}, {FAM}, {LINE}).', 'Automatic code per level: generated as you type the name and feeds the SKU formula ({CAT}, {SUBCAT}, {FAM}, {LINE}).'),
          tr('Reasignación en lote: marca varios productos a la derecha y muévelos a otra rama en un clic.', 'Bulk reassignment: check multiple items on the right and move them in one click.'),
        ]}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">{tr('Nodos en taxonomía', 'Taxonomy nodes')}</p>
            <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{dataset.categories.length}</p>
          </div>
          <FolderTree className="w-5 h-5 text-slate-400" />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">{tr('Categorías vacías detectadas', 'Empty categories detected')}</p>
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
            <p className="text-xs text-slate-500">{tr('Productos sin categorizar', 'Uncategorized products')}</p>
            <p className="text-xl font-bold text-rose-700 tabular-nums mt-0.5">
              {uncategorizedProducts.length}
            </p>
          </div>
          <span className="text-xs font-medium text-blue-700 whitespace-nowrap shrink-0">{tr('Filtrar', 'Filter')}</span>
        </button>
      </div>

      {actionError && !modalOpen && !moveModalOpen && (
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <span className="text-xs font-semibold text-slate-500">{tr('Estructura jerárquica', 'Hierarchy tree')}</span>
            <div className="flex items-center gap-3 shrink-0">
              {dataset.categories.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (allExpanded) setExpanded(new Set());
                    else setExpanded(new Set(dataset.categories.map((c) => c.id)));
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
                >
                  {allExpanded ? tr('Contraer todo', 'Collapse all') : tr('Expandir todo', 'Expand all')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                {tr('Ver todos', 'View all')} ({dataset.products.length})
              </button>
            </div>
          </div>

          {dataset.categories.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-slate-500">
                {tr('Sin categorías creadas. Crea la primera categoría principal.', 'No categories created yet. Create your first main category.')}
              </p>
              <button
                type="button"
                onClick={() => openCreate('', 'category')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr('Crear primera categoría', 'Create first category')}
              </button>
            </div>
          ) : (
            <div className="space-y-0.5">{renderTreeNodes('ROOT')}</div>
          )}

          {orphanParentNodes.length > 0 && (
            <div className="pt-3 mt-3 border-t border-rose-200 space-y-2">
              <p className="text-xs font-medium text-rose-700">
                {tr('Nodos huérfanos detectados (padre inexistente):', 'Orphan nodes detected (missing parent):')}
              </p>
              <div className="space-y-1">
                {orphanParentNodes.map((node) => (
                  <div
                    key={node.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50/70 text-xs text-slate-700"
                  >
                    <span className="truncate">
                      {node.name} · {NODE_LABELS[node.nodeType]}
                      {node.code ? ` · ${node.code}` : ''}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(node)}
                        className="text-blue-700 font-medium hover:underline whitespace-nowrap"
                      >
                        {tr('Asignar padre', 'Assign parent')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(node)}
                        className="text-rose-600 hover:text-rose-800 p-1"
                        title={tr('Eliminar', 'Delete')}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {emptyCategories.length > 0 && (
            <div className="pt-3 mt-3 border-t border-slate-100">
              <p className="text-xs font-medium text-amber-700 mb-1">{tr('Nodos vacíos:', 'Empty nodes:')}</p>
              <p className="text-xs text-slate-600">
                {emptyCategories.map((c) => c.name).join(' · ')}
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {selectedId === 'UNCATEGORIZED'
                  ? tr('Productos sin categorizar', 'Uncategorized products')
                  : selectedNode
                    ? `${tr('Productos en:', 'Products in:')} ${selectedNode.name}`
                    : tr('Todos los productos', 'All products')}
              </h2>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                {displayedProducts.length} {tr('referencias', 'items')}
                {selectedNode && (
                  <>
                    {' · '}
                    {NODE_LABELS[selectedNode.nodeType]}
                    {selectedNode.code ? ` · ${tr('Cód.', 'Code')} ${selectedNode.code}` : ''}
                  </>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {selectedNode && selectedNextChildType && (
                <button
                  type="button"
                  onClick={() => openCreate(selectedNode.id, selectedNextChildType)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {tr('Añadir', 'Add')} {NODE_LABELS[selectedNextChildType]}
                </button>
              )}
              {selectedNode && (
                <button
                  type="button"
                  onClick={() => openEdit(selectedNode)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  {tr('Editar', 'Edit')}
                </button>
              )}
              {selectedProductIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTargetMoveCategoryId(dataset.categories[0]?.id || '');
                    setMoveModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg whitespace-nowrap shrink-0"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  {tr(`Mover ${selectedProductIds.size} a categoría`, `Move ${selectedProductIds.size} to category`)}
                </button>
              )}
            </div>
          </div>

          {selectedNode && (
            <div className="px-5 py-2.5 bg-slate-50/80 border-b border-slate-100 text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <span className="font-medium text-slate-800">{tr('Es hijo de:', 'Child of:')}</span>{' '}
                {selectedNodeAncestors.length > 0
                  ? selectedNodeAncestors.map((a) => a.name).join(' › ')
                  : tr('Nivel raíz (sin padre)', 'Root level (no parent)')}
              </span>
              <span aria-hidden="true" className="text-slate-300">|</span>
              <span>
                <span className="font-medium text-slate-800">{tr('Es padre de:', 'Parent of:')}</span>{' '}
                {selectedNodeChildren.length > 0
                  ? selectedNodeChildren.map((c) => c.name).join(', ')
                  : tr('Sin subniveles todavía', 'No child levels yet')}
              </span>
            </div>
          )}

          {displayedProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {tr('No hay productos asignados en este nivel.', 'No products assigned to this level.')}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayedProducts.map((p) => {
                const checked = selectedProductIds.has(p.id);
                const leafLabel =
                  [p.categoryId, p.subcategoryId, p.familyId, p.subfamilyId, p.lineId]
                    .map((id) => (id ? categoryById.get(id)?.name : ''))
                    .filter(Boolean)
                    .join(' › ') || tr('Sin categoría', 'Uncategorized');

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
                          {p.sku || tr('Sin SKU', 'No SKU')} · {p.internalRef || tr('Sin Ref', 'No Ref')}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 truncate max-w-[220px] shrink-0">{leafLabel}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? tr('Editar nodo de clasificación', 'Edit taxonomy node') : tr('Nuevo nodo de clasificación', 'New taxonomy node')}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {actionError}
            </div>
          )}

          {/* Relational Parent / Child Summary */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="font-semibold text-slate-700">{tr('Es hijo de:', 'Child of:')}</span>
              {modalParentMissing ? (
                <span className="text-rose-700 font-medium">
                  {tr('Padre no encontrado (nodo huérfano — elige un nuevo padre o nivel raíz)', 'Parent not found (orphan node — pick a new parent or root level)')}
                </span>
              ) : modalParentAncestors.length > 0 ? (
                <span className="text-slate-900 font-medium">
                  {modalParentAncestors.map((a) => `${a.name} (${NODE_LABELS[a.nodeType]})`).join(' › ')}
                </span>
              ) : (
                <span className="text-slate-500">
                  {tr('Ninguno — es un nodo raíz principal', 'None — this is a root main node')}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="font-semibold text-slate-700">{tr('Es padre de:', 'Parent of:')}</span>
              {editing ? (
                modalDirectChildren.length > 0 ? (
                  <span className="text-slate-900">
                    {modalDirectChildren
                      .map((child) => `${child.name} (${NODE_LABELS[child.nodeType]})`)
                      .join(' · ')}
                  </span>
                ) : (
                  <span className="text-slate-500">
                    {tr('Sin nodos hijos directos todavía', 'No direct child nodes yet')}
                  </span>
                )
              ) : (
                <span className="text-slate-500">
                  {tr('Nuevo nodo (podrás añadir subniveles debajo al guardarlo)', 'New node (you can add child levels under it once saved)')}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nombre *', 'Name *')}</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder={tr('Ej. Ropa deportiva', 'e.g. Sportswear')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nivel jerárquico', 'Hierarchy level')}</label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Nodo padre', 'Parent node')}</label>
              <SearchableCreatableSelect
                value={form.parentId}
                onChange={handleParentChange}
                emptyOptionLabel={tr('Ninguno (nivel raíz)', 'None (root level)')}
                searchPlaceholder={tr('Buscar nodo padre...', 'Search parent node...')}
                options={dataset.categories
                  .filter((c) => !modalExcludedParentIds.has(c.id))
                  .map((c) => ({
                    value: c.id,
                    label: c.name,
                    sublabel: [NODE_LABELS[c.nodeType], c.code].filter(Boolean).join(' · '),
                  }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {tr('Código SKU del nivel (auto)', 'Level SKU Code (auto)')}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={form.code}
                  onChange={(e) => {
                    setCodeTouched(true);
                    setForm({ ...form, code: e.target.value.toUpperCase() });
                  }}
                  placeholder={tr('Auto (ej. ROP)', 'Auto (e.g. SPR)')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => {
                    setCodeTouched(false);
                    setForm((prev) => ({
                      ...prev,
                      code: suggestTaxonomyCode(prev.name, existingCodesExcludingEditing),
                    }));
                  }}
                  title={tr('Generar código automático desde el nombre', 'Auto-generate code from name')}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {tr('Auto', 'Auto')}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {tr(
                  'Se genera automáticamente al escribir el nombre y puedes editarlo; alimenta la fórmula SKU ({CAT}, {SUBCAT}, {FAM}, {LINE}).',
                  'Auto-generated as you type the name and editable; feeds the SKU pattern ({CAT}, {SUBCAT}, {FAM}, {LINE}).'
                )}
              </p>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">{tr('Descripción', 'Description')}</label>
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
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              {tr('Cancelar', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {saving ? tr('Guardando...', 'Saving...') : tr('Guardar', 'Save')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={moveModalOpen}
        onClose={() => setMoveModalOpen(false)}
        title={tr('Mover productos de categoría', 'Move products to category')}
        size="md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            {tr(
              `Selecciona el nodo de clasificación al que deseas asignar los ${selectedProductIds.size} productos marcados.`,
              `Select the target taxonomy node for the ${selectedProductIds.size} selected products.`
            )}
          </p>
          <SearchableCreatableSelect
            value={targetMoveCategoryId}
            onChange={setTargetMoveCategoryId}
            placeholder={tr('Seleccionar destino...', 'Select target...')}
            searchPlaceholder={tr('Buscar o crear categoría...', 'Search or create category...')}
            createLabel={tr('Crear categoría', 'Create category')}
            onCreateNew={async (rawName) => {
              const name = rawName.trim().slice(0, 160);
              if (!name) return null;
              const autoCode = suggestTaxonomyCode(
                name,
                dataset.categories.map((c) => c.code || '')
              );
              try {
                const created = await createRecord(
                  'categories',
                  'cat',
                  {
                    name,
                    nodeType: 'category',
                    ...(autoCode ? { code: autoCode } : {}),
                    sortOrder: dataset.categories.length + 1,
                  },
                  name,
                  `${tr('Categoría creada al mover productos', 'Category created while moving products')}: ${name}`
                );
                await onRefresh();
                return created.id;
              } catch (err) {
                setActionError(err instanceof Error ? err.message : tr('No se pudo crear la categoría.', 'Could not create category.'));
                return null;
              }
            }}
            options={dataset.categories.map((c) => ({
              value: c.id,
              label: c.name,
              sublabel: [NODE_LABELS[c.nodeType], c.code].filter(Boolean).join(' · '),
            }))}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMoveModalOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap shrink-0"
            >
              {tr('Cancelar', 'Cancel')}
            </button>
            <button
              type="button"
              onClick={handleMoveProducts}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {tr('Confirmar movimiento', 'Confirm move')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
