'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { Plus, Pencil, Trash2, FolderTree, ChevronRight, ChevronDown, GripVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/hooks/useCan';
import { categoriesApi } from '@/lib/api';
import type { CategoryItem } from '@/lib/api/categories';
import { toast } from 'sonner';

const ROOT_ID = 'category-root';

function collectIds(items: CategoryItem[] | undefined, set: Set<number>): void {
  if (!items) return;
  for (const c of items) {
    set.add(c.id);
    collectIds(c.children, set);
  }
}

function CategoryTreeItem({
  item,
  onEdit,
  onDelete,
  onAddChild,
  canUpdate,
  canDelete,
  canCreate,
  isDragging,
  disabled,
}: {
  item: CategoryItem;
  onEdit: (c: CategoryItem) => void;
  onDelete: (c: CategoryItem) => void;
  onAddChild: (parent: CategoryItem) => void;
  canUpdate: boolean;
  canDelete: boolean;
  canCreate: boolean;
  isDragging?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hasChildren = item.children && item.children.length > 0;
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: `cat-${item.id}`,
    data: { type: 'category', item },
    disabled: disabled || !canUpdate,
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `drop-${item.id}`,
    data: { type: 'category', item },
    disabled: disabled,
  });
  const style = transform ? { transform: CSS.Translate.toString(transform) } : undefined;

  return (
    <div className="pl-4" ref={setDropRef}>
      <div
        ref={setNodeRef}
        style={style}
        className={`flex items-center gap-1 py-1 group rounded border transition-colors ${
          isOver ? 'bg-emerald-100 border-emerald-300' : ''
        } ${isDragging ? 'opacity-50 shadow' : ''}`}
      >
        {canUpdate && (
          <button
            type="button"
            className="p-0.5 rounded hover:bg-slate-200 cursor-grab active:cursor-grabbing touch-none"
            {...listeners}
            {...attributes}
          >
            <GripVertical className="w-4 h-4 text-slate-400" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="p-0.5 rounded hover:bg-slate-200"
        >
          {hasChildren ? (
            open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
          ) : (
            <span className="w-4 inline-block" />
          )}
        </button>
        <span className="flex-1 font-medium">{item.name}</span>
        {item.code && <span className="text-slate-500 text-sm">{item.code}</span>}
        <div className="opacity-0 group-hover:opacity-100 flex gap-1">
          {canCreate && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAddChild(item)}
              title="Add subcategory"
            >
              <Plus className="w-4 h-4" />
            </Button>
          )}
          {canUpdate && (
            <Button variant="ghost" size="icon" onClick={() => onEdit(item)}>
              <Pencil className="w-4 h-4" />
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon" className="text-red-600" onClick={() => onDelete(item)}>
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>
      {hasChildren && open && (
        <div className="border-l border-slate-200 ml-2">
          {(item.children || []).map((child) => (
            <CategoryTreeItem
              key={child.id}
              item={child}
              onEdit={onEdit}
              onDelete={onDelete}
              onAddChild={onAddChild}
              canUpdate={canUpdate}
              canDelete={canDelete}
              canCreate={canCreate}
              isDragging={isDragging}
              disabled={disabled}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CategoriesPage() {
  const queryClient = useQueryClient();
  const canCreate = useCan('categories', 'create');
  const canUpdate = useCan('categories', 'update');
  const canDelete = useCan('categories', 'delete');
  const [formCat, setFormCat] = useState<Partial<CategoryItem> & { name: string } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    })
  );

  const { data: summary } = useQuery({
    queryKey: ['categories', 'summary'],
    queryFn: () => categoriesApi.summary(),
  });

  const { data: tree, isLoading } = useQuery({
    queryKey: ['categories', 'tree'],
    queryFn: () => categoriesApi.tree(),
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; code?: string; parentId?: number | null }) =>
      categoriesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setFormCat(null);
      toast.success('Category created');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create category'),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: { id: number; data: { name?: string; code?: string; parentId?: number | null } }) =>
      categoriesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      setFormCat(null);
      toast.success('Category updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update category'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => categoriesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Category deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete category'),
  });

  const handleSubmit = () => {
    if (!formCat?.name) return;
    if (formCat.id) {
      updateMutation.mutate({
        id: formCat.id,
        data: { name: formCat.name, code: formCat.code, parentId: formCat.parentId ?? undefined },
      });
    } else {
      createMutation.mutate({
        name: formCat.name,
        code: formCat.code,
        parentId: formCat.parentId ?? undefined,
      });
    }
  };

  const handleDelete = (c: CategoryItem) => {
    if (confirm(`Delete category "${c.name}"?`)) deleteMutation.mutate(c.id);
  };

  const handleAddChild = (parent: CategoryItem) => setFormCat({ name: '', parentId: parent.id });

  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));
  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeData = active.data.current;
    const overData = over.data.current;
    if (!activeData?.item || activeData.type !== 'category') return;
    const draggedId = (activeData.item as CategoryItem).id;
    let newParentId: number | null;
    if (over.id === ROOT_ID || (overData?.type === 'root')) {
      newParentId = null;
    } else if (overData?.type === 'category' && overData?.item) {
      const targetId = (overData.item as CategoryItem).id;
      if (targetId === draggedId) return;
      const descendantIds = new Set<number>();
      const findInTree = (items: CategoryItem[] | undefined, id: number): boolean => {
        if (!items) return false;
        for (const c of items) {
          if (c.id === id) return true;
          if (findInTree(c.children, id)) return true;
        }
        return false;
      };
      if (findInTree(tree, draggedId)) {
        const rootsContaining = (items: CategoryItem[] | undefined, id: number): CategoryItem | null => {
          if (!items) return null;
          for (const c of items) {
            if (c.id === id) return c;
            const inChild = rootsContaining(c.children, id);
            if (inChild) return inChild;
          }
          return null;
        };
        const node = rootsContaining(tree, draggedId);
        if (node) collectIds(node.children, descendantIds);
        if (descendantIds.has(targetId)) return;
      }
      newParentId = targetId;
    } else return;
    if (activeData.item && (activeData.item as CategoryItem).parentId === newParentId) return;
    updateMutation.mutate({ id: draggedId, data: { parentId: newParentId } });
  };

  const { setNodeRef: setRootDropRef, isOver: isRootOver } = useDroppable({
    id: ROOT_ID,
    data: { type: 'root' },
  });

  return (
    <PageTransition>
      <PageLayout
        title="Categories"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Product Catalog' }, { label: 'Categories' }]}
        actions={
          canCreate ? (
            <Button onClick={() => setFormCat({ name: '', parentId: null })}>
              <Plus className="w-4 h-4 mr-2" />
              Add Category
            </Button>
          ) : null
        }
      >
        <Card className="mb-4 border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Categories</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <FolderTree className="w-8 h-8 text-primary" />
              <span className="text-2xl font-bold text-foreground">{summary?.totalCategories ?? 0}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground">Category tree</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
            Add the first category with the button above; use + on a category to add subcategories. Drag to change parent.
          </p>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2 py-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-10 w-full" style={{ marginLeft: `${(i - 1) * 16}px` }} />
              ))}
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
            >
              <div className="space-y-0">
                {activeId && (
                  <div
                    ref={setRootDropRef}
                    className={`min-h-[28px] mb-1 rounded border border-dashed flex items-center justify-center text-sm text-slate-500 ${
                      isRootOver ? 'bg-emerald-100 border-emerald-400 text-emerald-800' : 'border-slate-200'
                    }`}
                  >
                    Drop here to make root-level
                  </div>
                )}
                {(tree || []).map((item) => (
                  <CategoryTreeItem
                    key={item.id}
                    item={item}
                    onEdit={setFormCat}
                    onDelete={handleDelete}
                    onAddChild={handleAddChild}
                    canUpdate={canUpdate}
                    canDelete={canDelete}
                    canCreate={canCreate}
                    isDragging={activeId === `cat-${item.id}`}
                    disabled={!!activeId}
                  />
                ))}
              </div>
            </DndContext>
          )}
        </CardContent>
      </Card>

      <Sheet open={!!formCat} onOpenChange={(open) => !open && setFormCat(null)}>
        <SheetContent side="right" className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{formCat?.id ? 'Edit Category' : 'Add Category'}</SheetTitle>
          </SheetHeader>
          {formCat && (
            <div className="grid gap-4 py-4">
              <div>
                <Label>Name</Label>
                <Input
                  value={formCat.name ?? ''}
                  onChange={(e) => setFormCat({ ...formCat, name: e.target.value })}
                  placeholder="Category name"
                />
              </div>
              <div>
                <Label>Code (optional)</Label>
                <Input
                  value={formCat.code ?? ''}
                  onChange={(e) => setFormCat({ ...formCat, code: e.target.value })}
                  placeholder="Code"
                />
              </div>
            </div>
          )}
          <SheetFooter>
            {formCat && (
              <>
                <Button variant="outline" onClick={() => setFormCat(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={
                    createMutation.isPending ||
                    updateMutation.isPending ||
                    !formCat?.name?.trim()
                  }
                >
                  {formCat.id ? 'Update' : 'Create'}
                </Button>
              </>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>
      </PageLayout>
    </PageTransition>
  );
}
