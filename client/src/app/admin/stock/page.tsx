'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Eye, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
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
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { stockApi, warehousesApi } from '@/lib/api';
import type { StockTransactionItem } from '@/lib/api/stock';
import { formatAmount } from '@/lib/format-amount';

function formatMoney(v: number) {
  return formatAmount(v);
}

export default function StockPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [warehouseId, setWarehouseId] = useState<string>('');
  const [detailTx, setDetailTx] = useState<StockTransactionItem | null>(null);

  const { data: summary } = useQuery({ queryKey: ['stock', 'summary'], queryFn: () => stockApi.summary() });
  const { data: warehouses } = useQuery({ queryKey: ['warehouses'], queryFn: () => warehousesApi.list() });
  const { data: listData, isLoading } = useQuery({
    queryKey: ['stock', 'list', page, pageSize, warehouseId],
    queryFn: () => stockApi.list({ page, limit: resolveApiLimit(pageSize), warehouseId: warehouseId || undefined }),
  });

  const { data: detailData } = useQuery({
    queryKey: ['stock', 'detail', detailTx?.id],
    queryFn: () => stockApi.getById(detailTx!.id),
    enabled: !!detailTx?.id,
  });
  const txDetail = detailData ?? detailTx;

  const items = listData?.items ?? [];

  return (
    <PageTransition>
      <PageLayout
        title="Stock Ledger"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Inventory' }, { label: 'Stock Ledger' }]}
      >
        <Card className="mb-4 border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Stock Value</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-8 h-8 text-primary" />
              <span className="text-2xl font-bold text-foreground">{summary?.totalStockValue != null ? formatMoney(summary.totalStockValue) : '—'}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-foreground">Stock transactions</CardTitle>
          <Select value={warehouseId || 'all'} onValueChange={(v) => { setWarehouseId(v === 'all' ? '' : v); setPage(1); }}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Warehouse" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All warehouses</SelectItem>
              {(warehouses ?? []).map((w) => (
                <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {isLoading ? <TableSkeleton rows={5} cols={4} /> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Warehouse</TableHead>
                  <TableHead>Reference</TableHead>
                  <TableHead className="w-[80px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((tx) => (
                  <TableRow key={tx.id} className="cursor-pointer hover:bg-muted/50 border-border" onClick={() => setDetailTx(tx)}>
                    <TableCell>{tx.transactionDate ? new Date(tx.transactionDate).toLocaleDateString() : '—'}</TableCell>
                    <TableCell>{tx.warehouse?.name ?? '—'}</TableCell>
                    <TableCell>{tx.referenceType} #{tx.referenceId ?? '—'}</TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Button variant="ghost" size="sm" onClick={() => setDetailTx(tx)}>View</Button>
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

      <Sheet open={!!detailTx} onOpenChange={(open) => !open && setDetailTx(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          <SheetHeader><SheetTitle>Transaction #{txDetail?.id}</SheetTitle></SheetHeader>
          {txDetail && (
            <div className="grid gap-4 py-4">
              <div><span className="text-slate-500">Warehouse</span><p>{txDetail.warehouse?.name}</p></div>
              <div><span className="text-slate-500">Reference</span><p>{txDetail.referenceType} #{txDetail.referenceId ?? '—'}</p></div>
              <div><span className="text-slate-500">Date</span><p>{txDetail.transactionDate ? new Date(txDetail.transactionDate).toLocaleString() : '—'}</p></div>
              <div><span className="text-slate-500">Details</span></div>
              <Table>
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Qty</TableHead><TableHead>Unit cost</TableHead></TableRow></TableHeader>
                <TableBody>
                  {(txDetail.details || []).map((d) => (
                    <TableRow key={d.id}>
                      <TableCell>{d.product?.name ?? d.productId}</TableCell>
                      <TableCell>{d.quantity}</TableCell>
                      <TableCell>{formatMoney(d.unitCost)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </SheetContent>
      </Sheet>
      </PageLayout>
    </PageTransition>
  );
}
