'use client';

import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';

const REP_COLORS: Record<string, string> = {
  'CEMENT SAHAN': '#5b9dff',
  'CEMENT MISS': '#7b61ff',
  'CEMENT DILAN': '#ff4b91',
};

type RepDonutVariant = 'default' | 'compact' | 'card';

const VARIANT_CONFIG: Record<
  RepDonutVariant,
  { viewSize: number; stroke: number; centerTotalSize: number; centerLabelSize: number }
> = {
  compact: { viewSize: 128, stroke: 22, centerLabelSize: 8, centerTotalSize: 10 },
  default: { viewSize: 160, stroke: 28, centerLabelSize: 9, centerTotalSize: 11 },
  card: { viewSize: 100, stroke: 16, centerLabelSize: 7, centerTotalSize: 8 },
};

export function RepDonutChart({
  segments,
  compact = false,
  variant,
  centerTitle = 'Outstanding',
}: {
  segments: { label: string; value: number; color?: string }[];
  compact?: boolean;
  variant?: RepDonutVariant;
  /** Label in donut center above the amount (avoid generic "TOTAL") */
  centerTitle?: string;
}) {
  const resolvedVariant: RepDonutVariant = variant ?? (compact ? 'compact' : 'default');
  const cfg = VARIANT_CONFIG[resolvedVariant];
  const { viewSize, stroke, centerLabelSize, centerTotalSize } = cfg;

  const normalized = segments.map((s) => ({
    ...s,
    color: s.color || REP_COLORS[s.label.trim()] || '#64748b',
  }));

  const total = normalized.reduce((s, x) => s + x.value, 0);
  if (total <= 0) {
    return <p className="text-sm text-muted-foreground text-center py-8">No outstanding by rep</p>;
  }

  const r = (viewSize - stroke) / 2;
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const circumference = 2 * Math.PI * r;

  let cumulative = 0;
  const rings = normalized.map((seg) => {
    const fraction = seg.value / total;
    const dash = fraction * circumference;
    const ring = { ...seg, fraction, dash, offset: cumulative };
    cumulative += dash;
    return ring;
  });

  const isCardLayout = resolvedVariant === 'card';

  const chartSvg = (
    <svg
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      className={cn(
        'shrink-0',
        isCardLayout ? 'w-full h-auto aspect-square max-h-[260px] min-h-[180px]' : undefined,
      )}
      width={isCardLayout ? undefined : viewSize}
      height={isCardLayout ? undefined : viewSize}
      role="img"
      aria-label="Outstanding balance by sales rep"
    >
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        className="text-muted/30"
      />
      <g transform={`rotate(-90 ${cx} ${cy})`}>
        {rings.map((ring) => (
          <circle
            key={ring.label}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={ring.color}
            strokeWidth={stroke}
            strokeDasharray={`${ring.dash} ${circumference - ring.dash}`}
            strokeDashoffset={-ring.offset}
          />
        ))}
      </g>
      <text
        x={cx}
        y={cy - (isCardLayout ? 4 : 8)}
        textAnchor="middle"
        fill="currentColor"
        className="text-muted-foreground"
        style={{ fontSize: centerLabelSize }}
      >
        {centerTitle}
      </text>
      <text
        x={cx}
        y={cy + (isCardLayout ? 7 : 12)}
        textAnchor="middle"
        fill="#ef4444"
        style={{ fontSize: centerTotalSize, fontWeight: 800 }}
      >
        {formatAmount(total)}
      </text>
    </svg>
  );

  const legend = (
    <ul className={cn('space-y-1.5 w-full min-w-0', isCardLayout && 'space-y-1')}>
      {rings.map((ring) => (
        <li
          key={ring.label}
          className={cn(
            'grid grid-cols-[8px_1fr_auto] gap-x-1.5 items-start',
            isCardLayout ? 'text-[10px]' : 'text-xs',
          )}
        >
          <span
            className="w-2.5 h-2.5 rounded-full mt-0.5 shrink-0"
            style={{ backgroundColor: ring.color }}
          />
          <span className="font-semibold text-foreground leading-tight">{ring.label}</span>
          <span className="font-bold text-red-500 tabular-nums text-right leading-tight">
            {((ring.fraction * 100).toFixed(0))}%
          </span>
          <span
            className={cn(
              'col-span-3 col-start-1 text-muted-foreground pl-3',
              isCardLayout ? 'text-[9px]' : 'text-[10px]',
            )}
          >
            {formatAmount(ring.value)}
          </span>
        </li>
      ))}
    </ul>
  );

  if (isCardLayout) {
    return (
      <div className="flex flex-col items-center gap-1.5 w-full min-w-0 shrink-0">
        <div className="flex justify-center w-full">{chartSvg}</div>
        <div className="w-full min-w-0 pt-0.5">{legend}</div>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col items-stretch min-w-0 w-full', compact ? 'gap-2' : 'gap-4')}>
      <div className="flex justify-center py-1">{chartSvg}</div>
      {legend}
    </div>
  );
}
