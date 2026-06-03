'use client';

import { Building2, FileText, History, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  formatPaymentTypeLabel,
  formatRefAmount,
  getOrderOutstanding,
  getOrderTotal,
} from '@/lib/ref-outstanding';

interface RefOrderDetailDialogProps {
  order: any | null;
  onClose: () => void;
  onPrintReceipt?: (paymentId: number) => void;
}

export function RefOrderDetailDialog({ order, onClose, onPrintReceipt }: RefOrderDetailDialogProps) {
  const payments = [...(order?.payments ?? [])]
    .filter((p) => Number(p.amount) !== 0)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return (
    <Dialog open={order !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md bg-background border-border p-0 overflow-hidden rounded-3xl">
        {order && (
          <div className="flex flex-col max-h-[85vh]">
            <DialogHeader className="sr-only">
              <DialogTitle>Order {order.invoiceNo}</DialogTitle>
              <DialogDescription>Invoice and payment records</DialogDescription>
            </DialogHeader>

            <div className="p-6 pb-4 border-b border-border bg-card/30">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-widest text-primary">Invoice</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold">
                  {order.paymentType}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-bold">
                  {order.status}
                </span>
              </div>
              <h2 className="text-2xl font-bold text-foreground">{order.invoiceNo}</h2>
              <p className="text-sm text-muted-foreground mt-1">{order.customer?.name || 'Walk-in Customer'}</p>
              {order.doNumber && (
                <p className="text-xs text-muted-foreground mt-1">DO No: {order.doNumber}</p>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-muted/30 border border-border">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Customer</p>
                  <p className="text-sm font-bold text-foreground">{order.customer?.name || 'Walk-in Customer'}</p>
                  {order.customer?.mobile && (
                    <p className="text-xs text-muted-foreground">{order.customer.mobile}</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3">Order Items</h3>
                <div className="space-y-2">
                  {(order.lines || []).map((line: any) => (
                    <div key={line.id} className="flex items-center justify-between p-3 rounded-2xl bg-card border border-border">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-foreground truncate">{line.product?.name}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {line.quantity} × {formatRefAmount(Number(line.unitPrice))}
                        </p>
                      </div>
                      <p className="text-xs font-bold text-foreground">
                        {formatRefAmount(Number(line.quantity) * Number(line.unitPrice))}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Invoice Total</span>
                  <span className="font-bold">{formatRefAmount(getOrderTotal(order))}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Paid to Date</span>
                  <span className="font-bold text-emerald-500">{formatRefAmount(Number(order.paidAmount || 0))}</span>
                </div>
                <div className="flex justify-between text-xs pt-2 border-t border-primary/10">
                  <span className="font-bold text-primary">Balance Due</span>
                  <span className="font-black text-primary">{formatRefAmount(getOrderOutstanding(order))}</span>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                  <History className="w-3.5 h-3.5 text-primary" />
                  Payment Records
                </h3>
                {payments.length > 0 ? (
                  <div className="space-y-2">
                    {payments.map((payment: any) => {
                      const amount = Number(payment.amount);
                      const isNegative = amount < 0;
                      return (
                        <div key={payment.id} className="p-3 rounded-2xl bg-card border border-border">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-foreground">
                                  {formatPaymentTypeLabel(payment.paymentType)}
                                </span>
                                <span className="text-[9px] text-muted-foreground">
                                  {new Date(payment.createdAt).toLocaleDateString('en-GB', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                  })}
                                </span>
                              </div>
                              {(payment.paymentType === 'CHEQUE' || payment.paymentType === 'CHEQUE_RETURN') && (
                                <p className="text-[10px] text-primary font-medium mt-1 flex items-center gap-1">
                                  <Building2 className="w-3 h-3" />
                                  {payment.bank} {payment.chequeNumber ? `• ${payment.chequeNumber}` : ''}
                                </p>
                              )}
                              {payment.paymentType === 'BANK' && payment.bank && (
                                <p className="text-[10px] text-blue-500 font-medium mt-1">{payment.bank}</p>
                              )}
                              {payment.notes && (
                                <p className="text-[9px] text-muted-foreground italic mt-1 truncate">{payment.notes}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <p className={`text-sm font-bold ${isNegative ? 'text-destructive' : 'text-emerald-600'}`}>
                                {isNegative ? '−' : '+'}{formatRefAmount(Math.abs(amount))}
                              </p>
                              {onPrintReceipt && !isNegative && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 rounded-full"
                                  onClick={() => onPrintReceipt(payment.id)}
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground p-4 rounded-2xl bg-muted/20 border border-border text-center">
                    No payment records yet.
                  </p>
                )}
              </div>
            </div>

            <div className="p-6 pt-2 border-t border-border bg-card/30">
              <Button variant="outline" className="w-full rounded-2xl" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
