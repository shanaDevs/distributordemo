'use client';

import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, Search, User,
  Download, TrendingUp, TrendingDown, ChevronRight,
  ChevronDown, Package, MapPin, UserRound, Globe, ArrowUpDown,
  Info, RotateCcw, Receipt,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { PageTransition } from '@/components/motion';
import { PageLayout } from '@/components/layout/page-layout';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { customersApi, reportsApi, routesApi, refsApi } from '@/lib/api';
import type { FinancialLedgerEntry } from '@/lib/api/reports';
import { useState, useMemo, Fragment } from 'react';
import { useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { formatAmount } from '@/lib/format-amount';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { FileSpreadsheet } from 'lucide-react';
import type { LedgerSortOrder } from '@/lib/ledger-utils';
import {
  computeLedgerSummaryStats,
  formatLedgerDate,
  getBillDueAmount,
} from '@/lib/ledger-utils';

export default function FinancialLedgerPage() {
  const searchParams = useSearchParams();
  const customerIdParam = searchParams.get('customerId');
  
  const [activeTab, setActiveTab] = useState<'ledger' | 'summaries'>(customerIdParam ? 'ledger' : 'summaries');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(customerIdParam ? Number(customerIdParam) : null);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Detailed Ledger Filters
  const [selectedRefId, setSelectedRefId] = useState<number | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);

  // Summaries Filters
  const [summaryFilter, setSummaryFilter] = useState<'customer' | 'ref' | 'route'>('customer');

  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showBillDetails, setShowBillDetails] = useState(false);
  const [sortOrder, setSortOrder] = useState<LedgerSortOrder>('asc');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledgerPageSize, setLedgerPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  // Fetch all customers for summaries and dropdown
  const { data: customersData, isLoading: customersLoading } = useQuery({
    queryKey: ['customers', 'all-ledger'],
    queryFn: () => customersApi.list({ limit: 1000 }),
  });

  const { data: routesData } = useQuery({ queryKey: ['routes'], queryFn: () => routesApi.list() });
  const { data: refsData } = useQuery({ queryKey: ['refs'], queryFn: () => refsApi.list() });

  const allCustomers = customersData?.items ?? [];
  const allRefs = (refsData as any)?.items ?? [];
  const allRoutes = Array.isArray(routesData) ? routesData : ((routesData as any)?.items ?? []);

  // Fetch ledger: either specific customer or system-wide
  const { data: ledger = [], isLoading: ledgerLoading } = useQuery({
    queryKey: [
      'financial-ledger',
      selectedCustomerId,
      selectedRefId,
      selectedRouteId,
      dateFrom,
      dateTo,
      showBillDetails,
      sortOrder,
    ],
    queryFn: () =>
      reportsApi.getFinancialLedger({
        customerId: selectedCustomerId || undefined,
        refId: selectedRefId || undefined,
        routeId: selectedRouteId || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        includeBillDetails: showBillDetails,
        sortOrder,
      }),
    enabled: activeTab === 'ledger',
  });

  const selectedCustomer = allCustomers.find(c => c.id === selectedCustomerId);

  const formatPrice = (v: number) => formatAmount(v);

  const handleExport = async (format: 'pdf' | 'excel') => {
    try {
      setIsExporting(true);
      const params = {
        refId: selectedRefId || undefined,
        routeId: selectedRouteId || undefined,
        customerId: selectedCustomerId || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        format,
        includeBillDetails: showBillDetails,
        sortOrder,
        customerName: selectedCustomer?.name,
        refName: allRefs.find((r: any) => r.id === selectedRefId)?.name,
        routeName: allRoutes.find((r: any) => r.id === selectedRouteId)?.name,
      };

      const response = await reportsApi.getFinancialLedgerExport(params);
      const contentType = String(response.headers?.['content-type'] || '');

      if (contentType.includes('application/json')) {
        const text = await (response.data as Blob).text();
        const err = JSON.parse(text);
        throw new Error(err.message || 'Export failed');
      }

      const blob = response.data instanceof Blob
        ? response.data
        : new Blob([response.data], { type: format === 'pdf' ? 'text/html' : 'text/csv' });

      const url = window.URL.createObjectURL(blob);

      if (format === 'pdf') {
        window.open(url, '_blank');
        setTimeout(() => window.URL.revokeObjectURL(url), 60000);
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `financial-ledger-${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
      }

      toast.success(format === 'pdf' ? 'Ledger opened for print / PDF save' : 'Ledger exported as CSV');
      setIsExportModalOpen(false);
    } catch (error: any) {
      console.error('Export failed:', error);
      toast.error(error?.message || error?.response?.data?.message || 'Failed to export ledger. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const summaries = useMemo(() => {
    if (summaryFilter === 'customer') {
      return allCustomers
        .filter(c => (c.outstandingBalance || 0) > 0)
        .sort((a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0));
    }
    
    if (summaryFilter === 'ref') {
      const groups: Record<number, { id: number, name: string, total: number, count: number }> = {};
      allCustomers.forEach(c => {
        if (!c.refId) return;
        if (!groups[c.refId]) groups[c.refId] = { id: c.refId, name: c.ref?.name || 'Unknown Ref', total: 0, count: 0 };
        groups[c.refId].total += (c.outstandingBalance || 0);
        groups[c.refId].count += 1;
      });
      return Object.values(groups).sort((a, b) => b.total - a.total);
    }

    if (summaryFilter === 'route') {
      const groups: Record<number, { id: number, name: string, total: number, count: number }> = {};
      allCustomers.forEach(c => {
        if (!c.routeId) return;
        if (!groups[c.routeId]) groups[c.routeId] = { id: c.routeId, name: c.route?.name || 'Unknown Route', total: 0, count: 0 };
        groups[c.routeId].total += (c.outstandingBalance || 0);
        groups[c.routeId].count += 1;
      });
      return Object.values(groups).sort((a, b) => b.total - a.total);
    }

    return [];
  }, [allCustomers, summaryFilter]);

  const filteredSummaries = summaries.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const isSystemWide = !selectedCustomerId;

  const toggleRow = (id: number) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const ledgerStats = useMemo(
    () => computeLedgerSummaryStats(ledger, selectedCustomerId),
    [ledger, selectedCustomerId],
  );

  const filteredLedger = useMemo(() => {
    const term = ledgerSearch.trim().toLowerCase();
    if (!term) return ledger;
    return ledger.filter((item) => {
      const haystack = [
        item.description,
        item.referenceNo,
        item.type,
        item.customer?.name,
        item.route?.name,
        item.ref?.name,
        item.billDetails?.invoiceNo,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [ledger, ledgerSearch]);

  const paginatedLedger = useMemo(
    () => paginateClient(filteredLedger, ledgerPage, ledgerPageSize),
    [filteredLedger, ledgerPage, ledgerPageSize],
  );

  const resetLedgerFilters = () => {
    setSelectedCustomerId(null);
    setSelectedRefId(null);
    setSelectedRouteId(null);
    setDateFrom('');
    setDateTo('');
    setLedgerSearch('');
    setSortOrder('asc');
    setShowBillDetails(false);
    setExpandedRows(new Set());
    setLedgerPage(1);
  };

  const entryHasBill = (item: FinancialLedgerEntry) =>
    item.type === 'INVOICE' && Boolean(item.billDetails?.lines?.length);

  const expandableBillIdsOnPage = useMemo(
    () => paginatedLedger.items.filter(entryHasBill).map((e) => e.id),
    [paginatedLedger.items],
  );

  const expandableBillCount = useMemo(
    () => ledger.filter(entryHasBill).length,
    [ledger],
  );

  const expandAllBillsOnPage = () => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      expandableBillIdsOnPage.forEach((id) => next.add(id));
      return next;
    });
  };

  const expandAllBills = () => {
    setExpandedRows(new Set(ledger.filter(entryHasBill).map((e) => e.id)));
  };

  const collapseAllBills = () => setExpandedRows(new Set());

  const handleShowBillDetailsChange = (checked: boolean) => {
    setShowBillDetails(checked);
    if (!checked) {
      setExpandedRows(new Set());
    }
  };

  return (
    <PageTransition>
      <PageLayout
        title="Financial Ledger"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Reports', href: '/admin/reports/outstanding' },
          { label: 'Ledger' },
        ]}
      >
        {/* Tab Selection */}
        <div className="flex gap-2 mb-6 p-1 bg-muted/30 rounded-2xl w-fit border border-border/50">
          <Button 
            variant={activeTab === 'summaries' ? 'default' : 'ghost'} 
            className="rounded-xl px-6 h-10"
            onClick={() => setActiveTab('summaries')}
          >
            Credit Summaries
          </Button>
          <Button 
            variant={activeTab === 'ledger' ? 'default' : 'ghost'} 
            className="rounded-xl px-6 h-10"
            onClick={() => setActiveTab('ledger')}
          >
            Detailed Ledger
          </Button>
        </div>

        {activeTab === 'summaries' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card 
                className={`cursor-pointer transition-all border-2 ${summaryFilter === 'customer' ? 'border-primary bg-primary/5 shadow-md' : 'border-border/50 bg-card/50 hover:bg-muted/10'}`}
                onClick={() => setSummaryFilter('customer')}
              >
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${summaryFilter === 'customer' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase text-muted-foreground">Group By</p>
                    <p className="text-sm font-bold">Customer Wise</p>
                  </div>
                </CardContent>
              </Card>

              <Card 
                className={`cursor-pointer transition-all border-2 ${summaryFilter === 'ref' ? 'border-primary bg-primary/5 shadow-md' : 'border-border/50 bg-card/50 hover:bg-muted/10'}`}
                onClick={() => setSummaryFilter('ref')}
              >
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${summaryFilter === 'ref' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                    <UserRound className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase text-muted-foreground">Group By</p>
                    <p className="text-sm font-bold">Ref Wise</p>
                  </div>
                </CardContent>
              </Card>

              <Card 
                className={`cursor-pointer transition-all border-2 ${summaryFilter === 'route' ? 'border-primary bg-primary/5 shadow-md' : 'border-border/50 bg-card/50 hover:bg-muted/10'}`}
                onClick={() => setSummaryFilter('route')}
              >
                <CardContent className="p-4 flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${summaryFilter === 'route' ? 'bg-primary text-white' : 'bg-muted text-muted-foreground'}`}>
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase text-muted-foreground">Group By</p>
                    <p className="text-sm font-bold">Route Wise</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl overflow-hidden">
              <CardHeader className="border-b border-border/50 pb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <CardTitle className="text-xl font-bold flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-primary" />
                    Credit History Summary
                  </CardTitle>
                  <CardDescription>
                    Showing total outstanding grouped by {summaryFilter}.
                  </CardDescription>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder={`Search ${summaryFilter}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-10 bg-background/50 border-border/50 rounded-xl w-full"
                  />
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {customersLoading ? (
                  <div className="p-6"><TableSkeleton rows={5} cols={4} /></div>
                ) : filteredSummaries.length === 0 ? (
                  <div className="py-20 text-center text-muted-foreground italic">No results found</div>
                ) : (
                  <div className="divide-y divide-border/50">
                    {filteredSummaries.map((s: any) => (
                      <div key={s.id} className="p-5 hover:bg-muted/10 transition-all flex items-center justify-between group">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                            {s.name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-bold text-foreground group-hover:text-primary transition-colors">{s.name}</p>
                            {summaryFilter !== 'customer' && <p className="text-xs text-muted-foreground">{s.count} customers in this group</p>}
                            {summaryFilter === 'customer' && <p className="text-xs text-muted-foreground">{s.route?.name} • {s.ref?.name}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-6">
                          <div className="text-right">
                            <p className="text-[10px] font-black uppercase text-muted-foreground tracking-tighter">Outstanding</p>
                            <p className="text-lg font-black text-red-500">
                              {formatPrice(summaryFilter === 'customer' ? (s.outstandingBalance || 0) : s.total)}
                            </p>
                          </div>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="rounded-full group-hover:bg-primary group-hover:text-white transition-all"
                            onClick={() => {
                              if (summaryFilter === 'customer') {
                                setSelectedCustomerId(s.id);
                                setActiveTab('ledger');
                              }
                            }}
                          >
                            <ChevronRight className="w-5 h-5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Filters */}
            <Card className="border-border/60 bg-card/80 shadow-sm rounded-2xl overflow-hidden">
              <CardHeader className="pb-3 border-b border-border/40">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-slate-600" />
                  Ledger filters
                </CardTitle>
                <CardDescription className="text-xs">
                  Narrow by customer, route, ref, or date range. Sort order applies to the table and exports.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Customer</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <select
                        className="w-full h-10 pl-9 pr-3 bg-background border border-border rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-ring/30"
                        value={selectedCustomerId || ''}
                        onChange={(e) => {
                          setSelectedCustomerId(e.target.value ? Number(e.target.value) : null);
                          setLedgerPage(1);
                        }}
                      >
                        <option value="">All customers</option>
                        {allCustomers.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Route</label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <select
                        className="w-full h-10 pl-9 pr-3 bg-background border border-border rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-ring/30 disabled:opacity-50"
                        value={selectedRouteId || ''}
                        onChange={(e) => { setSelectedRouteId(e.target.value ? Number(e.target.value) : null); setLedgerPage(1); }}
                        disabled={!!selectedCustomerId}
                      >
                        <option value="">All routes</option>
                        {allRoutes?.map((r: { id: number; name: string }) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Ref</label>
                    <div className="relative">
                      <UserRound className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                      <select
                        className="w-full h-10 pl-9 pr-3 bg-background border border-border rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-ring/30 disabled:opacity-50"
                        value={selectedRefId || ''}
                        onChange={(e) => { setSelectedRefId(e.target.value ? Number(e.target.value) : null); setLedgerPage(1); }}
                        disabled={!!selectedCustomerId}
                      >
                        <option value="">All refs</option>
                        {allRefs?.map((r: { id: number; name: string }) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">From</label>
                    <Input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setLedgerPage(1); }} className="h-10 rounded-xl" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">To</label>
                    <Input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setLedgerPage(1); }} className="h-10 rounded-xl" />
                  </div>
                </div>

                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between pt-1 border-t border-border/40">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 flex-1 max-w-3xl">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                        <ArrowUpDown className="w-3 h-3" /> Sort order
                      </label>
                      <select
                        className="w-full h-10 px-3 bg-background border border-border rounded-xl text-sm font-medium"
                        value={sortOrder}
                        onChange={(e) => { setSortOrder(e.target.value as LedgerSortOrder); setLedgerPage(1); }}
                      >
                        <option value="asc">Oldest first (statement)</option>
                        <option value="desc">Newest first</option>
                      </select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Search entries</label>
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          placeholder="Invoice, customer, ref, description…"
                          value={ledgerSearch}
                          onChange={(e) => { setLedgerSearch(e.target.value); setLedgerPage(1); }}
                          className="pl-9 h-10 rounded-xl"
                        />
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" className="rounded-xl h-10 shrink-0" onClick={resetLedgerFilters}>
                    <RotateCcw className="w-4 h-4 mr-2" /> Reset filters
                  </Button>
                </div>
              </CardContent>
            </Card>

            {ledgerLoading ? (
              <div className="space-y-4">
                <div className="h-40 w-full bg-muted animate-pulse rounded-2xl" />
                <TableSkeleton rows={10} cols={6} />
              </div>
            ) : (
              <div className="space-y-5 animate-in fade-in duration-500">
                {/* Summary stats */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <Card className="rounded-2xl border-red-200/60 bg-red-50/50 dark:bg-red-950/20 dark:border-red-900/40">
                    <CardContent className="p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                        {isSystemWide ? 'Total outstanding' : 'Closing balance'}
                      </p>
                      <p className="text-xl font-black text-red-600 tabular-nums mt-1">
                        {formatPrice(ledgerStats.totalOutstanding)}
                      </p>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {isSystemWide ? 'Sum of each customer’s latest balance' : 'After last transaction below'}
                      </p>
                    </CardContent>
                  </Card>
                  <Card className="rounded-2xl border-amber-200/60 bg-amber-50/40 dark:bg-amber-950/20">
                    <CardContent className="p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">Total invoiced</p>
                      <p className="text-xl font-black text-amber-700 tabular-nums mt-1">{formatPrice(ledgerStats.totalDebit)}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">{ledgerStats.invoiceCount} invoice rows</p>
                    </CardContent>
                  </Card>
                  <Card className="rounded-2xl border-emerald-200/60 bg-emerald-50/40 dark:bg-emerald-950/20">
                    <CardContent className="p-4">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">Total paid</p>
                      <p className="text-xl font-black text-emerald-700 tabular-nums mt-1">{formatPrice(ledgerStats.totalCredit)}</p>
                      <p className="text-[10px] text-muted-foreground mt-1">{ledgerStats.paymentCount} payment rows</p>
                    </CardContent>
                  </Card>
                  <Card className="rounded-2xl border-border bg-card">
                    <CardContent className="p-4 flex flex-col justify-between h-full gap-3">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Entries</p>
                        <p className="text-xl font-black mt-1">{filteredLedger.length}<span className="text-sm font-medium text-muted-foreground"> / {ledgerStats.entryCount}</span></p>
                      </div>
                      <Button variant="outline" size="sm" className="w-full rounded-xl" onClick={() => setIsExportModalOpen(true)}>
                        <Download className="w-4 h-4 mr-2" /> Export
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                <div className="flex gap-2 items-start rounded-xl border border-blue-200/60 bg-blue-50/50 dark:bg-blue-950/20 dark:border-blue-900/40 px-4 py-3 text-xs text-muted-foreground">
                  <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-foreground">Balance column</strong> shows each customer’s running owed amount after that row.
                    {isSystemWide ? ' In all-customers view, pick one customer for a single running statement.' : ' Invoices increase balance; payments reduce it.'}
                    {' '}Sort <strong>{sortOrder === 'asc' ? 'oldest first' : 'newest first'}</strong> for reading order.
                  </p>
                </div>

                <Dialog open={isExportModalOpen} onOpenChange={setIsExportModalOpen}>
                  <DialogContent className="sm:max-w-[450px] rounded-3xl p-0 overflow-hidden border-none shadow-2xl">
                    <DialogHeader className="p-8 bg-primary text-primary-foreground relative overflow-hidden">
                      <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                        <Download className="w-24 h-24" />
                      </div>
                      <DialogTitle className="text-2xl font-black mb-2 relative z-10">Export Ledger</DialogTitle>
                      <DialogDescription className="text-primary-foreground/80 font-medium relative z-10">
                        Generate and download your financial transactional history.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="p-8 space-y-6">
                      <div className="space-y-4">
                        <p className="text-xs font-black uppercase text-muted-foreground ml-1">Choose Format</p>
                        <div className="grid grid-cols-1 gap-3">
                          <Button 
                            variant="outline" 
                            className="h-20 rounded-2xl flex items-center justify-start gap-4 border-2 hover:border-primary hover:bg-primary/5 transition-all px-6 group"
                            onClick={() => handleExport('pdf')}
                            disabled={isExporting}
                          >
                            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition-colors">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="text-left">
                              <p className="font-bold text-foreground">PDF Document</p>
                              <p className="text-xs text-muted-foreground">Professional statement for printing</p>
                            </div>
                          </Button>

                          <Button 
                            variant="outline" 
                            className="h-20 rounded-2xl flex items-center justify-start gap-4 border-2 hover:border-emerald-600 hover:bg-emerald-50 transition-all px-6 group"
                            onClick={() => handleExport('excel')}
                            disabled={isExporting}
                          >
                            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                              <FileSpreadsheet className="w-5 h-5" />
                            </div>
                            <div className="text-left">
                              <p className="font-bold text-foreground">Excel / CSV</p>
                              <p className="text-xs text-muted-foreground">Spreadsheet for further analysis</p>
                            </div>
                          </Button>
                        </div>
                      </div>
                    </div>
                    <DialogFooter className="p-6 bg-muted/30 border-t border-border/50">
                      <Button variant="ghost" className="rounded-xl" onClick={() => setIsExportModalOpen(false)}>
                        Cancel
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                {/* Report options — bill detail toggle */}
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between px-5 py-3.5 bg-card/50 border border-border/50 rounded-2xl text-xs font-semibold text-muted-foreground shadow-sm backdrop-blur-xl"
                >
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg border border-primary/20 bg-primary/10 text-primary">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-foreground font-bold text-xs">Ledger display options</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors">
                      <input
                        type="checkbox"
                        checked={showBillDetails}
                        onChange={(e) => handleShowBillDetailsChange(e.target.checked)}
                        className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
                      />
                      <span>Show bill details (products + paid/due on export)</span>
                    </label>
                    <span className="text-[10px] text-muted-foreground w-full sm:w-auto">
                      Export uses {sortOrder === 'asc' ? 'oldest' : 'newest'} first · same as table
                    </span>
                    {showBillDetails && (
                      <>
                        <button
                          type="button"
                          onClick={expandAllBillsOnPage}
                          className="text-[11px] font-bold text-primary hover:underline"
                        >
                          Expand this page ({expandableBillIdsOnPage.length})
                        </button>
                        <button
                          type="button"
                          onClick={expandAllBills}
                          className="text-[11px] font-bold text-primary hover:underline"
                        >
                          Expand all invoices ({expandableBillCount})
                        </button>
                        <button
                          type="button"
                          onClick={collapseAllBills}
                          className="text-[11px] font-bold text-muted-foreground hover:underline"
                        >
                          Collapse all
                        </button>
                      </>
                    )}
                  </div>
                </motion.div>

                {/* Ledger table */}
                <Card className="border-border/60 rounded-2xl overflow-hidden shadow-sm">
                  <CardHeader className="border-b border-border/40 px-5 py-4 flex flex-row flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle className="text-base font-bold">
                        {isSystemWide ? 'Transaction ledger' : `Statement — ${selectedCustomer?.name}`}
                      </CardTitle>
                      <CardDescription className="text-xs mt-0.5">
                        {filteredLedger.length} row{filteredLedger.length !== 1 ? 's' : ''}
                        {ledgerSearch ? ' (filtered)' : ''}
                        {showBillDetails && expandableBillCount > 0 ? ` · ${expandableBillCount} with bill lines` : ''}
                      </CardDescription>
                    </div>
                    <Badge variant="secondary" className="rounded-full text-[10px] font-bold uppercase">
                      {sortOrder === 'asc' ? 'Oldest → newest' : 'Newest → oldest'}
                    </Badge>
                  </CardHeader>
                  <CardContent className="p-0 overflow-x-auto">
                    {filteredLedger.length === 0 ? (
                      <div className="py-16 text-center text-muted-foreground text-sm">No ledger entries match your filters.</div>
                    ) : (
                    <table className="w-full text-sm border-collapse min-w-[900px]">
                      <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900/90">
                        <tr className="text-muted-foreground border-b border-border">
                          {showBillDetails && <th className="w-10 px-2 py-3" />}
                          <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider">Date</th>
                          <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider w-24">Type</th>
                          {isSystemWide && <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider">Customer</th>}
                          <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider">Reference</th>
                          <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-amber-700">Debit</th>
                          <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-emerald-700">Credit</th>
                          <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-wider">Balance</th>
                          {showBillDetails && <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-wider">Bill</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {paginatedLedger.items.map((item: FinancialLedgerEntry) => {
                          const hasBill = showBillDetails && entryHasBill(item);
                          const isExpanded = hasBill && expandedRows.has(item.id);
                          const colSpan =
                            (isSystemWide ? 8 : 7) + (showBillDetails ? 1 : 0);
                          const isInvoice = item.type === 'INVOICE';
                          const isPayment = item.type === 'PAYMENT';

                          return (
                            <Fragment key={item.id}>
                              <tr
                                className={cn(
                                  'transition-colors',
                                  hasBill && 'cursor-pointer hover:bg-muted/30',
                                  isExpanded && 'bg-muted/40',
                                  isInvoice && 'bg-amber-50/30 dark:bg-amber-950/10',
                                  isPayment && 'bg-emerald-50/20 dark:bg-emerald-950/10',
                                )}
                                onClick={hasBill ? () => toggleRow(item.id) : undefined}
                              >
                                {showBillDetails && (
                                  <td className="px-2 py-3" onClick={(e) => e.stopPropagation()}>
                                    {hasBill ? (
                                      <button
                                        type="button"
                                        onClick={() => toggleRow(item.id)}
                                        className="flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background hover:bg-muted/50"
                                        aria-label={isExpanded ? 'Hide bill' : 'Show bill'}
                                      >
                                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                                      </button>
                                    ) : null}
                                  </td>
                                )}
                                <td className="px-4 py-3 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                                  {formatLedgerDate(item.date)}
                                </td>
                                <td className="px-4 py-3">
                                  <span className={cn(
                                    'inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold uppercase',
                                    isInvoice && 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
                                    isPayment && 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
                                    !isInvoice && !isPayment && 'bg-muted text-muted-foreground',
                                  )}>
                                    {item.type}
                                  </span>
                                </td>
                                {isSystemWide && (
                                  <td className="px-4 py-3 font-medium text-foreground max-w-[140px] truncate">
                                    {item.customer?.name || '—'}
                                  </td>
                                )}
                                <td className="px-4 py-3">
                                  <p className="font-semibold text-foreground">{item.referenceNo || '—'}</p>
                                  <p className="text-[10px] text-muted-foreground truncate max-w-[200px]">
                                    {[item.route?.name, item.ref?.name].filter(Boolean).join(' · ') || item.description}
                                  </p>
                                </td>
                                <td className="px-4 py-3 text-right tabular-nums font-semibold text-amber-700">
                                  {Number(item.debit) > 0 ? formatPrice(Number(item.debit)) : '—'}
                                </td>
                                <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-700">
                                  {Number(item.credit) > 0 ? formatPrice(Number(item.credit)) : '—'}
                                </td>
                                <td className="px-4 py-3 text-right tabular-nums font-bold">
                                  <span className={Number(item.balance) > 0 ? 'text-red-600' : 'text-emerald-600'}>
                                    {formatPrice(Number(item.balance))}
                                  </span>
                                </td>
                                {showBillDetails && (
                                  <td className="px-4 py-3 text-right text-xs font-bold">
                                    {item.type === 'INVOICE' && item.billDetails ? (
                                      (() => {
                                        const due = getBillDueAmount(item.billDetails);
                                        if (due <= 0.01) {
                                          return <span className="text-emerald-600">Paid</span>;
                                        }
                                        return <span className="text-red-600">{formatPrice(due)} due</span>;
                                      })()
                                    ) : (
                                      <span className="text-muted-foreground">—</span>
                                    )}
                                  </td>
                                )}
                              </tr>
                              {isExpanded && item.billDetails && (
                                <tr className="bg-muted/20">
                                  <td colSpan={colSpan} className="px-4 sm:px-6 py-4">
                                    <div className="rounded-xl border border-primary/20 bg-background/90 overflow-hidden shadow-sm">
                                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border/40 bg-muted/30">
                                        <div className="flex items-center gap-2">
                                          <Package className="w-4 h-4 text-primary" />
                                          <span className="text-sm font-bold">
                                            Bill: {item.billDetails.invoiceNo || item.referenceNo || `#${item.billDetails.orderId}`}
                                          </span>
                                        </div>
                                        <div className="flex flex-wrap gap-3 text-xs">
                                          <span className="text-muted-foreground">
                                            Total:{' '}
                                            <strong className="text-amber-700">
                                              {formatPrice(item.billDetails.orderTotal)}
                                            </strong>
                                          </span>
                                          {item.billDetails.paymentType && (
                                            <span className="text-muted-foreground">
                                              {item.billDetails.paymentType}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                      <table className="w-full text-xs">
                                        <thead>
                                          <tr className="text-muted-foreground border-b border-border/30">
                                            <th className="px-4 py-2 text-left font-bold uppercase tracking-wide">Product</th>
                                            <th className="px-4 py-2 text-right font-bold uppercase tracking-wide">Qty</th>
                                            <th className="px-4 py-2 text-right font-bold uppercase tracking-wide">Unit price</th>
                                            <th className="px-4 py-2 text-right font-bold uppercase tracking-wide">Line total</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {item.billDetails.lines.map((line, idx) => (
                                            <tr key={idx} className="border-b border-border/20 last:border-0">
                                              <td className="px-4 py-2.5 font-medium text-foreground">
                                                {line.productName}
                                                {line.productCode && (
                                                  <span className="ml-2 text-[10px] text-muted-foreground font-mono">{line.productCode}</span>
                                                )}
                                              </td>
                                              <td className="px-4 py-2.5 text-right tabular-nums">{line.quantity}</td>
                                              <td className="px-4 py-2.5 text-right tabular-nums">{formatPrice(line.unitPrice)}</td>
                                              <td className="px-4 py-2.5 text-right tabular-nums font-bold">{formatPrice(line.lineTotal)}</td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                    )}
                    <div className="px-5 py-4 border-t border-border/40">
                      <TablePagination
                        page={ledgerPage}
                        pageSize={ledgerPageSize}
                        totalItems={filteredLedger.length}
                        onPageChange={setLedgerPage}
                        onPageSizeChange={(s) => {
                          setLedgerPageSize(s);
                          setLedgerPage(1);
                        }}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </PageLayout>
    </PageTransition>
  );
}
