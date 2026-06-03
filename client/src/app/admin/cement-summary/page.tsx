'use client';

import { useState, useRef, useCallback, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Upload, FileSpreadsheet, Download, Filter, Trash2, RefreshCw,
  TrendingDown, Users, Receipt, AlertCircle, X,
  FileText, Table2, Search, Package, Eye, EyeOff,
  ArrowUpDown, Hash, SlidersHorizontal, BarChart3,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { PageTransition } from '@/components/motion';
import { cn } from '@/lib/utils';
import { formatAmount as fmt } from '@/lib/format-amount';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { toast } from 'sonner';
import { cementSummaryApi, type CementSummaryItem } from '@/lib/api/cementSummary';
import api from '@/lib/api/client';
import { COMPANY } from '@/lib/company';
import { Badge } from '@/components/ui/badge';
import { RepDonutChart } from '@/components/charts/rep-donut-chart';

const ALL_REPS = '__all__';
const CANONICAL_REPS = ['CEMENT SAHAN', 'CEMENT MISS', 'CEMENT DILAN'] as const;
const ALL_CUSTOMERS = '__all__';

type SortOption =
  | 'customer-asc'
  | 'customer-desc'
  | 'balance-desc'
  | 'balance-asc'
  | 'amount-desc'
  | 'amount-asc'
  | 'date-desc'
  | 'date-asc'
  | 'bill-asc'
  | 'bill-desc';

const SORT_LABELS: Record<SortOption, string> = {
  'customer-asc': 'Customer A → Z',
  'customer-desc': 'Customer Z → A',
  'balance-desc': 'Balance: High → Low',
  'balance-asc': 'Balance: Low → High',
  'amount-desc': 'Billed: High → Low',
  'amount-asc': 'Billed: Low → High',
  'date-desc': 'Date: Newest first',
  'date-asc': 'Date: Oldest first',
  'bill-asc': 'Bill No: A → Z',
  'bill-desc': 'Bill No: Z → A',
};

const REP_BADGE: Record<string, string> = {
  'CEMENT SAHAN': 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  'CEMENT MISS': 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  'CEMENT DILAN': 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  'CEMENT DILAN ': 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
};

function normalizeRepKey(rep: string | null | undefined): string {
  if (!rep) return 'Unassigned';
  const lower = rep.trim().toLowerCase();
  if (lower.includes('sahan')) return 'CEMENT SAHAN';
  if (lower.includes('miss')) return 'CEMENT MISS';
  if (lower.includes('dilan')) return 'CEMENT DILAN';
  return rep.trim();
}

function repBadge(rep: string | null) {
  const key = rep?.trim() || '';
  const cls = key ? (REP_BADGE[key] || 'bg-gray-500/10 text-gray-600 border-gray-500/20') : 'bg-gray-100 text-gray-400 border-gray-200';
  return (
    <span className={cn('inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border', cls)}>
      {key || '—'}
    </span>
  );
}

function parseDateKey(d: string | null | undefined) {
  if (!d) return 0;
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d.trim());
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
  return new Date(d).getTime() || 0;
}

function compareItems(a: CementSummaryItem, b: CementSummaryItem, sortBy: SortOption) {
  switch (sortBy) {
    case 'customer-asc':
      return a.customerName.localeCompare(b.customerName);
    case 'customer-desc':
      return b.customerName.localeCompare(a.customerName);
    case 'balance-desc':
      return Number(b.balance) - Number(a.balance);
    case 'balance-asc':
      return Number(a.balance) - Number(b.balance);
    case 'amount-desc':
      return Number(b.totalAmount) - Number(a.totalAmount);
    case 'amount-asc':
      return Number(a.totalAmount) - Number(b.totalAmount);
    case 'date-desc':
      return parseDateKey(b.reportDate) - parseDateKey(a.reportDate);
    case 'date-asc':
      return parseDateKey(a.reportDate) - parseDateKey(b.reportDate);
    case 'bill-asc':
      return String(a.billNo || '').localeCompare(String(b.billNo || ''));
    case 'bill-desc':
      return String(b.billNo || '').localeCompare(String(a.billNo || ''));
    default:
      return 0;
  }
}

function DropZone({ onFile }: { onFile: (f: File) => void }) {
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDrag(false);
      const file = e.dataTransfer.files?.[0];
      if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
        onFile(file);
      } else {
        toast.error('Please drop an .xlsx or .xls file');
      }
    },
    [onFile]
  );

  return (
    <div
      className={cn(
        'relative flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-8 transition-all cursor-pointer',
        drag ? 'border-primary bg-primary/5 scale-[1.01]' : 'border-border hover:border-primary/50 hover:bg-muted/30'
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={onDrop}
      onClick={() => inputRef.current?.click()}
    >
      <div
        className={cn(
          'w-14 h-14 rounded-2xl flex items-center justify-center transition-colors',
          drag ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
        )}
      >
        <FileSpreadsheet className="w-7 h-7" />
      </div>
      <div className="text-center">
        <p className="text-sm font-semibold text-foreground">Drop your Excel file here</p>
        <p className="text-xs text-muted-foreground mt-1">or click to browse — .xlsx / .xls supported</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  sub?: string;
  color: string;
}) {
  return (
    <Card className="border-border/60 bg-card/80 backdrop-blur-sm overflow-hidden shadow-sm">
      <CardContent className="p-4 flex items-start gap-3">
        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', color)}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">{label}</p>
          <p className="text-lg font-black text-foreground mt-0.5 truncate">{value}</p>
          {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export default function CementSummaryPage() {
  const queryClient = useQueryClient();

  const [salesRep, setSalesRep] = useState<string>(ALL_REPS);
  const activeSalesRep = salesRep === ALL_REPS ? undefined : salesRep;
  const [customerSearch, setCustomerSearch] = useState('');
  const [billSearch, setBillSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<string>(ALL_CUSTOMERS);
  const [sortBy, setSortBy] = useState<SortOption>('balance-desc');
  const [minBalance, setMinBalance] = useState('');
  const [maxBalance, setMaxBalance] = useState('');
  const [selectedBatch, setSelectedBatch] = useState<string>('');
  const [balanceOnly, setBalanceOnly] = useState(false);
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<string | null>(null);
  const [tablePage, setTablePage] = useState(1);
  const [tablePageSize, setTablePageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const filterDesc = useMemo(() => {
    const parts: string[] = [];
    if (selectedBatch) parts.push(selectedBatch);
    if (activeSalesRep) parts.push(`Rep: ${activeSalesRep}`);
    if (selectedCustomer !== ALL_CUSTOMERS) parts.push(`Customer: ${selectedCustomer}`);
    if (customerSearch) parts.push(`Search: ${customerSearch}`);
    if (billSearch) parts.push(`Bill: ${billSearch}`);
    if (minBalance) parts.push(`Min: ${minBalance}`);
    if (maxBalance) parts.push(`Max: ${maxBalance}`);
    if (balanceOnly) parts.push('Outstanding only');
    parts.push(SORT_LABELS[sortBy]);
    return parts.join(' · ') || 'All records';
  }, [activeSalesRep, customerSearch, billSearch, selectedCustomer, selectedBatch, balanceOnly, minBalance, maxBalance, sortBy]);

  const { data: batchData = [] } = useQuery({
    queryKey: ['cement-batches'],
    queryFn: () => cementSummaryApi.getBatches(),
  });

  const { data: stats } = useQuery({
    queryKey: ['cement-stats', salesRep, selectedBatch, balanceOnly],
    queryFn: () =>
      cementSummaryApi.getStats({
        salesRep: activeSalesRep,
        importBatch: selectedBatch || undefined,
        balanceOnly,
      }),
  });

  const { data: listData, isLoading: listLoading } = useQuery({
    queryKey: ['cement-list', salesRep, selectedBatch, balanceOnly],
    queryFn: () =>
      cementSummaryApi.list({
        salesRep: activeSalesRep,
        importBatch: selectedBatch || undefined,
        balanceOnly,
        limit: 1000,
      }),
  });

  /** Full list for rep summary row (not filtered by sales rep). */
  const { data: listDataAll } = useQuery({
    queryKey: ['cement-list', 'all-reps', selectedBatch, balanceOnly],
    queryFn: () =>
      cementSummaryApi.list({
        importBatch: selectedBatch || undefined,
        balanceOnly,
        limit: 1000,
      }),
  });

  const items = listData?.items ?? [];
  const itemsForRepSummary = listDataAll?.items ?? items;

  const customerOptions = useMemo(() => {
    const names = new Set<string>();
    items.forEach((r) => names.add(r.customerName));
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredItems = useMemo(() => {
    let rows = [...items];

    if (customerSearch.trim()) {
      const q = customerSearch.trim().toLowerCase();
      rows = rows.filter((r) => r.customerName.toLowerCase().includes(q));
    }
    if (selectedCustomer !== ALL_CUSTOMERS) {
      rows = rows.filter((r) => r.customerName === selectedCustomer);
    }
    if (billSearch.trim()) {
      const q = billSearch.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          String(r.billNo || '').toLowerCase().includes(q) ||
          String(r.invoiceNo || '').toLowerCase().includes(q) ||
          String(r.billNo || '').toLowerCase() === q
      );
    }
    if (minBalance.trim()) {
      const min = Number(minBalance);
      if (!isNaN(min)) rows = rows.filter((r) => Number(r.balance) >= min);
    }
    if (maxBalance.trim()) {
      const max = Number(maxBalance);
      if (!isNaN(max)) rows = rows.filter((r) => Number(r.balance) <= max);
    }

    rows.sort((a, b) => compareItems(a, b, sortBy));
    return rows;
  }, [items, customerSearch, selectedCustomer, billSearch, minBalance, maxBalance, sortBy]);

  const totalBalance = useMemo(() => filteredItems.reduce((s, r) => s + Number(r.balance || 0), 0), [filteredItems]);
  const totalAmount = useMemo(() => filteredItems.reduce((s, r) => s + Number(r.totalAmount || 0), 0), [filteredItems]);
  const totalReceived = useMemo(() => filteredItems.reduce((s, r) => s + Number(r.receivedAmount || 0), 0), [filteredItems]);
  const uniqueCustomers = useMemo(() => new Set(filteredItems.map((r) => r.customerName)).size, [filteredItems]);

  const topCustomers = useMemo(() => {
    const map = new Map<string, { customerName: string; salesRep: string; totalBalance: number }>();
    for (const r of filteredItems) {
      const bal = Number(r.balance || 0);
      if (bal <= 0) continue;
      const cur = map.get(r.customerName) || {
        customerName: r.customerName,
        salesRep: r.salesRep || '—',
        totalBalance: 0,
      };
      cur.totalBalance += bal;
      if (r.salesRep) cur.salesRep = r.salesRep;
      map.set(r.customerName, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => b.totalBalance - a.totalBalance)
      .slice(0, 8);
  }, [filteredItems]);

  const repSummaryRows = useMemo(() => {
    type Row = {
      salesRep: string;
      billCount: number;
      customerCount: number;
      totalBalance: number;
    };
    const map = new Map<string, Row & { customers: Set<string> }>();
    for (const name of CANONICAL_REPS) {
      map.set(name, {
        salesRep: name,
        billCount: 0,
        customerCount: 0,
        totalBalance: 0,
        customers: new Set(),
      });
    }
    for (const row of itemsForRepSummary) {
      const key = normalizeRepKey(row.salesRep);
      if (!map.has(key)) continue;
      const agg = map.get(key)!;
      agg.billCount += 1;
      agg.totalBalance += Number(row.balance) || 0;
      agg.customers.add(row.customerName);
    }
    return CANONICAL_REPS.map((name) => {
      const agg = map.get(name)!;
      return {
        salesRep: name,
        billCount: agg.billCount,
        customerCount: agg.customers.size,
        totalBalance: agg.totalBalance,
      };
    });
  }, [itemsForRepSummary]);

  const repChartSegments = useMemo(() => {
    const totals = new Map<string, number>();
    for (const name of CANONICAL_REPS) totals.set(name, 0);
    for (const row of filteredItems) {
      const key = normalizeRepKey(row.salesRep);
      if (totals.has(key)) totals.set(key, (totals.get(key) || 0) + Number(row.balance || 0));
    }
    return CANONICAL_REPS.map((name) => ({
      label: name,
      value: totals.get(name) || 0,
    }));
  }, [filteredItems]);

  const importMutation = useMutation({
    mutationFn: ({ file, batch }: { file: File; batch: string }) =>
      cementSummaryApi.import(file, batch, false),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['cement-list'] });
      queryClient.invalidateQueries({ queryKey: ['cement-stats'] });
      queryClient.invalidateQueries({ queryKey: ['cement-batches'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['financial-ledger'] });
      if (data.data.batch) setSelectedBatch(data.data.batch);

      const orders = data.data.orders;
      if (orders) {
        const parts = [
          `${data.data.total} records imported into "${data.data.batch}"`,
          `${(orders.updated ?? 0) > 0 ? `${orders.updated} invoice(s) updated` : ''}`,
          `${orders.created ?? 0} invoice${(orders.created ?? 0) !== 1 ? 's' : ''} created`,
          (orders.customersCreated ?? 0) > 0
            ? `${orders.customersCreated} customer${(orders.customersCreated ?? 0) !== 1 ? 's' : ''} auto-created`
            : null,
          (orders.skipped ?? 0) > 0 ? `${orders.skipped} duplicate${(orders.skipped ?? 0) !== 1 ? 's' : ''} skipped` : null,
          (orders.ledgerBackfilled ?? 0) > 0
            ? `${orders.ledgerBackfilled} ledger row${(orders.ledgerBackfilled ?? 0) !== 1 ? 's' : ''} synced`
            : null,
          (orders.errors?.length ?? 0) > 0 ? `${orders.errors?.length} error(s)` : null,
        ].filter(Boolean).join(' · ');

        orders.errors?.length > 0 ? toast.warning(parts) : toast.success(parts);
      } else {
        toast.success(data.message);
      }
    },
    onError: (e: Error) => toast.error(e.message || 'Import failed'),
  });

  const deleteBatchMutation = useMutation({
    mutationFn: (batch: string) => cementSummaryApi.deleteBatch(batch),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['cement-list'] });
      queryClient.invalidateQueries({ queryKey: ['cement-stats'] });
      queryClient.invalidateQueries({ queryKey: ['cement-batches'] });
      if (selectedBatch === deleteBatchTarget) setSelectedBatch('');
      setDeleteBatchTarget(null);
      toast.success(data.message || 'Import file removed.');
    },
    onError: (e: Error) => toast.error(e.message || 'Delete failed'),
  });

  const handleFile = (file: File) => {
    importMutation.mutate({ file, batch: file.name.replace(/\.[^.]+$/, '') });
  };

  const [isExporting, setIsExporting] = useState(false);

  const openExport = async (format: 'excel' | 'pdf') => {
    try {
      setIsExporting(true);
      const params: Record<string, string> = {
        format,
        filterDesc,
        orderIds: filteredItems.map((i) => i.id).join(','),
      };
      if (activeSalesRep) params.salesRep = activeSalesRep;
      if (customerSearch.trim()) params.customerName = customerSearch.trim();
      if (selectedCustomer !== ALL_CUSTOMERS) params.customerExact = selectedCustomer;
      if (billSearch.trim()) params.billSearch = billSearch.trim();
      if (selectedBatch) params.importBatch = selectedBatch;
      if (balanceOnly) params.balanceOnly = 'true';
      if (minBalance.trim()) params.minBalance = minBalance.trim();
      if (maxBalance.trim()) params.maxBalance = maxBalance.trim();

      const resp = await api.get('/cement-summary/export', { params, responseType: 'blob' });
      const date = new Date().toISOString().slice(0, 10);
      const blob =
        resp.data instanceof Blob
          ? resp.data
          : new Blob([resp.data], {
              type:
                format === 'excel'
                  ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                  : 'text/html',
            });
      const url = window.URL.createObjectURL(blob);
      if (format === 'excel') {
        const a = document.createElement('a');
        a.href = url;
        a.download = `cement-outstanding-${date}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(url, '_blank');
      }
      window.URL.revokeObjectURL(url);
      toast.success(`Exported as ${format.toUpperCase()}`);
    } catch (e: unknown) {
      const err = e as { response?: { data?: { message?: string } } };
      toast.error(err?.response?.data?.message || 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const paginatedTableItems = useMemo(
    () => paginateClient(filteredItems, tablePage, tablePageSize),
    [filteredItems, tablePage, tablePageSize],
  );

  const groupedByRep = useMemo(() => {
    const map = new Map<string, CementSummaryItem[]>();
    for (const item of paginatedTableItems.items) {
      const key = item.salesRep?.trim() || 'Unknown';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return map;
  }, [paginatedTableItems.items]);

  const reps = useMemo(() => {
    const set = new Set<string>();
    (stats?.byRep || []).forEach((r) => {
      if (r.salesRep) set.add(r.salesRep);
    });
    items.forEach((r) => {
      if (r.salesRep) set.add(r.salesRep);
    });
    return Array.from(set).sort();
  }, [stats, items]);

  const hasActiveFilters =
    salesRep !== ALL_REPS ||
    customerSearch ||
    billSearch ||
    selectedCustomer !== ALL_CUSTOMERS ||
    balanceOnly ||
    minBalance ||
    maxBalance ||
    sortBy !== 'balance-desc';

  const clearAllFilters = () => {
    setSalesRep(ALL_REPS);
    setCustomerSearch('');
    setBillSearch('');
    setSelectedCustomer(ALL_CUSTOMERS);
    setSortBy('balance-desc');
    setMinBalance('');
    setMaxBalance('');
    setBalanceOnly(false);
  };

  return (
    <PageTransition>
      <PageLayout
        title={`${COMPANY.name} — Cement Outstanding`}
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Reports', href: '/admin/reports' },
          { label: 'Cement Summary' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => openExport('excel')}
              disabled={filteredItems.length === 0 || isExporting}
            >
              <Table2 className="w-4 h-4 mr-1.5" />
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => openExport('pdf')}
              disabled={filteredItems.length === 0 || isExporting}
            >
              <FileText className="w-4 h-4 mr-1.5" />
              PDF
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Top row: Import · Batches · Rep summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-border/60 bg-card/80 backdrop-blur-sm flex flex-col min-h-[200px]">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-primary" />
                  Import Excel
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 flex-1 flex flex-col justify-center">
                {importMutation.isPending ? (
                  <div className="flex flex-col items-center gap-2 py-8">
                    <RefreshCw className="w-8 h-8 text-primary animate-spin" />
                    <p className="text-sm text-muted-foreground">Importing...</p>
                  </div>
                ) : (
                  <DropZone onFile={handleFile} />
                )}
              </CardContent>
            </Card>

            <Card className="border-border/60 bg-card/80 flex flex-col min-h-[200px]">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Package className="w-4 h-4 text-amber-500" />
                  Import files
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 flex-1 space-y-2 max-h-[220px] overflow-y-auto min-h-0">
                {batchData.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-8 px-2">
                    No import files yet. Upload Excel in the first panel.
                  </p>
                ) : (
                  batchData.map((b) => (
                    <div
                      key={b.importBatch}
                      className={cn(
                        'flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition-all',
                        selectedBatch === b.importBatch
                          ? 'border-primary bg-primary/5'
                          : 'border-border hover:bg-muted/50'
                      )}
                      onClick={() =>
                        setSelectedBatch(selectedBatch === b.importBatch ? '' : b.importBatch)
                      }
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate" title={b.importBatch}>
                          {b.importBatch}
                        </p>
                        <p className="text-[10px] text-muted-foreground">{b.count} records</p>
                      </div>
                      <button
                        type="button"
                        className="text-destructive/50 hover:text-destructive p-1 shrink-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteBatchTarget(b.importBatch);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border-border/60 bg-card/80 flex flex-col min-h-[200px]">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-500" />
                  Rep summary
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 flex-1 space-y-2">
                {repSummaryRows.map((r) => (
                  <div
                    key={r.salesRep}
                    className={cn(
                      'p-2.5 rounded-xl border cursor-pointer transition-all',
                      salesRep === r.salesRep ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/30',
                      r.billCount === 0 && 'opacity-70'
                    )}
                    onClick={() => setSalesRep(salesRep === r.salesRep ? ALL_REPS : r.salesRep)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      {repBadge(r.salesRep)}
                      <span className="text-[10px] font-bold text-red-500 whitespace-nowrap">
                        {fmt(r.totalBalance)}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1.5">
                      {r.billCount} bills · {r.customerCount} customers
                      {r.billCount === 0 ? ' · no data yet' : ''}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="min-w-0 space-y-5">
            {!listLoading && items.length === 0 && !importMutation.isPending && (
              <Card className="border-dashed">
                <CardContent className="py-16 text-center">
                  <FileSpreadsheet className="w-12 h-12 mx-auto text-muted-foreground/40 mb-4" />
                  <h3 className="text-lg font-bold">No cement outstanding data yet</h3>
                  <p className="text-sm text-muted-foreground mt-2 max-w-md mx-auto">
                    Import your daily cement Excel file. Bills become sales invoices and update this
                    report live.
                  </p>
                </CardContent>
              </Card>
            )}

            {items.length > 0 && (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <Card className="lg:col-span-2 border-red-500/20 bg-gradient-to-br from-red-500/5 via-card to-card shadow-md overflow-hidden">
                    <CardHeader className="pb-2 border-b border-border/40">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <CardTitle className="text-base font-black flex items-center gap-2">
                            <AlertCircle className="w-5 h-5 text-red-500" />
                            Top Outstanding Customers
                          </CardTitle>
                          <CardDescription className="text-xs mt-1">
                            Highest balances from current filters · click a customer below to focus
                          </CardDescription>
                        </div>
                        <Badge variant="outline" className="text-red-600 border-red-500/30 bg-red-500/5 shrink-0">
                          {topCustomers.length} shown
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4">
                      {topCustomers.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-6 text-center">
                          No outstanding balances match filters
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {topCustomers.map((c, i) => (
                            <button
                              key={c.customerName}
                              type="button"
                              onClick={() =>
                                setSelectedCustomer(
                                  selectedCustomer === c.customerName
                                    ? ALL_CUSTOMERS
                                    : c.customerName
                                )
                              }
                              className={cn(
                                'flex items-center justify-between p-3 rounded-xl border text-left transition-all hover:shadow-md',
                                selectedCustomer === c.customerName
                                  ? 'border-primary bg-primary/10 ring-2 ring-primary/20'
                                  : 'border-border/60 bg-background/60 hover:border-primary/40'
                              )}
                            >
                              <div className="min-w-0">
                                <p className="text-[10px] font-bold text-muted-foreground">#{i + 1}</p>
                                <p className="text-xs font-black text-foreground truncate max-w-[160px]">
                                  {c.customerName}
                                </p>
                                {repBadge(c.salesRep)}
                              </div>
                              <span className="text-sm font-black text-red-500 ml-2 whitespace-nowrap">
                                {fmt(c.totalBalance)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="border-border/60 bg-card/80 shadow-sm flex flex-col min-h-0">
                    <CardHeader className="pb-2 shrink-0">
                      <CardTitle className="text-sm font-bold flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-primary" />
                        Outstanding by Rep
                      </CardTitle>
                      <CardDescription className="text-xs">Share of total outstanding balance</CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0 pb-5 flex-1 min-w-0">
                      <RepDonutChart segments={repChartSegments} />
                    </CardContent>
                  </Card>
                </div>

                {/* ── Filter toolbar ── */}
                <Card className="border-primary/20 bg-gradient-to-r from-primary/5 via-card to-violet-500/5 shadow-sm">
                  <CardHeader className="py-3 pb-2">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-violet-500" />
                      Filters & sort
                      {hasActiveFilters && (
                        <span className="text-[10px] font-normal text-muted-foreground ml-1">
                          · {filteredItems.length} of {items.length} bills
                        </span>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0 pb-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Sales rep</Label>
                        <Select value={salesRep} onValueChange={setSalesRep}>
                          <SelectTrigger className="h-9 bg-background">
                            <SelectValue placeholder="All reps" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_REPS}>All reps</SelectItem>
                            {reps.map((r) => (
                              <SelectItem key={r} value={r}>
                                {r}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Customer</Label>
                        <Select value={selectedCustomer} onValueChange={setSelectedCustomer}>
                          <SelectTrigger className="h-9 bg-background">
                            <SelectValue placeholder="All customers" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={ALL_CUSTOMERS}>All customers</SelectItem>
                            {customerOptions.map((name) => (
                              <SelectItem key={name} value={name}>
                                {name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Customer search</Label>
                        <div className="relative">
                          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            placeholder="Name contains..."
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                            className="pl-8 h-9 bg-background"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Bill number</Label>
                        <div className="relative">
                          <Hash className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            placeholder="Search bill / CEM-..."
                            value={billSearch}
                            onChange={(e) => setBillSearch(e.target.value)}
                            className="pl-8 h-9 bg-background"
                            onFocus={(e) => e.target.select()}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground flex items-center gap-1">
                          <ArrowUpDown className="w-3 h-3" /> Sort
                        </Label>
                        <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
                          <SelectTrigger className="h-9 bg-background">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => (
                              <SelectItem key={key} value={key}>
                                {SORT_LABELS[key]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Min balance (LKR)</Label>
                        <Input
                          type="number"
                          placeholder="0"
                          value={minBalance}
                          onChange={(e) => setMinBalance(e.target.value)}
                          className="h-9 bg-background"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[10px] font-bold uppercase text-muted-foreground">Max balance (LKR)</Label>
                        <Input
                          type="number"
                          placeholder="Any"
                          value={maxBalance}
                          onChange={(e) => setMaxBalance(e.target.value)}
                          className="h-9 bg-background"
                        />
                      </div>

                      <div className="flex items-end gap-2">
                        <Button
                          variant={balanceOnly ? 'default' : 'outline'}
                          size="sm"
                          className="h-9 flex-1"
                          onClick={() => setBalanceOnly((v) => !v)}
                        >
                          {balanceOnly ? <EyeOff className="w-3.5 h-3.5 mr-1" /> : <Eye className="w-3.5 h-3.5 mr-1" />}
                          Outstanding only
                        </Button>
                        {hasActiveFilters && (
                          <Button variant="ghost" size="sm" className="h-9" onClick={clearAllFilters}>
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <StatCard
                    icon={Receipt}
                    label="Bills shown"
                    value={String(filteredItems.length)}
                    sub={items.length !== filteredItems.length ? `of ${items.length} total` : undefined}
                    color="bg-blue-500/10 text-blue-500"
                  />
                  <StatCard
                    icon={Users}
                    label="Customers"
                    value={String(uniqueCustomers)}
                    color="bg-violet-500/10 text-violet-500"
                  />
                  <StatCard
                    icon={TrendingDown}
                    label="Outstanding"
                    value={fmt(totalBalance)}
                    color="bg-red-500/10 text-red-500"
                  />
                  <StatCard
                    icon={Filter}
                    label="Received"
                    value={fmt(totalReceived)}
                    sub={`Billed ${fmt(totalAmount)}`}
                    color="bg-emerald-500/10 text-emerald-500"
                  />
                </div>

                {/* Table */}
            {listLoading && items.length === 0 ? (
              <div className="space-y-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-12 rounded-xl bg-muted animate-pulse" />
                ))}
              </div>
            ) : filteredItems.length > 0 ? (
              <>
              <div className="space-y-4">
                {Array.from(groupedByRep.entries()).map(([rep, repItems]) => {
                  const repBalance = repItems.reduce((s, r) => s + Number(r.balance || 0), 0);
                  return (
                    <div
                      key={rep}
                      className="rounded-2xl border border-border/60 bg-card overflow-hidden shadow-sm"
                    >
                          <div
                            className={cn(
                              'flex items-center justify-between px-4 py-3 border-b',
                              rep.includes('SAHAN')
                                ? 'bg-blue-500/5'
                                : rep.includes('MISS')
                                  ? 'bg-purple-500/5'
                                  : rep.includes('DILAN')
                                    ? 'bg-emerald-500/5'
                                    : 'bg-muted/30'
                            )}
                          >
                            <div className="flex items-center gap-2">
                              {repBadge(rep)}
                              <span className="text-xs text-muted-foreground">
                                {repItems.length} bills ·{' '}
                                {new Set(repItems.map((r) => r.customerName)).size} customers
                              </span>
                            </div>
                            <span className="text-sm font-black text-red-500">
                              {fmt(repBalance)}
                            </span>
                          </div>

                          <div className="overflow-x-auto">
                            <Table>
                              <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                  <TableHead className="text-xs">Date</TableHead>
                                  <TableHead className="text-xs">Customer</TableHead>
                                  <TableHead className="text-xs">Bill No</TableHead>
                                  <TableHead className="text-xs text-right">Qty</TableHead>
                                  <TableHead className="text-xs text-right">Bag Price</TableHead>
                                  <TableHead className="text-xs text-right">Total</TableHead>
                                  <TableHead className="text-xs text-right">Received</TableHead>
                                  <TableHead className="text-xs">Payment</TableHead>
                                  <TableHead className="text-xs text-right">Balance</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {repItems.map((item) => {
                                  const bal = Number(item.balance || 0);
                                  return (
                                    <TableRow key={item.id} className="hover:bg-muted/30">
                                      <TableCell className="text-xs font-mono text-muted-foreground">
                                        {item.reportDate || '—'}
                                      </TableCell>
                                      <TableCell className="text-xs font-semibold">{item.customerName}</TableCell>
                                      <TableCell className="text-xs font-mono">{item.billNo || '—'}</TableCell>
                                      <TableCell className="text-xs text-right">{fmt(item.totalQty)}</TableCell>
                                      <TableCell className="text-xs text-right text-muted-foreground">
                                        {item.bagPrice ? fmt(item.bagPrice) : '—'}
                                      </TableCell>
                                      <TableCell className="text-xs text-right font-medium">
                                        {fmt(item.totalAmount)}
                                      </TableCell>
                                      <TableCell className="text-xs text-right text-emerald-600">
                                        {item.paymentStatus?.includes('Pending')
                                          ? '—'
                                          : item.receivedAmount
                                            ? fmt(item.receivedAmount)
                                            : '—'}
                                      </TableCell>
                                      <TableCell className="text-xs">
                                        <span
                                          className={cn(
                                            'font-bold text-[10px]',
                                            item.paymentStatus?.includes('Pending')
                                              ? 'text-violet-600'
                                              : item.paymentStatus?.includes('Returned')
                                                ? 'text-red-600'
                                                : item.paymentStatus?.includes('Credit')
                                                  ? 'text-amber-600'
                                                  : 'text-emerald-600'
                                          )}
                                        >
                                          {item.paymentStatus || '—'}
                                        </span>
                                      </TableCell>
                                      <TableCell className="text-xs text-right">
                                        <span
                                          className={cn(
                                            'font-bold',
                                            bal > 0 ? 'text-red-500' : 'text-emerald-500'
                                          )}
                                        >
                                          {bal > 0 ? fmt(bal) : '✓ Paid'}
                                        </span>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>
                    </div>
                  );
                })}
              </div>
              <div className="px-2 pt-2">
                <TablePagination
                  page={tablePage}
                  pageSize={tablePageSize}
                  totalItems={filteredItems.length}
                  onPageChange={setTablePage}
                  onPageSizeChange={(s) => {
                    setTablePageSize(s);
                    setTablePage(1);
                  }}
                />
              </div>
              </>
            ) : (
                  <Card>
                    <CardContent className="py-12 text-center text-muted-foreground text-sm">
                      No records match your filters. Try clearing filters or adjusting search.
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>

        <AlertDialog open={!!deleteBatchTarget} onOpenChange={(o) => !o && setDeleteBatchTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove import file?</AlertDialogTitle>
              <AlertDialogDescription>
                Removes Excel snapshot only. Sales invoices remain in the report.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={deleteBatchMutation.isPending}
                onClick={() => deleteBatchTarget && deleteBatchMutation.mutate(deleteBatchTarget)}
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
