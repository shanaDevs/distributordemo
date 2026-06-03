'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { HorizontalBarChart } from '@/components/charts/horizontal-bar-chart';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/format-amount';
import { salesOrdersApi } from '@/lib/api/salesOrders';
import {
  DashboardChartsPeriodTabs,
  useDashboardChartsPeriod,
} from '@/components/charts/dashboard-charts-period';

const BAR_COLOR = 'bg-gradient-to-r from-emerald-600 to-emerald-400';

function shortName(name: string, max = 18) {
  if (name.length <= max) return name;
  return `${name.slice(0, max - 1)}…`;
}

export function TopOrderCustomersCard({ className }: { className?: string }) {
  const { period, range } = useDashboardChartsPeriod();

  const { data: customers = [], isLoading } = useQuery({
    queryKey: ['dashboard', 'top-order-customers', period, range.dateFrom, range.dateTo],
    queryFn: () =>
      salesOrdersApi.topCustomers({
        dateFrom: range.dateFrom,
        dateTo: range.dateTo,
        limit: 5,
        status: 'CONFIRMED',
      }),
  });

  const chartData = useMemo(
    () =>
      customers.map((c) => ({
        label: shortName(c.customerName),
        fullLabel: c.customerName,
        value: Number(c.itemCount ?? c.orderCount) || 0,
        color: BAR_COLOR,
      })),
    [customers],
  );

  const maxChartValue = chartData[0]?.value ?? 1;

  return (
    <Card
      className={cn(
        'border border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl',
        'h-full flex flex-col min-h-0 overflow-hidden',
        className,
      )}
    >
      <CardHeader className="pb-2 space-y-2">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-500" />
          Top order customers
        </CardTitle>
        <DashboardChartsPeriodTabs />
        <p className="text-[10px] text-muted-foreground font-medium">
          {range.label} · Top 5 by item qty
        </p>
      </CardHeader>
      <CardContent className="flex flex-col flex-1 min-h-0 gap-4 pb-4">
        {isLoading ? (
          <div className="space-y-3">
            <div className="h-36 rounded-lg bg-muted animate-pulse" />
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-6 rounded-md bg-muted animate-pulse" />
              ))}
            </div>
          </div>
        ) : customers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">No orders in this period</p>
        ) : (
          <>
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
              <p className="text-[9px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-400 mb-3">
                Order items by customer
              </p>
              <HorizontalBarChart
                data={chartData}
                maxValue={maxChartValue}
                formatValue={(n) =>
                  n.toLocaleString('en-LK', { maximumFractionDigits: 0 })
                }
                valueClassName="text-emerald-600 dark:text-emerald-400"
              />
            </div>

            <div className="rounded-lg border border-border/60 overflow-hidden">
              <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground px-2.5 py-1.5 bg-muted/30 border-b border-border/60">
                Details
              </p>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-border/60">
                    <TableHead className="h-7 text-[9px] font-bold px-1 w-6">#</TableHead>
                    <TableHead className="h-7 text-[9px] font-bold px-1">Customer</TableHead>
                    <TableHead className="h-7 text-[9px] font-bold px-1">Ref</TableHead>
                    <TableHead className="h-7 text-[9px] font-bold px-1 text-right">Orders</TableHead>
                    <TableHead className="h-7 text-[9px] font-bold px-1 text-right">Items</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {customers.map((c, i) => (
                    <TableRow
                      key={`row-${c.customerId ?? 'n'}-${i}`}
                      className="border-border/40 hover:bg-muted/30"
                    >
                      <TableCell className="py-1.5 px-1 text-[10px] text-muted-foreground font-bold">
                        {i + 1}
                      </TableCell>
                      <TableCell
                        className="py-1.5 px-1 text-[10px] font-medium text-foreground max-w-[90px] truncate"
                        title={c.customerName}
                      >
                        {c.customerName}
                      </TableCell>
                      <TableCell
                        className="py-1.5 px-1 text-[10px] text-muted-foreground max-w-[64px] truncate"
                        title={c.refName}
                      >
                        {c.refName}
                      </TableCell>
                      <TableCell className="py-1.5 px-1 text-[10px] font-semibold text-right tabular-nums text-foreground">
                        {c.orderCount}
                      </TableCell>
                      <TableCell className="py-1.5 px-1 text-[10px] font-black text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatNumber(c.itemCount ?? c.orderCount, 0)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
