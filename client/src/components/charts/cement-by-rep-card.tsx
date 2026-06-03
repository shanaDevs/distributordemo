'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { RepDonutChart } from '@/components/charts/rep-donut-chart';
import { IncomeByPaymentMethod } from '@/components/charts/income-by-payment-method';
import { ChartPeriodTabs } from '@/components/charts/dashboard-charts-period';
import { formatAmount } from '@/lib/format-amount';
import {
  getTopCustomersPeriodRange,
  type TopCustomersPeriod,
} from '@/lib/dashboard-buckets';
import { cementSummaryApi } from '@/lib/api/cementSummary';
import { paymentsApi } from '@/lib/api/payments';
import { cn } from '@/lib/utils';

function formatRs(n: number) {
  return formatAmount(n);
}

export function CementByRepCard({
  segments: _segmentsLegacy,
  className,
}: {
  /** @deprecated Loaded inside card by period via `/cement-summary/stats` */
  segments?: { label: string; value: number }[];
  className?: string;
}) {
  const [period, setPeriod] = useState<TopCustomersPeriod>('month');
  const range = getTopCustomersPeriodRange(period);

  const { data: cementStatsPeriod, isLoading: cementLoading } = useQuery({
    queryKey: ['dashboard', 'cement-by-rep', period, range.dateFrom, range.dateTo],
    queryFn: () =>
      cementSummaryApi.getStats({
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
      }),
  });

  const segments = useMemo(
    () =>
      (cementStatsPeriod?.byRep ?? [])
        .filter((r) => Number(r.totalBalance) > 0)
        .map((r) => ({ label: r.salesRep, value: Number(r.totalBalance) })),
    [cementStatsPeriod],
  );

  const { data: paymentStats, isLoading: paymentLoading } = useQuery({
    queryKey: ['dashboard', 'cement-card-payments', period, range.dateFrom, range.dateTo],
    queryFn: () =>
      paymentsApi.getStats({
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
      }),
  });

  const { pendingCheque, chequeAlerts } = useMemo(() => {
    const rows = paymentStats?.rows ?? [];
    const pendingCheque = rows
      .filter((r) => r.paymentType === 'CHEQUE' && r.status === 'PENDING')
      .reduce((s, r) => s + Number(r.total), 0);
    const chequeAlerts = (paymentStats?.overdue ?? 0) + (paymentStats?.nearExpiry ?? 0);
    return { pendingCheque, chequeAlerts };
  }, [paymentStats]);

  return (
    <Card
      className={cn(
        'border border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl',
        'h-full flex flex-col min-h-0',
        className,
      )}
    >
      <CardHeader className="pb-2 space-y-2 shrink-0">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Building2 className="w-4 h-4 text-orange-500" />
          Cement by rep
        </CardTitle>
        <ChartPeriodTabs period={period} onPeriodChange={setPeriod} />
        <p className="text-[10px] text-muted-foreground font-medium">{range.label}</p>
      </CardHeader>

      <CardContent className="flex flex-col flex-1 min-h-0 gap-3 pb-4 pt-0">
        <div className="shrink-0 max-w-[200px] mx-auto w-full space-y-1">
          {cementLoading ? (
            <div className="aspect-square max-h-[200px] rounded-xl bg-muted animate-pulse mx-auto w-full" />
          ) : (
            <RepDonutChart segments={segments} variant="card" centerTitle="Outstanding" />
          )}
          <p className="text-[9px] text-muted-foreground text-center leading-snug px-1">
            Cement invoices dated {range.dateFrom === range.dateTo ? range.dateFrom : `${range.dateFrom} → ${range.dateTo}`}. Collections below follow payment dates.
          </p>
        </div>

        <div className="border-t border-border/50 pt-3 space-y-2.5 shrink-0">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-500 shrink-0" />
            Income by payment method
          </h3>
          <p className="text-[9px] text-muted-foreground -mt-1">
            All receipts in period (cash/bank/cheques cashed) — not split by cement only.
          </p>
          {paymentLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-6 rounded-md bg-muted animate-pulse" />
              ))}
            </div>
          ) : (
            <IncomeByPaymentMethod period={period} />
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 shrink-0 mt-auto">
          <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5">
            <p className="text-[9px] font-bold uppercase text-amber-700/80 dark:text-amber-400">
              Cheque pending
            </p>
            <p className="text-sm font-black text-amber-600 tabular-nums mt-0.5">
              {paymentLoading ? '—' : formatRs(pendingCheque)}
            </p>
          </div>
          <div className="rounded-lg border border-red-500/20 bg-red-500/5 p-2.5">
            <p className="text-[9px] font-bold uppercase text-red-700/80 dark:text-red-400">
              Need action
            </p>
            <p className="text-sm font-black text-red-600 tabular-nums mt-0.5">
              {paymentLoading ? '—' : chequeAlerts}
            </p>
            <p className="text-[9px] text-muted-foreground">overdue + due soon</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
