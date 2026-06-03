'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Users, Phone, UserCircle2, DollarSign } from 'lucide-react';
import { customersApi, salesOrdersApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RefSettleDialog } from '@/components/ref/ref-settle-dialog';
import { buildCustomerOutstandingList, formatRefAmount } from '@/lib/ref-outstanding';

export default function RefCustomersPage() {
  const { user } = useAuthStore();
  const refId = user?.refId ?? user?.ref?.id ?? null;
  const [search, setSearch] = useState('');
  const [collectCustomer, setCollectCustomer] = useState<{ id: number; name: string } | null>(null);

  const { data: customersData, isLoading } = useQuery({
    queryKey: ['ref-customers', refId],
    queryFn: () => customersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const { data: ordersData } = useQuery({
    queryKey: ['ref-customers-orders', refId],
    queryFn: () => salesOrdersApi.list({ refId: refId as number, limit: 1000 }),
    enabled: refId != null,
  });

  const orders = ordersData?.items ?? [];
  const customerOutstanding = useMemo(
    () => buildCustomerOutstandingList(customersData?.items ?? [], orders),
    [customersData, orders],
  );

  const customers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customerOutstanding;
    return customerOutstanding.filter(({ customer }) =>
      customer.name.toLowerCase().includes(term) ||
      customer.mobile?.includes(term) ||
      customer.nic?.toLowerCase().includes(term),
    );
  }, [customerOutstanding, search]);

  const totalOutstanding = customerOutstanding.reduce((sum, entry) => sum + entry.outstanding, 0);

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-4 pb-24">
      <div className="ref-hero p-5">
        <p className="text-[10px] uppercase tracking-[0.32em] text-muted-foreground">Assigned Customers</p>
        <h1 className="mt-1 text-2xl font-bold text-foreground">Customer Collections</h1>
        <p className="text-sm text-muted-foreground">View outstanding balances and collect payments from your customers.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Customers</p>
          <p className="mt-1 text-sm font-bold text-foreground">{customerOutstanding.length}</p>
        </Card>
        <Card className="ref-stat">
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Total Due</p>
          <p className="mt-1 text-sm font-bold text-amber-600">{formatRefAmount(totalOutstanding)}</p>
        </Card>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground/60" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers..."
          className="ref-input pl-10"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-20 rounded-3xl bg-muted/60 animate-pulse" />)}
        </div>
      ) : customers.length > 0 ? (
        <div className="space-y-3">
          <AnimatePresence mode="popLayout">
            {customers.map(({ customer, outstanding, invoiceCount }, idx) => (
              <motion.div key={customer.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.03 }}>
                <Card className="ref-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-background/70 text-primary shrink-0">
                        <UserCircle2 className="h-6 w-6" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold text-foreground">{customer.name}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3" />
                          {customer.mobile || 'No phone'}
                        </p>
                        <div className="mt-2 flex gap-4">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Outstanding</p>
                            <p className={`text-sm font-bold ${outstanding > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                              {formatRefAmount(outstanding)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Unpaid Bills</p>
                            <p className="text-sm font-bold text-foreground">{invoiceCount}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                    {outstanding > 0 && (
                      <Button
                        size="sm"
                        className="rounded-full shrink-0"
                        onClick={() => setCollectCustomer({ id: customer.id, name: customer.name })}
                      >
                        <DollarSign className="w-4 h-4 mr-1" />
                        Collect
                      </Button>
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
