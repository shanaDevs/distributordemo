'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, Pencil, Trash2, Eye, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { useCan } from '@/hooks/useCan';
import { productsApi, categoriesApi } from '@/lib/api';
import type { ProductItem } from '@/lib/api/products';
import type { CategoryItem } from '@/lib/api/categories';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { toast } from 'sonner';
import { formatAmount } from '@/lib/format-amount';

function formatMoney(v: string | number) {
  return formatAmount(v, 4);
}

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const canCreate = useCan('products', 'create');
  const canUpdate = useCan('products', 'update');
  const canDelete = useCan('products', 'delete');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [detailProduct, setDetailProduct] = useState<ProductItem | null>(null);
  const [formProduct, setFormProduct] = useState<Partial<ProductItem> | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['products', 'summary'],
    queryFn: () => productsApi.summary(),
  });

  const { data: categories } = useQuery({
    queryKey: ['categories', 'tree'],
    queryFn: () => categoriesApi.tree(),
  });

  const flattenCategories = (items: CategoryItem[]): CategoryItem[] => {
    const out: CategoryItem[] = [];
    const walk = (list: CategoryItem[]) => {
      for (const c of list) {
        out.push(c);
        if (c.children?.length) walk(c.children);
      }
    };
    walk(items || []);
    return out;
  };
  const categoryOptions = flattenCategories(categories || []);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['products', 'list', page, pageSize, search, categoryId],
    queryFn: () =>
      productsApi.list({
        page,
        limit: resolveApiLimit(pageSize),
        search: search || undefined,
        categoryId: categoryId || undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (data: Parameters<typeof productsApi.create>[0]) => productsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setFormProduct(null);
      toast.success('Product created');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create product'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<ProductItem> }) => productsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setFormProduct(null);
      setDetailProduct(null);
      toast.success('Product updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update product'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => productsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      setDetailProduct(null);
      toast.success('Product deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete product'),
  });

  const handleSubmit = () => {
    if (!formProduct?.code?.trim() || !formProduct?.name?.trim()) return;
    const payload = {
      code: formProduct.code,
      name: formProduct.name,
      description: formProduct.description,
      size: formProduct.size,
      mrp: formProduct.mrp ?? 0,
      costing: formProduct.costing ?? 0,
      selling: formProduct.selling ?? 0,
      categoryId: formProduct.categoryId ?? null,
    };
    if (formProduct.id) {
      updateMutation.mutate({ id: formProduct.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const products = listData?.items ?? [];

  return (
    <PageTransition>
      <PageLayout
        title="Products"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Product Catalog' }, { label: 'Products' }]}
        actions={
          canCreate ? (
            <Button onClick={() => setFormProduct({ code: '', name: '', mrp: 0, costing: 0, selling: 0 })}>
              <Plus className="w-4 h-4 mr-2" />
              Add Product
            </Button>
          ) : null
        }
      >
        <Card className="mb-4 border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Products</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Package className="w-8 h-8 text-primary" />
              <span className="text-2xl font-bold text-foreground">{summary?.totalProducts ?? 0}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between gap-4 flex-wrap">
            <CardTitle className="text-foreground">Products</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <Select value={categoryId || 'all'} onValueChange={(v) => { setCategoryId(v === 'all' ? '' : v); setPage(1); }}>
                <SelectTrigger className="w-[180px]">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {categoryOptions.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Search name or code..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="max-w-xs"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={5} cols={8} />
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Code</TableHead>
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground">Category</TableHead>
                        <TableHead className="text-muted-foreground">Size</TableHead>
                        <TableHead className="text-muted-foreground">MRP</TableHead>
                        <TableHead className="text-muted-foreground">Costing</TableHead>
                        <TableHead className="text-muted-foreground">Selling</TableHead>
                        <TableHead className="w-[100px] text-muted-foreground">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {products.map((p, i) => (
                        <TableRow
                          key={p.id}
                          className="border-border cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => setDetailProduct(p)}
                        >
                          <TableCell className="font-mono">{p.code}</TableCell>
                          <TableCell>{p.name}</TableCell>
                          <TableCell>{p.category?.name ?? '—'}</TableCell>
                          <TableCell>{p.size ?? '—'}</TableCell>
                          <TableCell>{formatMoney(p.mrp)}</TableCell>
                          <TableCell>{formatMoney(p.costing)}</TableCell>
                          <TableCell>{formatMoney(p.selling)}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" onClick={() => setDetailProduct(p)}><Eye className="w-4 h-4" /></Button>
                              {canUpdate && <Button variant="ghost" size="icon" onClick={() => setFormProduct(p)}><Pencil className="w-4 h-4" /></Button>}
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive hover:bg-destructive/10"
                                  onClick={() => { if (confirm('Delete this product?')) deleteMutation.mutate(p.id); }}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="md:hidden space-y-3">
                  {products.map((p, i) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.25 }}
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailProduct(p)}
                      onKeyDown={(e) => e.key === 'Enter' && setDetailProduct(p)}
                      className="rounded-xl border border-border bg-card p-4 shadow-sm active:bg-muted/50"
                    >
                      <p className="font-semibold text-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground font-mono mt-0.5">{p.code}</p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span>{p.category?.name ?? '—'}</span>
                        <span>MRP {formatMoney(p.mrp)}</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={listData?.total ?? 0}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                />
              </>
            )}
          </CardContent>
        </Card>

      <Sheet open={!!detailProduct} onOpenChange={(open) => !open && setDetailProduct(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Product Details</SheetTitle>
          </SheetHeader>
          {detailProduct && (
            <div className="grid gap-4 py-4">
              <div><Label className="text-muted-foreground">Code</Label><p className="font-mono text-foreground">{detailProduct.code}</p></div>
              <div><Label className="text-muted-foreground">Name</Label><p className="text-foreground">{detailProduct.name}</p></div>
              <div><Label className="text-muted-foreground">Category</Label><p className="text-foreground">{detailProduct.category?.name ?? '—'}</p></div>
              <div><Label className="text-muted-foreground">Description</Label><p className="text-foreground">{detailProduct.description ?? '—'}</p></div>
              <div><Label className="text-muted-foreground">Size</Label><p className="text-foreground">{detailProduct.size ?? '—'}</p></div>
              <div><Label className="text-muted-foreground">MRP</Label><p className="text-foreground">{formatMoney(detailProduct.mrp)}</p></div>
              <div><Label className="text-muted-foreground">Costing</Label><p className="text-foreground">{formatMoney(detailProduct.costing)}</p></div>
              <div><Label className="text-muted-foreground">Selling</Label><p className="text-foreground">{formatMoney(detailProduct.selling)}</p></div>
              <div>
                <Label className="text-muted-foreground">Stock history</Label>
                <p className="text-sm text-muted-foreground">View stock movements from Stock Ledger (filter by this product).</p>
              </div>
            </div>
          )}
          <SheetFooter>
            {detailProduct && canUpdate && (
              <Button onClick={() => { setFormProduct(detailProduct); setDetailProduct(null); }}>Edit</Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={!!formProduct} onOpenChange={(open) => !open && setFormProduct(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{formProduct?.id ? 'Edit Product' : 'Add Product'}</SheetTitle>
          </SheetHeader>
          {formProduct && (
            <div className="grid gap-4 py-4">
              <div>
                <Label>Code</Label>
                <Input value={formProduct.code ?? ''} onChange={(e) => setFormProduct({ ...formProduct, code: e.target.value })} placeholder="Code" />
              </div>
              <div>
                <Label>Name</Label>
                <Input value={formProduct.name ?? ''} onChange={(e) => setFormProduct({ ...formProduct, name: e.target.value })} placeholder="Name" />
              </div>
              <div>
                <Label>Category</Label>
                <Select
                  value={formProduct.categoryId != null ? String(formProduct.categoryId) : 'none'}
                  onValueChange={(v) => setFormProduct({ ...formProduct, categoryId: v === 'none' ? null : parseInt(v, 10) })}
                >
                  <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {categoryOptions.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Description</Label>
                <Input value={formProduct.description ?? ''} onChange={(e) => setFormProduct({ ...formProduct, description: e.target.value })} placeholder="Description" />
              </div>
              <div>
                <Label>Size</Label>
                <Input value={formProduct.size ?? ''} onChange={(e) => setFormProduct({ ...formProduct, size: e.target.value })} placeholder="Size" />
              </div>
              <div>
                <Label>MRP</Label>
                <Input type="number" step="0.01" value={formProduct.mrp ?? ''} onChange={(e) => setFormProduct({ ...formProduct, mrp: e.target.value ? parseFloat(e.target.value) : 0 })} />
              </div>
              <div>
                <Label>Costing</Label>
                <Input type="number" step="0.01" value={formProduct.costing ?? ''} onChange={(e) => setFormProduct({ ...formProduct, costing: e.target.value ? parseFloat(e.target.value) : 0 })} />
              </div>
              <div>
                <Label>Selling</Label>
                <Input type="number" step="0.01" value={formProduct.selling ?? ''} onChange={(e) => setFormProduct({ ...formProduct, selling: e.target.value ? parseFloat(e.target.value) : 0 })} />
              </div>
            </div>
          )}
          <SheetFooter>
            {formProduct && (
              <>
                <Button variant="outline" onClick={() => setFormProduct(null)}>Cancel</Button>
                <Button onClick={handleSubmit} disabled={createMutation.isPending || updateMutation.isPending || !formProduct?.code?.trim() || !formProduct?.name?.trim()}>
                  {formProduct.id ? 'Update' : 'Create'}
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
