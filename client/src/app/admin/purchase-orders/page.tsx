'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Eye, Printer, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { LanwaPurchaseOrderForm } from '@/components/purchase-orders/lanwa-purchase-order-form';
import { useCan } from '@/hooks/useCan';
import {
  purchaseOrdersApi,
  defaultLanwaPOForm,
  type LanwaPOFormData,
  type PurchaseOrderItem,
} from '@/lib/api/purchaseOrders';
import { warehousesApi } from '@/lib/api';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { toast } from 'sonner';

const MotionTableRow = motion(TableRow);

function StatusBadge({ status, isGrnCreated }: { status: string; isGrnCreated?: boolean }) {
  if (isGrnCreated) return <Badge className="bg-violet-100 text-violet-800 border-0">GRN Created</Badge>;
  if (status === 'Pending') return <Badge className="bg-amber-100 text-amber-800 border-0">Pending</Badge>;
  if (status === 'Completed') return <Badge className="bg-emerald-100 text-emerald-800 border-0">Completed</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

export default function PurchaseOrdersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const canCreate = useCan('purchase_orders', 'create');
  const canUpdate = useCan('purchase_orders', 'update');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<LanwaPOFormData>(defaultLanwaPOForm());
  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrderItem | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['purchase-orders', 'summary'],
    queryFn: () => purchaseOrdersApi.summary(),
  });
  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesApi.list(),
  });
  const { data: listData, isLoading } = useQuery({
    queryKey: ['purchase-orders', 'list', page, pageSize],
    queryFn: () => purchaseOrdersApi.list({ page, limit: resolveApiLimit(pageSize) }),
  });

  const createMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.create(form),
    onSuccess: (po) => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setFormOpen(false);
      setForm(defaultLanwaPOForm());
      toast.success('Purchase order created');
      if (po?.id) router.push(`/admin/purchase-orders/${po.id}`);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create PO'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => purchaseOrdersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setDeleteTarget(null);
      toast.success('Purchase order deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete'),
  });

  const handlePrint = async (id: number) => {
    try {
      await purchaseOrdersApi.print(id);
    } catch (e: unknown) {
      const err = e as { message?: string };
      toast.error(err?.message || 'Print failed');
    }
  };

  const pos = listData?.items ?? [];
  const whList = (warehouses ?? []).map((w) => ({ id: w.id, name: w.name }));

  return (
    <PageTransition>
      <PageLayout
        title="Cement Purchase Orders"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Inventory' }, { label: 'Purchase Orders' }]}
        actions={
          canCreate ? (
            <Button
              onClick={() => {
                setForm(defaultLanwaPOForm());
                if (whList[0]) setForm((f) => ({ ...f, warehouseId: whList[0].id }));
                setFormOpen(true);
              }}
            >
              <Plus className="w-4 h-4 mr-2" />
              New LANWA PO
            </Button>
          ) : null
        }
      >
        <div className="grid gap-4 md:grid-cols-2 mb-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Pending POs</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-2xl font-bold">{summary?.pendingPOs ?? 0}</span>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Completed POs</CardTitle>
            </CardHeader>
            <CardContent>
              <span className="text-2xl font-bold">{summary?.completedPOs ?? 0}</span>
            </CardContent>
          </Card>
        </div>

        <p className="text-xs text-muted-foreground mb-3">
          POs without GRN for over 30 days are removed automatically by the system.
        </p>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground">Purchase Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={5} cols={7} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order #</TableHead>
                    <TableHead>Distributor</TableHead>
                    <TableHead>Bags (OPC/PCC/PSC)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pos.map((po, idx) => (
                    <MotionTableRow
                      key={po.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: idx * 0.03 }}
                      className="border-border"
                    >
                      <TableCell className="font-mono">{po.orderNumber}</TableCell>
                      <TableCell className="text-sm">
                        {po.distributorName || '—'}
                        {po.distributorCode && (
                          <span className="text-muted-foreground text-xs block">{po.distributorCode}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs tabular-nums">
                        {Number(po.qtyOpc) || 0} / {Number(po.qtyPcc) || 0} / {Number(po.qtyPsc) || 0}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={po.status} isGrnCreated={po.isGrnCreated} />
                      </TableCell>
                      <TableCell>{po.orderDate ?? '—'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => router.push(`/admin/purchase-orders/${po.id}`)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handlePrint(po.id)}>
                            <Printer className="w-4 h-4" />
                          </Button>
                          {canUpdate && !po.isGrnCreated && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(po)}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </MotionTableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <TablePagination
              page={page}
              pageSize={pageSize}
              totalItems={listData?.total ?? 0}
              onPageChange={setPage}
              onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
            />
          </CardContent>
        </Card>

        <Dialog open={formOpen} onOpenChange={setFormOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>New Cement Purchase Order</DialogTitle>
            </DialogHeader>
            <LanwaPurchaseOrderForm
              form={form}
              onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
              warehouses={whList}
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => createMutation.mutate()}
                disabled={createMutation.isPending || !form.warehouseId}
              >
                Create &amp; continue
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete purchase order?</AlertDialogTitle>
              <AlertDialogDescription>
                Delete {deleteTarget?.orderNumber}? This cannot be undone. Only allowed when no GRN has been created.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageLayout>
    </PageTransition>
  );
}
