'use client';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';

export type BarChartItem = {
  label: string;
  value: number;
  color: string;
};

export function HorizontalBarChart({
  data,
  maxValue,
  className,
  formatValue,
  valueClassName = 'text-primary',
}: {
  data: BarChartItem[];
  maxValue: number;
  className?: string;
  formatValue?: (n: number) => string;
  valueClassName?: string;
}) {
  const fmt = formatValue ?? ((n: number) => formatAmount(n));
  return (
    <div className={cn('space-y-3', className)}>
      {data.map((d) => (
        <div key={d.label} className="space-y-1.5">
          <div className="flex justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground truncate" title={d.label}>
              {d.label}
            </span>
            <span className={cn('font-bold whitespace-nowrap tabular-nums', valueClassName)}>
              {fmt(d.value)}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-muted/80 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: maxValue ? `${(d.value / maxValue) * 100}%` : '0%' }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
              className={cn('h-full rounded-full', d.color)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
