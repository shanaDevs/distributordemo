'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  getTopCustomersPeriodRange,
  type TopCustomersPeriod,
} from '@/lib/dashboard-buckets';

export const CHART_PERIOD_OPTIONS: { key: TopCustomersPeriod; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'month', label: 'This month' },
  { key: 'year', label: 'Yearly' },
];

type DashboardChartsPeriodContextValue = {
  period: TopCustomersPeriod;
  setPeriod: (period: TopCustomersPeriod) => void;
  range: ReturnType<typeof getTopCustomersPeriodRange>;
};

const DashboardChartsPeriodContext = createContext<DashboardChartsPeriodContextValue | null>(
  null,
);

export function DashboardChartsPeriodProvider({
  children,
  defaultPeriod = 'month',
}: {
  children: ReactNode;
  defaultPeriod?: TopCustomersPeriod;
}) {
  const [period, setPeriod] = useState<TopCustomersPeriod>(defaultPeriod);
  const range = useMemo(() => getTopCustomersPeriodRange(period), [period]);

  return (
    <DashboardChartsPeriodContext.Provider value={{ period, setPeriod, range }}>
      {children}
    </DashboardChartsPeriodContext.Provider>
  );
}

export function useDashboardChartsPeriod() {
  const ctx = useContext(DashboardChartsPeriodContext);
  if (!ctx) {
    throw new Error('useDashboardChartsPeriod must be used within DashboardChartsPeriodProvider');
  }
  return ctx;
}

export function DashboardChartsPeriodTabs({ className }: { className?: string }) {
  const { period, setPeriod } = useDashboardChartsPeriod();
  return (
    <ChartPeriodTabs period={period} onPeriodChange={setPeriod} className={className} />
  );
}

export function ChartPeriodTabs({
  period,
  onPeriodChange,
  className,
}: {
  period: TopCustomersPeriod;
  onPeriodChange: (period: TopCustomersPeriod) => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex gap-1 p-0.5 bg-muted/50 rounded-lg border border-border/50 w-full',
        className,
      )}
    >
      {CHART_PERIOD_OPTIONS.map((p) => (
        <Button
          key={p.key}
          type="button"
          size="sm"
          variant={period === p.key ? 'default' : 'ghost'}
          className={cn(
            'h-7 flex-1 text-[10px] font-bold rounded-md px-1',
            period === p.key && 'shadow-sm',
          )}
          onClick={() => onPeriodChange(p.key)}
        >
          {p.label}
        </Button>
      ))}
    </div>
  );
}
