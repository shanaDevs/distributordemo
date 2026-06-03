'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';

export type VerticalBarItem = {
  label: string;
  value: number;
  color: string;
  barClass?: string;
};

function formatCompact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toLocaleString('en-LK', { maximumFractionDigits: 0 });
}

export function VerticalBarChart({
  data,
  className,
  formatValue = formatCompact,
}: {
  data: VerticalBarItem[];
  className?: string;
  formatValue?: (n: number) => string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);

  return (
    <div className={cn('flex items-end justify-center gap-8 sm:gap-14 px-4 pt-4', className)}>
      {data.map((d, i) => {
        const pct = max ? (d.value / max) * 100 : 0;
        return (
          <div key={d.label} className="flex flex-col items-center gap-3 flex-1 max-w-[120px]">
            <span className="text-xs font-bold text-foreground tabular-nums text-center min-h-[1.25rem]">
              {formatValue(d.value)}
            </span>
            <div className="relative w-full flex justify-center h-48 sm:h-56">
              <div className="w-14 sm:w-16 h-full rounded-t-xl bg-muted/40 overflow-hidden flex items-end">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(pct, d.value > 0 ? 4 : 0)}%` }}
                  transition={{ duration: 0.65, delay: i * 0.08, ease: 'easeOut' }}
                  className={cn('w-full rounded-t-xl', d.barClass || d.color)}
                />
              </div>
            </div>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cn('w-3 h-3 rounded-full shrink-0', d.color)}
                style={d.barClass ? undefined : { backgroundColor: 'currentColor' }}
              />
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider text-center">
                {d.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
