'use client';

import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, AlertCircle, CheckCircle2, Search, ArrowRight, User, Phone, Check, ArrowLeft, DollarSign } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageTransition } from '@/components/motion';
import { PageLayout } from '@/components/layout/page-layout';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { salesOrdersApi } from '@/lib/api';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { formatAmount } from '@/lib/format-amount';

export default function OutstandingReportPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['sales-orders', 'list', 'all'],
    queryFn: () => salesOrdersApi.list({ limit: 1000 }),
  });

  const allOrders = listData?.items ?? [];
  const outstandingOrders = allOrders.filter(
    (o) => o.status === 'CONFIRMED' && (o.paymentType === 'CREDIT' || o.paymentType === 'CHEQUE')
  );

  const filteredOrders = outstandingOrders.filter((o) => {
    if (!searchQuery.trim()) return true;
    const sq = searchQuery.toLowerCase();
    return (
      (o.invoiceNo?.toLowerCase().includes(sq) ?? false) ||
      (o.customer?.name?.toLowerCase().includes(sq) ?? false) ||
      (o.chequeNumber?.toLowerCase().includes(sq) ?? false)
    );
  });

  const paginatedOrders = useMemo(
    () => paginateClient(filteredOrders, page, pageSize),
    [filteredOrders, page, pageSize],
  );

  const creditInvoices = filteredOrders.filter(o => o.paymentType === 'CREDIT' || o.chequeStatus === 'RETURNED');
  const pendingCheques = filteredOrders.filter(o => o.paymentType === 'CHEQUE' && o.chequeStatus === 'PENDING');
  const cashedCheques = filteredOrders.filter(o => o.paymentType === 'CHEQUE' && o.chequeStatus === 'CASHED');

  const getOrderTotal = (order: any) => {
    if (!order.lines) return 0;
    return order.lines.reduce((sum: number, l: any) => sum + Number(l.quantity) * Number(l.unitPrice || 0), 0);
  };

  const creditAmount = creditInvoices.reduce((sum, o) => sum + getOrderTotal(o), 0);
  const pendingAmount = pendingCheques.reduce((sum, o) => sum + getOrderTotal(o), 0);
  const cashedAmount = cashedCheques.reduce((sum, o) => sum + getOrderTotal(o), 0);

  const formatPrice = (v: number) => formatAmount(v);

  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];

  return (
    <PageTransition>
      <PageLayout
        title="Outstanding Report"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Reports', href: '/admin/reports' },
          { label: 'Outstanding' },
        ]}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <Card className="bg-card glass border-border shadow-md">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-violet-500/10 flex items-center justify-center text-violet-500 shrink-0">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Unpaid Credits</p>
                <div className="flex items-end gap-2">
                  <p className="text-2xl font-black text-foreground">{formatPrice(creditAmount)}</p>
                  <p className="text-sm font-medium text-muted-foreground mb-1">({creditInvoices.length} invoices)</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card className="bg-card glass border-border shadow-md">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-500 shrink-0">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Pending Cheques</p>
                <div className="flex items-end gap-2">
                  <p className="text-2xl font-black text-foreground">{formatPrice(pendingAmount)}</p>
                  <p className="text-sm font-medium text-muted-foreground mb-1">({pendingCheques.length} invoices)</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card glass border-border shadow-md">
            <CardContent className="p-6 flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Cashed Cheques</p>
                <div className="flex items-end gap-2">
                  <p className="text-2xl font-black text-foreground">{formatPrice(cashedAmount)}</p>
                  <p className="text-sm font-medium text-muted-foreground mb-1">({cashedCheques.length} invoices)</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl overflow-hidden mt-2">
          <CardHeader className="relative border-b border-border/50 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <CardTitle className="text-xl font-bold flex items-center gap-2">
                <FileText className="w-5 h-5 text-primary" />
                Outstanding Details
              </CardTitle>
              <CardDescription className="mt-1">
                View all pending cheque reminders and credit collections.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search invoice, client, or cheque no..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-10 bg-background/50 border-border/50 rounded-xl w-full focus:ring-primary/20"
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6"><TableSkeleton rows={5} cols={5} /></div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-16 text-center">
                <CheckCircle2 className="w-16 h-16 text-emerald-500/20 mb-4 mx-auto" />
                <h3 className="text-xl font-bold text-foreground">No Outstanding Invoices</h3>
                <p className="text-muted-foreground mt-2">All payments are settled or nothing matches your search.</p>
              </div>
            ) : (
              <>
              <div className="divide-y divide-border/50">
                <AnimatePresence>
                  {paginatedOrders.items.map((order) => {
                    const isOverdueCheque = order.paymentType === 'CHEQUE' && order.chequeStatus === 'PENDING' && order.chequeDate && order.chequeDate <= todayStr;
                    const isCredit = order.paymentType === 'CREDIT' || order.chequeStatus === 'RETURNED';

                    return (
                      <motion.div
                        key={order.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className={`p-6 hover:bg-muted/10 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4 border-l-4 ${
                          isOverdueCheque ? 'border-l-destructive bg-destructive/5' :
                          isCredit ? 'border-l-violet-500' :
                          order.chequeStatus === 'CASHED' ? 'border-l-emerald-500' :
                          'border-l-amber-500'
                        }`}
                      >
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-lg">{order.invoiceNo}</span>
                            {isCredit ? (
                              <Badge variant="outline" className="bg-violet-500/10 text-violet-500 border-violet-500/20">CREDIT</Badge>
                            ) : (
                              <Badge variant="outline" className={`bg-amber-500/10 text-amber-500 border-amber-500/20`}>CHEQUE</Badge>
                            )}
                            {order.chequeStatus === 'RETURNED' && (
                              <Badge variant="destructive" className="bg-destructive text-white border-destructive">RETURNED</Badge>
                            )}
                            {isOverdueCheque && (
                              <Badge variant="destructive" className="bg-destructive/10 text-destructive border-destructive/20 animate-pulse">ACTION REQUIRED</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-4 text-sm text-muted-foreground mt-2">
                            <span className="flex items-center gap-1"><User className="w-4 h-4" /> {order.customer?.name || 'Unknown Client'}</span>
                            {order.paymentType === 'CHEQUE' && (
                              <>
                                <span className="flex items-center gap-1 font-mono"><FileText className="w-4 h-4" /> {order.chequeNumber}</span>
                                <span className="flex items-center gap-1">Date: {order.chequeDate}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right mr-2 hidden sm:block">
                            <p className="text-xs uppercase tracking-wider font-bold text-muted-foreground mb-1">Amount</p>
                            <p className="font-bold text-foreground">{formatPrice(getOrderTotal(order))}</p>
                          </div>
                          {order.paymentType === 'CHEQUE' && (
                            <div className="text-right mr-4 hidden md:block">
                              <p className="text-xs uppercase tracking-wider font-bold text-muted-foreground mb-1">Status</p>
                              <p className={`font-bold ${order.chequeStatus === 'CASHED' ? 'text-emerald-500' : order.chequeStatus === 'RETURNED' ? 'text-destructive' : 'text-amber-500'}`}>{order.chequeStatus || 'PENDING'}</p>
                            </div>
                          )}
                          <Button asChild variant="outline" className="rounded-xl shadow-sm hover:text-primary hover:border-primary">
                            <Link href={`/admin/sales-orders/${order.id}`}>
                              View Details <ArrowRight className="w-4 h-4 ml-2" />
                            </Link>
                          </Button>
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
              <div className="p-4 border-t border-border/50">
                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={filteredOrders.length}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => {
                    setPageSize(s);
                    setPage(1);
                  }}
                />
              </div>
              </>
            )}
          </CardContent>
        </Card>
      </PageLayout>
    </PageTransition>
  );
}
