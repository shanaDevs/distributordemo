'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Banknote, Building2, Receipt } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';
import { paymentsApi } from '@/lib/api/payments';
import {
  getTopCustomersPeriodRange,
  type TopCustomersPeriod,
} from '@/lib/dashboard-buckets';

const METHODS = [
  { key: 'CASH', label: 'Cash', icon: Banknote, bar: 'bg-emerald-500', text: 'text-emerald-600' },
  { key: 'BANK', label: 'Bank', icon: Building2, bar: 'bg-blue-500', text: 'text-blue-600' },
  { key: 'CHEQUE', label: 'Cheque (cashed)', icon: Receipt, bar: 'bg-orange-500', text: 'text-orange-600' },
] as const;

function formatRs(n: number) {
  return formatAmount(n);
}

export function IncomeByPaymentMethod({
  className,
  period = 'month',
}: {
  className?: string;
  period?: TopCustomersPeriod;
}) {
  const range = getTopCustomersPeriodRange(period);

  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard', 'income-by-payment', period, range.dateFrom, range.dateTo],
    queryFn: () =>
      paymentsApi.getStats({
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
      }),
  });

  const { byMethod, totalIncome, maxMethod } = useMemo(() => {
    const rows = stats?.rows ?? [];
    const byMethod = METHODS.map((m) => ({
      ...m,
      value: rows
        .filter((r) => r.paymentType === m.key && r.status === 'CASHED' && Number(r.total) > 0)
        .reduce((s, r) => s + Number(r.total), 0),
    }));

    let totalIncome = byMethod.reduce((s, m) => s + m.value, 0);
    if (totalIncome <= 0) {
      const daily = stats?.daily ?? [];
      totalIncome = daily
        .filter((d) => d.paymentType !== 'CHEQUE_RETURN' && Number(d.total) > 0)
        .reduce((s, d) => s + Number(d.total), 0);
    }

    const maxMethod = Math.max(...byMethod.map((m) => m.value), 1);
    return { byMethod, totalIncome, maxMethod };
  }, [stats]);

  if (isLoading) {
    return (
      <div className={cn('space-y-2', className)}>
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-8 rounded-md bg-muted animate-pulse" />
        ))}
      </div>
    );
  }

  if (totalIncome <= 0) {
    return (
      <p className={cn('text-xs text-muted-foreground py-4 text-center', className)}>
        No cashed income for {range.label.toLowerCase()}
      </p>
    );
  }

  return (
    <div className={cn('space-y-2.5', className)}>
      {byMethod.map((m) => {
        const Icon = m.icon;
        const pct = totalIncome ? Math.round((m.value / totalIncome) * 100) : 0;
        return (
          <div key={m.key} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={cn('font-semibold flex items-center gap-1.5', m.text)}>
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </span>
              <span className="font-bold tabular-nums text-foreground">
                {formatRs(m.value)}
                {pct > 0 && (
                  <span className="text-muted-foreground font-normal ml-1">({pct}%)</span>
                )}
              </span>
            </div>
            <div className="h-2 rounded-full bg-muted/80 overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all', m.bar)}
                style={{ width: `${(m.value / maxMethod) * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
