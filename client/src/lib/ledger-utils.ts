import type { FinancialLedgerEntry } from '@/lib/api/reports';

export type LedgerSortOrder = 'asc' | 'desc';

const TYPE_ORDER: Record<string, number> = {
  INVOICE: 0,
  PAYMENT: 1,
  ADJUSTMENT: 2,
  CREDIT: 3,
};

export function sortLedgerEntries(
  entries: FinancialLedgerEntry[],
  order: LedgerSortOrder = 'asc',
): FinancialLedgerEntry[] {
  const sign = order === 'desc' ? -1 : 1;
  return [...entries].sort((a, b) => {
    const da = new Date(a.date).getTime();
    const db = new Date(b.date).getTime();
    if (da !== db) return (da - db) * sign;
    const ta = TYPE_ORDER[a.type] ?? 9;
    const tb = TYPE_ORDER[b.type] ?? 9;
    if (ta !== tb) return (ta - tb) * sign;
    return ((a.id || 0) - (b.id || 0)) * sign;
  });
}

export function computeLedgerSummaryStats(
  entries: FinancialLedgerEntry[],
  customerId?: number | null,
) {
  const totalDebit = entries.reduce((s, e) => s + Number(e.debit || 0), 0);
  const totalCredit = entries.reduce((s, e) => s + Number(e.credit || 0), 0);
  const sortedAsc = sortLedgerEntries(entries, 'asc');

  let totalOutstanding = 0;
  if (customerId) {
    const last = sortedAsc[sortedAsc.length - 1];
    totalOutstanding = Number(last?.balance) || 0;
  } else {
    const byCustomer = new Map<number, number>();
    for (const e of sortedAsc) {
      byCustomer.set(e.customerId, Number(e.balance) || 0);
    }
    totalOutstanding = [...byCustomer.values()].reduce((s, b) => s + b, 0);
  }

  return {
    totalDebit,
    totalCredit,
    totalOutstanding,
    entryCount: entries.length,
    invoiceCount: entries.filter((e) => e.type === 'INVOICE').length,
    paymentCount: entries.filter((e) => e.type === 'PAYMENT').length,
  };
}

export function getBillDueAmount(bill: FinancialLedgerEntry['billDetails']) {
  if (!bill) return 0;
  let due = Number(bill.creditAmount) || 0;
  const orderTotal = Number(bill.orderTotal) || 0;
  const paid = Number(bill.paidAmount) || 0;
  if (due <= 0 && orderTotal > 0) due = Math.max(0, orderTotal - paid);
  return due;
}

export function formatLedgerDate(date: string) {
  return new Date(date).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
