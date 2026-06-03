/** Date buckets for dashboard financial charts */

export type PeriodBucket = {
  label: string;
  dateFrom: string;
  dateTo: string;
};

function padDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Local calendar date YYYY-MM-DD (avoids UTC shift on ISO strings) */
export function toLocalDateKey(value: string | Date | null | undefined): string {
  if (value == null || value === '') return '';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) {
    const s = String(value);
    return s.length >= 10 ? s.slice(0, 10) : s;
  }
  return padDate(d);
}

export function dateInRange(dateStr: string, from: string, to: string): boolean {
  const d = dateStr.length >= 10 ? dateStr.slice(0, 10) : dateStr;
  return d >= from && d <= to;
}

/** Weeks within the current calendar month (W1, W2, …) */
export function getWeeksOfCurrentMonth(): PeriodBucket[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const today = now.getDate();
  const buckets: PeriodBucket[] = [];
  let start = 1;
  let w = 1;

  while (start <= lastDay) {
    const end = Math.min(start + 6, lastDay);
    const endCapped = Math.min(end, today);
    buckets.push({
      label: `W${w}`,
      dateFrom: padDate(new Date(y, m, start)),
      dateTo: padDate(new Date(y, m, endCapped)),
    });
    start = end + 1;
    w += 1;
  }
  return buckets;
}

/** Last 4 calendar months including current */
export function getLastFourMonthBuckets(): PeriodBucket[] {
  return getLastNMonthBuckets(4);
}

/** Last 6 calendar months including current */
export function getLastSixMonthBuckets(): PeriodBucket[] {
  return getLastNMonthBuckets(6);
}

function getLastNMonthBuckets(count: number): PeriodBucket[] {
  const now = new Date();
  const buckets: PeriodBucket[] = [];

  for (let i = count - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const endOfMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    const isCurrent = i === 0;
    buckets.push({
      label: start.toLocaleDateString('en-LK', { month: 'short' }),
      dateFrom: padDate(start),
      dateTo: isCurrent ? padDate(now) : padDate(endOfMonth),
    });
  }
  return buckets;
}

export function getFourMonthsFetchRange(): { dateFrom: string; dateTo: string } {
  return getMonthsFetchRange(4);
}

export function getSixMonthsFetchRange(): { dateFrom: string; dateTo: string } {
  return getMonthsFetchRange(6);
}

function getMonthsFetchRange(monthCount: number): { dateFrom: string; dateTo: string } {
  const buckets = getLastNMonthBuckets(monthCount);
  return {
    dateFrom: buckets[0]?.dateFrom ?? padDate(new Date()),
    dateTo: buckets[buckets.length - 1]?.dateTo ?? padDate(new Date()),
  };
}

export function getCurrentMonthRange(): { dateFrom: string; dateTo: string; label: string } {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    dateFrom: padDate(from),
    dateTo: padDate(now),
    label: now.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' }),
  };
}

/** Current calendar day (local) */
export function getTodayRange(): { dateFrom: string; dateTo: string; label: string } {
  const now = new Date();
  const key = padDate(now);
  return {
    dateFrom: key,
    dateTo: key,
    label: 'Today',
  };
}

export type DashboardScope = 'month' | 'all' | 'today';

export function getScopeLabel(scope: DashboardScope): string {
  if (scope === 'today') return getTodayRange().label;
  if (scope === 'month') return getCurrentMonthRange().label;
  return 'All time';
}

export function getYearRange(): { dateFrom: string; dateTo: string; label: string } {
  const now = new Date();
  const from = new Date(now.getFullYear(), 0, 1);
  return {
    dateFrom: padDate(from),
    dateTo: padDate(now),
    label: String(now.getFullYear()),
  };
}

export type TopCustomersPeriod = 'today' | 'month' | 'year';

export function getTopCustomersPeriodRange(period: TopCustomersPeriod): {
  dateFrom: string;
  dateTo: string;
  label: string;
} {
  if (period === 'today') return getTodayRange();
  if (period === 'month') return getCurrentMonthRange();
  return getYearRange();
}

export function getScopeDateRange(scope: DashboardScope): { dateFrom: string; dateTo: string } | null {
  if (scope === 'today') {
    const t = getTodayRange();
    return { dateFrom: t.dateFrom, dateTo: t.dateTo };
  }
  if (scope === 'month') {
    const m = getCurrentMonthRange();
    return { dateFrom: m.dateFrom, dateTo: m.dateTo };
  }
  return null;
}
