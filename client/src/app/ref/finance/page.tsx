'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Building2, ChevronRight, CreditCard, FileText, History, Search, DollarSign, User, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { customersApi, salesOrdersApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { toast } from 'sonner';
import { CustomerSelect } from '@/components/ui/customer-select';
import { RefSettleDialog } from '@/components/ref/ref-settle-dialog';
import { RefOrderDetailDialog } from '@/components/ref/ref-order-detail-dialog';
import {
  buildCustomerOutstandingList,
  buildPaymentRecords,
  formatPaymentTypeLabel,
  formatRefAmount,
  getOrderOutstanding,
  getOrderTotal,
  isOutstanding,
  isSettleEligible,
} from '@/lib/ref-outstanding';

export default function RefFinancePage() {
  const { user } = useAuthStore();
  const refId = user?.refId ?? user?.ref?.id ?? null;
  const searchParams = useSearchParams();
  const [search, setSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(
    searchParams.get('customerId') ? Number(searchParams.get('customerId')) : null,
  );
  const [collectCustomer, setCollectCustomer] = useState<{ id: number; name: string } | null>(null);
  const [anchorOrder, setAnchorOrder] = useState<any | null>(null);
  const [viewOrder, setViewOrder] = useState<any | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const { data: customersData } = useQuery({
    queryKey: ['ref-customers', refId],
    queryFn: () => customersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['ref-finance-orders', refId],
    queryFn: () => salesOrdersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const orders = ordersData?.items ?? [];
  const customers = customersData?.items ?? [];
  const customerOutstanding = useMemo(
    () => buildCustomerOutstandingList(customers, orders),
    [customers, orders],
  );

  const paymentRecords = useMemo(() => buildPaymentRecords(orders), [orders]);
  const recentPaymentRecords = paymentRecords.slice(0, 8);

  const filteredOrders = useMemo(() => {
    let items = [...orders].sort((a, b) => {
      const aTime = new Date(a.createdAt || '').getTime() || a.id;
      const bTime = new Date(b.createdAt || '').getTime() || b.id;
      return bTime - aTime;
    });
    if (selectedCustomerId) {
      items = items.filter((order) => order.customer?.id === selectedCustomerId);
    }
    if (search.trim()) {
      const term = search.toLowerCase();
      items = items.filter((order) =>
        order.invoiceNo.toLowerCase().includes(term) ||
        order.status.toLowerCase().includes(term) ||
        (order.paymentType || '').toLowerCase().includes(term),
      );
    }
    return items;
  }, [orders, selectedCustomerId, search]);

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId) || null;
  const settledOrders = filteredOrders.filter((order) => order.status === 'CONFIRMED' && !isOutstanding(order));
  const outstandingOrders = filteredOrders.filter(isOutstanding);
  const outstandingAmount = outstandingOrders.reduce((sum, order) => sum + getOrderOutstanding(order), 0);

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

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-4 pb-28">
      <div>
        <p className="text-[10px] uppercase tracking-[0.32em] text-muted-foreground">Payment collection</p>
        <h1 className="text-2xl font-bold text-foreground">Collect Payments</h1>
        <p className="text-sm text-muted-foreground">Settle outstanding bills for your assigned customers.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Outstanding</p>
          <p className="mt-1 text-sm font-bold text-foreground">{formatRefAmount(outstandingAmount)}</p>
        </Card>
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Unpaid Bills</p>
          <p className="mt-1 text-sm font-bold text-foreground">{outstandingOrders.length}</p>
        </Card>
      </div>

      <div className="space-y-2">
        <h2 className="ref-section-title flex items-center gap-2">
          <User className="w-4 h-4" />
          Customer Outstanding
        </h2>
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {customerOutstanding.filter((entry) => entry.outstanding > 0).map(({ customer, outstanding, invoiceCount }) => (
            <Card key={customer.id} className="ref-card p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-foreground truncate">{customer.name}</p>
                  <p className="text-xs text-muted-foreground">{invoiceCount} unpaid bill{invoiceCount !== 1 ? 's' : ''}</p>
                  <p className="text-sm font-black text-amber-600 mt-1">{formatRefAmount(outstanding)}</p>
                </div>
                <Button size="sm" className="rounded-full shrink-0" onClick={() => {
                  setSelectedCustomerId(customer.id);
                  setCollectCustomer({ id: customer.id, name: customer.name });
                  setAnchorOrder(null);
                }}>
                  Collect
                </Button>
              </div>
            </Card>
          ))}
          {customerOutstanding.filter((entry) => entry.outstanding > 0).length === 0 && (
            <div className="ref-empty py-6">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500/40" />
              <p className="text-sm text-muted-foreground">All assigned customers are settled.</p>
            </div>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice or status..." className="ref-input pl-10" />
      </div>

      <div className="space-y-2">
        <h2 className="ref-section-title flex items-center gap-2">
          <User className="w-4 h-4" />
          Filter by Customer
        </h2>
        <CustomerSelect
          customers={customers}
          value={selectedCustomerId}
          onValueChange={setSelectedCustomerId}
          placeholder="All assigned customers..."
          className="ref-input h-14 text-sm font-medium"
        />
      </div>

      {selectedCustomer && (
        <Card className="ref-hero p-4">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Selected Customer</p>
          <p className="mt-1 text-lg font-bold text-foreground">{selectedCustomer.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">{selectedCustomer.mobile || 'No phone'}</p>
        </Card>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="ref-section-title flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            Outstanding Bills
          </h2>
          <span className="text-xs text-primary font-bold">Oldest first</span>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-3xl bg-muted/60 animate-pulse" />)}
          </div>
        ) : outstandingOrders.length > 0 ? (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {outstandingOrders.map((order, idx) => {
                const settleEligible = isSettleEligible(order);
                const oldestEligible = outstandingOrders
                  .filter((item) => item.customer?.id === order.customer?.id && isSettleEligible(item))
                  .sort((a, b) => (new Date(a.createdAt || '').getTime() || a.id) - (new Date(b.createdAt || '').getTime() || b.id))[0];
                const balance = getOrderOutstanding(order);

                return (
                  <motion.div key={order.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.03 }}>
                    <Card className="ref-card ref-card-hover p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-primary text-[10px] font-bold uppercase tracking-widest">
                            <FileText className="w-3 h-3" />
                            {order.invoiceNo}
                            {order.chequeStatus === 'RETURNED' && (
                              <span className="ml-2 px-1.5 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/20 font-black">
                                RETURNED
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-foreground truncate mt-1">{order.customer?.name || 'Walk-in customer'}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{order.paymentType} • Total {formatRefAmount(getOrderTotal(order))}</p>
                          {(order.chequeStatus === 'RETURNED' || (order.paymentType === 'CHEQUE' && order.chequeStatus === 'PENDING') || order.paymentType === 'BANK') && (
                            <div className={`mt-2 p-2 rounded-xl border max-w-[220px] ${order.chequeStatus === 'RETURNED' ? 'bg-destructive/5 border-destructive/10' : 'bg-primary/5 border-primary/10'}`}>
                              <p className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${order.chequeStatus === 'RETURNED' ? 'text-destructive' : 'text-primary'}`}>
                                <Building2 className="w-3 h-3" />
                                {order.bank || 'Unknown Bank'}
                              </p>
                              {order.chequeNumber && (
                                <p className={`text-[10px] font-medium mt-0.5 truncate ${order.chequeStatus === 'RETURNED' ? 'text-destructive/80' : 'text-primary/80'}`}>
                                  {order.chequeNumber}
                                </p>
                              )}
                            </div>
                          )}
                          <p className="mt-2 text-sm font-black text-amber-600">Due: {formatRefAmount(balance)}</p>
                          {Number(order.paidAmount || 0) > 0 && (
                            <p className="mt-1 text-xs text-emerald-600">
                              Paid: {formatRefAmount(Number(order.paidAmount))}
                            </p>
                          )}
                        </div>
                        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setViewOrder(order)}>
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                      <div className="flex items-center gap-2">
                        {settleEligible ? (
                          <Button
                            onClick={() => openSettle(order)}
                            disabled={oldestEligible?.id !== order.id}
                            className="rounded-full"
                          >
                            Collect Payment
                          </Button>
                        ) : (
                          <span className="text-xs text-amber-500">Cheque pending — settle when returned or cleared</span>
                        )}
                        {oldestEligible?.id !== order.id && settleEligible && (
                          <span className="text-xs text-muted-foreground">Older invoice first</span>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        ) : (
          <div className="ref-empty py-12">
            <DollarSign className="mx-auto mb-3 h-12 w-12 text-muted-foreground/20" />
            <p className="text-sm font-medium text-muted-foreground">No outstanding bills found.</p>
          </div>
        )}
      </div>

      {recentPaymentRecords.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="ref-section-title flex items-center gap-2">
              <History className="w-4 h-4" />
              Recent Payment Records
            </h2>
          <Button variant="ghost" size="sm" asChild className="text-[10px] text-primary">
            <Link href="/ref/orders">View All Records</Link>
          </Button>
          </div>
          <div className="space-y-2">
            {recentPaymentRecords.map((record) => (
              <Card key={record.id} className="ref-card p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-bold uppercase text-primary">{formatPaymentTypeLabel(record.paymentType)}</span>
                      <span className="text-[9px] text-muted-foreground">
                        {new Date(record.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-foreground mt-1">{record.invoiceNo} • {record.customerName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-bold ${record.amount < 0 ? 'text-destructive' : 'text-emerald-600'}`}>
                      {record.amount < 0 ? '−' : '+'}{formatRefAmount(Math.abs(record.amount))}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="ref-section-title flex items-center gap-2">
            <History className="w-4 h-4" />
            Collection History
          </h2>
          {settledOrders.length > 5 && (
            <Button variant="ghost" size="sm" onClick={() => setShowAllHistory(!showAllHistory)} className="text-[10px] uppercase tracking-wider text-primary">
              {showAllHistory ? 'Show Less' : `View All (${settledOrders.length})`}
            </Button>
          )}
        </div>
        {settledOrders.length > 0 ? (
          <div className="space-y-3">
            {(showAllHistory ? settledOrders : settledOrders.slice(0, 5)).map((order) => (
              <Card key={order.id} className="ref-card ref-card-hover flex items-center justify-between gap-3 p-4 cursor-pointer" onClick={() => setViewOrder(order)}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-foreground">{order.invoiceNo}</p>
                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 font-bold">
                      {order.paymentType}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground truncate">{order.customer?.name || 'Walk-in customer'}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-foreground">{formatRefAmount(getOrderTotal(order))}</p>
                  <p className="text-[10px] text-emerald-500 font-medium">Settled</p>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <div className="ref-empty py-8">
            <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-muted-foreground/20" />
            <p className="text-sm font-medium text-muted-foreground">No settled invoices in this view.</p>
          </div>
        )}
      </div>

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
