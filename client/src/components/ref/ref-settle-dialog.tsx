'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, DollarSign } from 'lucide-react';
import { salesOrdersApi } from '@/lib/api';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { MixedPaymentLinesForm } from '@/components/payments/mixed-payment-lines';
import {
  createPaymentLine,
  paymentLinesTotal,
  paymentLinesToPayload,
  validatePaymentLines,
  type PaymentLineInput,
} from '@/lib/payment-lines';
import {
  formatRefAmount,
  getOrderOutstanding,
  getOrderTotal,
  isOutstanding,
} from '@/lib/ref-outstanding';
import { toast } from 'sonner';

interface RefSettleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: { id: number; name: string } | null;
  orders: any[];
  refId: number | null;
  anchorOrder?: any | null;
}

export function RefSettleDialog({
  open,
  onOpenChange,
  customer,
  orders,
  refId,
  anchorOrder,
}: RefSettleDialogProps) {
  const queryClient = useQueryClient();
  const [paymentLines, setPaymentLines] = useState<PaymentLineInput[]>([createPaymentLine()]);
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);

  const customerOutstandingOrders = useMemo(() => {
    if (!customer) return [];
    return orders
      .filter((order) => order.customer?.id === customer.id && isOutstanding(order))
      .sort((a, b) => (new Date(a.createdAt || '').getTime() || a.id) - (new Date(b.createdAt || '').getTime() || b.id));
  }, [customer, orders]);

  const setFirstLineAmount = (total: number) => {
    setPaymentLines((prev) => {
      if (prev.length === 0) return [createPaymentLine({ amount: total > 0 ? total.toString() : '' })];
      return prev.map((line, i) => (i === 0 ? { ...line, amount: total > 0 ? total.toString() : '' } : line));
    });
  };

  useEffect(() => {
    if (!open || !customer) return;
    const ids = anchorOrder
      ? [anchorOrder.id]
      : customerOutstandingOrders.map((order) => order.id);
    setSelectedOrderIds(ids);
    const total = customerOutstandingOrders
      .filter((order) => ids.includes(order.id))
      .reduce((sum, order) => sum + getOrderOutstanding(order), 0);
    setPaymentLines([createPaymentLine({ amount: total > 0 ? total.toString() : '' })]);
  }, [open, customer, anchorOrder, customerOutstandingOrders]);

  const settleBulkMutation = useMutation({
    mutationFn: (payload: { customerId: number; payments: ReturnType<typeof paymentLinesToPayload>; orderIds?: number[] }) =>
      salesOrdersApi.settleBulk(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ref-finance-orders', refId] });
      queryClient.invalidateQueries({ queryKey: ['ref-orders', refId] });
      queryClient.invalidateQueries({ queryKey: ['ref-customers-orders', refId] });
      onOpenChange(false);
      setPaymentLines([createPaymentLine()]);
      setSelectedOrderIds([]);
      toast.success('Payment collected successfully');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to collect payment'),
  });

  const payAmount = paymentLinesTotal(paymentLines);

  const selectedOutstanding = useMemo(() => {
    return customerOutstandingOrders
      .filter((order) => selectedOrderIds.includes(order.id))
      .reduce((sum, order) => sum + getOrderOutstanding(order), 0);
  }, [customerOutstandingOrders, selectedOrderIds]);

  const totalCustomerDebt = customerOutstandingOrders.reduce(
    (sum, order) => sum + getOrderOutstanding(order),
    0,
  );

  const handleSettle = () => {
    if (!customer) return;
    const validationError = validatePaymentLines(paymentLines);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    if (selectedOrderIds.length === 0) {
      toast.error('Select at least one invoice to settle');
      return;
    }

    settleBulkMutation.mutate({
      customerId: customer.id,
      payments: paymentLinesToPayload(paymentLines),
      orderIds: selectedOrderIds,
    });
  };

  const summaryOrder = anchorOrder ?? customerOutstandingOrders[0] ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-background border-border max-w-md w-[95%] rounded-3xl overflow-hidden p-0">
        <div className="flex flex-col max-h-[90vh]">
          <DialogHeader className="p-6 pb-0">
            <DialogTitle className="text-foreground flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-primary" />
              Collect Payment
            </DialogTitle>
            <DialogDescription>{customer?.name || 'Customer'}</DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-5 custom-scrollbar">
            {summaryOrder && (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary mb-2 flex items-center justify-between">
                    <span>Invoice: {summaryOrder.invoiceNo}</span>
                    <span className="bg-primary/10 px-2 py-0.5 rounded-full">{summaryOrder.paymentType}</span>
                  </p>
                  {summaryOrder.chequeStatus === 'RETURNED' && (
                    <div className="mb-3 p-2 rounded-xl bg-destructive/10 border border-destructive/20">
                      <p className="text-[9px] font-bold text-destructive uppercase tracking-widest mb-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Returned Cheque
                      </p>
                      <p className="text-[10px] font-medium text-destructive/80">
                        {summaryOrder.bank} • {summaryOrder.chequeNumber}
                      </p>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Original Total:</span>
                      <span className="font-medium text-foreground">{formatRefAmount(getOrderTotal(summaryOrder))}</span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">Already Paid:</span>
                      <span className="font-medium text-emerald-600">{formatRefAmount(Number(summaryOrder.paidAmount || 0))}</span>
                    </div>
                    <div className="flex justify-between text-[11px] pt-1 border-t border-primary/10">
                      <span className="font-bold text-foreground">Current Balance:</span>
                      <span className="font-bold text-primary">{formatRefAmount(getOrderOutstanding(summaryOrder))}</span>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-muted/30 border border-border/50">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Total Customer Debt</span>
                    <span className="text-sm font-bold text-foreground">{formatRefAmount(totalCustomerDebt)}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground italic leading-tight">
                    Supports cash, bank, online, cheque, partial, and mixed payments. Applied FIFO across selected bills.
                  </p>
                </div>
              </div>
            )}

            <MixedPaymentLinesForm
              lines={paymentLines}
              onChange={setPaymentLines}
              selectedOutstanding={selectedOutstanding}
            />

            {payAmount > 0 && customer && (() => {
              const selectedOrders = customerOutstandingOrders.filter((order) => selectedOrderIds.includes(order.id));
              const totalSelected = selectedOrders.reduce((sum, order) => sum + getOrderOutstanding(order), 0);
              const overpayment = payAmount > totalSelected ? payAmount - totalSelected : 0;

              let tempAmount = payAmount;
              const distribution = selectedOrders.map((order) => {
                const balance = getOrderOutstanding(order);
                const applied = Math.min(tempAmount, balance);
                tempAmount -= applied;
                return { invoiceNo: order.invoiceNo, applied, remaining: balance - applied };
              });

              return (
                <div className="px-1 py-1 space-y-3">
                  <div className="space-y-2 p-3 rounded-2xl bg-primary/5 border border-primary/10">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-primary flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Payment Distribution
                    </p>
                    <div className="space-y-1.5">
                      {distribution.filter((entry) => entry.applied > 0).map((entry) => (
                        <div key={entry.invoiceNo} className="flex justify-between items-center text-[11px]">
                          <span className="text-muted-foreground">{entry.invoiceNo}</span>
                          <div className="text-right">
                            <span className="font-bold text-foreground">-{formatRefAmount(entry.applied)}</span>
                            <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${entry.remaining === 0 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                              {entry.remaining === 0 ? 'Fully Paid' : `Bal: ${formatRefAmount(entry.remaining)}`}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {overpayment > 0 && (
                    <div className="flex items-start gap-2 text-[11px] font-medium text-amber-600 bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
                      <AlertCircle className="w-3.5 h-3.5 mt-0.5" />
                      <div>
                        <p className="font-bold uppercase tracking-wider">Overpayment Warning</p>
                        <p className="mt-0.5">You are paying {formatRefAmount(overpayment)} more than the selected bills.</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-foreground text-xs font-bold uppercase tracking-wider block">Invoices to Settle</Label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[10px] text-primary"
                  onClick={() => {
                    const allIds = customerOutstandingOrders.map((order) => order.id);
                    if (selectedOrderIds.length === allIds.length) {
                      setSelectedOrderIds([]);
                      setFirstLineAmount(0);
                    } else {
                      setSelectedOrderIds(allIds);
                      const total = customerOutstandingOrders.reduce((sum, order) => sum + getOrderOutstanding(order), 0);
                      setFirstLineAmount(total);
                    }
                  }}
                >
                  {selectedOrderIds.length === customerOutstandingOrders.length ? 'Deselect All' : 'Select All'}
                </Button>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {customerOutstandingOrders.map((order) => {
                  const isSelected = selectedOrderIds.includes(order.id);
                  const balance = getOrderOutstanding(order);
                  return (
                    <div
                      key={order.id}
                      className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer active:scale-[0.98] ${isSelected ? 'border-primary bg-primary/5' : 'border-border/50 bg-background/50'}`}
                      onClick={() => {
                        const nextIds = isSelected
                          ? selectedOrderIds.filter((id) => id !== order.id)
                          : [...selectedOrderIds, order.id];
                        setSelectedOrderIds(nextIds);
                        const nextTotal = customerOutstandingOrders
                          .filter((item) => nextIds.includes(item.id))
                          .reduce((sum, item) => sum + getOrderOutstanding(item), 0);
                        setFirstLineAmount(nextTotal);
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-primary border-primary' : 'border-border'}`}>
                          {isSelected && <CheckCircle2 className="w-3 h-3 text-primary-foreground" />}
                        </div>
                        <div>
                          <p className="text-[11px] font-bold text-foreground">{order.invoiceNo}</p>
                          <p className="text-[9px] text-muted-foreground">
                            {new Date(order.createdAt || '').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold">{formatRefAmount(balance)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="p-6 pt-2 gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl flex-1 border border-border">
              Cancel
            </Button>
            <Button onClick={handleSettle} disabled={settleBulkMutation.isPending} className="rounded-xl flex-[2]">
              {settleBulkMutation.isPending ? 'Processing...' : 'Confirm Payment'}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
