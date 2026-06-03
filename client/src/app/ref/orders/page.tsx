'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Package, FileText, DollarSign, History, ChevronRight, CreditCard, Building2,
} from 'lucide-react';
import { salesOrdersApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { RefSettleDialog } from '@/components/ref/ref-settle-dialog';
import { RefOrderDetailDialog } from '@/components/ref/ref-order-detail-dialog';
import {
  buildPaymentRecords,
  formatPaymentTypeLabel,
  formatRefAmount,
  getOrderOutstanding,
  getOrderTotal,
  isOutstanding,
  isSettleEligible,
} from '@/lib/ref-outstanding';

type Tab = 'orders' | 'records';

export default function RefOrdersPage() {
  const { user } = useAuthStore();
  const refId = user?.refId ?? user?.ref?.id ?? null;
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<Tab>('orders');
  const [viewOrder, setViewOrder] = useState<any | null>(null);
  const [collectCustomer, setCollectCustomer] = useState<{ id: number; name: string } | null>(null);
  const [anchorOrder, setAnchorOrder] = useState<any | null>(null);
  const [showAllRecords, setShowAllRecords] = useState(false);

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['ref-orders', refId],
    queryFn: () => salesOrdersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const orders = useMemo(() => {
    return [...(ordersData?.items ?? [])].sort((a, b) => {
      const aTime = new Date(a.createdAt || '').getTime() || a.id;
      const bTime = new Date(b.createdAt || '').getTime() || b.id;
      return bTime - aTime;
    });
  }, [ordersData]);

  const filteredOrders = useMemo(() => {
    if (!search.trim()) return orders;
    const term = search.toLowerCase();
    return orders.filter((order) =>
      order.invoiceNo.toLowerCase().includes(term) ||
      order.customer?.name?.toLowerCase().includes(term) ||
      order.status.toLowerCase().includes(term) ||
      (order.paymentType || '').toLowerCase().includes(term),
    );
  }, [orders, search]);

  const paymentRecords = useMemo(() => buildPaymentRecords(orders), [orders]);

  const filteredRecords = useMemo(() => {
    if (!search.trim()) return paymentRecords;
    const term = search.toLowerCase();
    return paymentRecords.filter((record) =>
      record.invoiceNo.toLowerCase().includes(term) ||
      record.customerName.toLowerCase().includes(term) ||
      record.paymentType.toLowerCase().includes(term) ||
      formatPaymentTypeLabel(record.paymentType).toLowerCase().includes(term),
    );
  }, [paymentRecords, search]);

  const outstandingCount = orders.filter(isOutstanding).length;

  const openSettle = (order: any) => {
    if (!order.customer?.id) return;
    setCollectCustomer({ id: order.customer.id, name: order.customer.name });
    setAnchorOrder(order);
  };

  const handlePrintReceipt = async (paymentId: number) => {
    try {
      const html = await salesOrdersApi.fetchPaymentReceiptHtml(paymentId);
      const printWindow = window.open('', '_blank', 'width=850,height=600');
      if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => printWindow.print(), 500);
      }
    } catch (e: any) {
      toast.error(e.message || 'Failed to generate receipt');
    }
  };

  const visibleRecords = showAllRecords ? filteredRecords : filteredRecords.slice(0, 20);

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-4 pb-28">
      <div>
        <p className="text-[10px] uppercase tracking-[0.32em] text-muted-foreground">Sales invoices</p>
        <h1 className="text-2xl font-bold text-foreground">Orders</h1>
        <p className="text-sm text-muted-foreground">View invoices and payment collection records.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Orders</p>
          <p className="mt-1 text-sm font-bold text-foreground">{orders.length}</p>
        </Card>
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Outstanding</p>
          <p className="mt-1 text-sm font-bold text-amber-600">{outstandingCount}</p>
        </Card>
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Payments</p>
          <p className="mt-1 text-sm font-bold text-emerald-600">{paymentRecords.length}</p>
        </Card>
      </div>

      <div className="flex gap-2 p-1 rounded-2xl bg-muted/40 border border-border">
        <Button
          variant={tab === 'orders' ? 'default' : 'ghost'}
          size="sm"
          className="flex-1 rounded-xl"
          onClick={() => setTab('orders')}
        >
          <Package className="w-4 h-4 mr-1" />
          Orders
        </Button>
        <Button
          variant={tab === 'records' ? 'default' : 'ghost'}
          size="sm"
          className="flex-1 rounded-xl"
          onClick={() => setTab('records')}
        >
          <History className="w-4 h-4 mr-1" />
          Payment Records
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tab === 'orders' ? 'Search invoice, customer...' : 'Search payment records...'}
          className="ref-input pl-10"
        />
      </div>

      {tab === 'orders' ? (
        isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-3xl bg-muted/60 animate-pulse" />)}
          </div>
        ) : filteredOrders.length > 0 ? (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filteredOrders.map((order, idx) => {
                const outstanding = isOutstanding(order);
                const settleEligible = isSettleEligible(order);
                const balance = getOrderOutstanding(order);
                const paymentCount = (order.payments ?? []).filter((p: any) => Number(p.amount) !== 0).length;

                return (
                  <motion.div key={order.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.02 }}>
                    <Card className="ref-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1" onClick={() => setViewOrder(order)}>
                          <div className="flex items-center gap-2 text-primary text-[10px] font-bold uppercase tracking-widest cursor-pointer">
                            <FileText className="w-3 h-3" />
                            {order.invoiceNo}
                          </div>
                          <p className="font-bold text-foreground truncate mt-1 cursor-pointer" onClick={() => setViewOrder(order)}>
                            {order.customer?.name || 'Walk-in customer'}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {order.paymentType} • {formatRefAmount(getOrderTotal(order))}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${order.status === 'CONFIRMED' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted text-muted-foreground'}`}>
                              {order.status}
                            </span>
                            {outstanding ? (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-500/10 text-amber-600">
                                Due {formatRefAmount(balance)}
                              </span>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-600">
                                Settled
                              </span>
                            )}
                            {paymentCount > 0 && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-primary/10 text-primary">
                                {paymentCount} payment{paymentCount !== 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {paymentCount > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {(order.payments ?? [])
                                .filter((p: any) => Number(p.amount) > 0)
                                .slice(0, 4)
                                .map((payment: any) => (
                                  <span key={payment.id} className="text-[9px] px-1.5 py-0.5 rounded-md bg-muted/50 text-muted-foreground">
                                    {formatPaymentTypeLabel(payment.paymentType)} {formatRefAmount(Number(payment.amount))}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>
                        <Button variant="ghost" size="icon" className="rounded-full shrink-0" onClick={() => setViewOrder(order)}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                      {outstanding && settleEligible && (
                        <Button size="sm" className="rounded-full w-full" onClick={() => openSettle(order)}>
                          <DollarSign className="w-4 h-4 mr-1" />
                          Collect Payment
                        </Button>
                      )}
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        ) : (
          <div className="ref-empty py-12">
            <Package className="mx-auto mb-3 h-12 w-12 text-muted-foreground/20" />
            <p className="text-sm font-medium text-muted-foreground">No orders found.</p>
          </div>
        )
      ) : (
        filteredRecords.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="ref-section-title flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                Settlement Records
              </h2>
              {filteredRecords.length > 20 && (
                <Button variant="ghost" size="sm" className="text-[10px] text-primary" onClick={() => setShowAllRecords(!showAllRecords)}>
                  {showAllRecords ? 'Show Less' : `All (${filteredRecords.length})`}
                </Button>
              )}
            </div>
            {visibleRecords.map((record) => {
              const isNegative = record.amount < 0;
              return (
                <Card key={record.id} className="ref-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                          {formatPaymentTypeLabel(record.paymentType)}
                        </span>
                        <span className="text-[9px] text-muted-foreground">
                          {new Date(record.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </span>
                      </div>
                      <p className="font-bold text-foreground mt-1">{record.invoiceNo}</p>
                      <p className="text-xs text-muted-foreground">{record.customerName}</p>
                      {(record.paymentType === 'CHEQUE' || record.paymentType === 'BANK') && record.bank && (
                        <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {record.bank}{record.chequeNumber ? ` • ${record.chequeNumber}` : ''}
                        </p>
                      )}
                      {record.notes && (
                        <p className="text-[9px] text-muted-foreground italic mt-1">{record.notes}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-sm font-black ${isNegative ? 'text-destructive' : 'text-emerald-600'}`}>
                        {isNegative ? '−' : '+'}{formatRefAmount(Math.abs(record.amount))}
                      </p>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 mt-1 text-[10px] text-primary"
                        onClick={() => handlePrintReceipt(record.id)}
                      >
                        Receipt
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <div className="ref-empty py-12">
            <History className="mx-auto mb-3 h-12 w-12 text-muted-foreground/20" />
            <p className="text-sm font-medium text-muted-foreground">No payment records yet.</p>
          </div>
        )
      )}

      <RefOrderDetailDialog
        order={viewOrder}
        onClose={() => setViewOrder(null)}
        onPrintReceipt={handlePrintReceipt}
      />

      <RefSettleDialog
        open={collectCustomer !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCollectCustomer(null);
            setAnchorOrder(null);
          }
        }}
        customer={collectCustomer}
        orders={orders}
        refId={refId}
        anchorOrder={anchorOrder}
      />
    </div>
  );
}
