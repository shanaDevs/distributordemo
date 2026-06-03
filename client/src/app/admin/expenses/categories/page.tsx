'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, FolderTree, ChevronRight, ChevronDown } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/hooks/useCan';
import { expensesApi } from '@/lib/api/expenses';
import type { ExpenseCategoryItem } from '@/lib/api/expenses';
import { toast } from 'sonner';

function ExpenseCategoryTreeItem({
  item,
  onEdit,
  onDelete,
  onAddChild,
  canUpdate,
  canDelete,
  canCreate,
}: {
  item: ExpenseCategoryItem;
  onEdit: (c: ExpenseCategoryItem) => void;
  onDelete: (c: ExpenseCategoryItem) => void;
  onAddChild: (parent: ExpenseCategoryItem) => void;
  canUpdate: boolean;
  canDelete: boolean;
  canCreate: boolean;
}) {
  const [open, setOpen] = useState(true);
  const hasChildren = item.children && item.children.length > 0;

  return (
    <div className="pl-4">
      <div className="flex items-center gap-1 py-2 group rounded border border-transparent hover:border-border hover:bg-accent/50 transition-colors px-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="p-1 rounded hover:bg-accent"
        >
          {hasChildren ? (
            open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />
          ) : (
            <span className="w-6 inline-block" />
          )}
        </button>
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate">{item.name}</p>
          {item.description && <p className="text-xs text-muted-foreground truncate">{item.description}</p>}
        </div>
        <div className="opacity-0 group-hover:opacity-100 flex gap-1 transition-opacity">
          {canCreate && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => onAddChild(item)}
              title="Add subcategory"
            >
              <Plus className="w-4 h-4" />
            </Button>
          )}
          {canUpdate && (
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEdit(item)}>
              <Pencil className="w-4 h-4" />
            </Button>
          )}
          {canDelete && (
            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => onDelete(item)}>
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
        </div>
      </div>
      {hasChildren && open && (
        <div className="border-l border-border ml-4 mt-1 space-y-1">
          {(item.children || []).map((child) => (
            <ExpenseCategoryTreeItem
              key={child.id}
              item={child}
              onEdit={onEdit}
              onDelete={onDelete}
              onAddChild={onAddChild}
              canUpdate={canUpdate}
              canDelete={canDelete}
              canCreate={canCreate}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function ExpenseCategoriesPage() {
  const queryClient = useQueryClient();
  const canCreate = useCan('expenses', 'create');
  const canUpdate = useCan('expenses', 'update');
  const canDelete = useCan('expenses', 'delete');
  const [formCat, setFormCat] = useState<Partial<ExpenseCategoryItem> & { name: string } | null>(null);

  const { data: tree, isLoading } = useQuery({
    queryKey: ['expenses', 'categories', 'tree'],
    queryFn: () => expensesApi.categoryTree(),
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; parentId?: number | null }) =>
      expensesApi.createCategory(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', 'categories'] });
      setFormCat(null);
      toast.success('Category created');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to create category'),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: { id: number; data: { name?: string; description?: string; parentId?: number | null } }) =>
      expensesApi.updateCategory(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', 'categories'] });
      setFormCat(null);
      toast.success('Category updated');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to update category'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => expensesApi.deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses', 'categories'] });
      toast.success('Category deleted');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to delete category'),
  });

  const handleSubmit = () => {
    if (!formCat?.name) return;
    if (formCat.id) {
      updateMutation.mutate({
        id: formCat.id,
        data: { name: formCat.name, description: formCat.description, parentId: formCat.parentId ?? null },
      });
    } else {
      createMutation.mutate({
        name: formCat.name,
        description: formCat.description,
        parentId: formCat.parentId ?? null,
      });
    }
  };

  const handleDelete = (c: ExpenseCategoryItem) => {
    if (confirm(`Delete category "${c.name}"?`)) deleteMutation.mutate(c.id);
  };

  const handleAddChild = (parent: ExpenseCategoryItem) => setFormCat({ name: '', parentId: parent.id });

  return (
    <PageTransition>
      <PageLayout
        title="Expense Categories"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Finance' }, { label: 'Expense Categories' }]}
        actions={
          canCreate ? (
            <Button onClick={() => setFormCat({ name: '', parentId: null })}>
              <Plus className="w-4 h-4 mr-2" />
              Add Category
            </Button>
          ) : null
        }
      >
        <div className="grid gap-6">
          <Card className="border-border bg-card shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FolderTree className="w-5 h-5 text-primary" />
                Category Management
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Manage your expense categories and subcategories. Hierarchical categories help in detailed expense reporting.
              </p>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-4 py-4">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                  ))}
                </div>
              ) : (
                <div className="space-y-1">
                  {(tree || []).length === 0 ? (
                    <div className="text-center py-12 border border-dashed rounded-xl">
                      <FolderTree className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-muted-foreground">No expense categories found.</p>
                      <Button variant="link" onClick={() => setFormCat({ name: '', parentId: null })}>Create your first category</Button>
                    </div>
                  ) : (
                    (tree || []).map((item) => (
                      <ExpenseCategoryTreeItem
                        key={item.id}
                        item={item}
                        onEdit={setFormCat}
                        onDelete={handleDelete}
                        onAddChild={handleAddChild}
                        canUpdate={canUpdate}
                        canDelete={canDelete}
                        canCreate={canCreate}
                      />
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Sheet open={!!formCat} onOpenChange={(open) => !open && setFormCat(null)}>
          <SheetContent side="right" className="sm:max-w-md">
            <SheetHeader>
              <SheetTitle>{formCat?.id ? 'Edit Category' : 'Add Category'}</SheetTitle>
            </SheetHeader>
            {formCat && (
              <div className="grid gap-6 py-6">
                <div className="space-y-2">
                  <Label htmlFor="name">Category Name</Label>
                  <Input
                    id="name"
                    value={formCat.name ?? ''}
                    onChange={(e) => setFormCat({ ...formCat, name: e.target.value })}
                    placeholder="e.g. Office Supplies, Marketing"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Description (Optional)</Label>
                  <Textarea
                    id="description"
                    value={formCat.description ?? ''}
                    onChange={(e) => setFormCat({ ...formCat, description: e.target.value })}
                    placeholder="What is this category for?"
                    rows={3}
                  />
                </div>
              </div>
            )}
            <SheetFooter>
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
                {formCat?.id ? 'Update' : 'Create'}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </PageLayout>
    </PageTransition>
  );
}
