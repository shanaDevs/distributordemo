'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  CreditCard,
  Banknote,
  Building2,
  Receipt,
  ArrowRight,
  TrendingUp,
  CalendarCheck,
  AlertTriangle,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';
import type { PaymentItem, PaymentStats } from '@/lib/api/payments';

function formatRs(n: number) {
  return formatAmount(n);
}

const METHODS = [
  { key: 'CASH', label: 'Cash', icon: Banknote, bar: 'bg-emerald-500', text: 'text-emerald-600' },
  { key: 'BANK', label: 'Bank', icon: Building2, bar: 'bg-blue-500', text: 'text-blue-600' },
  { key: 'CHEQUE', label: 'Cheque (cashed)', icon: Receipt, bar: 'bg-orange-500', text: 'text-orange-600' },
] as const;

const CHEQUES_HREF = '/admin/payments?tab=cheques';

type ChequeView = 'dueToday' | 'overdue';

export function CollectionsSummaryCard({
  stats,
  pendingCheques = [],
  scopeLabel = 'This month',
  className,
}: {
  stats?: PaymentStats | null;
  pendingCheques?: PaymentItem[];
  scopeLabel?: string;
  className?: string;
}) {
  const [chequeView, setChequeView] = useState<ChequeView>('dueToday');

  const { totalCollected, dueToday, overdueSummary } = useMemo(() => {
    const rows = stats?.rows ?? [];

    let totalCollected = METHODS.reduce((sum, m) => {
      const v = rows
        .filter((r) => r.paymentType === m.key && r.status === 'CASHED' && Number(r.total) > 0)
        .reduce((s, r) => s + Number(r.total), 0);
      return sum + v;
    }, 0);
    if (totalCollected <= 0) {
      totalCollected = (stats?.daily ?? [])
        .filter((d) => d.paymentType !== 'CHEQUE_RETURN' && Number(d.total) > 0)
        .reduce((s, d) => s + Number(d.total), 0);
    }

    const dueToday = stats?.chequeToday?.dueToday ?? { count: 0, total: 0 };
    const overdueSummary = stats?.chequeToday?.overdue ?? {
      count: stats?.overdue ?? 0,
      total: 0,
    };

    return { totalCollected, dueToday, overdueSummary };
  }, [stats]);

  const dueTodayCheques = useMemo(
    () => pendingCheques.filter((c) => c.urgency === 'DUE_TODAY'),
    [pendingCheques],
  );

  const overdueCheques = useMemo(
    () => pendingCheques.filter((c) => c.urgency === 'OVERDUE'),
    [pendingCheques],
  );

  const dueTodayTotal = useMemo(() => {
    if (dueToday.total > 0) return dueToday.total;
    return dueTodayCheques.reduce((s, c) => s + Number(c.amount || 0), 0);
  }, [dueToday.total, dueTodayCheques]);

  const overdueTotal = useMemo(() => {
    if (overdueSummary.total > 0) return overdueSummary.total;
    return overdueCheques.reduce((s, c) => s + Number(c.amount || 0), 0);
  }, [overdueSummary.total, overdueCheques]);

  const tableRows = chequeView === 'dueToday' ? dueTodayCheques : chequeView === 'overdue' ? overdueCheques : [];

  const chequesToCollectTotal = dueTodayTotal + overdueTotal;

  return (
    <Card className={cn('border border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl h-full', className)}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-emerald-500" />
          Collections
        </CardTitle>
        <CardDescription className="text-xs">Payments received · {scopeLabel}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col flex-1 min-h-0 space-y-4">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700/80 dark:text-emerald-400">
            Total collected
          </p>
          <div className="space-y-1 text-[10px]">
            <div className="flex justify-between gap-2 text-violet-700/90 dark:text-violet-400">
              <span className="font-semibold">Due to cash today</span>
              <span className="font-bold tabular-nums text-foreground">
                {formatRs(dueTodayTotal)}
                <span className="text-muted-foreground font-normal ml-1">
                  ({dueToday.count})
                </span>
              </span>
            </div>
            <div className="flex justify-between gap-2 text-red-700/90 dark:text-red-400">
              <span className="font-semibold">Overdue</span>
              <span className="font-bold tabular-nums text-foreground">
                {formatRs(overdueTotal)}
                <span className="text-muted-foreground font-normal ml-1">
                  ({overdueSummary.count})
                </span>
              </span>
            </div>
          </div>
          <p className="text-2xl font-black text-emerald-600 tabular-nums leading-tight pt-1 border-t border-emerald-500/15">
            {formatRs(chequesToCollectTotal)}
          </p>
          <p className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wide">
            Due today + overdue cheques
          </p>
          <div className="flex justify-between gap-2 pt-1.5 border-t border-emerald-500/10 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1 font-medium">
              <TrendingUp className="w-3 h-3 text-emerald-500 shrink-0" />
              Cashed · {scopeLabel}
            </span>
            <span className="font-bold tabular-nums text-foreground">{formatRs(totalCollected)}</span>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Today — cheques</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setChequeView('dueToday')}
              className={cn(
                'rounded-lg border p-2.5 text-left transition-colors',
                'border-violet-500/25 bg-violet-500/5 hover:bg-violet-500/10',
                chequeView === 'dueToday' && 'ring-2 ring-violet-500/50 bg-violet-500/15',
              )}
            >
              <p className="text-[9px] font-bold uppercase text-violet-700/80 dark:text-violet-400 flex items-center gap-1">
                <CalendarCheck className="w-3 h-3" />
                Due to cash
              </p>
              <p className="text-lg font-black text-violet-600 tabular-nums mt-0.5">{dueToday.count}</p>
              <p className="text-[10px] font-semibold text-foreground tabular-nums">{formatRs(dueTodayTotal)}</p>
            </button>
            <button
              type="button"
              onClick={() => setChequeView('overdue')}
              className={cn(
                'rounded-lg border p-2.5 text-left transition-colors',
                'border-red-500/25 bg-red-500/5 hover:bg-red-500/10',
                chequeView === 'overdue' && 'ring-2 ring-red-500/50 bg-red-500/15',
              )}
            >
              <p className="text-[9px] font-bold uppercase text-red-700/80 dark:text-red-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Overdue cheques
              </p>
              <p className="text-lg font-black text-red-600 tabular-nums mt-0.5">{overdueSummary.count}</p>
              <p className="text-[10px] font-semibold text-foreground tabular-nums">
                {formatRs(overdueTotal)}
              </p>
            </button>
          </div>

          {chequeView && (
            <div className="rounded-lg border border-border/60 overflow-hidden">
              <p className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground px-2.5 py-1.5 bg-muted/30 border-b border-border/60">
                {chequeView === 'dueToday' ? 'Due to cash today' : 'Overdue cheques'}
              </p>
              {tableRows.length === 0 ? (
                <p className="text-[10px] text-muted-foreground px-2.5 py-3 text-center">
                  No cheques in this list.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent border-border/60">
                      <TableHead className="h-7 text-[9px] font-bold px-2">Customer</TableHead>
                      <TableHead className="h-7 text-[9px] font-bold px-2">Ref</TableHead>
                      <TableHead className="h-7 text-[9px] font-bold px-2">Cheque #</TableHead>
                      <TableHead className="h-7 text-[9px] font-bold px-2 text-right">Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableRows.map((c) => (
                      <TableRow
                        key={c.id}
                        className={cn(
                          'border-border/40 hover:bg-muted/30',
                          c.urgency === 'OVERDUE' && 'bg-red-500/5',
                        )}
                      >
                        <TableCell className="py-1.5 px-2 text-[10px] max-w-[72px] truncate text-foreground">
                          {c.salesOrder?.customer?.name ?? '—'}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-[10px] max-w-[56px] truncate text-muted-foreground">
                          {c.salesOrder?.ref?.name ?? '—'}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-[10px] font-mono text-foreground">
                          {c.chequeNumber ?? '—'}
                        </TableCell>
                        <TableCell className="py-1.5 px-2 text-[10px] font-bold tabular-nums text-right text-foreground">
                          {formatRs(Number(c.amount))}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {tableRows.length > 0 &&
                tableRows.length < (chequeView === 'dueToday' ? dueToday.count : overdueSummary.count) && (
                  <p className="text-[9px] text-muted-foreground px-2 py-1 border-t border-border/40">
                    Showing {tableRows.length} of{' '}
                    {chequeView === 'dueToday' ? dueToday.count : overdueSummary.count}.{' '}
                    <Link href={CHEQUES_HREF} className="text-primary hover:underline">
                      View all
                    </Link>
                  </p>
                )}
            </div>
          )}
        </div>

        <Button variant="outline" size="sm" className="w-full h-8 text-xs font-bold rounded-lg mt-auto" asChild>
          <Link href={CHEQUES_HREF}>
            Open cheque collections
            <ArrowRight className="w-3.5 h-3.5 ml-1" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
