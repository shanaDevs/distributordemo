'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { useCan } from '@/hooks/useCan';
import { grnApi, warehousesApi, purchaseOrdersApi } from '@/lib/api';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { toast } from 'sonner';

function StatusBadge({ status }: { status: string }) {
  if (status === 'Pending') return <Badge className="bg-amber-100 text-amber-800 border-0">Pending</Badge>;
  if (status === 'Completed') return <Badge className="bg-emerald-100 text-emerald-800 border-0">Completed</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

export default function GRNPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const canCreate = useCan('grn', 'create');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({
    warehouseId: 0,
    purchaseOrderId: undefined as number | undefined,
    grnDate: new Date().toISOString().slice(0, 10),
  });

  const { data: summary } = useQuery({ queryKey: ['grn', 'summary'], queryFn: () => grnApi.summary() });
  const { data: warehouses } = useQuery({ queryKey: ['warehouses'], queryFn: () => warehousesApi.list() });
  const { data: pendingPOs } = useQuery({
    queryKey: ['purchase-orders', 'pending'],
    queryFn: () => purchaseOrdersApi.list({ status: 'Completed', limit: 200 }),
  });
  const { data: listData, isLoading } = useQuery({
    queryKey: ['grn', 'list', page, pageSize],
    queryFn: () => grnApi.list({ page, limit: resolveApiLimit(pageSize) }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      grnApi.create({
        warehouseId: form.warehouseId,
        purchaseOrderId: form.purchaseOrderId,
        grnDate: form.grnDate,
        lineItems: [],
      }),
    onSuccess: (grn) => {
      queryClient.invalidateQueries({ queryKey: ['grn'] });
      setFormOpen(false);
      setForm({ warehouseId: 0, purchaseOrderId: undefined, grnDate: new Date().toISOString().slice(0, 10) });
      toast.success('GRN created');
      if (grn?.id) router.push(`/admin/grn/${grn.id}`);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create GRN'),
  });

  const grns = listData?.items ?? [];
  const poList = pendingPOs?.items ?? [];

  return (
    <PageTransition>
      <PageLayout
      title="GRN"
      breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Inventory' }, { label: 'GRN' }]}
      actions={canCreate ? <Button onClick={() => setFormOpen(true)}><Plus className="w-4 h-4 mr-2" />Create GRN</Button> : null}
    >
      <div className="grid gap-4 md:grid-cols-2 mb-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-slate-500">Pending GRNs</CardTitle></CardHeader>
          <CardContent><div className="flex items-center gap-2"><span className="text-2xl font-bold">{summary?.pendingGRNs ?? 0}</span></div></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-slate-500">Completed GRNs</CardTitle></CardHeader>
          <CardContent><div className="flex items-center gap-2"><span className="text-2xl font-bold">{summary?.completedGRNs ?? 0}</span></div></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Goods Received Notes</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? <TableSkeleton rows={5} cols={6} /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>GRN #</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead>From PO</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {grns.map((g) => (
                  <TableRow
                    key={g.id}
                    className="cursor-pointer hover:bg-muted/50 border-border"
                    onClick={() => router.push(`/admin/grn/${g.id}`)}
                  >
                    <TableCell className="font-mono">{g.grnNumber}</TableCell>
                    <TableCell>{g.warehouse?.name ?? '—'}</TableCell>
                    <TableCell>{g.purchaseOrderId ? 'Yes' : '—'}</TableCell>
                    <TableCell><StatusBadge status={g.status} /></TableCell>
                    <TableCell>{g.grnDate ?? '—'}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="sm" onClick={() => router.push(`/admin/grn/${g.id}`)}>View</Button>
                    </TableCell>
                  </TableRow>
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

      <Sheet open={formOpen} onOpenChange={setFormOpen}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>Create GRN</SheetTitle></SheetHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label>Warehouse</Label>
              <Select value={form.warehouseId ? String(form.warehouseId) : ''} onValueChange={(v) => setForm((f) => ({ ...f, warehouseId: parseInt(v, 10) }))}>
                <SelectTrigger><SelectValue placeholder="Select warehouse" /></SelectTrigger>
                <SelectContent>
                  {(warehouses ?? []).map((w) => <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>From PO (optional)</Label>
              <Select value={form.purchaseOrderId != null ? String(form.purchaseOrderId) : 'none'} onValueChange={(v) => setForm((f) => ({ ...f, purchaseOrderId: v === 'none' ? undefined : parseInt(v, 10) }))}>
                <SelectTrigger><SelectValue placeholder="Select PO" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {poList.map((po: { id: number; orderNumber: string }) => (
                    <SelectItem key={po.id} value={String(po.id)}>{po.orderNumber}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>GRN date</Label>
              <Input type="date" value={form.grnDate} onChange={(e) => setForm((f) => ({ ...f, grnDate: e.target.value }))} />
            </div>
          </div>
          <SheetFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={() => createMutation.mutate()} disabled={createMutation.isPending || !form.warehouseId}>
              Create
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      </PageLayout>
    </PageTransition>
  );
}
