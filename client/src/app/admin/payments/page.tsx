'use client';

import { useState, useMemo, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  CreditCard, Banknote, Building2, Receipt, CheckCircle2,
  Clock, AlertTriangle, XCircle, Search, Filter,
  TrendingUp, Calendar, ArrowUpRight, Wallet, ArrowLeft, X,
  FileText, Table2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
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
import { paymentsApi, type PaymentItem } from '@/lib/api/payments';
import { salesOrdersApi } from '@/lib/api/salesOrders';
import { canActOnCheque, chequeActionDisabledMessage, getTodayLocalDateKey } from '@/lib/cheque';
import { toLocalDateKey } from '@/lib/dashboard-buckets';
import { TablePagination } from '@/components/ui/table-pagination';
import { ALL_ROWS_LIMIT, DEFAULT_PAGE_SIZE, paginateClient, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import Link from 'next/link';

// ─── Helpers ────────────────────────────────────────────────────────────────

import { formatAmount } from '@/lib/format-amount';

function fmt(n: number | string | null | undefined) {
  return formatAmount(n);
}

function fmtDate(d: string | null | undefined) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return d;
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
}

function daysUntil(dateStr: string | null | undefined) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.floor((d.getTime() - today.getTime()) / 86400000);
}

const PAYMENT_TYPE_COLORS: Record<string, string> = {
  CASH: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  BANK: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  CHEQUE: 'bg-orange-500/10 text-orange-600 border-orange-500/20',
  CREDIT: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  CHEQUE_RETURN: 'bg-red-500/10 text-red-600 border-red-500/20',
  PARTIAL: 'bg-cyan-500/10 text-cyan-600 border-cyan-500/20',
};

const PAYMENT_TYPE_ICONS: Record<string, React.ElementType> = {
  CASH: Banknote,
  BANK: Building2,
  CHEQUE: Receipt,
  CREDIT: CreditCard,
  CHEQUE_RETURN: XCircle,
  PARTIAL: Wallet,
};

function PaymentBadge({ type }: { type: string }) {
  const cls = PAYMENT_TYPE_COLORS[type] || 'bg-muted text-muted-foreground border-border';
  const Icon = PAYMENT_TYPE_ICONS[type] || CreditCard;
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border', cls)}>
      <Icon className="w-3 h-3" />
      {type.replace('_', ' ')}
    </span>
  );
}

function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return null;
  const map: Record<string, string> = {
    CASHED: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
    PENDING: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
    RETURNED: 'bg-red-500/10 text-red-600 border-red-500/20',
  };
  const icon = status === 'CASHED' ? CheckCircle2 : status === 'RETURNED' ? XCircle : Clock;
  const Icon = icon;
  const cls = map[status] || 'bg-muted text-muted-foreground border-border';
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border', cls)}>
      <Icon className="w-3 h-3" />
      {status}
    </span>
  );
}

function UrgencyBadge({ urgency }: { urgency: string | null | undefined }) {
  if (!urgency || urgency === 'FUTURE') return null;
  const map: Record<string, { cls: string; label: string }> = {
    OVERDUE: { cls: 'bg-red-500/15 text-red-600 border-red-500/30', label: 'OVERDUE' },
    DUE_TODAY: { cls: 'bg-violet-500/15 text-violet-600 border-violet-500/30', label: 'DUE TODAY' },
    DUE_SOON_7: { cls: 'bg-orange-500/15 text-orange-600 border-orange-500/30', label: '≤7 days' },
    DUE_SOON_30: { cls: 'bg-amber-500/15 text-amber-600 border-amber-500/30', label: '≤30 days' },
  };
  const info = map[urgency];
  if (!info) return null;
  return (
    <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border', info.cls)}>
      <AlertTriangle className="w-3 h-3" />
      {info.label}
    </span>
  );
}

// ─── Mini Spark Bar ──────────────────────────────────────────────────────────

function SparkBars({ data, color }: { data: number[]; color: string }) {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-0.5 h-8">
      {data.map((v, i) => (
        <motion.div
          key={i}
          initial={{ height: 0 }}
          animate={{ height: `${(v / max) * 100}%` }}
          transition={{ duration: 0.5, delay: i * 0.02 }}
          className={cn('w-1.5 rounded-sm', color)}
        />
      ))}
    </div>
  );
}

// ─── Stats cards ─────────────────────────────────────────────────────────────

function StatCard({
  icon: Icon, label, value, sub, color, spark,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  sub?: string;
  color: string;
  spark?: number[];
}) {
  return (
    <Card className="border-border/60 bg-card/80 overflow-hidden shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', color)}>
            <Icon className="w-5 h-5" />
          </div>
          {spark && spark.length > 0 && (
            <SparkBars data={spark} color={color.replace('/10', '/40').replace('text-', 'bg-').split(' ')[0]} />
          )}
        </div>
        <div className="mt-3">
          <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-wider">{label}</p>
          <p className="text-xl font-black text-foreground mt-0.5 truncate">{value}</p>
          {sub && <p className="text-[10px] text-muted-foreground mt-0.5">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Inline bar chart row ─────────────────────────────────────────────────────

function BarRow({ label, value, max, cls }: { label: string; value: number; max: number; cls: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-2 text-xs">
        <span className="font-semibold text-foreground truncate">{label}</span>
        <span className="font-bold text-foreground tabular-nums whitespace-nowrap">{fmt(value)}</span>
      </div>
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: max ? `${(value / max) * 100}%` : '0%' }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className={cn('h-full rounded-full', cls)}
        />
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

const TABS = ['All Payments', 'Cash & Bank', 'Cheques', 'Credit', 'Returns'] as const;
type Tab = typeof TABS[number];

const CHEQUE_STATUS_TABS = ['ALL', 'PENDING', 'CASHED', 'RETURNED'] as const;
type ChequeStatusTab = typeof CHEQUE_STATUS_TABS[number];

const CHEQUE_STATUS_TAB_LABELS: Record<ChequeStatusTab, string> = {
  ALL: 'All',
  PENDING: 'Pending',
  CASHED: 'Cashed',
  RETURNED: 'Returned',
};

type ReturnChequeTarget = {
  orderId: number;
  chequeNumber: string | null;
  amount: number | string;
  invoiceNo?: string | null;
  customerName?: string | null;
  bank?: string | null;
  chequeDate?: string | null;
};

function PaymentsPageContent() {
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>('All Payments');
  const [search, setSearch] = useState('');
  const [chequeStatusTab, setChequeStatusTab] = useState<ChequeStatusTab>('ALL');
  const todayKey = getTodayLocalDateKey();
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [chequeDateFrom, setChequeDateFrom] = useState('');
  const [chequeDateTo, setChequeDateTo] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [returnConfirm, setReturnConfirm] = useState<ReturnChequeTarget | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [chequePage, setChequePage] = useState(1);
  const [chequePageSize, setChequePageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [isExporting, setIsExporting] = useState(false);
  const [showDailyIncome, setShowDailyIncome] = useState(true);
  const [showSummary, setShowSummary] = useState(true);
  const [showDetails, setShowDetails] = useState(true);

  const updateChequeMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: number; status: string }) =>
      salesOrdersApi.updateChequeStatus(orderId, status),
    onMutate: ({ orderId }) => setUpdatingOrderId(orderId),
    onSettled: () => setUpdatingOrderId(null),
    onSuccess: (_data, { status }) => {
      setReturnConfirm(null);
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      queryClient.invalidateQueries({ queryKey: ['cheques'] });
      queryClient.invalidateQueries({ queryKey: ['payment-stats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'payment-stats'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      toast.success(status === 'CASHED' ? 'Cheque marked as cashed' : 'Cheque marked as returned');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update cheque status'),
  });

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'cheques') setActiveTab('Cheques');
  }, [searchParams]);

  useEffect(() => {
    setPage(1);
    setChequePage(1);
  }, [search, dateFrom, dateTo, activeTab, chequeDateFrom, chequeDateTo, chequeStatusTab]);

  const handleChequeStatus = (orderId: number, status: 'CASHED' | 'RETURNED', item?: PaymentItem) => {
    if (item && !canActOnCheque(item.chequeDate)) {
      toast.error(chequeActionDisabledMessage(item.chequeDate));
      return;
    }
    if (status === 'RETURNED' && item) {
      setReturnConfirm({
        orderId,
        chequeNumber: item.chequeNumber ?? null,
        amount: item.amount,
        invoiceNo: item.salesOrder?.invoiceNo,
        customerName: item.salesOrder?.customer?.name,
        bank: item.bank,
        chequeDate: item.chequeDate,
      });
      return;
    }
    updateChequeMutation.mutate({ orderId, status });
  };

  const confirmReturnCheque = () => {
    if (!returnConfirm) return;
    updateChequeMutation.mutate({ orderId: returnConfirm.orderId, status: 'RETURNED' });
  };

  const { data: statsData } = useQuery({
    queryKey: ['payment-stats', dateFrom, dateTo, activeTab],
    queryFn: () =>
      paymentsApi.getStats({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        tab: activeTab,
      }),
  });

  const dailyIncome = statsData?.dailyIncome;

  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: ['payments', search, dateFrom, dateTo],
    queryFn: () =>
      paymentsApi.list({
        search: search || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        limit: ALL_ROWS_LIMIT,
      }),
  });

  const { data: chequesData, isLoading: chequesLoading } = useQuery({
    queryKey: ['cheques', chequeDateFrom, chequeDateTo, search],
    queryFn: () =>
      paymentsApi.getCheques({
        dateFrom: chequeDateFrom || undefined,
        dateTo: chequeDateTo || undefined,
        search: search || undefined,
        limit: ALL_ROWS_LIMIT,
      }),
    enabled: activeTab === 'Cheques',
  });

  // ── Derived stats ─────────────────────────────────────────────────────────

  const statRows = statsData?.rows ?? [];

  function sumBy(type?: string, status?: string) {
    return statRows
      .filter((r) => (!type || r.paymentType === type) && (!status || r.status === status))
      .reduce((s, r) => s + Number(r.total || 0), 0);
  }

  const totalCash = sumBy('CASH', 'CASHED') + sumBy('BANK', 'CASHED') + sumBy('ONLINE', 'CASHED');
  const totalCheque = sumBy('CHEQUE');
  const totalChequeValue = sumBy('CHEQUE', 'CASHED');
  const totalPending = sumBy('CHEQUE', 'PENDING');
  const totalCredit = sumBy('CREDIT');
  const grandTotal = statRows
    .filter((r) => r.paymentType !== 'CHEQUE_RETURN' && r.status !== 'RETURNED' && Number(r.total) > 0)
    .reduce((s, r) => s + Number(r.total || 0), 0);

  const dailyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of statsData?.daily ?? []) {
      if (d.paymentType !== 'CHEQUE_RETURN' && Number(d.total) > 0)
        map.set(d.day, (map.get(d.day) || 0) + Number(d.total));
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14).map(([, v]) => v);
  }, [statsData]);

  const byTypeChart = [
    { label: 'Cash / Bank', value: totalCash, cls: 'bg-emerald-500' },
    { label: 'Cheque (cashed)', value: totalChequeValue, cls: 'bg-orange-400' },
    { label: 'Cheque (pending)', value: totalPending, cls: 'bg-amber-300' },
    { label: 'Credit', value: totalCredit, cls: 'bg-purple-400' },
  ];
  const maxChart = Math.max(...byTypeChart.map((x) => x.value), 1);

  // ── Filtered all-payments list ────────────────────────────────────────────

  const allItems = paymentsData?.items ?? [];

  const filteredItems = useMemo(() => {
    let rows = allItems;
    if (activeTab === 'Cash & Bank') {
      rows = rows.filter((r) => r.paymentType === 'CASH' || r.paymentType === 'BANK' || r.paymentType === 'ONLINE');
    } else if (activeTab === 'Credit') {
      rows = rows.filter((r) => r.paymentType === 'CREDIT');
    } else if (activeTab === 'Returns') {
      rows = rows.filter((r) => r.paymentType === 'CHEQUE_RETURN' || Number(r.amount) < 0);
    }
    return rows;
  }, [allItems, activeTab]);

  const paginatedPayments = useMemo(
    () => paginateClient(filteredItems, page, pageSize),
    [filteredItems, page, pageSize],
  );

  const chequeItems = chequesData?.items ?? [];

  const chequeStatusCounts = useMemo(() => ({
    ALL: chequeItems.length,
    PENDING: chequeItems.filter((c) => c.status === 'PENDING').length,
    CASHED: chequeItems.filter((c) => c.status === 'CASHED').length,
    RETURNED: chequeItems.filter((c) => c.status === 'RETURNED').length,
  }), [chequeItems]);

  const chequeItemsForTab = useMemo(
    () =>
      chequeStatusTab === 'ALL'
        ? chequeItems
        : chequeItems.filter((c) => c.status === chequeStatusTab),
    [chequeItems, chequeStatusTab],
  );

  const paginatedCheques = useMemo(
    () => paginateClient(chequeItemsForTab, chequePage, chequePageSize),
    [chequeItemsForTab, chequePage, chequePageSize],
  );
  const chequeTodayStats = statsData?.chequeToday;

  const chequesByStatus = useMemo(() => {
    const items = paginatedCheques.items;
    const dueToday = items.filter(
      (c) => c.status === 'PENDING' && (c.urgency === 'DUE_TODAY' || toLocalDateKey(c.chequeDate) === todayKey),
    );
    const cashedToday = items.filter(
      (c) => c.status === 'CASHED' && toLocalDateKey(c.updatedAt) === todayKey,
    );
    const overdue = items.filter((c) => c.urgency === 'OVERDUE');
    const soon7 = items.filter((c) => c.urgency === 'DUE_SOON_7');
    const soon30 = items.filter((c) => c.urgency === 'DUE_SOON_30');
    const pending = items.filter((c) => c.status === 'PENDING' && c.urgency === 'FUTURE');
    const cashed = items.filter(
      (c) => c.status === 'CASHED' && toLocalDateKey(c.updatedAt) !== todayKey,
    );
    const returned = items.filter((c) => c.status === 'RETURNED');
    return { dueToday, cashedToday, overdue, soon7, soon30, pending, cashed, returned };
  }, [paginatedCheques.items, todayKey, chequeStatusTab]);

  const exportRecordCount = activeTab === 'Cheques' ? chequeItems.length : filteredItems.length;
  const hasDailyIncome =
    (dailyIncome?.received.total.count ?? 0) > 0 ||
    (dailyIncome?.pendingToReceive.chequesDue.count ?? 0) > 0;
  const hasExportSection = showDailyIncome || showSummary || showDetails;
  const canExport =
    hasExportSection &&
    (exportRecordCount > 0 || hasDailyIncome || showSummary);

  const setTodayFilter = () => {
    const t = getTodayLocalDateKey();
    setDateFrom(t);
    setDateTo(t);
    setChequeDateFrom(t);
    setChequeDateTo(t);
    setPage(1);
    setChequePage(1);
  };

  const handleExport = async (format: 'pdf' | 'excel') => {
    if (!showDailyIncome && !showSummary && !showDetails) {
      toast.error('Select at least one report section to export');
      return;
    }
    try {
      setIsExporting(true);
      const params = {
        format,
        reportType: (activeTab === 'Cheques' ? 'cheques' : 'collections') as 'cheques' | 'collections',
        tab: activeTab,
        chequeStatus: activeTab === 'Cheques' ? (chequeStatusTab === 'ALL' ? 'ALL' : chequeStatusTab) : undefined,
        search: search || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        chequeDateFrom: chequeDateFrom || undefined,
        chequeDateTo: chequeDateTo || undefined,
        showDailyIncome,
        showSummary,
        showDetails,
      };

      const resp = await paymentsApi.exportReport(params);
      const date = new Date().toISOString().slice(0, 10);
      const prefix = activeTab === 'Cheques' ? 'cheque-collections' : 'payment-collections';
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
        a.download = `${prefix}-report-${date}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(url, '_blank');
      }
      window.URL.revokeObjectURL(url);
      toast.success(format === 'pdf' ? 'Report opened — use Print to save as PDF' : 'Excel report downloaded');
    } catch (e: unknown) {
      const err = e as { response?: { data?: Blob | { message?: string } } };
      let message = 'Export failed';
      if (err?.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          message = json.message || message;
        } catch {
          /* ignore */
        }
      } else if (err?.response?.data && typeof err.response.data === 'object' && 'message' in err.response.data) {
        message = String((err.response.data as { message?: string }).message);
      }
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  };

  function renderPaymentTable(items: PaymentItem[], loading: boolean) {
    if (loading) {
      return (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-11 bg-muted animate-pulse rounded-lg" />
          ))}
        </div>
      );
    }
    if (items.length === 0) {
      return (
        <div className="py-12 text-center text-muted-foreground text-sm">
          No records found for the selected filters.
        </div>
      );
    }
    return (
      <div className="overflow-x-auto rounded-xl border border-border/60">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent bg-muted/30">
              <TableHead className="text-xs font-bold">Date</TableHead>
              <TableHead className="text-xs font-bold">Invoice</TableHead>
              <TableHead className="text-xs font-bold">Customer</TableHead>
              <TableHead className="text-xs font-bold">Ref</TableHead>
              <TableHead className="text-xs font-bold">Type</TableHead>
              <TableHead className="text-xs font-bold">Status</TableHead>
              <TableHead className="text-xs font-bold text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((p) => (
              <TableRow key={p.id} className="hover:bg-muted/30">
                <TableCell className="text-xs text-muted-foreground font-mono">{fmtDate(p.createdAt)}</TableCell>
                <TableCell className="text-xs font-semibold">
                  <Link
                    href={`/admin/sales-orders/${p.salesOrderId}`}
                    className="hover:text-primary flex items-center gap-1 group"
                  >
                    {p.salesOrder?.invoiceNo || `#${p.salesOrderId}`}
                    <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </Link>
                </TableCell>
                <TableCell className="text-xs text-foreground max-w-[160px] truncate">
                  {p.salesOrder?.customer?.name || '—'}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {p.salesOrder?.ref?.name || '—'}
                </TableCell>
                <TableCell><PaymentBadge type={p.paymentType} /></TableCell>
                <TableCell><StatusBadge status={p.status} /></TableCell>
                <TableCell className={cn('text-xs font-bold text-right tabular-nums', Number(p.amount) < 0 ? 'text-red-500' : 'text-foreground')}>
                  {fmt(p.amount)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  function renderChequeSection(title: string, items: PaymentItem[], accent: string, emptyMsg: string) {
    return (
      <div className="space-y-2">
        <h4 className={cn('text-xs font-black uppercase tracking-wider flex items-center gap-2', accent)}>
          {title}
          <span className="bg-current/10 text-current px-1.5 py-0.5 rounded-md font-bold text-[10px]">
            {items.length}
          </span>
        </h4>
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground pl-1">{emptyMsg}</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border/60">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent bg-muted/30">
                  <TableHead className="text-xs font-bold">Cheque #</TableHead>
                  <TableHead className="text-xs font-bold">Cheque Date</TableHead>
                  <TableHead className="text-xs font-bold">Bank</TableHead>
                  <TableHead className="text-xs font-bold">Invoice</TableHead>
                  <TableHead className="text-xs font-bold">Customer</TableHead>
                  <TableHead className="text-xs font-bold">Urgency</TableHead>
                  <TableHead className="text-xs font-bold">Status</TableHead>
                  <TableHead className="text-xs font-bold text-right">Amount</TableHead>
                  <TableHead className="text-xs font-bold text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => {
                  const days = daysUntil(c.chequeDate);
                  const isPending = c.status === 'PENDING';
                  const canAct = isPending && (c.canAct ?? canActOnCheque(c.chequeDate));
                  const isUpdating = updatingOrderId === c.salesOrderId && updateChequeMutation.isPending;
                  return (
                    <TableRow key={c.id} className={cn('hover:bg-muted/30', c.urgency === 'OVERDUE' && 'bg-red-500/5')}>
                      <TableCell className="text-xs font-mono font-semibold">{c.chequeNumber || '—'}</TableCell>
                      <TableCell className="text-xs font-mono">{c.chequeDate || '—'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{c.bank || '—'}</TableCell>
                      <TableCell className="text-xs font-semibold">
                        <Link href={`/admin/sales-orders/${c.salesOrderId}`} className="hover:text-primary flex items-center gap-1 group">
                          {c.salesOrder?.invoiceNo || `#${c.salesOrderId}`}
                          <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs max-w-[130px] truncate">
                        {c.salesOrder?.customer?.name || '—'}
                      </TableCell>
                      <TableCell>
                        <UrgencyBadge urgency={c.urgency} />
                        {c.status === 'PENDING' && days !== null && (
                          <span className="text-[10px] text-muted-foreground ml-1">
                            {days < 0 ? `${Math.abs(days)}d ago` : days === 0 ? 'today' : `${days}d left`}
                          </span>
                        )}
                      </TableCell>
                      <TableCell><StatusBadge status={c.status} /></TableCell>
                      <TableCell className="text-xs font-bold text-right tabular-nums">{fmt(c.amount)}</TableCell>
                      <TableCell className="text-right">
                        {isPending ? (
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <Button
                                size="sm"
                                disabled={isUpdating || !canAct}
                                title={!canAct ? chequeActionDisabledMessage(c.chequeDate) : undefined}
                                onClick={() => handleChequeStatus(c.salesOrderId, 'CASHED', c)}
                                className="h-7 px-2.5 text-[10px] font-bold bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-40"
                              >
                                <CheckCircle2 className="w-3 h-3 mr-1" />
                                Cashed
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={isUpdating || !canAct}
                                title={!canAct ? chequeActionDisabledMessage(c.chequeDate) : undefined}
                                onClick={() => handleChequeStatus(c.salesOrderId, 'RETURNED', c)}
                                className="h-7 px-2.5 text-[10px] font-bold disabled:opacity-40"
                              >
                                <ArrowLeft className="w-3 h-3 mr-1" />
                                Returned
                              </Button>
                            </div>
                            {!canAct && (
                              <span className="text-[9px] text-muted-foreground max-w-[140px] text-right">
                                {chequeActionDisabledMessage(c.chequeDate)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    );
  }

  return (
    <PageTransition>
      <PageLayout
        title="Payment Collections"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Finance', href: '/admin/reports/ledger' },
          { label: 'Payments' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('excel')}
              disabled={!canExport || isExporting}
              className="font-bold"
            >
              <Table2 className={`w-4 h-4 mr-1.5 ${isExporting ? 'opacity-50' : ''}`} />
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('pdf')}
              disabled={!canExport || isExporting}
              className="font-bold"
            >
              <FileText className={`w-4 h-4 mr-1.5 ${isExporting ? 'opacity-50' : ''}`} />
              PDF
            </Button>
          </div>
        }
      >
        {/* ── Date filter bar ── */}
        <Card className="border-border/60 bg-card/80 mb-4">
          <CardContent className="py-3 px-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[180px] space-y-1">
                <Label className="text-[10px] font-bold uppercase text-muted-foreground">Search</Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Invoice, customer, cheque..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 h-9 bg-background"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold uppercase text-muted-foreground">From</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-9 w-36 bg-background" />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-bold uppercase text-muted-foreground">To</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-9 w-36 bg-background" />
              </div>
              <Button variant="outline" size="sm" className="h-9 font-bold" onClick={setTodayFilter}>
                <Calendar className="w-3.5 h-3.5 mr-1" /> Today
              </Button>
              {(search || dateFrom || dateTo) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9"
                  onClick={() => {
                    setSearch('');
                    setDateFrom('');
                    setDateTo('');
                    setChequeDateFrom('');
                    setChequeDateTo('');
                    setPage(1);
                    setChequePage(1);
                  }}
                >
                  <X className="w-3.5 h-3.5 mr-1" /> Clear filters
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Report export options — same pattern as Sales Invoices */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5 bg-card/50 border border-border/50 rounded-2xl mb-4 text-xs font-semibold text-muted-foreground shadow-md backdrop-blur-xl"
        >
          <div className="flex items-center gap-1.5 mr-2">
            <div className="p-1.5 rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <span className="text-foreground font-bold text-xs">Report options:</span>
          </div>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showDailyIncome}
              onChange={(e) => setShowDailyIncome(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>Show daily income</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showSummary}
              onChange={(e) => setShowSummary(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>Show summary stats</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showDetails}
              onChange={(e) => setShowDetails(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>
              {activeTab === 'Cheques' ? 'Show cheque details' : 'Show payment transactions'}
            </span>
          </label>
        </motion.div>

        {/* ── Daily income (filter-driven) ── */}
        <Card className="border-primary/20 bg-gradient-to-br from-primary/5 via-card/80 to-emerald-500/5 mb-4 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-primary" />
              Daily Income
              {dailyIncome?.periodLabel && (
                <span className="text-[10px] font-semibold text-muted-foreground normal-case">
                  · {dailyIncome.periodLabel}
                </span>
              )}
            </CardTitle>
            <CardDescription className="text-xs">
              Received payments and cheques still pending for the selected date range (defaults to today when dates are empty). Payment list below uses the same date filters when set.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
                <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-400">Total received</p>
                <p className="text-lg font-black text-foreground mt-1">
                  {fmt(dailyIncome?.received.total.total ?? 0)}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {dailyIncome?.received.total.count ?? 0} payment(s)
                </p>
              </div>
              <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 p-3">
                <p className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-400">Cash & bank</p>
                <p className="text-lg font-black text-foreground mt-1">
                  {fmt(dailyIncome?.received.cashBank.total ?? 0)}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {dailyIncome?.received.cashBank.count ?? 0} received
                </p>
              </div>
              <div className="rounded-xl border border-violet-500/25 bg-violet-500/10 p-3">
                <p className="text-[10px] font-bold uppercase text-violet-700 dark:text-violet-400">Cheques cashed</p>
                <p className="text-lg font-black text-foreground mt-1">
                  {fmt(dailyIncome?.received.chequesCashed.total ?? 0)}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {dailyIncome?.received.chequesCashed.count ?? 0} cheque(s)
                </p>
              </div>
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                <p className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">Pending to receive</p>
                <p className="text-lg font-black text-foreground mt-1">
                  {fmt(dailyIncome?.pendingToReceive.chequesDue.total ?? 0)}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {dailyIncome?.pendingToReceive.chequesDue.count ?? 0} due in period
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* ── Stat cards ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatCard
            icon={TrendingUp}
            label="Total Collected"
            value={fmt(grandTotal)}
            sub={`${paymentsData?.total ?? 0} transactions`}
            color="bg-primary/10 text-primary"
            spark={dailyMap}
          />
          <StatCard
            icon={Banknote}
            label="Cash & Bank"
            value={fmt(totalCash)}
            sub="Settled"
            color="bg-emerald-500/10 text-emerald-600"
          />
          <StatCard
            icon={Receipt}
            label="Cheques Pending"
            value={fmt(totalPending)}
            sub={`${statsData?.overdue ?? 0} overdue · ${statsData?.nearExpiry ?? 0} due soon`}
            color="bg-orange-500/10 text-orange-600"
          />
          <StatCard
            icon={AlertTriangle}
            label="Near Expiry"
            value={String((statsData?.nearExpiry ?? 0) + (statsData?.overdue ?? 0))}
            sub="Cheques needing action"
            color="bg-red-500/10 text-red-600"
          />
        </div>

        {/* ── Charts row ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
          <Card className="lg:col-span-2 border-border/60 bg-card/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Filter className="w-4 h-4 text-violet-500" />
                Income by Payment Method
              </CardTitle>
              <CardDescription className="text-xs">Total collected, grouped by method</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {byTypeChart.map((b) => (
                <BarRow key={b.label} label={b.label} value={b.value} max={maxChart} cls={b.cls} />
              ))}
            </CardContent>
          </Card>

          <Card className="border-border/60 bg-card/80">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Receipt className="w-4 h-4 text-orange-500" />
                Cheque Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                {
                  label: 'Due today',
                  value: chequeTodayStats?.dueToday.count ?? chequesByStatus.dueToday.length,
                  sub: fmt(chequeTodayStats?.dueToday.total ?? chequesByStatus.dueToday.reduce((s, c) => s + Number(c.amount), 0)),
                  cls: 'text-violet-600 bg-violet-500/10',
                  Icon: Calendar,
                },
                {
                  label: 'Cashed today',
                  value: chequeTodayStats?.cashedToday.count ?? chequesByStatus.cashedToday.length,
                  sub: fmt(chequeTodayStats?.cashedToday.total ?? chequesByStatus.cashedToday.reduce((s, c) => s + Number(c.amount), 0)),
                  cls: 'text-emerald-600 bg-emerald-500/10',
                  Icon: CheckCircle2,
                },
                { label: 'Overdue', value: chequesByStatus.overdue.length, cls: 'text-red-600 bg-red-500/10', Icon: XCircle },
                { label: 'Due within 7 days', value: chequesByStatus.soon7.length, cls: 'text-orange-600 bg-orange-500/10', Icon: AlertTriangle },
                { label: 'Due within 30 days', value: chequesByStatus.soon30.length, cls: 'text-amber-600 bg-amber-500/10', Icon: Clock },
                { label: 'Future / Pending', value: chequesByStatus.pending.length, cls: 'text-blue-600 bg-blue-500/10', Icon: Calendar },
                { label: 'Cashed (other)', value: chequesByStatus.cashed.length, cls: 'text-emerald-600/80 bg-emerald-500/5', Icon: CheckCircle2 },
                { label: 'Returned', value: chequesByStatus.returned.length, cls: 'text-red-600 bg-red-500/10', Icon: XCircle },
              ].map((row) => (
                <div key={row.label} className={cn('flex items-center justify-between p-2.5 rounded-xl', row.cls)}>
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <row.Icon className="w-3.5 h-3.5" />
                    {row.label}
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-black">{row.value}</span>
                    {'sub' in row && row.sub && (
                      <p className="text-[10px] font-semibold text-muted-foreground tabular-nums">{row.sub}</p>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* ── Tab navigation ── */}
        <div className="flex gap-1 mb-4 p-1 bg-muted/30 rounded-2xl w-fit border border-border/50 flex-wrap">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setActiveTab(tab);
                setPage(1);
                setChequePage(1);
              }}
              className={cn(
                'px-4 py-2 text-xs font-bold rounded-xl transition-all',
                activeTab === tab
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
              )}
            >
              {tab}
              {tab === 'Cheques' && (statsData?.overdue ?? 0) + (statsData?.nearExpiry ?? 0) > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[9px] font-black">
                  {(statsData?.overdue ?? 0) + (statsData?.nearExpiry ?? 0)}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── Tab content ── */}
        {activeTab !== 'Cheques' ? (
          <Card className="border-border/60 bg-card/80">
            <CardContent className="p-4">
              {renderPaymentTable(paginatedPayments.items, paymentsLoading)}
              <TablePagination
                page={page}
                pageSize={pageSize}
                totalItems={filteredItems.length}
                onPageChange={setPage}
                onPageSizeChange={(s) => {
                  setPageSize(s);
                  setPage(1);
                }}
              />
              {filteredItems.length > 0 && (
                <p className="text-[10px] text-muted-foreground mt-1 text-right">
                  Tab total {fmt(filteredItems.reduce((s, r) => s + Number(r.amount || 0), 0))}
                </p>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {/* Cheque date filter */}
            <Card className="border-border/60 bg-card/80">
              <CardContent className="py-3 px-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">Cheque date from</Label>
                    <Input type="date" value={chequeDateFrom} onChange={(e) => setChequeDateFrom(e.target.value)} className="h-9 w-36 bg-background" />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[10px] font-bold uppercase text-muted-foreground">Cheque date to</Label>
                    <Input type="date" value={chequeDateTo} onChange={(e) => setChequeDateTo(e.target.value)} className="h-9 w-36 bg-background" />
                  </div>
                  {(chequeDateFrom || chequeDateTo) && (
                    <Button variant="ghost" size="sm" className="h-9" onClick={() => { setChequeDateFrom(''); setChequeDateTo(''); }}>
                      <X className="w-3.5 h-3.5 mr-1" /> Clear
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Cheque status sub-tabs */}
            <div className="flex gap-1 p-1 bg-muted/30 rounded-2xl w-fit border border-border/50 flex-wrap">
              {CHEQUE_STATUS_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setChequeStatusTab(tab);
                    setChequePage(1);
                  }}
                  className={cn(
                    'px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5',
                    chequeStatusTab === tab
                      ? tab === 'ALL'
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : tab === 'PENDING'
                        ? 'bg-amber-500 text-white shadow-sm'
                        : tab === 'CASHED'
                          ? 'bg-emerald-500 text-white shadow-sm'
                          : 'bg-red-500 text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/50',
                  )}
                >
                  {CHEQUE_STATUS_TAB_LABELS[tab]}
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded-full text-[9px] font-black',
                      chequeStatusTab === tab ? 'bg-white/25 text-inherit' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {chequeStatusCounts[tab]}
                  </span>
                </button>
              ))}
            </div>

            {chequesLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => <div key={i} className="h-16 bg-muted animate-pulse rounded-xl" />)}
              </div>
            ) : (
              <div className="space-y-8">
                {(chequeStatusTab === 'ALL' || chequeStatusTab === 'PENDING') && (
                  <>
                    {renderChequeSection(
                      'Due to cash today',
                      chequesByStatus.dueToday,
                      'text-violet-600',
                      'No cheques due for cashing today',
                    )}
                    {chequesByStatus.overdue.length > 0 &&
                      renderChequeSection('Overdue cheques', chequesByStatus.overdue, 'text-red-600', 'No overdue cheques')}
                    {renderChequeSection('Due within 7 days', chequesByStatus.soon7, 'text-orange-600', 'No cheques due in 7 days')}
                    {renderChequeSection('Due within 30 days', chequesByStatus.soon30, 'text-amber-600', 'No cheques due in 30 days')}
                    {renderChequeSection('Future / Pending', chequesByStatus.pending, 'text-blue-600', 'No future pending cheques')}
                  </>
                )}

                {(chequeStatusTab === 'ALL' || chequeStatusTab === 'CASHED') && (
                  <>
                    {renderChequeSection(
                      'Cashed today',
                      chequesByStatus.cashedToday,
                      'text-emerald-600',
                      'No cheques cashed today',
                    )}
                    {renderChequeSection('Cashed earlier', chequesByStatus.cashed, 'text-emerald-600', 'No other cashed cheques')}
                  </>
                )}

                {(chequeStatusTab === 'ALL' || chequeStatusTab === 'RETURNED') &&
                  renderChequeSection('Returned cheques', chequesByStatus.returned, 'text-red-500', 'No returned cheques')}

                <TablePagination
                  page={chequePage}
                  pageSize={chequePageSize}
                  totalItems={chequeItemsForTab.length}
                  onPageChange={setChequePage}
                  onPageSizeChange={(s) => {
                    setChequePageSize(s);
                    setChequePage(1);
                  }}
                />
              </div>
            )}
          </div>
        )}
        <AlertDialog open={!!returnConfirm} onOpenChange={(open) => !open && setReturnConfirm(null)}>
          <AlertDialogContent className="max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-destructive shrink-0" />
                Mark cheque as returned?
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>
                    Mark cheque{' '}
                    <span className="font-mono font-bold text-foreground">
                      #{returnConfirm?.chequeNumber || '—'}
                    </span>{' '}
                    as returned? Outstanding balance will be restored on linked invoice(s).
                  </p>
                  {returnConfirm && (
                    <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-1.5 text-xs">
                      {returnConfirm.invoiceNo && (
                        <p>
                          <span className="font-semibold text-foreground">Invoice:</span>{' '}
                          {returnConfirm.invoiceNo}
                        </p>
                      )}
                      {returnConfirm.customerName && (
                        <p>
                          <span className="font-semibold text-foreground">Customer:</span>{' '}
                          {returnConfirm.customerName}
                        </p>
                      )}
                      {returnConfirm.bank && (
                        <p>
                          <span className="font-semibold text-foreground">Bank:</span> {returnConfirm.bank}
                        </p>
                      )}
                      {returnConfirm.chequeDate && (
                        <p>
                          <span className="font-semibold text-foreground">Cheque date:</span>{' '}
                          {returnConfirm.chequeDate}
                        </p>
                      )}
                      <p>
                        <span className="font-semibold text-foreground">Amount:</span>{' '}
                        {fmt(returnConfirm.amount)}
                      </p>
                    </div>
                  )}
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={updateChequeMutation.isPending}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={updateChequeMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  confirmReturnCheque();
                }}
              >
                {updateChequeMutation.isPending ? 'Processing…' : 'Mark as returned'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageLayout>
    </PageTransition>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={null}>
      <PaymentsPageContent />
    </Suspense>
  );
}
