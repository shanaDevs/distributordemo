'use client';

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Users, Phone, DollarSign, HandCoins, TrendingDown } from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { customersApi, salesOrdersApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import { RefSettleDialog } from '@/components/ref/ref-settle-dialog';
import {
  buildCustomerOutstandingList,
  formatRefAmount,
  getOrderOutstanding,
  isOutstanding,
} from '@/lib/ref-outstanding';

export default function RefDashboard() {
  const { user } = useAuthStore();
  const refId = user?.refId ?? user?.ref?.id ?? null;
  const [search, setSearch] = useState('');
  const [collectCustomer, setCollectCustomer] = useState<{ id: number; name: string } | null>(null);

  const { data: customersData, isLoading: customersLoading } = useQuery({
    queryKey: ['ref-customers', refId],
    queryFn: () => customersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['ref-orders', refId],
    queryFn: () => salesOrdersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const orders = ordersData?.items ?? [];
  const customers = customersData?.items ?? [];

  const customerOutstanding = useMemo(
    () => buildCustomerOutstandingList(customers, orders),
    [customers, orders],
  );

  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customerOutstanding;
    return customerOutstanding.filter(({ customer }) =>
      customer.name.toLowerCase().includes(term) ||
      customer.mobile?.includes(term) ||
      customer.nic?.toLowerCase().includes(term),
    );
  }, [customerOutstanding, search]);

  const summaryStats = useMemo(() => {
    let collected = 0;
    let due = 0;
    orders.forEach((order) => {
      collected += Number(order.paidAmount || 0);
      if (isOutstanding(order)) {
        due += getOrderOutstanding(order);
      }
    });
    return { collected, due, customersWithDue: customerOutstanding.filter((entry) => entry.outstanding > 0).length };
  }, [orders, customerOutstanding]);

  const getDisplayName = () => {
    const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
    return (name || 'there').split(' ')[0];
  };

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-4 pb-24">
      <div className="relative overflow-hidden rounded-[2.5rem] bg-gradient-to-br from-primary/20 via-background to-background p-6 border border-primary/10">
        <p className="text-[10px] font-black uppercase tracking-[0.4em] text-primary/60">Collection Portal</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-foreground">Hello, {getDisplayName()}</h1>
        <p className="mt-1 text-sm font-medium text-muted-foreground/80">Collect payments from your assigned customers</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Card className="border-emerald-500/10 bg-emerald-500/5 p-4">
          <div className="flex items-center gap-2 mb-2">
            <HandCoins className="h-4 w-4 text-emerald-500" />
            <p className="text-[9px] font-black uppercase tracking-widest text-emerald-500">Collected</p>
          </div>
          <p className="text-lg font-black text-foreground">{formatRefAmount(summaryStats.collected)}</p>
        </Card>
        <Card className="border-amber-500/10 bg-amber-500/5 p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingDown className="h-4 w-4 text-amber-500" />
            <p className="text-[9px] font-black uppercase tracking-widest text-amber-500">Outstanding</p>
          </div>
          <p className="text-lg font-black text-foreground">{formatRefAmount(summaryStats.due)}</p>
          <p className="text-[10px] text-muted-foreground mt-1">{summaryStats.customersWithDue} customers with dues</p>
        </Card>
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/60" />
        <Input
          placeholder="Search assigned customers..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ref-input h-14 rounded-3xl pl-11 text-sm font-medium"
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="ref-section-title flex items-center gap-2">
            <Users className="w-4 h-4" />
            Customer Outstanding
          </h2>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" asChild className="rounded-full border border-border bg-card/60 text-primary">
              <Link href="/ref/finance">Collect</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild className="rounded-full border border-border bg-card/60 text-primary">
              <Link href="/ref/orders">Orders</Link>
            </Button>
          </div>
        </div>

        {customersLoading || ordersLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-3xl bg-muted/60 animate-pulse" />
            ))}
          </div>
        ) : filteredCustomers.length > 0 ? (
          <div className="space-y-3">
            <AnimatePresence mode="popLayout">
              {filteredCustomers.map(({ customer, outstanding, invoiceCount }, idx) => (
                <motion.div
                  key={customer.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.03 }}
                >
                  <Card className="ref-card p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-foreground">{customer.name}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" />
                          {customer.mobile || 'No phone'}
                        </p>
                        <div className="mt-3 flex items-center gap-3">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Outstanding</p>
                            <p className={`text-sm font-black ${outstanding > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                              {formatRefAmount(outstanding)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Unpaid Bills</p>
                            <p className="text-sm font-bold text-foreground">{invoiceCount}</p>
                          </div>
                        </div>
                      </div>
                      {outstanding > 0 ? (
                        <Button
                          size="sm"
                          className="rounded-full shrink-0"
                          onClick={() => setCollectCustomer({ id: customer.id, name: customer.name })}
                        >
                          <DollarSign className="w-4 h-4 mr-1" />
                          Collect
                        </Button>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 shrink-0">Settled</span>
                      )}
                    </div>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <div className="ref-empty py-10">
            <Users className="mx-auto mb-3 h-12 w-12 text-muted-foreground/20" />
            <p className="text-sm font-medium text-muted-foreground">No assigned customers found.</p>
          </div>
        )}
      </div>

      <RefSettleDialog
        open={collectCustomer !== null}
        onOpenChange={(open) => !open && setCollectCustomer(null)}
        customer={collectCustomer}
        orders={orders}
        refId={refId}
      />
    </div>
  );
}
