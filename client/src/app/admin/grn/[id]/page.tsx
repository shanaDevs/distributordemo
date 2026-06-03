'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
import { useCan } from '@/hooks/useCan';
import { grnApi, productsApi } from '@/lib/api';
import type { GRNLineItem } from '@/lib/api/grn';
import type { ProductItem } from '@/lib/api/products';
import { toast } from 'sonner';
import { formatAmount } from '@/lib/format-amount';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { Plus, Save, RotateCcw, CheckCircle2, Package } from 'lucide-react';

type DraftLine = {
  productId: number;
  orderedQuantity: number;
  receivedQuantity: number;
  unitPrice: number;
  mrp: number;
  costing: number;
  selling: number;
  product?: { id: number; name: string; mrp?: number; costing?: number; selling?: number };
};

function formatMoney(v: number) {
  return formatAmount(v, 4);
}

function toNum(x: string | number | undefined): number {
  if (x === undefined || x === null) return 0;
  const n = typeof x === 'number' ? x : parseFloat(String(x));
  return Number.isNaN(n) ? 0 : n;
}

export default function GRNDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const id = typeof params.id === 'string' ? params.id : undefined;
  const canUpdate = useCan('grn', 'update');

  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [linePage, setLinePage] = useState(1);
  const [linePageSize, setLinePageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const { data: grn, isLoading } = useQuery({
    queryKey: ['grn', 'detail', id],
    queryFn: () => grnApi.getById(id!),
    enabled: !!id,
  });

  const { data: productsData } = useQuery({
    queryKey: ['products', 'all'],
    queryFn: () => productsApi.list({ limit: 500 }),
  });
  const products = productsData?.items ?? [];

  useEffect(() => {
    if (!grn?.lineItems) return;
    setDraftLines(
      grn.lineItems.map((l: GRNLineItem) => ({
        productId: l.productId,
        orderedQuantity: Number(l.orderedQuantity),
        receivedQuantity: Number(l.receivedQuantity),
        unitPrice: toNum(l.unitPrice),
        mrp: toNum(l.mrp ?? l.product?.mrp),
        costing: toNum(l.costing ?? l.product?.costing),
        selling: toNum(l.selling ?? l.product?.selling),
        product: l.product
          ? {
              id: l.product.id,
              name: l.product.name,
              mrp: toNum(l.product.mrp),
              costing: toNum(l.product.costing),
              selling: toNum(l.product.selling),
            }
          : undefined,
      }))
    );
  }, [grn?.id, grn?.lineItems]);

  const saveLinesMutation = useMutation({
    mutationFn: () =>
      grnApi.setLines(
        id!,
        draftLines.map((l) => ({
          productId: l.productId,
          orderedQuantity: l.orderedQuantity,
          receivedQuantity: l.receivedQuantity,
          unitPrice: l.costing || l.unitPrice,
          mrp: l.mrp,
          costing: l.costing,
          selling: l.selling,
        }))
      ),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['grn'] });
      if (updated?.lineItems) {
        setDraftLines(
          updated.lineItems.map((l: GRNLineItem) => ({
            productId: l.productId,
            orderedQuantity: Number(l.orderedQuantity),
            receivedQuantity: Number(l.receivedQuantity),
            unitPrice: toNum(l.unitPrice),
            mrp: toNum(l.mrp ?? l.product?.mrp),
            costing: toNum(l.costing ?? l.product?.costing),
            selling: toNum(l.selling ?? l.product?.selling),
            product: l.product
              ? {
                  id: l.product.id,
                  name: l.product.name,
                  mrp: toNum(l.product.mrp),
                  costing: toNum(l.product.costing),
                  selling: toNum(l.product.selling),
                }
              : undefined,
          }))
        );
      }
      toast.success('Items saved');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to save items'),
  });

  const revokeMutation = useMutation({
    mutationFn: () => grnApi.revoke(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['grn'] });
      toast.success('GRN revoked');
      router.push('/admin/grn');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to revoke'),
  });

  const applyMutation = useMutation({
    mutationFn: async () => {
      if (draftLines.length > 0) {
        await grnApi.setLines(
          id!,
          draftLines.map((l) => ({
            productId: l.productId,
            orderedQuantity: l.orderedQuantity,
            receivedQuantity: l.receivedQuantity,
            unitPrice: l.unitPrice,
            mrp: l.mrp,
            costing: l.costing,
            selling: l.selling,
          }))
        );
      }
      return grnApi.complete(
        id!,
        draftLines.map((l) => ({
          productId: l.productId,
          orderedQuantity: l.orderedQuantity,
          receivedQuantity: l.receivedQuantity,
          unitPrice: l.costing || l.unitPrice,
          mrp: l.mrp,
          costing: l.costing,
          selling: l.selling,
        })),
      );
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['grn'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      const payable = (data as { supplierPayable?: { amount?: number } })?.supplierPayable?.amount;
      toast.success(
        payable != null && payable > 0
          ? `GRN completed — LANWA payable ${formatAmount(payable)} recorded as expense`
          : 'GRN completed',
      );
      router.push('/admin/grn');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to apply'),
  });

  const addLine = () => {
    const firstProduct = products[0];
    if (!firstProduct) return;
    setDraftLines((prev) => [
      ...prev,
      {
        productId: firstProduct.id,
        orderedQuantity: 0,
        receivedQuantity: 0,
        unitPrice: toNum(firstProduct.costing),
        mrp: toNum(firstProduct.mrp),
        costing: toNum(firstProduct.costing),
        selling: toNum(firstProduct.selling),
        product: {
          id: firstProduct.id,
          name: firstProduct.name,
          mrp: toNum(firstProduct.mrp),
          costing: toNum(firstProduct.costing),
          selling: toNum(firstProduct.selling),
        },
      },
    ]);
  };

  const updateLine = (index: number, field: 'productId' | 'orderedQuantity' | 'receivedQuantity' | 'unitPrice' | 'mrp' | 'costing' | 'selling', value: number) => {
    if (field === 'productId') {
      const product = products.find((p: ProductItem) => p.id === value);
      setDraftLines((prev) =>
        prev.map((l, i) =>
          i === index
            ? {
                ...l,
                productId: value,
                unitPrice: product ? toNum(product.costing) : l.unitPrice,
                mrp: product ? toNum(product.mrp) : l.mrp,
                costing: product ? toNum(product.costing) : l.costing,
                selling: product ? toNum(product.selling) : l.selling,
                product: product
                  ? { id: product.id, name: product.name, mrp: toNum(product.mrp), costing: toNum(product.costing), selling: toNum(product.selling) }
                  : undefined,
              }
            : l
        )
      );
    } else {
      setDraftLines((prev) =>
        prev.map((l, i) => {
          if (i !== index) return l;
          const next = { ...l, [field]: value };
          if (field === 'costing') {
            next.unitPrice = value;
          }
          return next;
        }),
      );
    }
  };

  const supplierPayablePreview = draftLines.reduce(
    (s, l) => s + Number(l.receivedQuantity || 0) * Number(l.costing || l.unitPrice || 0),
    0,
  );

  const paginatedLines = useMemo(
    () => paginateClient(draftLines, linePage, linePageSize),
    [draftLines, linePage, linePageSize],
  );

  const removeLine = (index: number) => {
    setDraftLines((prev) => prev.filter((_, i) => i !== index));
  };

  const isPending = grn?.status === 'Pending';

  if (!id) {
    return (
      <PageLayout title="GRN" breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'GRN', href: '/admin/grn' }, { label: 'Detail' }]}>
        <p className="text-slate-500">Invalid GRN.</p>
      </PageLayout>
    );
  }

  if (isLoading || !grn) {
    return (
      <PageLayout title="GRN" breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'GRN', href: '/admin/grn' }, { label: 'Detail' }]}>
        <p className="text-slate-500">Loading…</p>
      </PageLayout>
    );
  }

  return (
    <PageLayout
      title={`GRN: ${grn.grnNumber}`}
      breadcrumbs={[
        { label: 'Admin', href: '/admin' },
        { label: 'GRN', href: '/admin/grn' },
        { label: grn.grnNumber },
      ]}
    >
      <Card className="mb-6 overflow-hidden border-slate-200/80 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/60">
          <CardTitle className="text-base font-semibold text-slate-800 flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-600" />
            GRN details
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-5 grid gap-4 sm:grid-cols-2 md:grid-cols-4">
          <div className="rounded-lg bg-white px-3 py-2.5 border border-slate-100 shadow-sm">
            <Label className="text-slate-500 text-xs font-medium uppercase tracking-wider">GRN number</Label>
            <p className="font-mono font-semibold text-slate-800 mt-0.5">{grn.grnNumber}</p>
          </div>
          <div className="rounded-lg bg-white px-3 py-2.5 border border-slate-100 shadow-sm">
            <Label className="text-slate-500 text-xs font-medium uppercase tracking-wider">Warehouse</Label>
            <p className="text-slate-800 font-medium mt-0.5">{grn.warehouse?.name ?? '—'}</p>
          </div>
          <div className="rounded-lg bg-white px-3 py-2.5 border border-slate-100 shadow-sm">
            <Label className="text-slate-500 text-xs font-medium uppercase tracking-wider">From PO</Label>
            <p className="text-slate-800 font-medium mt-0.5">{grn.purchaseOrderId ? `#${grn.purchaseOrderId}` : '—'}</p>
          </div>
          <div className="rounded-lg bg-white px-3 py-2.5 border border-slate-100 shadow-sm">
            <Label className="text-slate-500 text-xs font-medium uppercase tracking-wider">GRN date</Label>
            <p className="text-slate-800 font-medium mt-0.5">{grn.grnDate ?? '—'}</p>
          </div>
        </CardContent>
      </Card>

      <Card className="mb-6 overflow-hidden border-slate-200/80 shadow-sm bg-gradient-to-br from-white to-slate-50/50">
        <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100 bg-slate-50/60">
          <CardTitle className="text-base font-semibold text-slate-800">Line items</CardTitle>
          {isPending && canUpdate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addLine}
              className="border-emerald-200 bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-300 focus-visible:ring-emerald-500/50"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Add item
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto rounded-b-lg">
            <Table>
              <TableHeader>
                <TableRow className="border-b border-slate-200 bg-slate-50/80 hover:bg-slate-50/80">
                  <TableHead className="font-semibold text-slate-700 py-3.5 pl-5">Product</TableHead>
                  <TableHead className="w-24 text-right font-semibold text-slate-700 py-3.5">PO Qty</TableHead>
                  <TableHead className="w-28 font-semibold text-slate-700 py-3.5">GRN Qty</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700 py-3.5 w-28">MRP</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700 py-3.5 w-28">Cost (pay LANWA)</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700 py-3.5 w-28">Selling</TableHead>
                  {isPending && canUpdate && <TableHead className="w-14 py-3.5" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {draftLines.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-slate-500 py-14 px-5 border-0"
                    >
                      <Package className="w-10 h-10 mx-auto mb-3 text-slate-300" />
                      <p className="font-medium text-slate-600">No line items yet</p>
                      <p className="text-sm mt-1">
                        {isPending && canUpdate ? 'Click “Add item” to add products to this GRN.' : ''}
                      </p>
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedLines.items.map((line, localIdx) => {
                    const i = (paginatedLines.startIndex || 1) - 1 + localIdx;
                    return (
                    <TableRow
                      key={i}
                      className="border-b border-slate-100 hover:bg-emerald-50/30 transition-colors"
                    >
                      <TableCell className="pl-5 py-3">
                        {isPending && canUpdate ? (
                          <Select
                            value={String(line.productId)}
                            onValueChange={(v) => updateLine(i, 'productId', parseInt(v, 10))}
                          >
                            <SelectTrigger className="w-full max-w-[220px] rounded-lg border-slate-200 bg-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400">
                              <SelectValue placeholder="Select product" />
                            </SelectTrigger>
                            <SelectContent>
                              {products.map((p: ProductItem) => (
                                <SelectItem key={p.id} value={String(p.id)}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="font-medium text-slate-800">{line.product?.name ?? line.productId}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium text-slate-700 py-3">
                        {line.orderedQuantity}
                      </TableCell>
                      <TableCell className="py-3">
                        {isPending && canUpdate ? (
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.receivedQuantity}
                            onChange={(e) => updateLine(i, 'receivedQuantity', parseFloat(e.target.value) || 0)}
                            className="w-24 rounded-lg border-slate-200 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 h-9"
                          />
                        ) : (
                          <span className="tabular-nums font-medium text-slate-700">{line.receivedQuantity}</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3">
                        {isPending && canUpdate ? (
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.mrp}
                            onChange={(e) => updateLine(i, 'mrp', parseFloat(e.target.value) || 0)}
                            className="w-24 text-right rounded-lg border-slate-200 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 h-9"
                          />
                        ) : (
                          <span className="tabular-nums text-slate-700">{formatMoney(line.mrp)}</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3">
                        {isPending && canUpdate ? (
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.costing}
                            onChange={(e) => updateLine(i, 'costing', parseFloat(e.target.value) || 0)}
                            className="w-24 text-right rounded-lg border-slate-200 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 h-9"
                          />
                        ) : (
                          <span className="tabular-nums text-slate-700">{formatMoney(line.costing)}</span>
                        )}
                      </TableCell>
                      <TableCell className="py-3">
                        {isPending && canUpdate ? (
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            value={line.selling}
                            onChange={(e) => updateLine(i, 'selling', parseFloat(e.target.value) || 0)}
                            className="w-24 text-right rounded-lg border-slate-200 focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-400 h-9"
                          />
                        ) : (
                          <span className="tabular-nums text-slate-700">{formatMoney(line.selling)}</span>
                        )}
                      </TableCell>
                      {isPending && canUpdate && (
                        <TableCell className="py-3 pr-5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => removeLine(i)}
                            className="h-8 w-8 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            ×
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
          {draftLines.length > 0 && (
            <TablePagination
              page={linePage}
              pageSize={linePageSize}
              totalItems={draftLines.length}
              onPageChange={setLinePage}
              onPageSizeChange={(s) => {
                setLinePageSize(s);
                setLinePage(1);
              }}
              className="px-4"
            />
          )}
          {isPending && canUpdate && draftLines.length > 0 && (
            <div className="p-4 border-t border-slate-100 bg-slate-50/40">
              <Button
                onClick={() => saveLinesMutation.mutate()}
                disabled={saveLinesMutation.isPending}
                className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm focus:ring-2 focus:ring-emerald-500/50"
              >
                <Save className="w-4 h-4 mr-2" />
                Save items
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isPending && canUpdate && draftLines.length > 0 && (
        <Card className="mb-4 border-amber-200/80 bg-amber-50/40 shadow-sm">
          <CardContent className="py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-amber-900">LANWA supplier payable (on Apply)</p>
              <p className="text-xs text-amber-800/80 mt-0.5">
                Based on received qty × cost. Books P&amp;L expense and increases LANWA outstanding.
              </p>
            </div>
            <p className="text-xl font-bold tabular-nums text-amber-950">
              {formatMoney(supplierPayablePreview)}
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-between items-center gap-4 pt-2">
        <div>
          {isPending && canUpdate && (
            <Button
              variant="outline"
              onClick={() => revokeMutation.mutate()}
              disabled={revokeMutation.isPending}
              className="border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Revoke
            </Button>
          )}
        </div>
        <div>
          {isPending && canUpdate && (
            <Button
              onClick={() => applyMutation.mutate()}
              disabled={applyMutation.isPending || supplierPayablePreview <= 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm focus:ring-2 focus:ring-emerald-500/50"
            >
              <CheckCircle2 className="w-4 h-4 mr-2" />
              Apply &amp; book expense
            </Button>
          )}
        </div>
      </div>
    </PageLayout>
  );
}
