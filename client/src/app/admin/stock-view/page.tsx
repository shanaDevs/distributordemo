'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PackageOpen, BarChart3, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { stockApi, warehousesApi, productsApi } from '@/lib/api';
import { formatAmount } from '@/lib/format-amount';

function formatMoney(v: number | string | undefined) {
  return formatAmount(Number(v ?? 0));
}

function formatQty(v: number | string | undefined) {
  const n = Number(v ?? 0);
  return n.toLocaleString('en-LK', { maximumFractionDigits: 2 });
}

function ledgerTypeBadge(type: string) {
  if (type === 'IN') return <Badge className="bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400 border-0">IN</Badge>;
  if (type === 'ALLOCATED') return <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400 border-0">ALLOCATED</Badge>;
  if (type === 'SOLD') return <Badge className="bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400 border-0">SOLD</Badge>;
  return <Badge variant="outline">{type}</Badge>;
}

function CurrentStockTab() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [warehouseId, setWarehouseId] = useState('');

  const { data: warehouses } = useQuery({ queryKey: ['warehouses'], queryFn: () => warehousesApi.list() });
  const { data: listData, isLoading } = useQuery({
    queryKey: ['stock', 'availability', page, pageSize, warehouseId],
    queryFn: () => stockApi.availability({ page, limit: resolveApiLimit(pageSize), warehouseId: warehouseId || undefined }),
  });

  const items = listData?.items ?? [];

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-foreground">Current Stock Levels</CardTitle>
        <Select value={warehouseId || 'all'} onValueChange={(v) => { setWarehouseId(v === 'all' ? '' : v); setPage(1); }}>
          <SelectTrigger className="w-[200px]">
            <SelectValue placeholder="All Warehouses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Warehouses</SelectItem>
            {(warehouses ?? []).map((w) => (
              <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {isLoading ? <TableSkeleton rows={6} cols={6} /> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Product Name</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead className="text-right">Unit Cost</TableHead>
                <TableHead className="text-right">Total Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No stock data found</TableCell>
                </TableRow>
              ) : items.map((item) => {
                const qty = Number(item.quantity ?? 0);
                const unitCost = Number(item.product?.costing ?? 0);
                const totalValue = qty * unitCost;
                return (
                  <TableRow key={item.id} className="border-border">
                    <TableCell className="font-mono text-xs text-muted-foreground">{item.product?.code ?? '—'}</TableCell>
                    <TableCell className="font-medium">{item.product?.name ?? item.productId}</TableCell>
                    <TableCell>{item.warehouse?.name ?? '—'}</TableCell>
                    <TableCell className={`text-right font-semibold ${qty === 0 ? 'text-destructive' : ''}`}>
                      {formatQty(qty)}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">{formatMoney(unitCost)}</TableCell>
                    <TableCell className="text-right font-medium">{formatMoney(totalValue)}</TableCell>
                  </TableRow>
                );
              })}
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
  );
}

function StockMovementTab() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');

  const { data: warehouses } = useQuery({ queryKey: ['warehouses'], queryFn: () => warehousesApi.list() });
  const { data: products } = useQuery({ queryKey: ['products', 'all'], queryFn: () => productsApi.list({ page: 1, limit: 500 }) });
  const { data: listData, isLoading } = useQuery({
    queryKey: ['stock', 'ledger', page, pageSize, warehouseId, productId],
    queryFn: () => stockApi.ledger({ page, limit: resolveApiLimit(pageSize), warehouseId: warehouseId || undefined, productId: productId || undefined }),
  });

  const items = listData?.items ?? [];

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center gap-3 justify-between flex-wrap">
        <CardTitle className="text-foreground">Stock Movement Ledger</CardTitle>
        <div className="flex gap-2 flex-wrap">
          <Select value={warehouseId || 'all'} onValueChange={(v) => { setWarehouseId(v === 'all' ? '' : v); setPage(1); }}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="All Warehouses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Warehouses</SelectItem>
              {(warehouses ?? []).map((w) => (
                <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={productId || 'all'} onValueChange={(v) => { setProductId(v === 'all' ? '' : v); setPage(1); }}>
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="All Products" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Products</SelectItem>
              {(products?.items ?? []).map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? <TableSkeleton rows={6} cols={6} /> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Warehouse</TableHead>
                <TableHead className="text-right">Quantity</TableHead>
                <TableHead>Reference</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-8">No movement records found</TableCell>
                </TableRow>
              ) : items.map((item) => {
                const isOut = item.type === 'SOLD' || item.type === 'ALLOCATED';
                return (
                  <TableRow key={item.id} className="border-border">
                    <TableCell className="text-muted-foreground text-sm whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString('en-LK')}
                    </TableCell>
                    <TableCell>{ledgerTypeBadge(item.type)}</TableCell>
                    <TableCell className="font-medium">{item.product?.name ?? item.productId}</TableCell>
                    <TableCell className="text-muted-foreground">{item.warehouse?.name ?? item.warehouseId}</TableCell>
                    <TableCell className={`text-right font-semibold ${isOut ? 'text-destructive' : 'text-green-600 dark:text-green-400'}`}>
                      {isOut ? '-' : '+'}{formatQty(Math.abs(Number(item.quantity)))}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {item.referenceType ? `${item.referenceType}${item.referenceId ? ` #${item.referenceId}` : ''}` : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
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
  );
}

export default function StockViewPage() {
  const { data: summary } = useQuery({ queryKey: ['stock', 'summary'], queryFn: () => stockApi.summary() });

  return (
    <PageTransition>
      <PageLayout
        title="Stock View"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Inventory' }, { label: 'Stock View' }]}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Stock Value</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-7 h-7 text-primary" />
                <span className="text-2xl font-bold text-foreground">
                  {summary?.totalStockValue != null ? formatMoney(summary.totalStockValue) : '—'}
                </span>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Transactions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-7 h-7 text-primary" />
                <span className="text-2xl font-bold text-foreground">
                  {summary?.transactionCount != null ? summary.transactionCount.toLocaleString() : '—'}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="current-stock">
          <TabsList className="mb-4">
            <TabsTrigger value="current-stock">
              <PackageOpen className="w-4 h-4" />
              Current Stock
            </TabsTrigger>
            <TabsTrigger value="stock-movement">
              <TrendingUp className="w-4 h-4" />
              Stock Movement
            </TabsTrigger>
          </TabsList>

          <TabsContent value="current-stock">
            <CurrentStockTab />
          </TabsContent>

          <TabsContent value="stock-movement">
            <StockMovementTab />
          </TabsContent>
        </Tabs>
      </PageLayout>
    </PageTransition>
  );
}
