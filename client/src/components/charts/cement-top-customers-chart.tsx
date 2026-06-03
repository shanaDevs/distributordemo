'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Building2, TrendingDown } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { HorizontalBarChart } from '@/components/charts/horizontal-bar-chart';
import { cementSummaryApi } from '@/lib/api/cementSummary';
import { formatAmount } from '@/lib/format-amount';

const BAR_COLOR = 'bg-gradient-to-r from-red-500 to-orange-500';

export function CementTopCustomersChart({
  className,
  limit = 8,
  showHeader = true,
}: {
  className?: string;
  limit?: number;
  showHeader?: boolean;
}) {
  const { data: stats, isLoading, isError } = useQuery({
    queryKey: ['cement-stats', 'dashboard'],
    queryFn: () => cementSummaryApi.getStats({ balanceOnly: true }),
  });

  const chartData = useMemo(() => {
    const top = (stats?.topCustomers ?? []).slice(0, limit);
    return top.map((c) => ({
      label: c.customerName,
      value: Number(c.totalBalance) || 0,
      color: BAR_COLOR,
    }));
  }, [stats, limit]);

  const maxValue = chartData[0]?.value ?? 0;
  const totalOutstanding = useMemo(
    () => chartData.reduce((s, d) => s + d.value, 0),
    [chartData]
  );

  const body = (
    <>
      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: limit }).map((_, i) => (
            <div key={i} className="h-8 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      )}
      {!isLoading && isError && (
        <p className="text-sm text-muted-foreground py-8 text-center">Could not load cement outstanding data.</p>
      )}
      {!isLoading && !isError && chartData.length === 0 && (
        <div className="py-10 text-center">
          <Building2 className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground">No outstanding cement balances yet.</p>
          <Button variant="link" size="sm" className="mt-2" asChild>
            <Link href="/admin/cement-summary">Import cement summary</Link>
          </Button>
        </div>
      )}
      {!isLoading && !isError && chartData.length > 0 && (
        <HorizontalBarChart data={chartData} maxValue={maxValue} />
      )}
    </>
  );

  if (!showHeader) {
    return <div className={className}>{body}</div>;
  }

  return (
    <Card className={className}>
      <CardHeader className="border-b border-border/50 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-red-500" />
              Balance distribution (top customers)
            </CardTitle>
            <CardDescription>
              Cement outstanding from live sales invoices
              {totalOutstanding > 0 && (
                <span className="text-red-500 font-semibold">
                  {' '}
                  · Top {chartData.length} total {formatAmount(totalOutstanding)}
                </span>
              )}
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" className="rounded-lg shrink-0" asChild>
            <Link href="/admin/cement-summary">Full report</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-6">{body}</CardContent>
    </Card>
  );
}
