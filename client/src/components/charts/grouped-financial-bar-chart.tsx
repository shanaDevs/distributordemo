'use client';

import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';

export type FinancialBarGroup = {
  label: string;
  income: number;
  expense: number;
  outstanding: number;
};

const METRICS = [
  {
    key: 'income' as const,
    label: 'Income',
    short: 'Inc',
    barClass: 'bg-gradient-to-t from-emerald-600 to-emerald-400',
    legendClass: 'bg-emerald-500',
  },
  {
    key: 'expense' as const,
    label: 'Expense',
    short: 'Exp',
    barClass: 'bg-gradient-to-t from-red-600 to-red-400',
    legendClass: 'bg-red-500',
  },
  {
    key: 'outstanding' as const,
    label: 'Outstanding',
    short: 'Out',
    barClass: 'bg-gradient-to-t from-orange-600 to-orange-400',
    legendClass: 'bg-orange-500',
  },
];

const HALF_MILLION = 500_000;
const MAX_Y_TICKS = 9;

function formatAxisTick(value: number) {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    const label = m % 1 === 0 ? String(m) : m.toFixed(1);
    return `${label}M`;
  }
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toLocaleString('en-LK', { maximumFractionDigits: 0 });
}

/** Y-axis ticks in 0.5M steps (0, 0.5M, 1M, 1.5M, …); step scales up if range is large */
function getYAxisTicks(max: number): number[] {
  if (max <= 0) return [0];
  const halfMSteps = Math.ceil(max / HALF_MILLION);
  const stepMultiplier = Math.max(1, Math.ceil(halfMSteps / MAX_Y_TICKS));
  const step = HALF_MILLION * stepMultiplier;
  const niceMax = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= niceMax; v += step) ticks.push(v);
  return ticks;
}

const PLOT_HEIGHT = 192; // px — bar plot area

export function GroupedFinancialBarChart({
  groups,
  className,
}: {
  groups: FinancialBarGroup[];
  className?: string;
}) {
  const max = Math.max(
    ...groups.flatMap((g) => [g.income, g.expense, g.outstanding]),
    1,
  );

  const yTicks = useMemo(() => getYAxisTicks(max), [max]);
  const yMax = yTicks[yTicks.length - 1] || max;

  if (groups.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-12">No data for this period</p>
    );
  }

  return (
    <div className={cn('w-full', className)}>
      <div className="flex gap-2 sm:gap-3">
        {/* Y-axis labels */}
        <div
          className="relative shrink-0 w-9 sm:w-11 text-[9px] sm:text-[10px] font-semibold text-muted-foreground tabular-nums"
          style={{ height: PLOT_HEIGHT }}
        >
          {yTicks.map((tick) => {
            const pct = yMax ? (tick / yMax) * 100 : 0;
            return (
              <span
                key={tick}
                className="absolute right-0 leading-none -translate-y-1/2"
                style={{ bottom: `${pct}%` }}
              >
                {formatAxisTick(tick)}
              </span>
            );
          })}
        </div>

        {/* Plot area */}
        <div className="flex-1 min-w-0">
          <div
            className="relative border-l border-b border-border/80"
            style={{ height: PLOT_HEIGHT }}
          >
            {/* Horizontal grid lines (Y) */}
            {yTicks.map((tick) => {
              const pct = yMax ? (tick / yMax) * 100 : 0;
              return (
                <div
                  key={`grid-${tick}`}
                  className="absolute left-0 right-0 border-t border-border/40 pointer-events-none"
                  style={{ bottom: `${pct}%` }}
                />
              );
            })}

            {/* Bar groups */}
            <div className="absolute inset-0 flex items-end justify-around gap-1 sm:gap-2 px-1 sm:px-2 pb-px">
              {groups.map((g, gi) => (
                <div
                  key={`${g.label}-${gi}`}
                  className="flex items-end justify-center gap-0.5 sm:gap-1 h-full"
                >
                  {METRICS.map((m, mi) => {
                    const value = g[m.key];
                    const heightPx = yMax ? Math.max((value / yMax) * PLOT_HEIGHT, value > 0 ? 3 : 0) : 0;
                    return (
                      <div
                        key={m.key}
                        className="flex flex-col items-center justify-end w-6 sm:w-8 h-full"
                        title={`${m.short} ${m.key}: ${formatAmount(value)}`}
                      >
                        {value > 0 && (
                          <span className="text-[7px] sm:text-[8px] font-bold text-foreground tabular-nums leading-none mb-0.5">
                            {formatAxisTick(value)}
                          </span>
                        )}
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: heightPx }}
                          transition={{ duration: 0.5, delay: gi * 0.05 + mi * 0.03 }}
                          className={cn('w-full rounded-t-sm min-w-[6px]', m.barClass)}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* X-axis labels */}
          <div className="flex justify-around gap-1 sm:gap-2 px-1 sm:px-2 mt-2 border-t border-transparent">
            {groups.map((g, gi) => (
              <span
                key={`x-${g.label}-${gi}`}
                className="text-[10px] sm:text-xs font-bold text-muted-foreground text-center min-w-[52px]"
              >
                {g.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center gap-4 mt-3 pt-2 border-t border-border/40">
        {METRICS.map((m) => (
          <span
            key={m.key}
            className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground"
          >
            <span className={cn('w-2.5 h-2.5 rounded-sm', m.legendClass)} />
            {m.label}
          </span>
        ))}
      </div>
    </div>
  );
}
