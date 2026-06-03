'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, Pencil, Trash2, Eye, Warehouse } from 'lucide-react';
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
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { useCan } from '@/hooks/useCan';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { warehousesApi } from '@/lib/api';
import type { WarehouseItem } from '@/lib/api/warehouses';
import { toast } from 'sonner';

export default function WarehousesPage() {
  const queryClient = useQueryClient();
  const canCreate = useCan('warehouses', 'create');
  const canUpdate = useCan('warehouses', 'update');
  const canDelete = useCan('warehouses', 'delete');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [detailWh, setDetailWh] = useState<WarehouseItem | null>(null);
  const [formWh, setFormWh] = useState<Partial<WarehouseItem> | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['warehouses', 'summary'],
    queryFn: () => warehousesApi.summary(),
  });

  const { data: list, isLoading } = useQuery({
    queryKey: ['warehouses', 'list'],
    queryFn: () => warehousesApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (data: { code: string; name: string; type?: string }) => warehousesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      setFormWh(null);
      toast.success('Warehouse created');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create warehouse'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<WarehouseItem> }) => warehousesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      setFormWh(null);
      setDetailWh(null);
      toast.success('Warehouse updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update warehouse'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => warehousesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['warehouses'] });
      setDetailWh(null);
      toast.success('Warehouse deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete warehouse'),
  });

  const handleSubmit = () => {
    if (!formWh?.code?.trim() || !formWh?.name?.trim()) return;
    if (formWh.id) {
      updateMutation.mutate({ id: formWh.id, data: { code: formWh.code, name: formWh.name, type: formWh.type } });
    } else {
      createMutation.mutate({ code: formWh.code, name: formWh.name, type: formWh.type });
    }
  };

  const warehouses = list ?? [];

  const { items: paginatedWarehouses, totalItems } = useMemo(
    () => paginateClient(warehouses, page, pageSize),
    [warehouses, page, pageSize],
  );

  return (
    <PageTransition>
      <PageLayout
        title="Warehouses"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Inventory' }, { label: 'Warehouses' }]}
        actions={
          canCreate ? (
            <Button onClick={() => setFormWh({ code: '', name: '' })}>
              <Plus className="w-4 h-4 mr-2" />
              Add Warehouse
            </Button>
          ) : null
        }
      >
        <Card className="mb-4 border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Warehouses</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Warehouse className="w-8 h-8 text-primary" />
              <span className="text-2xl font-bold text-foreground">{summary?.totalWarehouses ?? 0}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground">Warehouse list</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={5} cols={4} />
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Code</TableHead>
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground">Type</TableHead>
                        <TableHead className="w-[120px] text-muted-foreground">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedWarehouses.map((w) => (
                        <TableRow key={w.id} className="border-border cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => setDetailWh(w)}>
                          <TableCell className="font-mono">{w.code}</TableCell>
                          <TableCell>{w.name}</TableCell>
                          <TableCell>{w.type ?? '—'}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" onClick={() => setDetailWh(w)}><Eye className="w-4 h-4" /></Button>
                              {canUpdate && <Button variant="ghost" size="icon" onClick={() => setFormWh(w)}><Pencil className="w-4 h-4" /></Button>}
                              {canDelete && (
                                <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/10" onClick={() => { if (confirm('Delete this warehouse?')) deleteMutation.mutate(w.id); }}>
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
                  {paginatedWarehouses.map((w, i) => (
                    <motion.div
                      key={w.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.25 }}
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailWh(w)}
                      onKeyDown={(e) => e.key === 'Enter' && setDetailWh(w)}
                      className="rounded-xl border border-border bg-card p-4 shadow-sm active:bg-muted/50"
                    >
                      <p className="font-semibold text-foreground">{w.name}</p>
                      <p className="text-xs text-muted-foreground font-mono mt-0.5">{w.code}</p>
                      {w.type && <p className="text-sm text-muted-foreground mt-1">{w.type}</p>}
                    </motion.div>
                  ))}
                </div>
                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={totalItems}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                />
              </>
            )}
          </CardContent>
        </Card>

      <Sheet open={!!detailWh} onOpenChange={(open) => !open && setDetailWh(null)}>
        <SheetContent side="right" className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Warehouse Details</SheetTitle>
          </SheetHeader>
          {detailWh && (
            <div className="grid gap-4 py-4">
              <div><Label className="text-muted-foreground">Code</Label><p className="font-mono text-foreground">{detailWh.code}</p></div>
              <div><Label className="text-muted-foreground">Name</Label><p className="text-foreground">{detailWh.name}</p></div>
              <div><Label className="text-muted-foreground">Type</Label><p className="text-foreground">{detailWh.type ?? '—'}</p></div>
            </div>
          )}
          <SheetFooter>
            {detailWh && canUpdate && (
              <Button onClick={() => { setFormWh(detailWh); setDetailWh(null); }}>Edit</Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={!!formWh} onOpenChange={(open) => !open && setFormWh(null)}>
        <SheetContent side="right" className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{formWh?.id ? 'Edit Warehouse' : 'Add Warehouse'}</SheetTitle>
          </SheetHeader>
          {formWh && (
            <div className="grid gap-4 py-4">
              <div>
                <Label>Code</Label>
                <Input value={formWh.code ?? ''} onChange={(e) => setFormWh({ ...formWh, code: e.target.value })} placeholder="Code" />
              </div>
              <div>
                <Label>Name</Label>
                <Input value={formWh.name ?? ''} onChange={(e) => setFormWh({ ...formWh, name: e.target.value })} placeholder="Name" />
              </div>
              <div>
                <Label>Type (optional)</Label>
                <Input value={formWh.type ?? ''} onChange={(e) => setFormWh({ ...formWh, type: e.target.value })} placeholder="Type" />
              </div>
            </div>
          )}
          <SheetFooter>
            {formWh && (
              <>
                <Button variant="outline" onClick={() => setFormWh(null)}>Cancel</Button>
                <Button onClick={handleSubmit} disabled={createMutation.isPending || updateMutation.isPending || !formWh?.code?.trim() || !formWh?.name?.trim()}>
                  {formWh.id ? 'Update' : 'Create'}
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
