'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { FileText, Plus, Search, Printer, ArrowRight, Server, Receipt, User, ChevronRight, ChevronDown, Filter, X, Truck, Package, CheckSquare, Square, BarChart3, Tag, CheckCircle, Calendar, DollarSign, Banknote, Building2, CreditCard, ScrollText, FileDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RouteCombobox } from '@/components/ui/route-combobox';
import { CustomerSelect } from '@/components/ui/customer-select';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition, AnimatedCard } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { salesOrdersApi, warehousesApi, routesApi, customersApi, refsApi } from '@/lib/api';
import type { SalesOrderStats } from '@/lib/api/salesOrders';
import { toast } from 'sonner';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { InvoicePdfViewerDialog } from '@/components/invoice-pdf-viewer-dialog';
import { formatAmount } from '@/lib/format-amount';

function formatPrice(amount: number): string {
  return formatAmount(amount);
}

// ─── Ref Selector Component ────────────────────────────────────────────────────

interface RefOption {
  id: number;
  name: string;
  mobile?: string | null;
}

function RefSelector({
  refs,
  value,
  onValueChange,
  isLoading,
}: {
  refs: RefOption[];
  value: number | null;
  onValueChange: (id: number | null) => void;
  isLoading?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = useMemo(
    () =>
      refs.filter(
        (r) =>
          r.name.toLowerCase().includes(search.toLowerCase()) ||
          (r.mobile && r.mobile.includes(search))
      ),
    [refs, search]
  );

  const selected = refs.find((r) => r.id === value);

  return (
    <div className="relative">
      <button
        type="button"
        className="flex items-center justify-between w-full rounded-xl border border-border/50 bg-background px-3 h-10 text-sm text-foreground hover:bg-muted/50 transition-colors focus:ring-primary/20 outline-none"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={selected ? 'text-foreground' : 'text-muted-foreground'}>
          {isLoading ? 'Loading...' : selected ? selected.name : 'Select a ref'}
        </span>
        <ChevronDown className="h-4 w-4 text-muted-foreground opacity-50" />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-full z-50 rounded-xl border border-border bg-card shadow-lg flex flex-col overflow-hidden max-h-60">
          <div className="p-2 border-b border-border/50 sticky top-0 bg-card z-10 flex items-center gap-2">
            <Search className="h-4 w-4 text-muted-foreground opacity-50" />
            <input
              type="text"
              placeholder="Search refs..."
              className="flex-1 bg-transparent text-sm outline-none text-foreground"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {value && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onValueChange(null);
                  setOpen(false);
                }}
                className="text-muted-foreground hover:text-foreground p-1"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">No refs found.</div>
            ) : (
              filtered.map((r) => (
                <button
                  key={r.id}
                  className={`w-full text-left px-3 py-2 text-sm hover:bg-muted/50 flex flex-col ${
                    value === r.id ? 'bg-primary/10 text-primary' : 'text-foreground'
                  }`}
                  onClick={() => {
                    onValueChange(r.id);
                    setOpen(false);
                  }}
                >
                  <span className="font-medium">{r.name}</span>
                  {r.mobile && <span className="text-xs text-muted-foreground mt-0.5">{r.mobile}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SalesOrdersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filterInvoiceNo, setFilterInvoiceNo] = useState('');
  const [filterWarehouseId, setFilterWarehouseId] = useState<string>('ALL');
  const [filterRouteId, setFilterRouteId] = useState<string>('ALL');
  const [filterCustomerId, setFilterCustomerId] = useState<number | null>(null);
  const [filterRefId, setFilterRefId] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterPaymentType, setFilterPaymentType] = useState<string>('ALL');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const [routeId, setRouteId] = useState<number | null>(null);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [refId, setRefId] = useState<number | null>(null);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfInvoiceNo, setPdfInvoiceNo] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);

  const [summaryPdfOpen, setSummaryPdfOpen] = useState(false);
  const [summaryPdfBlob, setSummaryPdfBlob] = useState<Blob | null>(null);
  const [summaryPdfTitle, setSummaryPdfTitle] = useState('');
  const [summaryPdfLoading, setSummaryPdfLoading] = useState(false);

  const [customerPdfOpen, setCustomerPdfOpen] = useState(false);
  const [customerPdfBlob, setCustomerPdfBlob] = useState<Blob | null>(null);
  const [customerPdfTitle, setCustomerPdfTitle] = useState('');
  const [customerPdfLoading, setCustomerPdfLoading] = useState(false);

  const [reportPdfOpen, setReportPdfOpen] = useState(false);
  const [reportPdfBlob, setReportPdfBlob] = useState<Blob | null>(null);
  const [reportPdfTitle, setReportPdfTitle] = useState('');
  const [reportPdfLoading, setReportPdfLoading] = useState(false);

  const [reportLoading, setReportLoading] = useState(false);
  const [showSummary, setShowSummary] = useState(true);
  const [showInvoiceDetails, setShowInvoiceDetails] = useState(true);
  const [showProductDetails, setShowProductDetails] = useState(true);
  const [showFinancialDetails, setShowFinancialDetails] = useState(true);

  // Multi-select state
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<number>>(new Set());
  const [loadingSummaryOpen, setLoadingSummaryOpen] = useState(false);
  const [loadingCodeResult, setLoadingCodeResult] = useState<string | null>(null);
  const [filterLoadingCode, setFilterLoadingCode] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [filterDateTo, setFilterDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const { data: listData, isLoading } = useQuery({
    queryKey: [
      'sales-orders', 'list', page, pageSize,
      searchQuery, filterInvoiceNo, filterWarehouseId, filterRouteId,
      filterCustomerId, filterRefId, filterStatus, filterPaymentType, filterLoadingCode,
      filterDateFrom, filterDateTo,
    ],
    queryFn: () => salesOrdersApi.list({
      page,
      limit: resolveApiLimit(pageSize),
      search: searchQuery.trim() || undefined,
      invoiceNo: filterInvoiceNo.trim() || undefined,
      warehouseId: filterWarehouseId !== 'ALL' ? filterWarehouseId : undefined,
      routeId: filterRouteId !== 'ALL' ? filterRouteId : undefined,
      customerId: filterCustomerId ?? undefined,
      refId: filterRefId ?? undefined,
      status: filterStatus !== 'ALL' ? filterStatus : undefined,
      paymentType: filterPaymentType !== 'ALL' ? filterPaymentType : undefined,
      loadingCode: filterLoadingCode.trim() || undefined,
      dateFrom: filterDateFrom || undefined,
      dateTo: filterDateTo || undefined,
    }),
  });

  const { data: statsData } = useQuery<SalesOrderStats | undefined>({
    queryKey: [
      'sales-orders', 'stats',
      searchQuery, filterInvoiceNo, filterWarehouseId, filterRouteId,
      filterCustomerId, filterRefId, filterStatus, filterPaymentType, filterLoadingCode,
      filterDateFrom, filterDateTo,
    ],
    queryFn: () => salesOrdersApi.stats({
      search: searchQuery.trim() || undefined,
      invoiceNo: filterInvoiceNo.trim() || undefined,
      warehouseId: filterWarehouseId !== 'ALL' ? filterWarehouseId : undefined,
      routeId: filterRouteId !== 'ALL' ? filterRouteId : undefined,
      customerId: filterCustomerId ?? undefined,
      refId: filterRefId ?? undefined,
      status: filterStatus !== 'ALL' ? filterStatus : undefined,
      paymentType: filterPaymentType !== 'ALL' ? filterPaymentType : undefined,
      loadingCode: filterLoadingCode.trim() || undefined,
      dateFrom: filterDateFrom || undefined,
      dateTo: filterDateTo || undefined,
    }),
  });

  useEffect(() => {
    setPage(1);
    setSelectedOrderIds(new Set());
  }, [searchQuery, filterInvoiceNo, filterWarehouseId, filterRouteId, filterCustomerId, filterRefId, filterStatus, filterPaymentType, filterLoadingCode, filterDateFrom, filterDateTo]);

  const { data: warehouses = [] } = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => warehousesApi.list(),
  });

  const { data: routes = [] } = useQuery({
    queryKey: ['routes'],
    queryFn: () => routesApi.list(),
  });

  const { data: customersData, isLoading: customersLoading } = useQuery({
    queryKey: ['customers', 'list', routeId],
    queryFn: () => customersApi.list({ limit: 500, routeId: routeId ?? undefined }),
  });

  const { data: refsData, isLoading: refsLoading } = useQuery({
    queryKey: ['refs', 'list'],
    queryFn: () => refsApi.list({ limit: 500 }),
  });

  const initiateMutation = useMutation({
    mutationFn: (data: { warehouseId: number; customerId?: number | null; routeId?: number | null; refId?: number | null }) =>
      salesOrdersApi.initiate(data),
    onSuccess: (order) => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setDialogOpen(false);
      resetForm();
      if (order?.id) {
        toast.success('Invoice initiated successfully');
        router.push(`/admin/sales-orders/${order.id}`);
      }
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create invoice'),
  });

  const generateLoadingMutation = useMutation({
    mutationFn: (orderIds: number[]) => salesOrdersApi.generateLoading(orderIds),
    onSuccess: (result) => {
      if (result?.loadingCode) {
        setLoadingCodeResult(result.loadingCode);
        queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
        toast.success(`Loading code ${result.loadingCode} generated for ${result.orderCount} invoice(s)`);
        setLoadingSummaryOpen(true);
      }
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to generate loading batch'),
  });

  const filteredOrders = listData?.items ?? [];
  const totalOrders = listData?.total ?? 0;
  const pageRowOffset = pageSize === 'all' ? 0 : (page - 1) * pageSize;

  function clearFilters() {
    setSearchQuery('');
    setFilterInvoiceNo('');
    setFilterWarehouseId('ALL');
    setFilterRouteId('ALL');
    setFilterCustomerId(null);
    setFilterRefId(null);
    setFilterStatus('ALL');
    setFilterPaymentType('ALL');
    setFilterLoadingCode('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setPage(1);
    setSelectedOrderIds(new Set());
  }

  // Item summary from selected orders
  const itemSummary = useMemo(() => {
    const selected = filteredOrders.filter((o) => selectedOrderIds.has(o.id));
    const map = new Map<number, { productId: number; productCode: string; productName: string; totalQty: number; invoiceCount: number }>();
    for (const order of selected) {
      for (const line of order.lines ?? []) {
        const pid = line.productId;
        if (!map.has(pid)) {
          map.set(pid, {
            productId: pid,
            productCode: line.product?.code ?? String(pid),
            productName: line.product?.name ?? 'Unknown',
            totalQty: 0,
            invoiceCount: 0,
          });
        }
        const entry = map.get(pid)!;
        entry.totalQty += Number(line.quantity);
        entry.invoiceCount += 1;
      }
    }
    return Array.from(map.values()).sort((a, b) => a.productName.localeCompare(b.productName));
  }, [filteredOrders, selectedOrderIds]);

  const selectedOrders = filteredOrders.filter((o) => selectedOrderIds.has(o.id));

  const routeOptions = routes.map((r) => ({ id: r.id, name: r.name, customerCount: r.customerCount }));
  const customers = (customersData?.items ?? []) as { id: number; name: string; nic?: string; mobile?: string; routeId?: number | null; refId?: number | null }[];
  const refs = (refsData?.items ?? []) as { id: number; name: string; mobile?: string | null }[];

  function resetForm() {
    setWarehouseId(null);
    setRouteId(null);
    setCustomerId(null);
    setRefId(null);
  }

  function handleInitiate() {
    if (!warehouseId) {
      toast.error('Please select a Provisioning Hub');
      return;
    }
    initiateMutation.mutate({
      warehouseId,
      customerId: customerId ?? null,
      routeId: routeId ?? null,
      refId: refId ?? null,
    });
  }

  function handleCustomerSelect(customer: { id: number; name: string; routeId?: number | null; refId?: number | null }) {
    if (customer.routeId != null) setRouteId(customer.routeId);
    if (customer.refId != null) setRefId(customer.refId);
  }

  async function fetchInvoicePDF(id: number) {
    setPdfLoading(true);
    setPdfModalOpen(true);
    setPdfBlob(null);
    const order = filteredOrders.find((o) => o.id === id);
    setPdfInvoiceNo(order?.invoiceNo ?? `#${id}`);
    try {
      const blob = await salesOrdersApi.fetchInvoicePDF(id);
      setPdfBlob(blob);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load invoice PDF');
      setPdfModalOpen(false);
    } finally {
      setPdfLoading(false);
    }
  }

  function handlePdfModalClose() {
    setPdfBlob(null);
    setPdfInvoiceNo('');
  }

  function toggleOrderSelect(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    setSelectedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedOrderIds.size === filteredOrders.length && filteredOrders.length > 0) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(filteredOrders.map((o) => o.id)));
    }
  }

  const allSelected = filteredOrders.length > 0 && selectedOrderIds.size === filteredOrders.length;
  const someSelected = selectedOrderIds.size > 0 && !allSelected;

  function handleGenerateLoading() {
    if (selectedOrderIds.size === 0) {
      toast.error('Please select at least one invoice');
      return;
    }
    setLoadingCodeResult(null);
    generateLoadingMutation.mutate(Array.from(selectedOrderIds));
  }


  async function handlePrintSelectedSummary() {
    const ids = Array.from(selectedOrderIds);
    if (!ids.length) return;
    setSummaryPdfTitle(loadingCodeResult ? `Loading Summary — ${loadingCodeResult}` : 'Loading Summary');
    setSummaryPdfBlob(null);
    setSummaryPdfLoading(true);
    setSummaryPdfOpen(true);
    try {
      const blob = await salesOrdersApi.fetchLoadingSummaryPDF(ids, loadingCodeResult);
      setSummaryPdfBlob(blob);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to generate PDF');
      setSummaryPdfOpen(false);
    } finally {
      setSummaryPdfLoading(false);
    }
  }

  async function handlePrintTableCode(code: string) {
    const result = await salesOrdersApi.list({ loadingCode: code, limit: 100 });
    const ordersWithCode = result?.items ?? [];
    if (!ordersWithCode.length) return;
    const ids = ordersWithCode.map(o => o.id);
    setSummaryPdfTitle(`Loading Summary — ${code}`);
    setSummaryPdfBlob(null);
    setSummaryPdfLoading(true);
    setSummaryPdfOpen(true);
    try {
      const blob = await salesOrdersApi.fetchLoadingSummaryPDF(ids, code);
      setSummaryPdfBlob(blob);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to generate PDF');
      setSummaryPdfOpen(false);
    } finally {
      setSummaryPdfLoading(false);
    }
  }

  async function handleCustomerWiseSummary() {
    const ids = Array.from(selectedOrderIds);
    if (!ids.length) return;
    setCustomerPdfTitle(loadingCodeResult ? `Customer Summary — ${loadingCodeResult}` : 'Customer-wise Summary');
    setCustomerPdfBlob(null);
    setCustomerPdfLoading(true);
    setCustomerPdfOpen(true);
    try {
      const blob = await salesOrdersApi.fetchCustomerWiseSummaryPDF(ids, loadingCodeResult);
      setCustomerPdfBlob(blob);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to generate PDF');
      setCustomerPdfOpen(false);
    } finally {
      setCustomerPdfLoading(false);
    }
  }

  async function handleGenerateReport(format: 'pdf' | 'excel' = 'pdf') {
    if (format === 'pdf') {
      const parts: string[] = [];
      if (filterDateFrom || filterDateTo) parts.push(`${filterDateFrom || '…'} to ${filterDateTo || '…'}`);
      if (filterStatus !== 'ALL') parts.push(`Status: ${filterStatus}`);
      if (filterPaymentType !== 'ALL') parts.push(`Payment: ${filterPaymentType}`);
      if (filterWarehouseId !== 'ALL') parts.push(`Hub: ${filterWarehouseId}`);
      if (filterLoadingCode) parts.push(`Loading: ${filterLoadingCode}`);
      const filterDesc = parts.length ? parts.join(' · ') : 'All records';
      
      setReportPdfTitle("Detailed Sales Orders Report");
      setReportPdfBlob(null);
      setReportPdfLoading(true);
      setReportPdfOpen(true);
      
      try {
        const blob = await salesOrdersApi.fetchSalesOrdersReportExport({
          search: searchQuery.trim() || undefined,
          invoiceNo: filterInvoiceNo.trim() || undefined,
          warehouseId: filterWarehouseId !== 'ALL' ? filterWarehouseId : undefined,
          routeId: filterRouteId !== 'ALL' ? filterRouteId : undefined,
          customerId: filterCustomerId ?? undefined,
          refId: filterRefId ?? undefined,
          status: filterStatus !== 'ALL' ? filterStatus : undefined,
          paymentType: filterPaymentType !== 'ALL' ? filterPaymentType : undefined,
          loadingCode: filterLoadingCode.trim() || undefined,
          dateFrom: filterDateFrom || undefined,
          dateTo: filterDateTo || undefined,
          filterDesc,
          format: 'pdf',
          showSummary,
          showInvoiceDetails,
          showProductDetails,
          showFinancialDetails,
        });

        const text = await blob.text();
        const htmlBlob = new Blob([text], { type: 'text/html' });
        setReportPdfBlob(htmlBlob);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Failed to generate report');
        setReportPdfOpen(false);
      } finally {
        setReportPdfLoading(false);
      }
    } else {
      setReportLoading(true);
      try {
        const parts: string[] = [];
        if (filterDateFrom || filterDateTo) parts.push(`${filterDateFrom || '…'} to ${filterDateTo || '…'}`);
        if (filterStatus !== 'ALL') parts.push(`Status: ${filterStatus}`);
        if (filterPaymentType !== 'ALL') parts.push(`Payment: ${filterPaymentType}`);
        if (filterWarehouseId !== 'ALL') parts.push(`Hub: ${filterWarehouseId}`);
        if (filterLoadingCode) parts.push(`Loading: ${filterLoadingCode}`);
        const filterDesc = parts.length ? parts.join(' · ') : 'All records';

        const blob = await salesOrdersApi.fetchSalesOrdersReportExport({
          search: searchQuery.trim() || undefined,
          invoiceNo: filterInvoiceNo.trim() || undefined,
          warehouseId: filterWarehouseId !== 'ALL' ? filterWarehouseId : undefined,
          routeId: filterRouteId !== 'ALL' ? filterRouteId : undefined,
          customerId: filterCustomerId ?? undefined,
          refId: filterRefId ?? undefined,
          status: filterStatus !== 'ALL' ? filterStatus : undefined,
          paymentType: filterPaymentType !== 'ALL' ? filterPaymentType : undefined,
          loadingCode: filterLoadingCode.trim() || undefined,
          dateFrom: filterDateFrom || undefined,
          dateTo: filterDateTo || undefined,
          filterDesc,
          format: 'excel',
          showSummary,
          showInvoiceDetails,
          showProductDetails,
          showFinancialDetails,
        });

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sales-orders-report-${new Date().toISOString().slice(0, 10)}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Report downloaded');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Failed to generate report');
      } finally {
        setReportLoading(false);
      }
    }
  }

  return (
    <PageTransition>
      <PageLayout
        title="Sales Invoices"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Sales Invoices' },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <AnimatePresence>
              {selectedOrderIds.size > 0 && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <Button
                    onClick={handleGenerateLoading}
                    className="bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-lg shadow-emerald-500/20 rounded-xl px-6 h-10 gap-2"
                  >
                    <Truck className="w-4 h-4" />
                    Generate Loading
                    <span className="bg-white/20 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                      {selectedOrderIds.size}
                    </span>
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    disabled={reportLoading}
                    className="rounded-xl px-5 h-10 border-border/60 gap-2"
                  >
                    {reportLoading ? (
                      <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/></svg>
                    ) : (
                      <FileDown className="w-4 h-4" />
                    )}
                    {reportLoading ? 'Generating…' : 'Report'}
                    <ChevronDown className="w-3 h-3 ml-1 opacity-50" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleGenerateReport('pdf')}>
                    Download PDF
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleGenerateReport('excel')}>
                    Download Excel (.xlsx)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </motion.div>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button onClick={() => setDialogOpen(true)} className="bg-gradient-to-r from-primary to-blue-600 hover:from-primary/90 hover:to-blue-500 text-white shadow-lg shadow-primary/20 rounded-xl px-6 h-10">
                <Plus className="w-4 h-4 mr-2" />
                New Sales Invoice
              </Button>
            </motion.div>
          </div>
        }
      >
        {/* Summary Stats */}
        <AnimatedCard index={0}>
          <Card className="relative overflow-hidden border border-border/50 bg-card/50 backdrop-blur-xl shadow-md rounded-2xl mb-4">
            <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-transparent pointer-events-none" />
            <CardContent className="p-0 relative z-10">
              <div className="flex items-stretch divide-x divide-border/50 overflow-x-auto">
                {/* Total Value */}
                <div className="flex items-center gap-3 px-5 py-3.5 shrink-0">
                  <div className="p-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <p className="text-[11px] font-medium text-muted-foreground leading-none">Total Value</p>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary/10 text-primary leading-none">
                        {statsData?.totalCount ?? 0} inv
                      </span>
                    </div>
                    <p className="text-2xl font-bold tracking-tight text-foreground leading-none">{formatPrice(statsData?.totalValue ?? 0)}</p>
                  </div>
                </div>
                {/* Payment Methods — each in its own column */}
                {([
                  { key: 'CASH',   label: 'Cash',   icon: Banknote,   iconCls: 'text-emerald-500', valueCls: 'text-foreground' },
                  { key: 'BANK',   label: 'Bank',   icon: Building2,  iconCls: 'text-blue-500',    valueCls: 'text-foreground' },
                  { key: 'CHEQUE', label: 'Cheque', icon: ScrollText, iconCls: 'text-amber-500',   valueCls: 'text-foreground' },
                  { key: 'CREDIT', label: 'Credit', icon: CreditCard, iconCls: 'text-red-500',     valueCls: 'text-red-500'    },
                ] as const).map(({ key, label, icon: Icon, iconCls, valueCls }) => (
                  <div key={key} className="flex-1 flex flex-col justify-center px-4 py-3.5 min-w-[130px]">
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${iconCls}`} />
                      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
                    </div>
                    <span className={`text-sm font-bold tabular-nums ${valueCls}`}>{formatPrice(statsData?.byPaymentType?.[key] ?? 0)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </AnimatedCard>
        {/* Report settings panel */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5 bg-card/50 border border-border/50 rounded-2xl mb-2 text-xs font-semibold text-muted-foreground shadow-md backdrop-blur-xl"
        >
          <div className="flex items-center gap-1.5 mr-2">
            <div className="p-1.5 rounded-lg border border-primary/20 bg-primary/10 text-primary">
              <FileText className="w-3.5 h-3.5" />
            </div>
            <span className="text-foreground font-bold text-xs">Report Options:</span>
          </div>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showSummary}
              onChange={(e) => setShowSummary(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>Show Summary</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showInvoiceDetails}
              onChange={(e) => setShowInvoiceDetails(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>Show Invoice Details</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showProductDetails}
              onChange={(e) => setShowProductDetails(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>Show Product Items</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer hover:text-foreground transition-colors py-1">
            <input
              type="checkbox"
              checked={showFinancialDetails}
              onChange={(e) => setShowFinancialDetails(e.target.checked)}
              className="rounded border-border/50 text-primary focus:ring-primary/20 w-4 h-4 cursor-pointer bg-background"
            />
            <span>Show Financials (Amounts)</span>
          </label>
        </motion.div>

        <Card className="border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl overflow-hidden mt-2">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
          <CardHeader className="relative border-b border-border/50 pb-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-primary" />
                  All Sales Invoices
                </CardTitle>
                <CardDescription className="mt-1">
                  Manage all client payments and server provisioning records.
                </CardDescription>
              </div>
              <div className="relative w-full md:w-auto flex flex-col md:flex-row gap-2">
                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search invoice, client, hub..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 border-border/50 bg-background/50 rounded-xl focus:ring-primary/20 transition-all w-full"
                  />
                </div>
                <Button 
                  variant={showFilters ? "default" : "outline"}
                  onClick={() => setShowFilters(!showFilters)}
                  className={`rounded-xl border-border/50 h-10 ${showFilters ? 'shadow-lg shadow-primary/20 bg-primary/10 text-primary border-primary/20 hover:bg-primary/20' : 'bg-background/50 hover:bg-muted/50'}`}
                >
                  <Filter className="w-4 h-4 md:mr-2" />
                  <span className="hidden md:inline">Filters</span>
                </Button>
              </div>
            </div>

            {/* Advanced Filters Section */}
            <AnimatePresence>
              {showFilters && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden mt-6"
                >
                  <div className="p-5 bg-background/50 rounded-2xl border border-border/50 glass">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
                      
                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Invoice No</Label>
                        <Input 
                          placeholder="e.g. INV001" 
                          value={filterInvoiceNo}
                          onChange={(e) => setFilterInvoiceNo(e.target.value)}
                          className="h-10 rounded-xl bg-background border-border/50 focus:ring-primary/20"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Provisioning Hub</Label>
                        <Select value={filterWarehouseId} onValueChange={setFilterWarehouseId}>
                          <SelectTrigger className="h-10 rounded-xl bg-background border-border/50">
                            <SelectValue placeholder="All Hubs" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl border-border">
                            <SelectItem value="ALL">All Hubs</SelectItem>
                            {warehouses.map(w => (
                              <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Route</Label>
                        <Select value={filterRouteId} onValueChange={setFilterRouteId}>
                          <SelectTrigger className="h-10 rounded-xl bg-background border-border/50">
                            <SelectValue placeholder="All Routes" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl border-border">
                            <SelectItem value="ALL">All Routes</SelectItem>
                            {routes.map(r => (
                              <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Client</Label>
                        <CustomerSelect
                          customers={customers}
                          value={filterCustomerId}
                          onValueChange={setFilterCustomerId}
                          onCustomerSelect={() => {}}
                          placeholder="All Clients..."
                          isLoading={customersLoading}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Ref</Label>
                        <RefSelector
                          refs={refs}
                          value={filterRefId}
                          onValueChange={setFilterRefId}
                          isLoading={refsLoading}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Status</Label>
                        <Select value={filterStatus} onValueChange={setFilterStatus}>
                          <SelectTrigger className="h-10 rounded-xl bg-background border-border/50">
                            <SelectValue placeholder="All Status" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl border-border">
                            <SelectItem value="ALL">All Status</SelectItem>
                            <SelectItem value="PENDING">PENDING</SelectItem>
                            <SelectItem value="CONFIRMED">CONFIRMED</SelectItem>
                            <SelectItem value="REVOKED">REVOKED</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Payment Type</Label>
                        <Select value={filterPaymentType} onValueChange={setFilterPaymentType}>
                          <SelectTrigger className="h-10 rounded-xl bg-background border-border/50">
                            <SelectValue placeholder="All Payments" />
                          </SelectTrigger>
                          <SelectContent className="rounded-xl border-border">
                            <SelectItem value="ALL">All Payments</SelectItem>
                            <SelectItem value="CASH">CASH</SelectItem>
                            <SelectItem value="BANK">BANK</SelectItem>
                            <SelectItem value="CREDIT">CREDIT</SelectItem>
                            <SelectItem value="CHEQUE">CHEQUE</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Loading Code</Label>
                        <div className="relative">
                          <Tag className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                          <Input
                            placeholder="e.g. LD0001"
                            value={filterLoadingCode}
                            onChange={(e) => setFilterLoadingCode(e.target.value)}
                            className="h-10 rounded-xl bg-background border-border/50 focus:ring-primary/20 pl-8"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Date From</Label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                          <Input
                            type="date"
                            value={filterDateFrom}
                            onChange={(e) => setFilterDateFrom(e.target.value)}
                            className="h-10 rounded-xl bg-background border-border/50 focus:ring-primary/20 pl-8"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider">Date To</Label>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                          <Input
                            type="date"
                            value={filterDateTo}
                            onChange={(e) => setFilterDateTo(e.target.value)}
                            min={filterDateFrom || undefined}
                            className="h-10 rounded-xl bg-background border-border/50 focus:ring-primary/20 pl-8"
                          />
                        </div>
                      </div>

                    </div>
                    <div className="flex justify-end mt-4 pt-4 border-t border-border/50">
                      <Button variant="ghost" size="sm" onClick={clearFilters} className="text-muted-foreground hover:text-foreground text-xs h-8 px-4 rounded-lg bg-background/50 hover:bg-background border border-border/50 shadow-sm">
                        <X className="w-3.5 h-3.5 mr-1.5" /> Clear Filters
                      </Button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </CardHeader>
          <CardContent className="p-0 relative">
            {isLoading ? (
              <div className="p-6">
                <TableSkeleton rows={5} cols={5} />
              </div>
            ) : (
              <>
                {/* Desktop View (Table-like grid) */}
                <div className="hidden md:block w-full">
                  <div className="grid grid-cols-12 gap-4 px-6 py-4 border-b border-border/50 bg-muted/20 text-xs font-semibold text-muted-foreground uppercase tracking-wider items-center">
                    {/* Select All checkbox */}
                    <div className="col-span-1 flex items-center">
                      <button
                        onClick={toggleSelectAll}
                        className="text-muted-foreground hover:text-primary transition-colors"
                        aria-label="Select all"
                      >
                        {allSelected ? (
                          <CheckSquare className="w-4 h-4 text-primary" />
                        ) : someSelected ? (
                          <div className="w-4 h-4 rounded border-2 border-primary bg-primary/20 flex items-center justify-center">
                            <div className="w-2 h-0.5 bg-primary rounded" />
                          </div>
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                    <div className="col-span-1">#</div>
                    <div className="col-span-1">Date</div>
                    <div className="col-span-1">Invoice No</div>
                    <div className="col-span-2">Client</div>
                    <div className="col-span-1 text-ellipsis overflow-hidden">Ref</div>
                    <div className="col-span-1 text-right">Value</div>
                    <div className="col-span-2">Payment</div>
                    <div className="col-span-1 text-center">Status</div>
                    <div className="col-span-1 text-right">Actions</div>
                  </div>
                  <div className="divide-y divide-border/30">
                    <AnimatePresence>
                      {filteredOrders.map((order, i) => {
                        const isSelected = selectedOrderIds.has(order.id);
                        return (
                          <motion.div
                            key={order.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.05 }}
                            className={`grid grid-cols-12 gap-4 px-6 py-4 items-center hover:bg-muted/30 transition-colors cursor-pointer group ${isSelected ? 'bg-primary/5 border-l-2 border-primary' : ''}`}
                            onClick={() => router.push(`/admin/sales-orders/${order.id}`)}
                          >
                            <div className="col-span-1" onClick={(e) => toggleOrderSelect(order.id, e)}>
                              <motion.button
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.9 }}
                                className={`text-muted-foreground hover:text-primary transition-colors ${isSelected ? 'text-primary' : ''}`}
                                aria-label={`Select invoice ${order.invoiceNo}`}
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-primary" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </motion.button>
                            </div>
                            <div className="col-span-1 text-[10px] font-mono font-bold text-muted-foreground">
                              {(pageRowOffset + i + 1)}
                            </div>
                            <div className="col-span-1 flex items-center gap-1.5 text-foreground font-bold text-xs">
                              <span className="tabular-nums">
                                {order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—'}
                              </span>
                            </div>
                            <div className="col-span-1 font-mono font-bold text-foreground group-hover:text-primary transition-colors">
                              {order.invoiceNo}
                            </div>
                            <div className="col-span-2 flex items-center gap-2 text-foreground font-bold truncate">
                              <span className="truncate">{order.customer?.name ?? '—'}</span>
                            </div>
                            <div className="col-span-1 flex items-center gap-2 text-muted-foreground truncate text-xs">
                              <span className="truncate">{order.ref?.name ?? '—'}</span>
                            </div>
                            <div className="col-span-1 text-right font-bold text-foreground text-xs tabular-nums">
                              {formatPrice(order.lines?.reduce((s: number, l: any) => s + (Number(l.quantity) * Number(l.unitPrice || 0)), 0) || 0)}
                            </div>
                            <div className="col-span-2 flex flex-col justify-center">
                              <div className="flex items-center gap-1.5">
                                <span className={`text-[10px] font-bold uppercase tracking-wider ${
                                  order.paymentType === 'CASH' ? 'text-emerald-500' :
                                  order.paymentType === 'BANK' ? 'text-blue-500' :
                                  order.paymentType === 'CHEQUE' ? 'text-amber-600' :
                                  order.paymentType === 'CREDIT' ? 'text-red-500' :
                                  'text-muted-foreground'
                                }`}>
                                  {order.paymentType || '—'}
                                </span>
                                {order.chequeStatus === 'RETURNED' && (
                                  <span className="text-[8px] font-black bg-destructive/10 text-destructive px-1 rounded animate-pulse">RETURNED</span>
                                )}
                              </div>
                              {(order.paymentType === 'CHEQUE' || order.paymentType === 'BANK' || order.chequeStatus === 'RETURNED') && order.bank && (
                                <p className="text-[10px] text-muted-foreground truncate font-medium">
                                  {order.bank} {order.chequeNumber ? `(${order.chequeNumber})` : ''}
                                </p>
                              )}
                            </div>
                            <div className="col-span-1 flex justify-center">
                              <span className={`px-2.5 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase ${
                                  order.status === 'CONFIRMED' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                  order.status === 'REVOKED' ? 'bg-muted text-muted-foreground border border-border' :
                                  'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                              }`}>
                                {order.status}
                              </span>
                            </div>
                            <div className="col-span-1 flex justify-end items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-blue-500 hover:bg-blue-500/10 rounded-lg transition-colors"
                                onClick={() => fetchInvoicePDF(order.id)}
                                aria-label="View invoice PDF"
                              >
                                <Printer className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground rounded-lg transition-colors"
                                onClick={() => router.push(`/admin/sales-orders/${order.id}`)}
                              >
                                <ChevronRight className="h-4 w-4" />
                              </Button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Mobile View (Cards) */}
                <div className="md:hidden flex flex-col gap-3 p-4">
                  {/* Mobile Select All bar */}
                  <div className="flex items-center justify-between px-1 pb-2">
                    <button
                      onClick={toggleSelectAll}
                      className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
                      aria-label="Select all"
                    >
                      {allSelected ? (
                        <CheckSquare className="w-5 h-5 text-primary" />
                      ) : someSelected ? (
                        <div className="w-5 h-5 rounded border-2 border-primary bg-primary/20 flex items-center justify-center">
                          <div className="w-2.5 h-0.5 bg-primary rounded" />
                        </div>
                      ) : (
                        <Square className="w-5 h-5" />
                      )}
                      <span>Select All</span>
                    </button>
                    {someSelected && (
                      <span className="text-xs text-primary font-semibold">
                        {selectedOrderIds.size} selected
                      </span>
                    )}
                  </div>
                  <AnimatePresence>
                    {filteredOrders.map((order, i) => {
                      const isSelected = selectedOrderIds.has(order.id);
                      return (
                        <motion.div
                          key={order.id}
                          initial={{ opacity: 0, y: 15 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                          className={`rounded-2xl border bg-card/80 p-5 cursor-pointer shadow-sm active:scale-[0.98] transition-all relative overflow-hidden group ${isSelected ? 'border-primary bg-primary/5' : 'border-border'}`}
                          onClick={() => router.push(`/admin/sales-orders/${order.id}`)}
                        >
                          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                            <FileText className="w-16 h-16" />
                          </div>
                          <div className="flex justify-between items-start mb-3 relative z-10">
                            <div className="flex items-center gap-3">
                              {/* Mobile checkbox */}
                              <button
                                onClick={(e) => toggleOrderSelect(order.id, e)}
                                className={`shrink-0 transition-colors ${isSelected ? 'text-primary' : 'text-muted-foreground'}`}
                              >
                                {isSelected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                              </button>
                              <div>
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase mb-2 inline-block ${
                                    order.status === 'CONFIRMED' ? 'bg-emerald-500/10 text-emerald-500' :
                                    order.status === 'REVOKED' ? 'bg-muted text-muted-foreground' :
                                    'bg-amber-500/10 text-amber-500'
                                }`}>
                                  {order.status}
                                </span>
                                <h3 className="font-mono font-bold text-lg text-foreground">{order.invoiceNo}</h3>
                              </div>
                            </div>
                            <Button
                              variant="secondary"
                              size="icon"
                              className="h-9 w-9 rounded-xl bg-background border border-border shadow-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                fetchInvoicePDF(order.id);
                              }}
                            >
                              <Printer className="h-4 w-4 text-blue-500" />
                            </Button>
                          </div>
                          
                          <div className="grid grid-cols-1 gap-2 mt-4 relative z-10">
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Server className="w-4 h-4 opacity-50" />
                              <span className="truncate">{order.warehouse?.name ?? '—'}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-sm text-foreground font-medium w-full">
                              <div className="flex items-center gap-2 truncate">
                                <User className="w-4 h-4 opacity-50 text-muted-foreground shrink-0" />
                                <span className="truncate">{order.customer?.name ?? '—'}</span>
                              </div>
                              {order.paymentType && (
                                <div className="flex flex-col items-end gap-1 shrink-0">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border bg-background/50 ${
                                    order.paymentType === 'CASH' ? 'text-emerald-500 border-emerald-500/20' :
                                    order.paymentType === 'BANK' ? 'text-blue-500 border-blue-500/20' :
                                    order.paymentType === 'PARTIAL' ? 'text-orange-500 border-orange-500/20' :
                                    order.paymentType === 'CREDIT' ? 'text-red-500 border-red-500/20' :
                                    'text-amber-500 border-amber-500/20'
                                  }`}>
                                    {order.paymentType}
                                  </span>
                                  {order.chequeStatus === 'RETURNED' && (
                                    <span className="text-[8px] font-black bg-destructive/10 text-destructive px-1 rounded animate-pulse">RETURNED</span>
                                  )}
                                  {(order.paymentType === 'CHEQUE' || order.paymentType === 'BANK' || order.chequeStatus === 'RETURNED') && order.bank && (
                                    <span className="text-[9px] text-muted-foreground max-w-[100px] truncate text-right">{order.bank}</span>
                                  )}
                                </div>
                              )}
                            </div>
                            {order.createdAt && (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Calendar className="w-3.5 h-3.5 opacity-50" />
                                <span className="tabular-nums">{order.createdAt ? new Date(order.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}</span>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>

                {filteredOrders.length === 0 && !isLoading && (
                  <div className="py-16 px-6 text-center flex flex-col items-center justify-center">
                    <Receipt className="w-16 h-16 text-muted-foreground/20 mb-4" />
                    <p className="text-lg font-semibold text-foreground">No Sales Invoices Found</p>
                     <p className="text-sm text-muted-foreground max-w-sm mt-1">There are no sales invoices matching your criteria. Click "New Sales Invoice" to start.</p>
                  </div>
                )}

                <div className="px-6 pb-4">
                  <TablePagination
                    page={page}
                    pageSize={pageSize}
                    totalItems={totalOrders}
                    onPageChange={setPage}
                    onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                    className="border-t-0 pt-0 mt-0"
                  />
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Create Invoice Dialog */}
        <Dialog open={dialogOpen} onOpenChange={(o) => !o && (setDialogOpen(false), resetForm())}>
          <DialogContent className="sm:max-w-md border-border/50 bg-card/95 backdrop-blur-xl rounded-2xl shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-2xl font-bold flex items-center gap-2 text-foreground">
                <Plus className="w-6 h-6 text-primary" />
                New Sales Invoice
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Invoice numbers are auto-generated. Please define the provisioning hub and related client.
              </DialogDescription>
            </DialogHeader>
            <div className="py-3 space-y-5">
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Provisioning Hub (Required)</Label>
                <Select
                  value={warehouseId != null ? String(warehouseId) : ''}
                  onValueChange={(v) => setWarehouseId(v ? Number(v) : null)}
                >
                  <SelectTrigger className="border-border/50 bg-background/50 h-12 rounded-xl focus:ring-primary/20">
                    <SelectValue placeholder="Select primary hub..." />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-border bg-card">
                    {warehouses.map((w) => (
                      <SelectItem key={w.id} value={String(w.id)} className="rounded-lg">
                        {w.name} ({w.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Client / Organization (Optional)</Label>
                <div className="bg-background/50 rounded-xl">
                  <CustomerSelect
                    customers={customers}
                    value={customerId}
                    onValueChange={setCustomerId}
                    onCustomerSelect={handleCustomerSelect}
                    placeholder="Search client profile..."
                    isLoading={customersLoading}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Referral Agent</Label>
                <div className="bg-background/50 rounded-xl relative z-40">
                  <RefSelector
                    refs={refs}
                    value={refId}
                    onValueChange={setRefId}
                    isLoading={refsLoading}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Network Route (Optional)</Label>
                <div className="bg-background/50 rounded-xl">
                  <RouteCombobox
                    routes={routeOptions}
                    value={routeId}
                    onValueChange={(id) => {
                      setRouteId(id);
                      setCustomerId(null);
                    }}
                    placeholder="Search route area..."
                  />
                </div>
              </div>
            </div>
            <DialogFooter className="mt-4 gap-2">
              <Button variant="ghost" onClick={() => setDialogOpen(false)} className="rounded-xl h-11 hover:bg-muted/50">
                Cancel
              </Button>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  onClick={handleInitiate}
                  disabled={initiateMutation.isPending || !warehouseId}
                  className="rounded-xl h-11 px-6 bg-gradient-to-r from-primary to-blue-600 hover:from-primary hover:to-blue-500 shadow-lg shadow-primary/20 text-white border-0"
                >
                  {initiateMutation.isPending ? 'Processing...' : (
                    <span className="flex items-center">Proceed <ArrowRight className="w-4 h-4 ml-2" /></span>
                  )}
                </Button>
              </motion.div>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Loading Summary Dialog */}
        <Dialog open={loadingSummaryOpen} onOpenChange={setLoadingSummaryOpen}>
          <DialogContent className="sm:max-w-2xl border-border/50 bg-card/95 backdrop-blur-xl rounded-2xl shadow-2xl max-h-[85vh] flex flex-col">
            <DialogHeader className="shrink-0">
              <DialogTitle className="text-xl font-bold flex items-center gap-2 text-foreground">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <Truck className="w-5 h-5 text-white" />
                </div>
                Loading Summary
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                Aggregated item quantities for <span className="font-semibold text-foreground">{selectedOrderIds.size}</span> selected invoice{selectedOrderIds.size !== 1 ? 's' : ''}.
              </DialogDescription>

              {/* Generated Loading Code banner */}
              {loadingCodeResult && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-3 flex items-center gap-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30"
                >
                  <CheckCircle className="w-5 h-5 text-emerald-500 shrink-0" />
                  <div>
                    <p className="text-xs text-emerald-600 font-medium">Loading Code Generated</p>
                    <p className="text-lg font-mono font-bold text-emerald-700 tracking-wider">{loadingCodeResult}</p>
                  </div>
                  <button
                    onClick={() => { setFilterLoadingCode(loadingCodeResult); setLoadingSummaryOpen(false); }}
                    className="ml-auto text-xs text-emerald-600 hover:text-emerald-700 underline underline-offset-2 font-medium"
                  >
                    Filter by this code
                  </button>
                </motion.div>
              )}
            </DialogHeader>

            {/* Selected Invoices chips */}
            <div className="shrink-0 flex flex-wrap gap-1.5 py-2 border-b border-border/50">
              {selectedOrders.map((o) => (
                <span key={o.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-mono font-semibold border border-primary/20">
                  <Receipt className="w-3 h-3" />
                  {o.invoiceNo}
                </span>
              ))}
            </div>

            {/* Item Summary Table */}
            <div className="flex-1 overflow-y-auto min-h-0">
              {itemSummary.length === 0 ? (
                <div className="py-12 flex flex-col items-center justify-center text-center">
                  <Package className="w-12 h-12 text-muted-foreground/20 mb-3" />
                  <p className="text-sm font-medium text-muted-foreground">No items found in selected invoices.</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Selected invoices may have no line items added.</p>
                </div>
              ) : (
                <div className="py-2">
                  {/* Stats bar */}
                  <div className="flex items-center gap-4 px-1 mb-4">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 rounded-xl px-3 py-2">
                      <BarChart3 className="w-3.5 h-3.5 text-primary" />
                      <span><span className="font-bold text-foreground">{itemSummary.length}</span> product{itemSummary.length !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/40 rounded-xl px-3 py-2">
                      <Package className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Total Qty: <span className="font-bold text-foreground">{itemSummary.reduce((s, i) => s + i.totalQty, 0)}</span></span>
                    </div>
                  </div>

                  {/* Table header */}
                  <div className="grid grid-cols-12 gap-3 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground border-b border-border/50 bg-muted/20 rounded-t-xl">
                    <div className="col-span-1">#</div>
                    <div className="col-span-2">Code</div>
                    <div className="col-span-6">Product Name</div>
                    <div className="col-span-3 text-right">Total Qty</div>
                  </div>

                  {/* Table rows */}
                  <div className="divide-y divide-border/30 rounded-b-xl overflow-hidden border border-t-0 border-border/30">
                    {itemSummary.map((item, idx) => (
                      <motion.div
                        key={item.productId}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.03 }}
                        className="grid grid-cols-12 gap-3 px-4 py-3.5 items-center hover:bg-muted/20 transition-colors"
                      >
                        <div className="col-span-1 text-xs text-muted-foreground/60 font-mono">{idx + 1}</div>
                        <div className="col-span-2">
                          <span className="text-xs font-mono font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                            {item.productCode}
                          </span>
                        </div>
                        <div className="col-span-6 text-sm font-medium text-foreground truncate">{item.productName}</div>
                        <div className="col-span-3 flex justify-end">
                          <span className="text-sm font-bold text-foreground bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 px-3 py-1 rounded-lg tabular-nums">
                            {item.totalQty.toLocaleString()}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="shrink-0 pt-4 border-t border-border/50 flex sm:justify-between sm:items-center w-full gap-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={handlePrintSelectedSummary}
                  className="rounded-xl border-border/50 hover:bg-muted/50 gap-2"
                  disabled={itemSummary.length === 0}
                >
                  <Printer className="w-4 h-4" />
                  Print Summary
                </Button>
                <Button
                  variant="outline"
                  onClick={handleCustomerWiseSummary}
                  className="rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50 gap-2"
                  disabled={itemSummary.length === 0}
                >
                  <User className="w-4 h-4" />
                  Customer Summary
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => setLoadingSummaryOpen(false)} className="rounded-xl hover:bg-muted/50">
                  Close
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* PDF Viewer using the standard component but we wrap it logically */}
        <InvoicePdfViewerDialog
          open={pdfModalOpen}
          onOpenChange={setPdfModalOpen}
          pdfBlob={pdfBlob}
          invoiceNo={pdfInvoiceNo}
          loading={pdfLoading}
          onClose={handlePdfModalClose}
        />

        {/* Loading Summary PDF Viewer */}
        <InvoicePdfViewerDialog
          open={summaryPdfOpen}
          onOpenChange={(o) => { if (!o) { setSummaryPdfBlob(null); } setSummaryPdfOpen(o); }}
          pdfBlob={summaryPdfBlob}
          invoiceNo={summaryPdfTitle}
          title={summaryPdfTitle}
          loading={summaryPdfLoading}
        />

        {/* Customer-wise Summary PDF Viewer */}
        <InvoicePdfViewerDialog
          open={customerPdfOpen}
          onOpenChange={(o) => { if (!o) { setCustomerPdfBlob(null); } setCustomerPdfOpen(o); }}
          pdfBlob={customerPdfBlob}
          invoiceNo={customerPdfTitle}
          title={customerPdfTitle}
          loading={customerPdfLoading}
        />

        {/* Detailed Sales Orders Report Viewer */}
        <InvoicePdfViewerDialog
          open={reportPdfOpen}
          onOpenChange={(o) => { if (!o) { setReportPdfBlob(null); } setReportPdfOpen(o); }}
          pdfBlob={reportPdfBlob}
          invoiceNo={reportPdfTitle}
          title={reportPdfTitle}
          loading={reportPdfLoading}
        />
      </PageLayout>
    </PageTransition>
  );
}
