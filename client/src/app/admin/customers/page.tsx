'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Pencil, Trash2, Users, Search, ChevronDown, X, Phone, Mail, MapPin, Calendar, UserRound, Banknote, HandCoins, CreditCard, Building2, Percent, AlertCircle, CheckCircle2, DollarSign, FileText, History, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import * as XLSX from 'xlsx';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RouteCombobox } from '@/components/ui/route-combobox';
import Link from 'next/link';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { customersApi, routesApi, refsApi, salesOrdersApi } from '@/lib/api';
import type { CustomerItem } from '@/lib/api/customers';
import type { RefItem } from '@/lib/api/refs';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { formatAmount } from '@/lib/format-amount';
import { MixedPaymentLinesForm } from '@/components/payments/mixed-payment-lines';
import {
  createPaymentLine,
  paymentLinesTotal,
  paymentLinesToPayload,
  validatePaymentLines,
  type PaymentLineInput,
} from '@/lib/payment-lines';
import { customerSchema, type CustomerFormValues } from '@/lib/validations/customer';
import { toast } from 'sonner';
import { format } from 'date-fns';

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
  placeholder = 'Select a ref (optional)',
  allowClear = true,
}: {
  refs: RefOption[];
  value: number | null;
  onValueChange: (id: number | null) => void;
  isLoading?: boolean;
  placeholder?: string;
  allowClear?: boolean;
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
        className="flex items-center justify-between w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground hover:bg-muted/50 transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={selected ? 'text-foreground' : 'text-muted-foreground'}>
          {isLoading ? 'Loading...' : selected ? selected.name : placeholder}
        </span>
        <div className="flex items-center gap-1">
          {allowClear && value !== null && (
            <span
              role="button"
              className="text-muted-foreground hover:text-destructive p-0.5 rounded"
              onClick={(e) => { e.stopPropagation(); onValueChange(null); setSearch(''); }}
              aria-label="Clear ref"
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        </div>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute z-50 mt-1 w-full rounded-xl border border-white/10 bg-popover/90 backdrop-blur-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-2 border-b border-border/50">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <input
                  autoFocus
                  className="w-full pl-8 pr-3 py-2 text-xs bg-background/50 border border-border/50 rounded-lg outline-none focus:ring-1 focus:ring-primary/50"
                  placeholder="Search refs..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
            <ul className="max-h-48 overflow-y-auto" role="listbox">
              {allowClear && (
                <li
                  role="option"
                  aria-selected={value === null}
                  className="px-3 py-2 text-sm cursor-pointer hover:bg-muted/60 text-muted-foreground italic"
                  onClick={() => { onValueChange(null); setOpen(false); setSearch(''); }}
                >
                  No ref
                </li>
              )}
              {filtered.map((r) => (
                <li
                  key={r.id}
                  role="option"
                  aria-selected={value === r.id}
                  className={`px-3 py-2 text-sm cursor-pointer hover:bg-muted/60 flex items-center justify-between ${
                    value === r.id ? 'bg-primary/10 text-primary font-medium' : 'text-foreground'
                  }`}
                  onClick={() => { onValueChange(r.id); setOpen(false); setSearch(''); }}
                >
                  <span>{r.name}</span>
                  {r.mobile && <span className="text-xs text-muted-foreground">{r.mobile}</span>}
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="px-3 py-3 text-sm text-muted-foreground text-center">No refs found</li>
              )}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Page ──────────────────────────────────────────────────────────────────

export default function CustomersPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [filterRefId, setFilterRefId] = useState<number | null>(null);
  const [filterRouteId, setFilterRouteId] = useState<number | null>(null);
  const [filterRefSearch, setFilterRefSearch] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerItem | null>(null);
  const [settleTarget, setSettleTarget] = useState<CustomerItem | null>(null);

  const { data: customerOrders, isLoading: ordersLoading } = useQuery({
    queryKey: ['customer-outstanding-orders', settleTarget?.id],
    queryFn: () => salesOrdersApi.list({ customerId: settleTarget?.id as number, limit: 1000 }),
    enabled: !!settleTarget,
  });

  const outstandingOrders = useMemo(() => {
    return (customerOrders?.items ?? []).filter(order => 
      order.status === 'CONFIRMED' && (order.paymentType === 'CREDIT' || order.chequeStatus === 'PENDING' || order.chequeStatus === 'RETURNED' || (order.creditAmount && Number(order.creditAmount) > 0))
    ).sort((a, b) => {
      const aTime = new Date(a.createdAt || '').getTime() || a.id;
      const bTime = new Date(b.createdAt || '').getTime() || b.id;
      return aTime - bTime; // Oldest first
    });
  }, [customerOrders]);
  const [detailRefId, setDetailRefId] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const { data: detailRef, isLoading: detailRefLoading } = useQuery({
    queryKey: ['refs', 'detail', detailRefId],
    queryFn: () => (detailRefId ? refsApi.getById(detailRefId) : null),
    enabled: !!detailRefId,
  });

  const form = useForm<CustomerFormValues>({
    defaultValues: {
      name: '',
      nic: '',
      mobile: '',
      address: '',
      routeId: null,
      refId: null as any,
    },
  });

  const { data: routes = [], isLoading: routesLoading } = useQuery({
    queryKey: ['routes'],
    queryFn: () => routesApi.list(),
  });

  const { data: refsData, isLoading: refsLoading } = useQuery({
    queryKey: ['refs', 'list', ''],
    queryFn: () => refsApi.list({ limit: 200 }),
  });

  const refs = refsData?.items ?? [];

  const { data: listData, isLoading } = useQuery({
    queryKey: ['customers', 'list', page, pageSize, searchQuery, filterRefId, filterRouteId],
    queryFn: () =>
      customersApi.list({
        page,
        limit: resolveApiLimit(pageSize),
        search: searchQuery.trim() || undefined,
        refId: filterRefId ?? undefined,
        routeId: filterRouteId ?? undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (data: CustomerFormValues) =>
      customersApi.create({
        name: data.name,
        nic: data.nic,
        mobile: data.mobile,
        address: data.address || undefined,
        routeId: data.routeId ?? undefined,
        refId: data.refId ?? undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      setDialogOpen(false);
      resetForm();
      toast.success('Customer added');
    },
    onError: (e: Error) => {
      setSubmitError(e.message);
      toast.error(e.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: CustomerFormValues }) =>
      customersApi.update(id, {
        name: data.name,
        nic: data.nic,
        mobile: data.mobile,
        address: data.address || undefined,
        routeId: data.routeId ?? undefined,
        refId: data.refId ?? undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      setDialogOpen(false);
      setEditingCustomer(null);
      resetForm();
      toast.success('Customer updated');
    },
    onError: (e: Error) => {
      setSubmitError(e.message);
      toast.error(e.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => customersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      setDeleteTarget(null);
      toast.success('Customer deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete'),
  });

  const settleMutation = useMutation({
    mutationFn: (data: { customerId: number; payments: ReturnType<typeof paymentLinesToPayload>; orderIds?: number[] }) =>
      salesOrdersApi.settleBulk(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setSettleTarget(null);
      toast.success('Payment recorded successfully');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to settle bill'),
  });

  const importMutation = useMutation({
    mutationFn: (customers: any[]) => customersApi.import(customers),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success(`Import complete: ${data.created} created, ${data.skipped} skipped`);
    },
    onError: (e: Error) => toast.error(e.message || 'Import failed'),
  });

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const bstr = event.target?.result;
        const workbook = XLSX.read(bstr, { type: 'binary' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];

        // Based on the user's Excel structure: 
        // Row 2 (index 2) is the header, data starts from index 4
        const customersData = data.slice(4).filter(row => row[0]).map(row => ({
          name: String(row[0] || '').trim(),
          address: String(row[1] || '').trim(),
          mobile: String(row[2] || '').trim(),
          // nic can be empty for now as we made it nullable
        })).filter(c => c.name !== '');

        if (customersData.length > 0) {
          importMutation.mutate(customersData);
        } else {
          toast.error('No customer data found in the file. Ensure they start from row 5.');
        }
      } catch (err) {
        console.error('Import processing error:', err);
        toast.error('Failed to process Excel file');
      }
      
      // Reset input
      e.target.value = '';
    };
    reader.readAsBinaryString(file);
  };

  const routeOptions = routes.map((r) => ({
    id: r.id,
    name: r.name,
    customerCount: r.customerCount,
  }));

  const customers = listData?.items ?? [];

  function resetForm() {
    form.reset({
      name: '',
      nic: '',
      mobile: '',
      address: '',
      routeId: null,
      refId: null as any,
    });
    setEditingCustomer(null);
    setSubmitError(null);
  }

  function openAddDialog() {
    resetForm();
    setDialogOpen(true);
  }

  function openEditDialog(customer: CustomerItem) {
    setEditingCustomer(customer);
    form.reset({
      name: customer.name,
      nic: customer.nic,
      mobile: customer.mobile,
      address: customer.address ?? '',
      routeId: customer.routeId ?? customer.route?.id ?? null,
      refId: (customer.refId ?? customer.ref?.id ?? null) as any,
    });
    setSubmitError(null);
    setDialogOpen(true);
  }

  useEffect(() => {
    if (!dialogOpen) setSubmitError(null);
  }, [dialogOpen]);

  function onSubmit(data: CustomerFormValues) {
    setSubmitError(null);
    const parsed = customerSchema.safeParse(data);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      (Object.keys(fieldErrors) as (keyof CustomerFormValues)[]).forEach((key) => {
        const msg = fieldErrors[key]?.[0];
        if (msg) form.setError(key, { type: 'manual', message: msg });
      });
      setSubmitError('Please fix the errors below.');
      return;
    }
    if (editingCustomer) {
      updateMutation.mutate({ id: editingCustomer.id, data: parsed.data });
    } else {
      createMutation.mutate(parsed.data);
    }
  }

  const isPending = createMutation.isPending || updateMutation.isPending;

  // Filter refs for the filter bar dropdown
  const filteredRefOptions = useMemo(
    () =>
      refs.filter(
        (r) =>
          r.name.toLowerCase().includes(filterRefSearch.toLowerCase()) ||
          (r.mobile && r.mobile.includes(filterRefSearch))
      ),
    [refs, filterRefSearch]
  );

  const highestCreditCustomer = useMemo(() => {
    if (!listData?.items) return null;
    return [...listData.items].sort((a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0))[0];
  }, [listData?.items]);

  const oldestUnpaidCustomer = useMemo(() => {
    if (!listData?.items) return null;
    const withDate = listData.items.filter(c => c.oldestOutstandingDate && (c.outstandingBalance || 0) > 0);
    return withDate.sort((a, b) => new Date(a.oldestOutstandingDate!).getTime() - new Date(b.oldestOutstandingDate!).getTime())[0];
  }, [listData?.items]);

  return (
    <PageTransition>
      <PageLayout
        title="Customer Management"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Customers' },
        ]}
        actions={
          <div className="flex gap-2">
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button onClick={() => document.getElementById('import-input')?.click()} variant="outline" disabled={importMutation.isPending}>
                <Upload className="w-4 h-4 mr-2" />
                {importMutation.isPending ? 'Importing...' : 'Import'}
              </Button>
              <input
                id="import-input"
                type="file"
                accept=".xlsx, .xls"
                className="hidden"
                onChange={handleImport}
              />
            </motion.div>
            <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
              <Button onClick={openAddDialog}>
                <UserPlus className="w-4 h-4 mr-2" />
                Add New Customer
              </Button>
            </motion.div>
          </div>
        }
      >
        <div className="grid gap-4 md:grid-cols-3 mb-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Users className="w-4 h-4" />
                Total Customers
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-foreground">{listData?.total ?? 0}</p>
            </CardContent>
          </Card>
          
          <Card className="border-red-500/20 bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-red-500 flex items-center gap-2">
                <Users className="w-4 h-4" />
                Highest Outstanding
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-bold text-foreground truncate">
                {highestCreditCustomer?.name || 'N/A'}
              </p>
              <p className="text-xs text-muted-foreground">
                {highestCreditCustomer?.outstandingBalance 
                  ? formatAmount(highestCreditCustomer.outstandingBalance) 
                  : formatAmount(0)}
              </p>
            </CardContent>
          </Card>

          <Card className="border-orange-500/20 bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-orange-500 flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Oldest Unpaid
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-lg font-bold text-foreground truncate">
                {oldestUnpaidCustomer?.name || 'N/A'}
              </p>
              <p className="text-xs text-muted-foreground">
                {oldestUnpaidCustomer?.oldestOutstandingDate 
                  ? `Since ${format(new Date(oldestUnpaidCustomer.oldestOutstandingDate), 'MMM d, yyyy')}` 
                  : 'No pending dues'}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground flex items-center gap-2">
              <Users className="h-5 w-5" />
              Customers
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Search, edit, or delete customers. Use the search bar to filter by name, NIC, or mobile.
            </p>

            {/* Search + Ref filter row */}
            <div className="flex flex-col sm:flex-row gap-3 mt-3">
              {/* Text search */}
              <div className="relative max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name, NIC, or mobile..."
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                  className="pl-9 border-border bg-background"
                />
              </div>

              {/* Ref filter select */}
              <div className="w-full sm:max-w-[200px]">
                <RefSelector
                  refs={refs}
                  value={filterRefId}
                  onValueChange={(id) => { setFilterRefId(id); setPage(1); }}
                  isLoading={refsLoading}
                />
              </div>

              {/* Route filter select */}
              <div className="w-full sm:max-w-[200px]">
                <RouteCombobox
                  routes={routeOptions}
                  value={filterRouteId}
                  onValueChange={(id) => { setFilterRouteId(id); setPage(1); }}
                  placeholder="Filter by route..."
                />
              </div>

              {/* Clear filter button */}
              {(filterRefId || filterRouteId) && (
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-shrink-0"
                  onClick={() => {
                    setFilterRefId(null);
                    setFilterRouteId(null);
                    setPage(1);
                  }}
                >
                  <X className="w-4 h-4 mr-1" />
                  Clear Filters
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={6} cols={7} />
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground">NIC</TableHead>
                        <TableHead className="text-muted-foreground">Mobile</TableHead>
                        <TableHead className="text-muted-foreground">Address</TableHead>
                        <TableHead className="text-muted-foreground">Outstanding</TableHead>
                        <TableHead className="text-muted-foreground">Route</TableHead>
                        <TableHead className="text-muted-foreground">Ref</TableHead>
                        <TableHead className="w-[100px] text-muted-foreground text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <AnimatePresence>
                        {customers.map((customer, i) => (
                          <motion.tr
                            key={customer.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ delay: i * 0.03, duration: 0.2 }}
                            className="border-b border-border hover:bg-muted/50 transition-colors"
                          >
                            <TableCell className="font-medium text-foreground">
                              {customer.name}
                            </TableCell>
                            <TableCell className="font-mono text-muted-foreground text-sm">
                              {customer.nic}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {customer.mobile}
                            </TableCell>
                            <TableCell className="text-muted-foreground max-w-[200px] truncate">
                              {customer.address || '—'}
                            </TableCell>
                            <TableCell className={`font-bold ${customer.outstandingBalance && customer.outstandingBalance > 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                              {formatAmount(customer.outstandingBalance || 0)}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {customer.route?.name ?? '—'}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {customer.ref ? (
                                <button
                                  type="button"
                                  className="text-primary hover:underline font-medium flex items-center gap-1"
                                  onClick={() => setDetailRefId(customer.ref?.id ?? null)}
                                >
                                  {customer.ref.name}
                                </button>
                              ) : '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                    <Button asChild variant="ghost" size="icon" className="h-8 w-8 text-violet-500 hover:bg-violet-500/10">
                                      <Link href={`/admin/reports/ledger?customerId=${customer.id}`}>
                                        <History className="h-4 w-4" />
                                      </Link>
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-emerald-500 hover:bg-emerald-500/10"
                                      onClick={() => setSettleTarget(customer)}
                                      disabled={!customer.outstandingBalance || customer.outstandingBalance <= 0}
                                      aria-label="Settle Bill"
                                      title="Settle Bill"
                                    >
                                      <Banknote className="h-4 w-4" />
                                    </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                    onClick={() => openEditDialog(customer)}
                                    aria-label="Edit"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                    onClick={() => setDeleteTarget(customer)}
                                    aria-label="Delete"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </TableCell>
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    </TableBody>
                  </Table>
                </div>

                <div className="md:hidden space-y-3">
                  <AnimatePresence>
                    {customers.map((customer, i) => (
                      <motion.div
                        key={customer.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: i * 0.03 }}
                        className="rounded-xl border border-border bg-card p-4"
                      >
                        <p className="font-semibold text-foreground">{customer.name}</p>
                        <p className="text-xs font-mono text-muted-foreground mt-0.5">{customer.nic}</p>
                        <p className="text-sm text-muted-foreground">{customer.mobile}</p>
                        {customer.address && (
                          <p className="text-sm text-muted-foreground truncate mt-0.5">{customer.address}</p>
                        )}
                        <p className={`text-sm mt-1 font-bold ${customer.outstandingBalance && customer.outstandingBalance > 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                          Bal: {formatAmount(customer.outstandingBalance || 0)}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Route: {customer.route?.name ?? '—'}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Ref: {customer.ref ? (
                            <button
                              type="button"
                              className="text-primary hover:underline"
                              onClick={() => setDetailRefId(customer.ref?.id ?? null)}
                            >
                              {customer.ref.name}
                            </button>
                          ) : '—'}
                        </p>
                        <div className="flex gap-2 mt-3">
                          <Button asChild variant="outline" size="sm" className="flex-1 bg-violet-500/10 text-violet-500 border-violet-500/20">
                            <Link href={`/admin/reports/ledger?customerId=${customer.id}`}>
                              <History className="w-4 h-4 mr-1" />
                              Ledger
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                            onClick={() => setSettleTarget(customer)}
                            disabled={!customer.outstandingBalance || customer.outstandingBalance <= 0}
                          >
                            <Banknote className="w-4 h-4 mr-1" />
                            Settle
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => openEditDialog(customer)}
                          >
                            <Pencil className="w-4 h-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-destructive border-destructive/50"
                            onClick={() => setDeleteTarget(customer)}
                          >
                            <Trash2 className="w-4 h-4 mr-1" />
                            Delete
                          </Button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

                {customers.length === 0 && !isLoading && (
                  <p className="py-8 text-center text-muted-foreground">
                    {searchQuery.trim() || filterRefId
                      ? 'No customers match your search/filter.'
                      : 'No customers yet. Add one to get started.'}
                  </p>
                )}

                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={listData?.total ?? 0}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                />
              </>
            )}
          </CardContent>
        </Card>

        {/* Add / Edit Customer Dialog */}
        <Dialog open={dialogOpen} onOpenChange={(open) => !open && (setDialogOpen(false), resetForm())}>
          <DialogContent className="sm:max-w-md border-border bg-background">
            <DialogHeader>
              <DialogTitle className="text-foreground">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
              </DialogTitle>
              <DialogDescription>
                {editingCustomer
                  ? 'Update customer details below.'
                  : 'Register a new customer. Route and Ref assignment is optional.'}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              {submitError && (
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {submitError}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="name" className="text-foreground">Name</Label>
                <Input
                  id="name"
                  placeholder="Full name"
                  className="border-border bg-background"
                  {...form.register('name')}
                />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="nic" className="text-foreground">NIC (Sri Lankan)</Label>
                <Input
                  id="nic"
                  placeholder="e.g. 123456789V or 200012345678"
                  className="border-border bg-background font-mono"
                  {...form.register('nic')}
                />
                {form.formState.errors.nic && (
                  <p className="text-sm text-destructive">{form.formState.errors.nic.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="mobile" className="text-foreground">Mobile Number</Label>
                <Input
                  id="mobile"
                  placeholder="e.g. 0771234567"
                  className="border-border bg-background"
                  {...form.register('mobile')}
                />
                {form.formState.errors.mobile && (
                  <p className="text-sm text-destructive">{form.formState.errors.mobile.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="address" className="text-foreground">Address (optional)</Label>
                <Input
                  id="address"
                  placeholder="Address"
                  className="border-border bg-background"
                  {...form.register('address')}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Route (optional)</Label>
                <RouteCombobox
                  routes={routeOptions}
                  value={form.watch('routeId') ?? null}
                  onValueChange={(id) => form.setValue('routeId', id)}
                  placeholder="Search and select a route..."
                  isLoading={routesLoading}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Ref <span className="text-red-500">*</span></Label>
                <RefSelector
                  refs={refs}
                  value={form.watch('refId') ?? null}
                  onValueChange={(id) => form.setValue('refId', id as number)}
                  isLoading={refsLoading}
                  placeholder="Select a ref"
                  allowClear={false}
                />
                {form.formState.errors.refId && (
                  <p className="text-sm text-destructive">{form.formState.errors.refId.message}</p>
                )}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Button type="submit" disabled={isPending}>
                    {editingCustomer
                      ? (isPending ? 'Saving...' : 'Save')
                      : (isPending ? 'Adding...' : 'Add Customer')}
                  </Button>
                </motion.div>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent className="border-border bg-background">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground">Delete customer?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete &quot;{deleteTarget?.name}&quot;. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        
        {/* Settle Bill Dialog */}
        <SettleBillDialog
          customer={settleTarget}
          isOpen={!!settleTarget}
          onClose={() => setSettleTarget(null)}
          onSettle={(data) => settleMutation.mutate({ customerId: settleTarget!.id, ...data })}
          isSubmitting={settleMutation.isPending}
          outstandingOrders={outstandingOrders}
          isLoadingOrders={ordersLoading}
        />

        {/* Ref Details Drawer */}
        <Sheet open={!!detailRefId} onOpenChange={(open) => !open && setDetailRefId(null)}>
          <SheetContent className="sm:max-w-md p-0 border-l border-border bg-background/95 backdrop-blur-xl">
            <div className="h-32 bg-gradient-to-br from-primary/20 via-primary/5 to-transparent relative overflow-hidden">
              <div className="absolute -right-8 -top-8 w-32 h-32 bg-primary/10 rounded-full blur-3xl" />
              <div className="absolute -left-4 -bottom-4 w-24 h-24 bg-primary/5 rounded-full blur-2xl" />
              
              <SheetHeader className="p-6 pb-0 relative z-10">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20 ring-4 ring-background">
                    <UserRound className="h-6 w-6 text-primary-foreground" />
                  </div>
                  <div>
                    <SheetTitle className="text-xl font-bold tracking-tight text-foreground">Referrer Profile</SheetTitle>
                    <SheetDescription className="text-xs uppercase tracking-widest font-medium opacity-70">
                      ID: REF-{String(detailRef?.id ?? 0).padStart(4, '0')}
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>
            </div>

            <div className="px-6 -mt-6 relative z-20 overflow-y-auto max-h-[calc(100vh-128px)] pb-10">
              {detailRefLoading ? (
                <div className="space-y-6 mt-12">
                  <div className="h-24 bg-muted animate-pulse rounded-2xl" />
                  <div className="h-48 bg-muted animate-pulse rounded-2xl" />
                </div>
              ) : detailRef ? (
                <div className="space-y-6">
                  {/* Primary Info Card */}
                  <Card className="border-border/50 shadow-sm overflow-hidden bg-card/50 backdrop-blur-sm">
                    <CardContent className="p-5">
                      <h3 className="text-2xl font-bold text-foreground mb-1">{detailRef.name}</h3>
                      <p className="text-sm text-muted-foreground flex items-center gap-2">
                        <Calendar className="w-3.5 h-3.5" />
                        Partner since {detailRef.createdAt ? format(new Date(detailRef.createdAt), 'MMMM yyyy') : '—'}
                      </p>
                    </CardContent>
                  </Card>

                  {/* Contact Section */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Contact Information</h4>
                    <div className="grid gap-3">
                      {[
                        { icon: Phone, label: 'Mobile', value: detailRef.mobile, color: 'bg-blue-500/10 text-blue-500' },
                        { icon: Mail, label: 'Email', value: detailRef.email, color: 'bg-purple-500/10 text-purple-500' },
                        { icon: MapPin, label: 'Address', value: detailRef.address, color: 'bg-amber-500/10 text-amber-500' },
                      ].map((item, idx) => item.value && (
                        <div key={idx} className="group flex items-center gap-4 p-3 rounded-xl border border-border/50 bg-background/50 hover:bg-muted/50 hover:border-primary/20 transition-all duration-300">
                          <div className={`w-10 h-10 rounded-lg ${item.color} flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110`}>
                            <item.icon className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-tight leading-none mb-1">{item.label}</p>
                            <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Notes Section */}
                  {detailRef.notes && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Internal Notes</h4>
                      <div className="p-4 rounded-xl border border-border/50 bg-muted/20 relative overflow-hidden group">
                        <div className="absolute top-0 left-0 w-1 h-full bg-primary/40" />
                        <p className="text-sm text-foreground/80 italic leading-relaxed whitespace-pre-wrap">
                          &ldquo;{detailRef.notes}&rdquo;
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Associated Customers */}
                  {detailRef.customers && detailRef.customers.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Associated Customers ({detailRef.customers.length})</h4>
                      <div className="grid gap-2 max-h-48 overflow-y-auto pr-1">
                        {detailRef.customers.map((c: any) => (
                          <div key={c.id} className="p-3 rounded-xl border border-border/50 bg-background hover:bg-muted/30 transition-colors flex items-center justify-between">
                            <div>
                              <p className="text-sm font-bold text-foreground">{c.name}</p>
                              {c.companyName && <p className="text-xs text-muted-foreground">{c.companyName}</p>}
                            </div>
                            {c.phone && <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-1 rounded-md">{c.phone}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Metadata */}
                  <div className="pt-6 border-t border-border/50">
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground uppercase tracking-widest font-bold">
                      <span>System Record</span>
                      <span>Last Updated: {detailRef.updatedAt ? format(new Date(detailRef.updatedAt), 'PP') : '—'}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-20 text-center space-y-4">
                  <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mx-auto opacity-20">
                    <UserRound className="w-10 h-10" />
                  </div>
                  <p className="text-muted-foreground font-medium">Ref information not found.</p>
                </div>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </PageLayout>
    </PageTransition>
  );
}

interface SettleBillDialogProps {
  customer: CustomerItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSettle: (data: { payments: ReturnType<typeof paymentLinesToPayload>; orderIds?: number[] }) => void;
  isSubmitting: boolean;
  outstandingOrders: any[];
  isLoadingOrders: boolean;
}

function SettleBillDialog({ customer, isOpen, onClose, onSettle, isSubmitting, outstandingOrders, isLoadingOrders }: SettleBillDialogProps) {
  const [paymentLines, setPaymentLines] = useState<PaymentLineInput[]>([createPaymentLine()]);
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);

  const setFirstLineAmount = (total: number) => {
    setPaymentLines((prev) => {
      if (prev.length === 0) return [createPaymentLine({ amount: total > 0 ? total.toString() : '' })];
      return prev.map((line, i) => (i === 0 ? { ...line, amount: total > 0 ? total.toString() : '' } : line));
    });
  };

  useEffect(() => {
    if (isOpen && customer) {
      const allIds = outstandingOrders.map(o => o.id);
      setSelectedOrderIds(allIds);
      const total = outstandingOrders.reduce((sum, o) => sum + Number(o.creditAmount ?? (o.lines ?? []).reduce((s: number, l: any) => s + Number(l.quantity) * Number(l.unitPrice), 0)), 0);
      setPaymentLines([createPaymentLine({ amount: total > 0 ? total.toString() : '' })]);
    }
  }, [isOpen, customer, outstandingOrders.length]);

  const getOrderTotal = (order: any) => {
    return (order.lines ?? []).reduce((sum: number, line: any) => sum + Number(line.quantity) * Number(line.unitPrice || 0), 0);
  };

  const formatMoney = (value: number) => formatAmount(value);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePaymentLines(paymentLines);
    if (validationError) {
      toast.error(validationError);
      return;
    }

    onSettle({
      payments: paymentLinesToPayload(paymentLines),
      orderIds: selectedOrderIds.length > 0 ? selectedOrderIds : undefined,
    });
  };

  const payAmount = paymentLinesTotal(paymentLines);

  const selectedOutstanding = useMemo(
    () =>
      outstandingOrders
        .filter((o) => selectedOrderIds.includes(o.id))
        .reduce((sum, o) => sum + Number(o.creditAmount ?? getOrderTotal(o)), 0),
    [outstandingOrders, selectedOrderIds],
  );

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-background border-border max-w-md w-[95%] rounded-3xl overflow-hidden p-0 glass border-white/10">
        <div className="flex flex-col max-h-[90vh]">
          <DialogHeader className="p-6 pb-0">
            <DialogTitle className="text-foreground flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-emerald-500" />
              Settle Outstanding
            </DialogTitle>
            <DialogDescription>
              Recording payment for <strong>{customer?.name}</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-5 custom-scrollbar">
            {/* Summary Card */}
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20">
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Total Outstanding</span>
                  <span className="text-lg font-bold text-red-500">{formatMoney(customer?.outstandingBalance || 0)}</span>
                </div>
                <p className="text-[10px] text-muted-foreground italic leading-tight">Payments are applied using FIFO (Oldest first) across selected bills.</p>
              </div>
            </div>

            {/* Mixed payment lines */}
            <MixedPaymentLinesForm
              lines={paymentLines}
              onChange={setPaymentLines}
              selectedOutstanding={selectedOutstanding}
            />

            {/* Distribution Preview */}
            {payAmount > 0 && selectedOrderIds.length > 0 && (
              <div className="px-1 py-1 space-y-3">
                <div className="space-y-2 p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/10">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Payment Distribution
                  </p>
                  <div className="space-y-1.5">
                    {(() => {
                      const selectedOrders = outstandingOrders.filter(o => selectedOrderIds.includes(o.id));
                      const totalSelectedBal = selectedOrders.reduce((sum, o) => sum + Number(o.creditAmount ?? getOrderTotal(o)), 0);
                      const payAmountValue = payAmount;
                      const overpayment = payAmountValue > totalSelectedBal ? payAmountValue - totalSelectedBal : 0;
                      
                      let tempAmount = payAmountValue;
                      return (
                        <>
                          {selectedOrders.map(o => {
                            const bal = Number(o.creditAmount ?? getOrderTotal(o));
                            const toPay = Math.min(tempAmount, bal);
                            tempAmount -= toPay;
                            if (toPay <= 0) return null;
                            return (
                              <div key={o.id} className="flex justify-between items-center text-[11px]">
                                <span className="text-muted-foreground">{o.invoiceNo}</span>
                                <div className="text-right">
                                  <span className="font-bold text-foreground">-{formatMoney(toPay)}</span>
                                  <span className={`ml-2 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${bal - toPay === 0 ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'}`}>
                                    {bal - toPay === 0 ? 'Full' : `Bal: ${formatMoney(bal - toPay)}`}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                          {overpayment > 0 && (
                            <div className="pt-2 mt-2 border-t border-emerald-500/10 flex justify-between items-center">
                              <span className="text-[10px] font-bold uppercase text-amber-600">Surplus (Overpayment)</span>
                              <span className="text-xs font-bold text-amber-600">{formatMoney(overpayment)}</span>
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}

            {/* Invoice Selection */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-foreground text-xs font-bold uppercase tracking-wider block">Invoices to Settle</Label>
                <Button 
                  variant="ghost" 
                  size="sm" 
                  className="h-6 text-[10px] text-primary"
                  onClick={() => {
                    const allIds = outstandingOrders.map(o => o.id);
                    if (selectedOrderIds.length === allIds.length) {
                      setSelectedOrderIds([]);
                      setFirstLineAmount(0);
                    } else {
                      setSelectedOrderIds(allIds);
                      const total = outstandingOrders.reduce((sum, o) => sum + Number(o.creditAmount ?? getOrderTotal(o)), 0);
                      setFirstLineAmount(total);
                    }
                  }}
                >
                  {selectedOrderIds.length === outstandingOrders.length ? 'Deselect All' : 'Select All'}
                </Button>
              </div>
              
              {isLoadingOrders ? (
                <div className="space-y-2">
                  {[1, 2].map(i => <div key={i} className="h-12 w-full bg-muted animate-pulse rounded-xl" />)}
                </div>
              ) : outstandingOrders.length > 0 ? (
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  {outstandingOrders.map((o) => {
                    const isSelected = selectedOrderIds.includes(o.id);
                    const bal = Number(o.creditAmount ?? getOrderTotal(o));
                    return (
                      <div 
                        key={o.id} 
                        className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer active:scale-[0.98] ${isSelected ? 'border-primary bg-primary/5' : 'border-border/50 bg-background/50'}`}
                        onClick={() => {
                          let nextIds;
                          if (isSelected) {
                            nextIds = selectedOrderIds.filter(id => id !== o.id);
                          } else {
                            nextIds = [...selectedOrderIds, o.id];
                          }
                          setSelectedOrderIds(nextIds);
                          
                          // Auto-update amount
                          const nextTotal = outstandingOrders
                            .filter(item => nextIds.includes(item.id))
                            .reduce((sum, item) => sum + Number(item.creditAmount ?? getOrderTotal(item)), 0);
                          setFirstLineAmount(nextTotal);
                        }}
                      >
                        <div className="flex items-center gap-3">
                          <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isSelected ? 'bg-primary border-primary' : 'border-border'}`}>
                            {isSelected && <CheckCircle2 className="w-3 h-3 text-white" />}
                          </div>
                          <div>
                            <p className="text-[11px] font-bold text-foreground">{o.invoiceNo}</p>
                            <p className="text-[9px] text-muted-foreground">{new Date(o.createdAt || '').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-bold">{formatAmount(bal)}</span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-center py-4 text-xs text-muted-foreground bg-muted/20 rounded-xl border border-dashed">No outstanding invoices found.</p>
              )}
            </div>
          </div>

          <DialogFooter className="p-6 pt-2 flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={isSubmitting} className="rounded-xl flex-1">Cancel</Button>
            <Button 
              onClick={handleSubmit} 
              disabled={isSubmitting || selectedOrderIds.length === 0} 
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl flex-[2]"
            >
              {isSubmitting ? 'Processing...' : 'Confirm Payment'}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
