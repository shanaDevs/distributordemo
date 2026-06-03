/** Sri Lankan Rupee prefix for displayed amounts */
export const CURRENCY_PREFIX = 'LKR';

/** Numeric string with grouping — no currency symbol (counts, qty, axis ticks). */
export function formatNumber(
  amount: number | string | null | undefined,
  fractionDigits = 2,
): string {
  if (amount == null || amount === '') return '—';
  const n = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(n)) return '—';
  return n.toLocaleString('en-LK', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** Display money with LKR prefix and 2 decimal places by default. */
export function formatAmount(
  amount: number | string | null | undefined,
  fractionDigits = 2,
): string {
  const formatted = formatNumber(amount, fractionDigits);
  if (formatted === '—') return formatted;
  return `${CURRENCY_PREFIX} ${formatted}`;
}

export function formatAmountSigned(amount: number | string | null | undefined): string {
  if (amount == null || amount === '') return '—';
  const n = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (Number.isNaN(n)) return '—';
  const prefix = n < 0 ? '−' : '';
  return `${prefix}${formatAmount(Math.abs(n))}`;
}
