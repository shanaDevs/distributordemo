'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Printer, Trash2, CheckCircle2, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { PageLayout } from '@/components/layout/page-layout';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { LanwaPurchaseOrderForm } from '@/components/purchase-orders/lanwa-purchase-order-form';
import { useCan } from '@/hooks/useCan';
import {
  purchaseOrdersApi,
  poToForm,
  defaultLanwaPOForm,
  type LanwaPOFormData,
} from '@/lib/api/purchaseOrders';
import { warehousesApi } from '@/lib/api';
import { toast } from 'sonner';

function StatusBadge({ status, isGrnCreated }: { status: string; isGrnCreated?: boolean }) {
  if (isGrnCreated) return <Badge className="bg-violet-100 text-violet-800 border-0">GRN Created</Badge>;
  if (status === 'Pending') return <Badge className="bg-amber-100 text-amber-800 border-0">Pending</Badge>;
  if (status === 'Completed') return <Badge className="bg-emerald-100 text-emerald-800 border-0">Completed</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

export default function PurchaseOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const canUpdate = useCan('purchase_orders', 'update');

  const [form, setForm] = useState<LanwaPOFormData>(defaultLanwaPOForm());
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);

  const { data: po, isLoading } = useQuery({
    queryKey: ['purchase-orders', 'detail', id],
    queryFn: () => purchaseOrdersApi.getById(id!),
    enabled: !!id,
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesApi.list(),
  });

  useEffect(() => {
    if (po) setForm(poToForm(po));
  }, [po?.id]);

  const editable = po?.status === 'Pending' && !po?.isGrnCreated && canUpdate;

  const saveMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.update(id!, form),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast.success('Purchase order saved');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to save'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.delete(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast.success('Purchase order deleted');
      router.push('/admin/purchase-orders');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete'),
  });

  const completeMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.complete(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      setCompleteDialogOpen(false);
      toast.success('Purchase order completed');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to complete'),
  });

  const convertMutation = useMutation({
    mutationFn: () => purchaseOrdersApi.convertToGRN(id!),
    onSuccess: (grn) => {
      queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast.success('GRN created from purchase order');
      if (grn?.id) router.push(`/admin/grn/${grn.id}`);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to convert to GRN'),
  });

  const handlePrint = async () => {
    if (!id) return;
    try {
      await purchaseOrdersApi.print(id);
    } catch (e: unknown) {
      const err = e as { message?: string };
      toast.error(err?.message || 'Print failed');
    }
  };

  const whList = (warehouses ?? []).map((w) => ({ id: w.id, name: w.name }));
  const totalBags =
    (Number(form.qtyOpc) || 0) + (Number(form.qtyPcc) || 0) + (Number(form.qtyPsc) || 0);

  return (
    <PageLayout
      title={po?.orderNumber ?? 'Purchase Order'}
      breadcrumbs={[
        { label: 'Admin', href: '/admin' },
        { label: 'Purchase Orders', href: '/admin/purchase-orders' },
        { label: po?.orderNumber ?? '…' },
      ]}
      actions={
        po ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handlePrint}>
              <Printer className="w-4 h-4 mr-2" />
              Print PDF
            </Button>
            {editable && (
              <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                Save changes
              </Button>
            )}
            {po.status === 'Pending' && canUpdate && (
              <Button variant="secondary" onClick={() => setCompleteDialogOpen(true)}>
                <CheckCircle2 className="w-4 h-4 mr-2" />
                Mark completed
              </Button>
            )}
            {po.status === 'Completed' && !po.isGrnCreated && canUpdate && (
              <Button onClick={() => convertMutation.mutate()} disabled={convertMutation.isPending}>
                <Package className="w-4 h-4 mr-2" />
                Convert to GRN
              </Button>
            )}
            {canUpdate && !po.isGrnCreated && (
              <Button variant="destructive" onClick={() => setDeleteDialogOpen(true)}>
                <Trash2 className="w-4 h-4 mr-2" />
                Delete
              </Button>
            )}
          </div>
        ) : null
      }
    >
      {isLoading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : !po ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">Purchase order not found.</CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <StatusBadge status={po.status} isGrnCreated={po.isGrnCreated} />
            <span className="text-sm text-muted-foreground">
              {totalBags} bag(s) total · Warehouse: {po.warehouse?.name ?? '—'}
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">LANWA Cement Purchase Order</CardTitle>
            </CardHeader>
            <CardContent>
              <LanwaPurchaseOrderForm
                form={form}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
                readOnly={!editable}
                warehouses={whList}
              />
            </CardContent>
          </Card>

          {po.lineItems && po.lineItems.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">System line items (for GRN)</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="text-sm space-y-1">
                  {po.lineItems.map((l) => (
                    <li key={l.id}>
                      {l.product?.code} — {l.product?.name}: {Number(l.orderedQuantity)} bags
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete purchase order?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the PO. Only allowed when no GRN has been created.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => deleteMutation.mutate()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={completeDialogOpen} onOpenChange={setCompleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark as completed?</AlertDialogTitle>
            <AlertDialogDescription>
              The order will be locked for editing. You can then convert it to a GRN when goods arrive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => completeMutation.mutate()}>Complete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageLayout>
  );
}
