'use client';

import { useEffect, useState } from 'react';
import { DollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { MixedPaymentLinesForm } from '@/components/payments/mixed-payment-lines';
import { formatAmount } from '@/lib/format-amount';
import {
  createPaymentLine,
  paymentLinesTotal,
  paymentLinesToPayload,
  validatePaymentLines,
  type PaymentLineInput,
  type PaymentLinePayload,
} from '@/lib/payment-lines';
import { toast } from 'sonner';

export type RecordSupplierPaymentPayload = {
  payments: PaymentLinePayload[];
  notes?: string;
};

type RecordSupplierPaymentDialogProps = {
  supplierName: string;
  outstandingBalance: number;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: RecordSupplierPaymentPayload) => void;
  isSubmitting?: boolean;
};

export function RecordSupplierPaymentDialog({
  supplierName,
  outstandingBalance,
  isOpen,
  onClose,
  onSubmit,
  isSubmitting = false,
}: RecordSupplierPaymentDialogProps) {
  const [paymentLines, setPaymentLines] = useState<PaymentLineInput[]>([createPaymentLine()]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (isOpen) {
      const total = Number(outstandingBalance) || 0;
      setPaymentLines([
        createPaymentLine({ amount: total > 0 ? total.toFixed(2) : '' }),
      ]);
      setNotes('');
    }
  }, [isOpen, outstandingBalance]);

  const payAmount = paymentLinesTotal(paymentLines);
  const outstanding = Number(outstandingBalance) || 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePaymentLines(paymentLines);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    if (outstanding > 0 && payAmount > outstanding + 0.009) {
      toast.error(`Total payment cannot exceed outstanding (${formatAmount(outstanding)})`);
      return;
    }
    onSubmit({
      payments: paymentLinesToPayload(paymentLines),
      notes: notes.trim() || undefined,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-background border-border max-w-md w-[95%] rounded-3xl overflow-hidden p-0 glass border-white/10">
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[90vh]">
          <DialogHeader className="p-6 pb-0">
            <DialogTitle className="text-foreground flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-500" />
              Record supplier payment
            </DialogTitle>
            <DialogDescription>
              Paying <strong>{supplierName}</strong> — use one or more payment methods (cash, bank, cheque, online).
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-5 custom-scrollbar">
            <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20">
              <div className="flex justify-between items-center mb-1">
                <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">
                  Supplier payable
                </span>
                <span className="text-lg font-bold text-amber-600 dark:text-amber-400">
                  {formatAmount(outstanding)}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground italic leading-tight">
                Pay the full balance or a partial amount. Each method is recorded as a separate payment.
              </p>
            </div>

            <MixedPaymentLinesForm
              lines={paymentLines}
              onChange={setPaymentLines}
              selectedOutstanding={outstanding}
            />

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Notes (optional)
              </Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Internal note for this payment batch"
                className="min-h-[72px] rounded-xl border-border bg-background resize-none"
              />
            </div>
          </div>

          <DialogFooter className="p-6 pt-2 flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || payAmount <= 0}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex-[2]"
            >
              {isSubmitting ? 'Processing...' : 'Confirm payment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
