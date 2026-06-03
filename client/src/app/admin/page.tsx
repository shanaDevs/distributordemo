'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  CreditCard,
  Users,
  ArrowUpRight,
  RefreshCw,
  DollarSign,
  Clock,
  Building2,
  Receipt,
  TrendingUp,
  AlertTriangle,
  Wallet,
  BarChart3,
  Banknote,
  LayoutGrid,
  TrendingDown,
  Minus,
  Plus,
  CalendarDays,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { PageTransition } from '@/components/motion';
import { AnimatedCard } from '@/components/motion';
import { DashboardCardsSkeleton } from '@/components/ui/skeleton-loaders';
import { CementTopCustomersChart } from '@/components/charts/cement-top-customers-chart';
import { TopOrderCustomersCard } from '@/components/charts/top-order-customers-card';
import { CementByRepCard } from '@/components/charts/cement-by-rep-card';
import { DashboardChartsPeriodProvider } from '@/components/charts/dashboard-charts-period';
import { GroupedFinancialBarChart } from '@/components/charts/grouped-financial-bar-chart';
import { CollectionsSummaryCard } from '@/components/charts/collections-summary-card';
import type { FinancialBarGroup } from '@/components/charts/grouped-financial-bar-chart';
import { salesOrdersApi } from '@/lib/api/salesOrders';
import type { SalesOrderItem } from '@/lib/api/salesOrders';
import { cementSummaryApi } from '@/lib/api/cementSummary';
import { paymentsApi } from '@/lib/api/payments';
import { customersApi } from '@/lib/api/customers';
import { expensesApi } from '@/lib/api/expenses';
import { suppliersApi } from '@/lib/api/suppliers';
import {
  dateInRange,
  getCurrentMonthRange,
  getLastSixMonthBuckets,
  getSixMonthsFetchRange,
  getScopeDateRange,
  getScopeLabel,
  getTodayRange,
  type DashboardScope,
} from '@/lib/dashboard-buckets';
import { ALL_ROWS_LIMIT } from '@/lib/pagination';
import { cn } from '@/lib/utils';
import { formatAmount, formatAmountSigned, formatNumber } from '@/lib/format-amount';

function monthRange() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    dateFrom: from.toISOString().slice(0, 10),
    dateTo: now.toISOString().slice(0, 10),
  };
}

const KPI_COLORS: Record<string, { card: string; icon: string; gradient: string }> = {
  blue: {
    card: 'bg-[#5b9dff]/10 text-[#5b9dff] border-[#5b9dff]/25',
    icon: 'bg-[#5b9dff]/10 text-[#5b9dff] border-[#5b9dff]/25',
    gradient: 'from-[#5b9dff]/20 to-transparent',
  },
  emerald: {
    card: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:text-emerald-400',
    icon: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/25 dark:text-emerald-400',
    gradient: 'from-emerald-500/20 to-transparent',
  },
  orange: {
    card: 'bg-orange-500/10 text-orange-600 border-orange-500/25 dark:text-orange-400',
    icon: 'bg-orange-500/10 text-orange-600 border-orange-500/25 dark:text-orange-400',
    gradient: 'from-orange-500/20 to-transparent',
  },
  red: {
    card: 'bg-[#ff4b91]/10 text-[#ff4b91] border-[#ff4b91]/25',
    icon: 'bg-[#ff4b91]/10 text-[#ff4b91] border-[#ff4b91]/25',
    gradient: 'from-[#ff4b91]/20 to-transparent',
  },
  violet: {
    card: 'bg-[#a78bfa]/10 text-[#a78bfa] border-[#a78bfa]/25',
    icon: 'bg-[#a78bfa]/10 text-[#a78bfa] border-[#a78bfa]/25',
    gradient: 'from-[#a78bfa]/20 to-transparent',
  },
  amber: {
    card: 'bg-[#ffb800]/10 text-[#ffb800] border-[#ffb800]/25',
    icon: 'bg-[#ffb800]/10 text-[#ffb800] border-[#ffb800]/25',
    gradient: 'from-[#ffb800]/20 to-transparent',
  },
};

function KpiCard({
  title,
  value,
  icon: Icon,
  color,
  index,
  href,
}: {
  title: string;
  value: string;
  icon: React.ElementType;
  color: keyof typeof KPI_COLORS;
  index: number;
  href?: string;
}) {
  const c = KPI_COLORS[color];
  const inner = (
    <Card className="relative overflow-hidden border border-border/50 bg-card/50 backdrop-blur-xl shadow-md hover:shadow-lg hover:border-border transition-all duration-300 group rounded-xl h-full">
      <div className={cn('absolute inset-0 bg-gradient-to-br opacity-50 group-hover:opacity-100', c.gradient)} />
      <CardContent className="p-3 relative z-10 flex flex-col gap-2 min-h-[4.5rem]">
        <div className="flex items-center gap-2 min-w-0">
          <div className={cn('p-2 rounded-lg border backdrop-blur-md shrink-0', c.icon)}>
            <Icon className="w-4 h-4" />
          </div>
          <p className="flex-1 min-w-0 text-[10px] font-bold text-muted-foreground uppercase tracking-wide whitespace-nowrap overflow-hidden text-ellipsis">
            {title}
          </p>
          {href && (
            <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
          )}
        </div>
        <p className="text-sm xl:text-base font-black leading-snug tracking-tight text-foreground tabular-nums [overflow-wrap:anywhere]">
          {value}
        </p>
      </CardContent>
    </Card>
  );
  return (
    <AnimatedCard index={index}>
      {href ? <Link href={href}>{inner}</Link> : inner}
    </AnimatedCard>
  );
}

const QUICK_LINKS = [
  {
    href: '/admin/sales-orders',
    label: 'Sales Invoices',
    icon: FileText,
    borderClass: 'border-[#5b9dff]/30 hover:border-[#5b9dff]/50',
    gradient: 'from-[#5b9dff]/35 via-[#5b9dff]/15 to-card/70',
    hoverGradient: 'group-hover:from-[#5b9dff]/45 group-hover:via-[#5b9dff]/22',
  },
  {
    href: '/admin/cement-summary',
    label: 'Cement Outstanding',
    icon: Building2,
    borderClass: 'border-orange-500/30 hover:border-orange-500/50',
    gradient: 'from-orange-500/35 via-orange-500/15 to-card/70',
    hoverGradient: 'group-hover:from-orange-500/45 group-hover:via-orange-500/22',
  },
  {
    href: '/admin/payments',
    label: 'Payments',
    icon: CreditCard,
    borderClass: 'border-[#7b61ff]/30 hover:border-[#7b61ff]/50',
    gradient: 'from-[#7b61ff]/35 via-[#7b61ff]/15 to-card/70',
    hoverGradient: 'group-hover:from-[#7b61ff]/45 group-hover:via-[#7b61ff]/22',
  },
  {
    href: '/admin/reports/ledger',
    label: 'Ledger',
    icon: BarChart3,
    borderClass: 'border-emerald-500/30 hover:border-emerald-500/50',
    gradient: 'from-emerald-500/35 via-emerald-500/15 to-card/70',
    hoverGradient: 'group-hover:from-emerald-500/45 group-hover:via-emerald-500/22',
  },
  {
    href: '/admin/customers',
    label: 'Customers',
    icon: Users,
    borderClass: 'border-[#5b9dff]/30 hover:border-[#5b9dff]/50',
    gradient: 'from-[#5b9dff]/28 via-[#7b61ff]/10 to-card/70',
    hoverGradient: 'group-hover:from-[#5b9dff]/38 group-hover:via-[#7b61ff]/18',
  },
  {
    href: '/admin/reports/outstanding',
    label: 'Outstanding',
    icon: TrendingUp,
    borderClass: 'border-[#ff4b91]/30 hover:border-[#ff4b91]/50',
    gradient: 'from-[#ff4b91]/35 via-[#ff4b91]/15 to-card/70',
    hoverGradient: 'group-hover:from-[#ff4b91]/45 group-hover:via-[#ff4b91]/22',
  },
];

export default function AdminDashboard() {
  const queryClient = useQueryClient();
  const range = monthRange();
  const [kpiScope, setKpiScope] = useState<DashboardScope>('month');
  const plFetchRange = useMemo(() => getSixMonthsFetchRange(), []);
  const currentMonth = useMemo(() => getCurrentMonthRange(), []);
  const todayRange = useMemo(() => getTodayRange(), []);
  const scopeDateRange = useMemo(() => getScopeDateRange(kpiScope), [kpiScope]);
  const scopeLabel = useMemo(() => getScopeLabel(kpiScope), [kpiScope]);
  const results = useQueries({
    queries: [
      {
        queryKey: ['dashboard', 'sales-confirmed', 'all'],
        queryFn: () => salesOrdersApi.stats({ status: 'CONFIRMED' }),
      },
      {
        queryKey: ['dashboard', 'sales-confirmed', 'month', range.dateFrom, range.dateTo],
        queryFn: () =>
          salesOrdersApi.stats({
            status: 'CONFIRMED',
            dateFrom: range.dateFrom,
            dateTo: range.dateTo,
          }),
      },
      {
        queryKey: ['dashboard', 'sales-confirmed', 'today', todayRange.dateFrom, todayRange.dateTo],
        queryFn: () =>
          salesOrdersApi.stats({
            status: 'CONFIRMED',
            dateFrom: todayRange.dateFrom,
            dateTo: todayRange.dateTo,
          }),
      },
      {
        queryKey: ['dashboard', 'sales-all'],
        queryFn: () => salesOrdersApi.stats(),
      },
      {
        queryKey: ['dashboard', 'cement-stats'],
        queryFn: () => cementSummaryApi.getStats({ balanceOnly: true }),
      },
      {
        queryKey: ['dashboard', 'payment-stats', 'month', range.dateFrom, range.dateTo],
        queryFn: () => paymentsApi.getStats({ dateFrom: range.dateFrom, dateTo: range.dateTo }),
      },
      {
        queryKey: ['dashboard', 'payment-stats', 'today', todayRange.dateFrom, todayRange.dateTo],
        queryFn: () =>
          paymentsApi.getStats({
            dateFrom: todayRange.dateFrom,
            dateTo: todayRange.dateTo,
          }),
      },
      {
        queryKey: ['dashboard', 'payment-stats', 'all'],
        queryFn: () => paymentsApi.getStats({ allTime: true }),
      },
      {
        queryKey: ['dashboard', 'customers-summary'],
        queryFn: () => customersApi.summary(),
      },
      {
        queryKey: ['dashboard', 'customers-outstanding'],
        queryFn: () => customersApi.list({ limit: 500 }),
      },
      {
        queryKey: ['dashboard', 'pending-invoices'],
        queryFn: () => salesOrdersApi.list({ status: 'PENDING', limit: 8 }),
      },
      {
        queryKey: ['dashboard', 'pending-cheques'],
        queryFn: () => paymentsApi.getCheques({ status: 'PENDING', limit: 200 }),
      },
    ],
  });

  const [
    confirmedStatsAllQ,
    confirmedStatsMonthQ,
    confirmedStatsTodayQ,
    allStatsQ,
    cementStatsQ,
    paymentStatsMonthQ,
    paymentStatsTodayQ,
    paymentStatsAllQ,
    customerSummaryQ,
    customersListQ,
    pendingOrdersQ,
    pendingChequesQ,
  ] = results;

  const { data: expensesMonth = [], isLoading: expensesMonthLoading } = useQuery({
    queryKey: ['dashboard', 'expenses', 'month', range.dateFrom, range.dateTo],
    queryFn: async () => {
      const result = await expensesApi.list({
        startDate: range.dateFrom,
        endDate: range.dateTo,
        limit: ALL_ROWS_LIMIT,
      });
      return result.items;
    },
  });

  const { data: expensesAll = [], isLoading: expensesAllLoading } = useQuery({
    queryKey: ['dashboard', 'expenses', 'all'],
    queryFn: async () => {
      const result = await expensesApi.list({ limit: ALL_ROWS_LIMIT });
      return result.items;
    },
  });

  const { data: expensesToday = [], isLoading: expensesTodayLoading } = useQuery({
    queryKey: ['dashboard', 'expenses', 'today', todayRange.dateFrom, todayRange.dateTo],
    queryFn: async () => {
      const result = await expensesApi.list({
        startDate: todayRange.dateFrom,
        endDate: todayRange.dateTo,
        limit: ALL_ROWS_LIMIT,
      });
      return result.items;
    },
  });

  const isLoading =
    results.some((r) => r.isLoading) ||
    expensesMonthLoading ||
    expensesAllLoading ||
    expensesTodayLoading;

  const { data: plPaymentStats, isLoading: plPaymentsLoading } = useQuery({
    queryKey: ['dashboard', 'pl-payments', plFetchRange.dateFrom, plFetchRange.dateTo],
    queryFn: () =>
      paymentsApi.getStats({
        dateFrom: plFetchRange.dateFrom,
        dateTo: plFetchRange.dateTo,
      }),
  });

  const { data: plExpenses = [], isLoading: plExpensesLoading } = useQuery({
    queryKey: ['dashboard', 'pl-expenses', plFetchRange.dateFrom, plFetchRange.dateTo],
    queryFn: async () => {
      const result = await expensesApi.list({
        startDate: plFetchRange.dateFrom,
        endDate: plFetchRange.dateTo,
        limit: ALL_ROWS_LIMIT,
      });
      return result.items;
    },
  });

  const { data: lanwaSupplier } = useQuery({
    queryKey: ['suppliers', 'lanwa-summary'],
    queryFn: () => suppliersApi.lanwaSummary(),
  });

  const { data: plOrdersData, isLoading: plOrdersLoading } = useQuery({
    queryKey: ['dashboard', 'pl-orders', plFetchRange.dateFrom],
    queryFn: () =>
      salesOrdersApi.list({
        status: 'CONFIRMED',
        dateFrom: plFetchRange.dateFrom,
        dateTo: plFetchRange.dateTo,
        limit: 500,
      }),
  });

  const plOverviewLoading = plPaymentsLoading || plExpensesLoading || plOrdersLoading;
  const plOrders = plOrdersData?.items ?? [];

  const refreshDashboard = () => {
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['cement-stats'] });
    queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    queryClient.invalidateQueries({ queryKey: ['payments'] });
    queryClient.invalidateQueries({ queryKey: ['cheques'] });
    queryClient.invalidateQueries({ queryKey: ['customers'] });
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
  };

  const confirmedStatsAll = confirmedStatsAllQ.data;
  const confirmedStatsMonth = confirmedStatsMonthQ.data;
  const confirmedStatsToday = confirmedStatsTodayQ.data;
  const allStats = allStatsQ.data;
  const cementStats = cementStatsQ.data;
  const paymentStatsMonth = paymentStatsMonthQ.data;
  const paymentStatsToday = paymentStatsTodayQ.data;
  const paymentStatsAll = paymentStatsAllQ.data;
  const activePaymentStats =
    kpiScope === 'today'
      ? paymentStatsToday
      : kpiScope === 'month'
        ? paymentStatsMonth
        : paymentStatsAll;
  const activeOrderStats =
    kpiScope === 'today'
      ? confirmedStatsToday
      : kpiScope === 'month'
        ? confirmedStatsMonth
        : confirmedStatsAll;
  const activeExpenses =
    kpiScope === 'today' ? expensesToday : kpiScope === 'month' ? expensesMonth : expensesAll;
  const customerSummary = customerSummaryQ.data;
  const customersList = customersListQ.data?.items ?? [];
  const pendingOrders = pendingOrdersQ.data?.items ?? [];
  const pendingCheques = pendingChequesQ.data?.items ?? [];

  const cementOutstanding = useMemo(
    () => (cementStats?.byRep ?? []).reduce((s, r) => s + Number(r.totalBalance || 0), 0),
    [cementStats],
  );

  const totalReceivables = useMemo(
    () => customersList.reduce((s, c) => s + Number(c.outstandingBalance || 0), 0),
    [customersList],
  );

  const incomeByDay = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of plPaymentStats?.daily ?? []) {
      if (d.paymentType === 'CHEQUE_RETURN' || Number(d.total) <= 0) continue;
      const day = String(d.day).slice(0, 10);
      map.set(day, (map.get(day) || 0) + Number(d.total));
    }
    return map;
  }, [plPaymentStats]);

  const orderOutstandingInBucket = (order: SalesOrderItem, from: string, to: string) => {
    const created = order.createdAt?.slice(0, 10);
    if (!created || !dateInRange(created, from, to)) return 0;
    const lines = order.lines ?? [];
    const total = lines.reduce(
      (s, l) => s + Number(l.quantity || 0) * Number(l.unitPrice || 0),
      0,
    );
    const credit = order.creditAmount != null ? Number(order.creditAmount) : Math.max(total - Number(order.paidAmount || 0), 0);
    return Math.max(credit, 0);
  };

  const chartGroups = useMemo((): FinancialBarGroup[] => {
    const buckets = getLastSixMonthBuckets();
    return buckets.map((b) => {
      let income = 0;
      incomeByDay.forEach((amt, day) => {
        if (dateInRange(day, b.dateFrom, b.dateTo)) income += amt;
      });

      const expense = plExpenses
        .filter((e) => dateInRange(String(e.expenseDate).slice(0, 10), b.dateFrom, b.dateTo))
        .reduce((s, e) => s + Number(e.amount || 0), 0);

      const outstanding = plOrders.reduce(
        (s, o) => s + orderOutstandingInBucket(o, b.dateFrom, b.dateTo),
        0,
      );

      return { label: b.label, income, expense, outstanding };
    });
  }, [incomeByDay, plExpenses, plOrders]);

  const plIncome = useMemo(() => {
    if (scopeDateRange) {
      let total = 0;
      incomeByDay.forEach((amt, day) => {
        if (dateInRange(day, scopeDateRange.dateFrom, scopeDateRange.dateTo)) total += amt;
      });
      return total;
    }
    return chartGroups.reduce((s, g) => s + g.income, 0);
  }, [kpiScope, chartGroups, incomeByDay, scopeDateRange]);

  const plExpense = useMemo(() => {
    if (scopeDateRange) {
      return activeExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    }
    return chartGroups.reduce((s, g) => s + g.expense, 0);
  }, [kpiScope, chartGroups, activeExpenses, scopeDateRange]);

  const plOutstanding = useMemo(() => {
    if (scopeDateRange) {
      return plOrders.reduce(
        (s, o) =>
          s + orderOutstandingInBucket(o, scopeDateRange.dateFrom, scopeDateRange.dateTo),
        0,
      );
    }
    return chartGroups[chartGroups.length - 1]?.outstanding ?? totalReceivables;
  }, [kpiScope, chartGroups, plOrders, scopeDateRange, totalReceivables]);

  const plProfit = plIncome - plExpense;

  const plScopeLabel = scopeLabel;

  /** Cash + bank + cheques cashed (confirmed money in hand). */
  const confirmedCashedSale = useMemo(() => {
    const di = activePaymentStats?.dailyIncome;
    if (di) {
      return { total: di.received.total.total };
    }
    return { total: 0 };
  }, [activePaymentStats]);

  /** Cheques collected but still uncashed. */
  const uncashedCheques = useMemo(() => {
    if (kpiScope === 'today') {
      const due = activePaymentStats?.chequeToday?.dueToday;
      return { total: due?.total ?? 0, count: due?.count ?? 0 };
    }
    if (kpiScope === 'month') {
      const due = activePaymentStats?.dailyIncome?.pendingToReceive?.chequesDue;
      return { total: due?.total ?? 0, count: due?.count ?? 0 };
    }
    return {
      total: pendingCheques.reduce((s, c) => s + Number(c.amount || 0), 0),
      count: pendingCheques.length,
    };
  }, [kpiScope, activePaymentStats, pendingCheques]);

  const orderKpiValue = useMemo(() => {
    const count = activeOrderStats?.totalCount ?? 0;
    const qty = activeOrderStats?.totalQuantity ?? 0;
    return `${count} (${formatAmount(qty)})`;
  }, [activeOrderStats]);

  const { otherExpensesTotal, supplierPaymentsTotal } = useMemo(() => {
    let other = 0;
    let supplier = 0;
    for (const e of activeExpenses) {
      const amt = Number(e.amount || 0);
      if (e.sourceType === 'SUPPLIER_PAYMENT') supplier += amt;
      else other += amt;
    }
    return { otherExpensesTotal: other, supplierPaymentsTotal: supplier };
  }, [activeExpenses]);

  const overdueCheques = useMemo(
    () => pendingCheques.filter((c) => c.urgency === 'OVERDUE'),
    [pendingCheques],
  );

  const actionItems = useMemo(() => {
    const items: {
      id: string;
      text: string;
      sub: string;
      href: string;
      icon: React.ElementType;
      color: string;
      bg: string;
    }[] = [];

    for (const c of overdueCheques.slice(0, 3)) {
      items.push({
        id: `ch-${c.id}`,
        text: `Overdue cheque #${c.chequeNumber || '—'}`,
        sub: `${c.salesOrder?.customer?.name || 'Customer'} · ${formatAmount(c.amount)}`,
        href: '/admin/payments',
        icon: AlertTriangle,
        color: 'text-red-500',
        bg: 'bg-red-500/10',
      });
    }

    for (const o of pendingOrders.slice(0, 3)) {
      items.push({
        id: `inv-${o.id}`,
        text: `Draft invoice ${o.invoiceNo}`,
        sub: o.customer?.name || 'No customer · needs confirmation',
        href: `/admin/sales-orders/${o.id}`,
        icon: FileText,
        color: 'text-amber-500',
        bg: 'bg-amber-500/10',
      });
    }

    const top = cementStats?.topCustomers?.[0];
    if (top && Number(top.totalBalance) > 0) {
      items.push({
        id: 'top-cust',
        text: `High balance: ${top.customerName}`,
        sub: `${top.salesRep} · ${formatAmount(top.totalBalance)} outstanding`,
        href: '/admin/cement-summary',
        icon: Building2,
        color: 'text-orange-500',
        bg: 'bg-orange-500/10',
      });
    }

    if ((paymentStatsMonth?.nearExpiry ?? 0) > 0 && items.length < 6) {
      items.push({
        id: 'cheque-soon',
        text: `${paymentStatsMonth?.nearExpiry} cheque(s) due within 30 days`,
        sub: 'Review before expiry',
        href: '/admin/payments',
        icon: Receipt,
        color: 'text-orange-500',
        bg: 'bg-orange-500/10',
      });
    }

    return items.slice(0, 6);
  }, [overdueCheques, pendingOrders, cementStats, paymentStatsMonth]);

  return (
    <PageTransition>
      <div className="space-y-6 pb-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <motion.h1
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-foreground to-foreground/70"
          >
            Dashboard
          </motion.h1>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex gap-1 p-1 bg-muted/50 rounded-xl border border-border/50">
              <Button
                type="button"
                size="sm"
                variant={kpiScope === 'month' ? 'default' : 'ghost'}
                className={cn('h-8 px-3 text-xs font-bold rounded-lg', kpiScope === 'month' && 'shadow-sm')}
                onClick={() => setKpiScope('month')}
              >
                <CalendarDays className="w-3.5 h-3.5 mr-1.5" />
                This month
              </Button>
              <Button
                type="button"
                size="sm"
                variant={kpiScope === 'today' ? 'default' : 'ghost'}
                className={cn('h-8 px-3 text-xs font-bold rounded-lg', kpiScope === 'today' && 'shadow-sm')}
                onClick={() => setKpiScope('today')}
              >
                Today
              </Button>
              <Button
                type="button"
                size="sm"
                variant={kpiScope === 'all' ? 'default' : 'ghost'}
                className={cn('h-8 px-3 text-xs font-bold rounded-lg', kpiScope === 'all' && 'shadow-sm')}
                onClick={() => setKpiScope('all')}
              >
                All
              </Button>
            </div>
            <Button
              className="bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/25 rounded-xl"
              onClick={refreshDashboard}
              disabled={isLoading}
            >
              <RefreshCw className={cn('w-4 h-4 mr-2', isLoading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        {/* KPI overview */}
        <div className="space-y-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-muted-foreground">
              Overview
            </h2>
            <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              {scopeLabel}
            </span>
          </div>
          {isLoading ? (
            <DashboardCardsSkeleton count={6} />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 items-stretch">
              <KpiCard
                index={0}
                title="Confirmed cashed sale"
                value={formatAmount(confirmedCashedSale.total)}
                icon={DollarSign}
                color="emerald"
                href="/admin/payments"
              />
              <KpiCard
                index={1}
                title="uncashed cheques"
                value={formatAmount(uncashedCheques.total)}
                icon={Receipt}
                color="amber"
                href="/admin/payments"
              />
              <KpiCard
                index={2}
                title="Cement outstanding"
                value={formatAmount(cementOutstanding)}
                icon={Building2}
                color="orange"
                href="/admin/cement-summary"
              />
              <KpiCard
                index={3}
                title="Confirmed orders"
                value={orderKpiValue}
                icon={FileText}
                color="blue"
                href="/admin/sales-orders"
              />
              <KpiCard
                index={4}
                title="Other expenses"
                value={formatAmount(otherExpensesTotal)}
                icon={TrendingDown}
                color="red"
                href="/admin/expenses"
              />
              <KpiCard
                index={5}
                title="Supplier payments"
                value={formatAmount(supplierPaymentsTotal)}
                icon={Banknote}
                color="violet"
                href="/admin/suppliers"
              />
            </div>
          )}
        </div>

        {/* Income / Expense / Outstanding overview + P&L */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="grid grid-cols-1 xl:grid-cols-3 gap-4"
        >
          <Card className="xl:col-span-2 border border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl">
            <CardHeader className="pb-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <CardTitle className="text-lg font-bold flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-primary" />
                  Financial overview
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground ml-1">
                    · Last 6 months
                  </span>
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {plOverviewLoading ? (
                <div className="flex items-end justify-center gap-2 h-48 py-4">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="flex gap-0.5">
                      <div className="w-7 h-28 bg-muted animate-pulse rounded-t-md" />
                      <div className="w-7 h-20 bg-muted animate-pulse rounded-t-md" />
                      <div className="w-7 h-24 bg-muted animate-pulse rounded-t-md" />
                    </div>
                  ))}
                </div>
              ) : (
                <GroupedFinancialBarChart groups={chartGroups} />
              )}
            </CardContent>
          </Card>

          <Card
            className={cn(
              'border shadow-lg rounded-2xl overflow-hidden',
              plProfit < 0
                ? 'border-red-500/30 bg-gradient-to-br from-red-500/10 via-card/80 to-card/50'
                : 'border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-card/80 to-card/50',
            )}
          >
            <CardHeader className="pb-2">
              <CardTitle className="text-lg font-bold flex flex-wrap items-center gap-2">
                Profit & Loss
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  · {plScopeLabel}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3 rounded-xl border border-border/50 bg-background/50 p-4">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-emerald-500" />
                    Income
                  </span>
                  <span className="font-bold text-emerald-600 tabular-nums">
                    {formatAmount(plIncome)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-sm">
                  <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                    <Minus className="w-3.5 h-3.5 text-red-500" />
                    Expense
                  </span>
                  <span className="font-bold text-red-600 tabular-nums">
                    {formatAmount(plExpense)}
                  </span>
                </div>
                <div className="h-px bg-border/60" />
                <div className="flex justify-between items-center">
                  <span className="text-sm font-bold text-foreground">
                    {plProfit < 0 ? 'Net loss' : 'Net profit'}
                  </span>
                  <span
                    className={cn(
                      'text-2xl font-black tabular-nums tracking-tight',
                      plProfit < 0 ? 'text-red-600' : 'text-emerald-600',
                    )}
                  >
                    {formatAmountSigned(plProfit)}
                  </span>
                </div>
              </div>

              <div
                className={cn(
                  'flex items-center justify-center gap-3 p-3 rounded-xl border',
                  plProfit < 0
                    ? 'bg-red-500/10 border-red-500/20 text-red-700 dark:text-red-400'
                    : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400',
                )}
              >
                {plProfit < 0 ? (
                  <TrendingDown className="w-8 h-8 shrink-0" />
                ) : (
                  <TrendingUp className="w-8 h-8 shrink-0" />
                )}
                <p className="text-xs font-bold uppercase tracking-wider">
                  {plProfit < 0 ? 'Operating at a loss' : 'Operating profit'}
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {/* Quick links */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {QUICK_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                'group relative overflow-hidden flex items-center gap-2.5 p-3 rounded-xl border',
                'bg-card/50 backdrop-blur-xl shadow-sm transition-all duration-200',
                'hover:shadow-[0_8px_24px_rgba(0,0,0,0.25)] hover:-translate-y-0.5',
                link.borderClass,
              )}
            >
              <div
                className={cn(
                  'absolute inset-0 bg-gradient-to-br opacity-90 transition-opacity duration-200',
                  'group-hover:opacity-100',
                  link.gradient,
                  link.hoverGradient,
                )}
              />
              <link.icon className="relative z-10 w-4 h-4 shrink-0 text-foreground" />
              <span className="relative z-10 text-xs font-bold text-foreground whitespace-nowrap">
                {link.label}
              </span>
            </Link>
          ))}
        </div>

        {/* Charts row — shared Today / This month / Yearly filter */}
        <DashboardChartsPeriodProvider>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="lg:col-span-1 w-full min-w-0 flex"
            >
              <TopOrderCustomersCard className="flex-1 w-full" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="lg:col-span-1 w-full min-w-0 flex"
            >
              <CementByRepCard className="flex-1 w-full" />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="lg:col-span-1 w-full min-w-0 flex"
            >
              <CollectionsSummaryCard
                className="flex-1 w-full"
                stats={activePaymentStats}
                pendingCheques={pendingCheques}
                scopeLabel={scopeLabel}
              />
            </motion.div>
          </div>
        </DashboardChartsPeriodProvider>

        {/* Bottom row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="lg:col-span-2"
          >
            <CementTopCustomersChart
              className="border border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl h-full"
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="lg:col-span-1"
          >
            <Card className="border border-border/50 bg-card/50 backdrop-blur-xl shadow-lg h-full rounded-2xl">
              <CardHeader className="border-b border-border/50 pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500" />
                      Needs attention
                    </CardTitle>
                  </div>
                  <LayoutGrid className="w-4 h-4 text-muted-foreground" />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {actionItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground p-6 text-center">All clear — no urgent items.</p>
                ) : (
                  <div className="divide-y divide-border/50">
                    {actionItems.map((action) => (
                      <Link
                        key={action.id}
                        href={action.href}
                        className="p-4 flex items-center gap-3 hover:bg-muted/30 transition-colors"
                      >
                        <div className={cn('p-2.5 rounded-xl shrink-0', action.bg, action.color)}>
                          <action.icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{action.text}</p>
                          <p className="text-xs text-muted-foreground truncate">{action.sub}</p>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-muted-foreground shrink-0" />
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </div>

      </div>
    </PageTransition>
  );
}
