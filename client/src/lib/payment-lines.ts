export type SettlementPaymentType = 'CASH' | 'BANK' | 'ONLINE' | 'CHEQUE';

export interface PaymentLineInput {
  id: string;
  paymentType: SettlementPaymentType;
  amount: string;
  bank?: string;
  chequeNumber?: string;
  chequeDate?: string;
  notes?: string;
}

export interface PaymentLinePayload {
  paymentType: SettlementPaymentType;
  amount: number;
  bank?: string;
  chequeNumber?: string;
  chequeDate?: string;
  notes?: string;
}

let lineCounter = 0;

export function createPaymentLine(defaults?: Partial<PaymentLineInput>): PaymentLineInput {
  lineCounter += 1;
  return {
    id: `line-${lineCounter}-${Date.now()}`,
    paymentType: defaults?.paymentType ?? 'CASH',
    amount: defaults?.amount ?? '',
    bank: defaults?.bank ?? '',
    chequeNumber: defaults?.chequeNumber ?? '',
    chequeDate: defaults?.chequeDate ?? '',
    notes: defaults?.notes ?? '',
  };
}

export function paymentLinesTotal(lines: PaymentLineInput[]): number {
  return lines.reduce((sum, line) => {
    const n = parseFloat(line.amount);
    return sum + (Number.isFinite(n) ? n : 0);
  }, 0);
}

export function validatePaymentLines(lines: PaymentLineInput[]): string | null {
  if (lines.length === 0) return 'Add at least one payment line';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const amount = parseFloat(line.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return `Payment line ${i + 1}: enter a valid amount`;
    }
    if (line.paymentType === 'CHEQUE') {
      if (!line.chequeNumber?.trim()) return `Payment line ${i + 1}: cheque number is required`;
      if (!line.chequeDate?.trim()) return `Payment line ${i + 1}: cheque date is required`;
    }
  }
  return null;
}

export function paymentLinesToPayload(lines: PaymentLineInput[]): PaymentLinePayload[] {
  return lines.map((line) => ({
    paymentType: line.paymentType,
    amount: Math.round(parseFloat(line.amount) * 100) / 100,
    bank: line.bank?.trim() || undefined,
    chequeNumber: line.chequeNumber?.trim() || undefined,
    chequeDate: line.chequeDate?.trim() || undefined,
    notes: line.notes?.trim() || undefined,
  }));
}
