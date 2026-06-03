'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { formatAmount } from '@/lib/format-amount';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Pencil, Trash2, History, Banknote, Wallet } from 'lucide-react';
import {
  RecordSupplierPaymentDialog,
  type RecordSupplierPaymentPayload,
} from '@/components/suppliers/record-supplier-payment-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const MotionTableRow = motion(TableRow);
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { useCan } from '@/hooks/useCan';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { suppliersApi } from '@/lib/api';
import type { SupplierItem, SupplierPOItem, SupplierPaymentItem } from '@/lib/api/suppliers';
import { toast } from 'sonner';

const supplierSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  contactPerson: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  address: z.string().optional(),
  category: z.string().optional(),
  defaultTaxInfo: z.string().optional(),
  terms: z.string().optional(),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

const defaultValues: SupplierFormValues = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  category: '',
  defaultTaxInfo: '',
  terms: '',
};

export default function SuppliersPage() {
  const queryClient = useQueryClient();
  const canCreate = useCan('purchase_orders', 'create');
  const canUpdate = useCan('purchase_orders', 'update');
  const canDelete = useCan('purchase_orders', 'delete');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [historySupplier, setHistorySupplier] = useState<SupplierItem | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentsSupplierId, setPaymentsSupplierId] = useState<number | null>(null);
  const [editPayment, setEditPayment] = useState<SupplierPaymentItem | null>(null);
  const [editPaymentOpen, setEditPaymentOpen] = useState(false);
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState('Cash');
  const [editDate, setEditDate] = useState('');
  const [editRef, setEditRef] = useState('');
  const [editNotes, setEditNotes] = useState('');

  const form = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues,
  });

  const { data: listData, isLoading } = useQuery({
    queryKey: ['suppliers', 'list', page, pageSize, search],
    queryFn: () => suppliersApi.list({
      page,
      limit: resolveApiLimit(pageSize),
      search: search || undefined,
    }),
  });

  const { data: lanwaSummary } = useQuery({
    queryKey: ['suppliers', 'lanwa-summary'],
    queryFn: () => suppliersApi.lanwaSummary(),
  });

  const activePaymentsSupplierId = paymentsSupplierId ?? lanwaSummary?.id ?? null;

  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: ['suppliers', 'payments', activePaymentsSupplierId],
    queryFn: () => suppliersApi.listPayments(activePaymentsSupplierId!),
    enabled: !!activePaymentsSupplierId,
  });

  const recordPaymentMutation = useMutation({
    mutationFn: (payload: RecordSupplierPaymentPayload) => {
      const supplierId = activePaymentsSupplierId ?? lanwaSummary?.id;
      if (!supplierId) throw new Error('No supplier selected');
      return suppliersApi.recordPayment(supplierId, payload);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      setPaymentOpen(false);
      toast.success(
        `Payment recorded — outstanding ${formatAmount(data?.outstandingBalance ?? 0)}`,
      );
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to record payment'),
  });

  const updatePaymentMutation = useMutation({
    mutationFn: () => {
      if (!editPayment || !activePaymentsSupplierId) throw new Error('Missing payment');
      return suppliersApi.updatePayment(activePaymentsSupplierId, editPayment.id, {
        amount: parseFloat(editAmount) || 0,
        paymentMethod: editMethod || 'Cash',
        referenceNumber: editRef || null,
        notes: editNotes || null,
        paymentDate: editDate || undefined,
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      setEditPaymentOpen(false);
      setEditPayment(null);
      toast.success(
        `Payment updated — outstanding ${formatAmount(data?.outstandingBalance ?? 0)}`,
      );
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update payment'),
  });

  const { data: historyPOs, isLoading: historyLoading } = useQuery({
    queryKey: ['suppliers', 'purchase-orders', historySupplier?.id],
    queryFn: () => suppliersApi.getPurchaseOrders(historySupplier!.id),
    enabled: !!historySupplier?.id,
  });

  const createMutation = useMutation({
    mutationFn: (data: SupplierFormValues) =>
      suppliersApi.create({
        name: data.name,
        contactPerson: data.contactPerson || undefined,
        phone: data.phone || undefined,
        email: data.email || undefined,
        address: data.address || undefined,
        category: data.category || undefined,
        defaultTaxInfo: data.defaultTaxInfo || undefined,
        terms: data.terms || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setDialogOpen(false);
      form.reset(defaultValues);
      setEditingSupplier(null);
      toast.success('Supplier created');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create supplier'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: SupplierFormValues }) =>
      suppliersApi.update(id, {
        name: data.name,
        contactPerson: data.contactPerson ?? null,
        phone: data.phone ?? null,
        email: data.email ?? null,
        address: data.address ?? null,
        category: data.category ?? null,
        defaultTaxInfo: data.defaultTaxInfo ?? null,
        terms: data.terms ?? null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setDialogOpen(false);
      form.reset(defaultValues);
      setEditingSupplier(null);
      toast.success('Supplier updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update supplier'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => suppliersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      setDialogOpen(false);
      setEditingSupplier(null);
      toast.success('Supplier deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete supplier'),
  });

  const suppliers = listData?.items ?? [];

  const openAdd = () => {
    setEditingSupplier(null);
    form.reset(defaultValues);
    setDialogOpen(true);
  };

  const openEdit = (s: SupplierItem) => {
    setEditingSupplier(s);
    form.reset({
      name: s.name,
      contactPerson: s.contactPerson ?? '',
      phone: s.phone ?? '',
      email: s.email ?? '',
      address: s.address ?? '',
      category: s.category ?? '',
      defaultTaxInfo: s.defaultTaxInfo ?? '',
      terms: s.terms ?? '',
    });
    setDialogOpen(true);
  };

  const onSubmit = form.handleSubmit((data) => {
    if (editingSupplier) {
      updateMutation.mutate({ id: editingSupplier.id, data });
    } else {
      createMutation.mutate(data);
    }
  });

  const handleDelete = (s: SupplierItem) => {
    if (confirm(`Delete supplier "${s.name}"?`)) deleteMutation.mutate(s.id);
  };

  const openRecordPayment = (supplierId?: number) => {
    if (supplierId) setPaymentsSupplierId(supplierId);
    setPaymentOpen(true);
  };

  const openEditPayment = (p: SupplierPaymentItem) => {
    setEditPayment(p);
    setEditAmount(String(p.amount ?? ''));
    setEditMethod(p.paymentMethod ?? 'Cash');
    setEditDate(p.expenseDate ? String(p.expenseDate).slice(0, 10) : new Date().toISOString().slice(0, 10));
    setEditRef(p.referenceNumber ?? '');
    setEditNotes(p.notes ?? '');
    setEditPaymentOpen(true);
  };

  const paymentItems = paymentsData?.items ?? [];
  const paymentsOutstanding = paymentsData?.supplier?.outstandingBalance ?? 0;
  const paymentSupplierName =
    paymentsData?.supplier?.name ??
    suppliers.find((s) => s.id === activePaymentsSupplierId)?.name ??
    lanwaSummary?.name ??
    'Supplier';
  const paymentOutstandingBalance =
    paymentsData?.supplier?.outstandingBalance ??
    suppliers.find((s) => s.id === activePaymentsSupplierId)?.outstandingBalance ??
    lanwaSummary?.outstandingBalance ??
    0;

  return (
    <PageTransition>
      <PageLayout
        title="Suppliers"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Inventory' },
          { label: 'Suppliers' },
        ]}
        actions={
          canCreate ? (
            <Button onClick={openAdd}>
              <Plus className="w-4 h-4 mr-2" />
              Add Supplier
            </Button>
          ) : null
        }
      >
        {lanwaSummary && (
          <Card className="mb-6 border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-card">
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-2">
              <div>
                <CardTitle className="text-foreground flex items-center gap-2">
                  <Banknote className="w-5 h-5 text-amber-600" />
                  {lanwaSummary.name}
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Primary cement supplier — outstanding updates when GRNs are completed
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">Payable</p>
                <p className="text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {formatAmount(lanwaSummary.outstandingBalance)}
                </p>
                {canUpdate && Number(lanwaSummary.outstandingBalance) > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => openRecordPayment(lanwaSummary.id)}
                  >
                    Record payment
                  </Button>
                )}
              </div>
            </CardHeader>
          </Card>
        )}

        <Card className="mb-6 border-border bg-card">
          <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-2">
            <div>
              <CardTitle className="text-foreground flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-600" />
                Supplier payments
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Record and update payments against supplier outstanding balances
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Select
                value={activePaymentsSupplierId ? String(activePaymentsSupplierId) : undefined}
                onValueChange={(v) => setPaymentsSupplierId(Number(v))}
              >
                <SelectTrigger className="w-[220px] border-border bg-background text-foreground">
                  <SelectValue placeholder="Select supplier" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                    </SelectItem>
                  ))}
                  {lanwaSummary && !suppliers.some((s) => s.id === lanwaSummary.id) && (
                    <SelectItem value={String(lanwaSummary.id)}>
                      {lanwaSummary.name}
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
              {canUpdate && activePaymentsSupplierId && (
                <Button size="sm" onClick={() => openRecordPayment(activePaymentsSupplierId)}>
                  <Banknote className="w-4 h-4 mr-2" />
                  Record payment
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {activePaymentsSupplierId ? (
              <>
                <p className="text-sm text-muted-foreground mb-4">
                  Outstanding for{' '}
                  <span className="font-medium text-foreground">
                    {paymentsData?.supplier?.name ?? '—'}
                  </span>
                  :{' '}
                  <span className="tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                    {formatAmount(paymentsOutstanding)}
                  </span>
                </p>
                {paymentsLoading ? (
                  <TableSkeleton rows={3} cols={5} />
                ) : paymentItems.length === 0 ? (
                  <p className="py-6 text-center text-muted-foreground">
                    No payments recorded yet for this supplier.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Date</TableHead>
                        <TableHead className="text-muted-foreground">Amount</TableHead>
                        <TableHead className="text-muted-foreground">Method</TableHead>
                        <TableHead className="text-muted-foreground">Reference</TableHead>
                        <TableHead className="text-muted-foreground">Notes</TableHead>
                        {canUpdate && (
                          <TableHead className="w-[80px] text-muted-foreground">Edit</TableHead>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentItems.map((p) => (
                        <TableRow key={p.id} className="border-border hover:bg-muted/50">
                          <TableCell className="text-foreground">
                            {p.expenseDate ? String(p.expenseDate).slice(0, 10) : '—'}
                          </TableCell>
                          <TableCell className="tabular-nums font-medium text-foreground">
                            {formatAmount(p.amount)}
                          </TableCell>
                          <TableCell className="text-foreground">{p.paymentMethod ?? '—'}</TableCell>
                          <TableCell className="text-foreground">{p.referenceNumber ?? '—'}</TableCell>
                          <TableCell className="text-foreground max-w-[200px] truncate">
                            {p.notes ?? '—'}
                          </TableCell>
                          {canUpdate && (
                            <TableCell>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEditPayment(p)}
                                className="text-foreground hover:bg-muted"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </>
            ) : (
              <p className="py-6 text-center text-muted-foreground">Loading supplier…</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 gap-4">
            <CardTitle className="text-foreground">Supplier list</CardTitle>
            <Input
              placeholder="Search by name or category..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="max-w-sm border-border bg-background text-foreground placeholder:text-muted-foreground"
            />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={5} cols={6} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">Name</TableHead>
                    <TableHead className="text-muted-foreground">Contact Person</TableHead>
                    <TableHead className="text-muted-foreground">Phone</TableHead>
                    <TableHead className="text-muted-foreground">Email</TableHead>
                    <TableHead className="text-muted-foreground">Category</TableHead>
                    <TableHead className="text-right text-muted-foreground">Outstanding</TableHead>
                    <TableHead className="w-[180px] text-muted-foreground">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <AnimatePresence mode="popLayout">
                    {suppliers.map((s, i) => (
                      <MotionTableRow
                        key={s.id}
                        layout
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.2, delay: i * 0.02 }}
                        className="border-border hover:bg-muted/50"
                      >
                        <TableCell className="font-medium text-foreground">{s.name}</TableCell>
                        <TableCell className="text-foreground">{s.contactPerson ?? '—'}</TableCell>
                        <TableCell className="text-foreground">{s.phone ?? '—'}</TableCell>
                        <TableCell className="text-foreground">{s.email ?? '—'}</TableCell>
                        <TableCell className="text-foreground">{s.category ?? '—'}</TableCell>
                        <TableCell className="text-right tabular-nums font-medium text-foreground">
                          {Number(s.outstandingBalance || 0) > 0
                            ? formatAmount(s.outstandingBalance)
                            : '—'}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setHistorySupplier(s)}
                              className="text-foreground hover:bg-muted"
                              title="View PO history"
                            >
                              <History className="w-4 h-4 mr-1" />
                              View History
                            </Button>
                            {canUpdate && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => openEdit(s)}
                                className="text-foreground hover:bg-muted"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-destructive hover:bg-destructive/10"
                                onClick={() => handleDelete(s)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </MotionTableRow>
                    ))}
                  </AnimatePresence>
                </TableBody>
              </Table>
            )}
            {!isLoading && suppliers.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">No suppliers found.</p>
            )}
            <TablePagination
              page={page}
              pageSize={pageSize}
              totalItems={listData?.total ?? 0}
              onPageChange={setPage}
              onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
            />
          </CardContent>
        </Card>

        <AnimatePresence>
          {dialogOpen && (
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogContent
                className="bg-background border-border text-foreground sm:max-w-md"
                onPointerDownOutside={(e) => e.preventDefault()}
                onEscapeKeyDown={() => setDialogOpen(false)}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                >
                  <DialogHeader>
                    <DialogTitle className="text-foreground">
                      {editingSupplier ? 'Edit Supplier' : 'Add Supplier'}
                    </DialogTitle>
                  </DialogHeader>
                  <form onSubmit={onSubmit} className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="name" className="text-foreground">Name *</Label>
                      <Input
                        id="name"
                        {...form.register('name')}
                        className="border-border bg-background text-foreground"
                        placeholder="Supplier name"
                      />
                      {form.formState.errors.name && (
                        <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                      )}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="contactPerson" className="text-foreground">Contact Person</Label>
                      <Input
                        id="contactPerson"
                        {...form.register('contactPerson')}
                        className="border-border bg-background text-foreground"
                        placeholder="Contact name"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="phone" className="text-foreground">Phone</Label>
                      <Input
                        id="phone"
                        {...form.register('phone')}
                        className="border-border bg-background text-foreground"
                        placeholder="Phone"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="email" className="text-foreground">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        {...form.register('email')}
                        className="border-border bg-background text-foreground"
                        placeholder="Email"
                      />
                      {form.formState.errors.email && (
                        <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
                      )}
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="category" className="text-foreground">Category</Label>
                      <Input
                        id="category"
                        {...form.register('category')}
                        className="border-border bg-background text-foreground"
                        placeholder="e.g. Beverages, FMCG"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="address" className="text-foreground">Address</Label>
                      <Input
                        id="address"
                        {...form.register('address')}
                        className="border-border bg-background text-foreground"
                        placeholder="Address"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="defaultTaxInfo" className="text-foreground">Default Tax Info</Label>
                      <Input
                        id="defaultTaxInfo"
                        {...form.register('defaultTaxInfo')}
                        className="border-border bg-background text-foreground"
                        placeholder="Tax ID / VAT"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="terms" className="text-foreground">Terms</Label>
                      <Textarea
                        id="terms"
                        {...form.register('terms')}
                        className="min-h-[80px] border-border bg-background text-foreground"
                        placeholder="Payment or delivery terms"
                      />
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                      <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        disabled={createMutation.isPending || updateMutation.isPending}
                      >
                        {editingSupplier ? 'Update' : 'Create'}
                      </Button>
                    </DialogFooter>
                  </form>
                </motion.div>
              </DialogContent>
            </Dialog>
          )}
        </AnimatePresence>

        <RecordSupplierPaymentDialog
          supplierName={paymentSupplierName}
          outstandingBalance={paymentOutstandingBalance}
          isOpen={paymentOpen}
          onClose={() => setPaymentOpen(false)}
          onSubmit={(data) => recordPaymentMutation.mutate(data)}
          isSubmitting={recordPaymentMutation.isPending}
        />

        <Dialog open={editPaymentOpen} onOpenChange={setEditPaymentOpen}>
          <DialogContent className="bg-background border-border text-foreground sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Update payment</DialogTitle>
            </DialogHeader>
            <div className="grid gap-4 py-2">
              <div className="grid gap-2">
                <Label htmlFor="editAmount">Amount</Label>
                <Input
                  id="editAmount"
                  type="number"
                  min={0}
                  step="0.01"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="editDate">Payment date</Label>
                <Input
                  id="editDate"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="editMethod">Payment method</Label>
                <Select value={editMethod} onValueChange={setEditMethod}>
                  <SelectTrigger id="editMethod" className="border-border bg-background">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Bank">Bank</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="editRef">Reference</Label>
                <Input id="editRef" value={editRef} onChange={(e) => setEditRef(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="editNotes">Notes</Label>
                <Input id="editNotes" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditPaymentOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => updatePaymentMutation.mutate()}
                disabled={updatePaymentMutation.isPending || !(parseFloat(editAmount) > 0)}
              >
                Save changes
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Sheet open={!!historySupplier} onOpenChange={(open) => !open && setHistorySupplier(null)}>
          <SheetContent
            side="right"
            className="sm:max-w-md overflow-y-auto bg-background border-border text-foreground"
          >
            <SheetHeader>
              <SheetTitle className="text-foreground">
                PO History – {historySupplier?.name}
              </SheetTitle>
            </SheetHeader>
            <div className="py-4">
              {historyLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-12 rounded-lg bg-muted animate-pulse" />
                  ))}
                </div>
              ) : (historyPOs?.length ?? 0) === 0 ? (
                <p className="text-muted-foreground">No purchase orders for this supplier.</p>
              ) : (
                <ul className="space-y-2">
                  {(historyPOs ?? []).map((po: SupplierPOItem) => (
                    <li key={po.id}>
                      <a
                        href={`/admin/purchase-orders/${po.id}`}
                        className="block rounded-lg border border-border bg-card p-3 text-foreground hover:bg-muted/50 transition-colors"
                      >
                        <span className="font-mono font-medium">{po.orderNumber}</span>
                        <span className="ml-2 text-muted-foreground">
                          {po.warehouse?.name ?? '—'} · {po.status}
                        </span>
                        {po.orderDate && (
                          <span className="block text-sm text-muted-foreground mt-1">{po.orderDate}</span>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </SheetContent>
        </Sheet>
      </PageLayout>
    </PageTransition>
  );
}
