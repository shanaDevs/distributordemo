import { toLocalDateKey } from '@/lib/dashboard-buckets';

/** Today's calendar date (YYYY-MM-DD) in local timezone */
export function getTodayLocalDateKey(): string {
  return toLocalDateKey(new Date());
}

/** Cheque can be cashed or returned on cheque date or any day after */
export function canActOnCheque(chequeDate: string | Date | null | undefined): boolean {
  const cd = toLocalDateKey(chequeDate);
  if (!cd) return false;
  return getTodayLocalDateKey() >= cd;
}

export function chequeActionDisabledMessage(chequeDate: string | Date | null | undefined): string {
  const cd = toLocalDateKey(chequeDate);
  if (!cd) return 'Cheque date is required before cashing or returning';
  return `Available from ${cd} (cheque date)`;
}

export function isChequeDueToday(chequeDate: string | Date | null | undefined): boolean {
  const cd = toLocalDateKey(chequeDate);
  return !!cd && cd === getTodayLocalDateKey();
}
