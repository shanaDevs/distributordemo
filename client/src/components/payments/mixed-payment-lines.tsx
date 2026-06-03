'use client';

import { Banknote, Building2, FileText, Globe, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BankSelect } from '@/components/ui/bank-select';
import {
  createPaymentLine,
  paymentLinesTotal,
  type PaymentLineInput,
  type SettlementPaymentType,
} from '@/lib/payment-lines';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';

const METHODS: { value: SettlementPaymentType; label: string; icon: typeof Banknote }[] = [
  { value: 'CASH', label: 'Cash', icon: Banknote },
  { value: 'BANK', label: 'Bank', icon: Building2 },
  { value: 'ONLINE', label: 'Online', icon: Globe },
  { value: 'CHEQUE', label: 'Cheque', icon: FileText },
];

interface MixedPaymentLinesFormProps {
  lines: PaymentLineInput[];
  onChange: (lines: PaymentLineInput[]) => void;
  className?: string;
  /** Total outstanding for selected invoice(s) — enables partial payment helpers */
  selectedOutstanding?: number;
}

export function MixedPaymentLinesForm({
  lines,
  onChange,
  className,
  selectedOutstanding,
}: MixedPaymentLinesFormProps) {
  const total = paymentLinesTotal(lines);
  const outstanding = selectedOutstanding ?? 0;
  const isPartial = outstanding > 0 && total > 0 && total < outstanding - 0.009;
  const remainingAfter = outstanding > 0 ? Math.max(0, outstanding - total) : 0;
  const isOverpay = outstanding > 0 && total > outstanding + 0.009;

  const payFullOutstanding = () => {
    onChange(
      lines.map((line, i) =>
        i === 0
          ? { ...line, amount: outstanding > 0 ? outstanding.toFixed(2) : '' }
          : { ...line, amount: '' },
      ),
    );
  };

  const updateLine = (id: string, patch: Partial<PaymentLineInput>) => {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const removeLine = (id: string) => {
    if (lines.length <= 1) return;
    onChange(lines.filter((line) => line.id !== id));
  };

  const addLine = () => {
    onChange([...lines, createPaymentLine()]);
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label className="text-xs font-bold uppercase tracking-wider text-foreground">
          Payment Methods
        </Label>
        <Button type="button" variant="outline" size="sm" className="h-8 rounded-xl" onClick={addLine}>
          <Plus className="w-3.5 h-3.5 mr-1" />
          Add method
        </Button>
      </div>

      <p className="text-[10px] text-muted-foreground leading-relaxed">
        Add multiple payments or pay any amount — full or partial. Enter less than the outstanding balance to record a partial settlement; the rest stays on the bill.
      </p>

      {outstanding > 0 && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/20 px-3 py-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Selected outstanding</p>
            <p className="text-sm font-bold text-foreground">
              {formatAmount(outstanding)}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-xl text-xs shrink-0" onClick={payFullOutstanding}>
            Pay full
          </Button>
        </div>
      )}

      <div className="space-y-3">
        {lines.map((line, index) => {
          const needsBank = ['CHEQUE', 'BANK', 'ONLINE'].includes(line.paymentType);
          return (
            <div key={line.id} className="rounded-2xl border border-border/60 bg-background/50 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Line {index + 1}
                </span>
                {lines.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive hover:bg-destructive/10"
                    onClick={() => removeLine(line.id)}
                    aria-label="Remove payment line"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {METHODS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => updateLine(line.id, { paymentType: value })}
                    className={cn(
                      'rounded-xl border p-2 flex flex-col items-center gap-1 transition-all text-[9px] font-bold uppercase',
                      line.paymentType === value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:bg-muted/50',
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-bold uppercase tracking-wider">Amount (LKR)</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={line.amount}
                  onChange={(e) => updateLine(line.id, { amount: e.target.value })}
                  className="h-10 rounded-xl bg-background border-border font-bold"
                />
              </div>

              {needsBank && (
                <div className="space-y-2">
                  <Label className="text-[10px] font-bold uppercase tracking-wider">
                    {line.paymentType === 'CHEQUE' ? 'Bank' : line.paymentType === 'ONLINE' ? 'Platform / Bank' : 'Bank'}
                  </Label>
                  <BankSelect
                    value={line.bank ?? ''}
                    onValueChange={(bank) => updateLine(line.id, { bank })}
                    placeholder={line.paymentType === 'ONLINE' ? 'Search platform or bank...' : 'Search bank...'}
                    includeOnlinePlatforms={line.paymentType === 'ONLINE'}
                    className="h-10 rounded-xl bg-background border-border"
                  />
                </div>
              )}

              {line.paymentType === 'CHEQUE' && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase tracking-wider">Cheque #</Label>
                    <Input
                      placeholder="000000"
                      value={line.chequeNumber ?? ''}
                      onChange={(e) => updateLine(line.id, { chequeNumber: e.target.value })}
                      className="h-10 rounded-xl bg-background border-border"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[10px] font-bold uppercase tracking-wider">Date</Label>
                    <Input
                      type="date"
                      value={line.chequeDate ?? ''}
                      onChange={(e) => updateLine(line.id, { chequeDate: e.target.value })}
                      className="h-10 rounded-xl bg-background border-border"
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total paying</span>
          <span className="text-lg font-black text-primary">
            {formatAmount(total)}
          </span>
        </div>

        {outstanding > 0 && total > 0 && (
          <div
            className={cn(
              'rounded-xl border px-3 py-2.5 text-xs',
              isOverpay
                ? 'border-amber-500/30 bg-amber-500/5 text-amber-700'
                : isPartial
                  ? 'border-violet-500/30 bg-violet-500/5 text-violet-700'
                  : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700',
            )}
          >
            {isOverpay ? (
              <p>
                <span className="font-bold">Overpayment:</span>{' '}
                {formatAmount(total - outstanding)} more than selected bills.
              </p>
            ) : isPartial ? (
              <p>
                <span className="font-bold">Partial payment:</span>{' '}
                {formatAmount(remainingAfter)} will remain outstanding after this settlement.
              </p>
            ) : (
              <p className="font-bold">Full settlement — selected bills will be fully paid.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
