'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Package, ShoppingCart, Trash2, ArrowLeft, ArrowRight, Server, Receipt,
  MapPin, User, Search, Layers, CreditCard, Banknote, Building2, FileText,
  CheckCircle2, Printer, History, Pencil,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import Link from 'next/link';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { salesOrdersApi, productsApi } from '@/lib/api';
import type { ProductItem } from '@/lib/api/products';
import type { SalesOrderLineItem } from '@/lib/api/salesOrders';
import { toast } from 'sonner';
import { InvoicePdfViewerDialog } from '@/components/invoice-pdf-viewer-dialog';
import { BankSelect } from '@/components/ui/bank-select';
import { canActOnCheque, chequeActionDisabledMessage } from '@/lib/cheque';
import { MixedPaymentLinesForm } from '@/components/payments/mixed-payment-lines';
import {
  createPaymentLine,
  paymentLinesToPayload,
  validatePaymentLines,
  type PaymentLineInput,
} from '@/lib/payment-lines';

import { formatAmount } from '@/lib/format-amount';

function formatPrice(v: string | number) {
  return formatAmount(v);
}

function formatPaymentTypeLabel(type: string) {
  const labels: Record<string, string> = {
    CASH: 'Cash',
    BANK: 'Bank Transfer',
    ONLINE: 'Online',
    CHEQUE: 'Cheque',
    CHEQUE_RETURN: 'Cheque Return',
    MIXED: 'Mixed',
    PARTIAL: 'Partial',
    CREDIT: 'Credit',
  };
  return labels[type] || type;
}

type PaymentType = 'CASH' | 'BANK' | 'CREDIT' | 'CHEQUE';

const PAYMENT_TYPES: { value: PaymentType; label: string; icon: React.ReactNode; color: string }[] = [
  { value: 'CASH', label: 'Cash', icon: <Banknote className="w-5 h-5" />, color: 'emerald' },
  { value: 'BANK', label: 'Bank', icon: <Building2 className="w-5 h-5" />, color: 'blue' },
  { value: 'CREDIT', label: 'Credit', icon: <CreditCard className="w-5 h-5" />, color: 'violet' },
  { value: 'CHEQUE', label: 'Cheque', icon: <FileText className="w-5 h-5" />, color: 'amber' },
];

const colorMap: Record<string, string> = {
  emerald: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-400',
  blue: 'border-blue-500/60 bg-blue-500/10 text-blue-400',
  violet: 'border-violet-500/60 bg-violet-500/10 text-violet-400',
  amber: 'border-amber-500/60 bg-amber-500/10 text-amber-400',
};

export default function SalesOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const orderId = Number(params.id);

  const [productDialogOpen, setProductDialogOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<ProductItem | null>(null);
  const [addQty, setAddQty] = useState('1');
  const [addUnitPrice, setAddUnitPrice] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Payment dialog state
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [paymentDialogMode, setPaymentDialogMode] = useState<'CONFIRM' | 'SETTLE'>('CONFIRM');
  const [selectedPayment, setSelectedPayment] = useState<PaymentType | null>(null);
  const [chequeNumber, setChequeNumber] = useState('');
  const [chequeDate, setChequeDate] = useState('');
  const [bank, setBank] = useState('');
  const [paymentLines, setPaymentLines] = useState<PaymentLineInput[]>([createPaymentLine()]);

  // Print dialog state
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfInvoiceNo, setPdfInvoiceNo] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);

  // Edit invoice details dialog
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editInvoiceNo, setEditInvoiceNo] = useState('');
  const [editDoNumber, setEditDoNumber] = useState('');

  async function handlePrintInvoice() {
    if (Number.isNaN(orderId)) return;
    setPdfLoading(true);
    setPdfModalOpen(true);
    setPdfBlob(null);
    setPdfInvoiceNo(order?.invoiceNo ?? `#${orderId}`);
    try {
      const blob = await salesOrdersApi.fetchInvoicePDF(orderId);
      const text = await blob.text();
      const htmlBlob = new Blob([text], { type: 'text/html' });
      setPdfBlob(htmlBlob);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load invoice print view');
      setPdfModalOpen(false);
    } finally {
      setPdfLoading(false);
    }
  }

  const { data: order, isLoading: orderLoading } = useQuery({
    queryKey: ['sales-orders', orderId],
    queryFn: () => salesOrdersApi.getById(orderId),
    enabled: !Number.isNaN(orderId),
  });

  const { data: productsData, isLoading: productsLoading } = useQuery({
    queryKey: ['products', 'list', 'all'],
    queryFn: () => productsApi.list({ limit: 200 }),
    enabled: !Number.isNaN(orderId),
  });

  const { data: availability, isLoading: availabilityLoading } = useQuery({
    queryKey: ['sales-orders', 'availability', order?.warehouseId, selectedProduct?.id],
    queryFn: () =>
      order?.warehouseId != null && selectedProduct?.id != null
        ? salesOrdersApi.availability({ warehouseId: order.warehouseId, productId: selectedProduct.id })
        : Promise.resolve(null),
    enabled: !!order?.warehouseId && !!selectedProduct?.id && productDialogOpen,
  });

  const addLineMutation = useMutation({
    mutationFn: (payload: { productId: number; quantity: number; unitPrice: number }) =>
      salesOrdersApi.addLine(orderId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders', 'availability'] });
      setProductDialogOpen(false);
      setSelectedProduct(null);
      setAddQty('1');
      toast.success('Successfully added to invoice');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to add'),
  });

  const removeLineMutation = useMutation({
    mutationFn: (lineId: number) => salesOrdersApi.removeLine(orderId, lineId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders', 'availability'] });
      toast.success('Removed item from invoice');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to remove'),
  });

  const confirmMutation = useMutation({
    mutationFn: (payment: { paymentType: string; chequeNumber?: string; chequeDate?: string; bank?: string }) =>
      salesOrdersApi.confirm(orderId, payment),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      setPaymentDialogOpen(false);
      resetPaymentForm();
      toast.success('Sales invoice confirmed successfully');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to confirm invoice'),
  });

  const settleMutation = useMutation({
    mutationFn: (payment: { payments: ReturnType<typeof paymentLinesToPayload> }) =>
      salesOrdersApi.settle(orderId, payment),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      setPaymentDialogOpen(false);
      resetPaymentForm();
      toast.success('Payment settled successfully');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to settle payment'),
  });

  const updateChequeMutation = useMutation({
    mutationFn: (status: string) => salesOrdersApi.updateChequeStatus(orderId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      queryClient.invalidateQueries({ queryKey: ['payment-stats'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'payment-stats'] });
      queryClient.invalidateQueries({ queryKey: ['cheques'] });
      toast.success('Cheque status updated successfully');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update cheque status'),
  });

  const updateDetailsMutation = useMutation({
    mutationFn: (data: { invoiceNo?: string; doNumber?: string | null }) =>
      salesOrdersApi.updateDetails(orderId, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders', orderId] });
      setEditDialogOpen(false);
      toast.success('Invoice details updated');
      if (updated?.invoiceNo) {
        setPdfInvoiceNo(updated.invoiceNo);
      }
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update invoice details'),
  });

  const allProducts = productsData?.items ?? [];
  const products = allProducts.filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()));

  const lines = order?.lines ?? [];
  const available = availability && typeof availability === 'object' && 'available' in availability
    ? (availability as { productId: number; available: number }).available
    : 0;
  const canEdit = order?.status === 'PENDING';

  const productIds = products.map((p) => p.id);
  const { data: availabilityMap } = useQuery({
    queryKey: ['sales-orders', 'availability', order?.warehouseId, productIds.join(',')],
    queryFn: () =>
      order?.warehouseId != null && productIds.length > 0
        ? salesOrdersApi.availability({ warehouseId: order.warehouseId, productIds })
        : Promise.resolve(null),
    enabled: !!order?.warehouseId && productIds.length > 0 && canEdit,
  });

  const getAvailableQty = (productId: number): number | undefined => {
    if (availabilityMap == null || typeof availabilityMap !== 'object') return undefined;
    const map = availabilityMap as Record<string, number>;
    const v = map[productId] ?? map[String(productId)];
    return typeof v === 'number' ? v : undefined;
  };

  const totalAmount = lines.reduce((sum, l) => sum + Number(l.quantity) * Number(l.unitPrice || 0), 0);
  const totalItems = lines.reduce((sum, l) => sum + Number(l.quantity), 0);
  const paidAmount = Number(order?.paidAmount || 0);
  const outstandingAmount = Math.max(0, totalAmount - paidAmount);
  const orderPayments = [...(order?.payments ?? [])]
    .filter((p) => Number(p.amount) !== 0)
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  function openAddProductDialog(product: ProductItem) {
    setSelectedProduct(product);
    setAddQty('1');
    setAddUnitPrice(String(product.selling ?? product.mrp ?? 0));
    setProductDialogOpen(true);
  }

  function handleAddLine() {
    if (!selectedProduct) return;
    const qty = parseInt(addQty, 10);
    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error('Quantity must be greater than 0');
      return;
    }
    if (qty > available) {
      toast.error(`Quantity cannot exceed available stock (${available})`);
      return;
    }
    const price = Number(addUnitPrice);
    if (Number.isNaN(price) || price < 0 || addUnitPrice.trim() === '') {
      toast.error('Invalid unit price');
      return;
    }
    addLineMutation.mutate({ productId: selectedProduct.id, quantity: qty, unitPrice: price });
  }

  function resetPaymentForm() {
    setSelectedPayment(null);
    setChequeNumber('');
    setChequeDate('');
    setBank('');
    setPaymentLines([createPaymentLine()]);
  }

  function getOutstandingAmount() {
    return outstandingAmount;
  }

  function handleOpenPaymentDialog(mode: 'CONFIRM' | 'SETTLE' = 'CONFIRM') {
    if (mode === 'CONFIRM' && order) {
      // Pre-fill from order if it was already set by Ref agent
      setSelectedPayment((order.paymentType as any) || null);
      setChequeNumber(order.chequeNumber || '');
      setChequeDate(order.chequeDate ? new Date(order.chequeDate).toISOString().split('T')[0] : '');
      setBank(order.bank || '');
    } else {
      resetPaymentForm();
      const outstanding = Math.max(0, totalAmount - Number(order?.paidAmount || 0));
      setPaymentLines([createPaymentLine({ amount: outstanding > 0 ? outstanding.toString() : '' })]);
    }
    setPaymentDialogMode(mode);
    setPaymentDialogOpen(true);
  }

  function handleOpenEditDialog() {
    if (!order) return;
    setEditInvoiceNo(order.invoiceNo || '');
    setEditDoNumber(order.doNumber || '');
    setEditDialogOpen(true);
  }

  function handleSaveInvoiceDetails() {
    const invoiceNo = editInvoiceNo.trim();
    if (!invoiceNo) {
      toast.error('Invoice number is required');
      return;
    }
    updateDetailsMutation.mutate({
      invoiceNo,
      doNumber: editDoNumber.trim() || null,
    });
  }

  function handleConfirmPayment() {
    if (paymentDialogMode === 'SETTLE') {
      const validationError = validatePaymentLines(paymentLines);
      if (validationError) {
        toast.error(validationError);
        return;
      }
      settleMutation.mutate({ payments: paymentLinesToPayload(paymentLines) });
      return;
    }
    if (!selectedPayment) {
      toast.error('Please select a payment type');
      return;
    }
    if (selectedPayment === 'CHEQUE') {
      if (!bank.trim()) {
        toast.error('Please enter the bank name');
        return;
      }
      if (!chequeNumber.trim()) {
        toast.error('Please enter the cheque number');
        return;
      }
      if (!chequeDate) {
        toast.error('Please select the cheque date');
        return;
      }
    }
    confirmMutation.mutate({
      paymentType: selectedPayment,
      chequeNumber: selectedPayment === 'CHEQUE' ? chequeNumber.trim() : undefined,
      chequeDate: selectedPayment === 'CHEQUE' ? chequeDate : undefined,
      bank: ['CHEQUE', 'BANK'].includes(selectedPayment) ? bank.trim() : undefined,
    });
  }

  if (Number.isNaN(orderId)) {
    return (
      <PageTransition>
        <div className="max-w-7xl mx-auto">
          <div className="flex h-[50vh] flex-col items-center justify-center p-8 text-center bg-card/50 rounded-3xl border border-white/5 backdrop-blur-xl">
            <Receipt className="w-16 h-16 text-muted-foreground/50 mb-4" />
            <h2 className="text-xl font-bold">Invalid Invoice ID</h2>
            <p className="text-muted-foreground mt-2 max-w-sm">The sales invoice you are looking for does not exist or the ID is malformed.</p>
            <Button className="mt-6" asChild><Link href="/admin/sales-orders">Go Back</Link></Button>
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="max-w-7xl mx-auto space-y-6 pb-32">
        {/* Modern Header Section */}
        <div className="flex flex-col md:flex-row gap-4 items-start md:items-end justify-between">
          <div>
            <Link href="/admin/sales-orders" className="inline-flex items-center text-sm font-medium text-primary hover:text-primary/80 transition-colors mb-2">
              <ArrowLeft className="w-4 h-4 mr-1" /> Back to Sales Invoices
            </Link>
            <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-foreground to-foreground/70">
              {order ? `Sales Invoice ${order.invoiceNo}` : 'Loading Invoice...'}
            </h1>
            {order?.doNumber && (
              <p className="text-sm text-muted-foreground mt-1">
                DO No: <span className="font-semibold text-foreground">{order.doNumber}</span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {order && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleOpenEditDialog}
                className="h-9 px-4 rounded-xl border border-border/60 hover:bg-muted/50 text-sm font-semibold flex items-center gap-2 shadow-sm transition-colors duration-200"
              >
                <Pencil className="w-4 h-4 text-primary" />
                <span>Edit</span>
              </Button>
            )}
            {order && (
              <Button
                size="sm"
                variant="outline"
                onClick={handlePrintInvoice}
                className="h-9 px-4 rounded-xl border border-border/60 hover:bg-muted/50 text-sm font-semibold flex items-center gap-2 shadow-sm transition-colors duration-200"
              >
                <Printer className="w-4 h-4 text-primary" />
                <span>Print Invoice</span>
              </Button>
            )}
            
            {order && <span className={`px-4 py-1.5 rounded-full text-sm font-bold shadow-sm ${order.status === 'CONFIRMED' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                order.status === 'REVOKED' ? 'bg-muted text-muted-foreground border border-border' :
                  'bg-amber-500/10 text-amber-500 border border-amber-500/20'
              }`}>
              {order.status}
            </span>}
            
            {order?.status === 'CONFIRMED' && (
              (order?.paymentType === 'CREDIT' || order?.paymentType === 'PARTIAL' || order?.chequeStatus === 'RETURNED')
              && getOutstandingAmount() > 0
            ) && (
              <Button size="sm" onClick={() => handleOpenPaymentDialog('SETTLE')} className="bg-primary hover:bg-primary/90 text-white rounded-lg shadow-sm">
                <CreditCard className="w-4 h-4 mr-2" />
                Settle Payment
              </Button>
            )}

            {order?.status === 'CONFIRMED' && order?.paymentType === 'CHEQUE' && order?.chequeStatus === 'PENDING' && (() => {
              const canAct = canActOnCheque(order.chequeDate);
              const disabledMsg = chequeActionDisabledMessage(order.chequeDate);
              const onChequeAction = (status: 'CASHED' | 'RETURNED') => {
                if (!canAct) {
                  toast.error(disabledMsg);
                  return;
                }
                updateChequeMutation.mutate(status);
              };
              return (
                <div className="flex flex-col items-end gap-1">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => onChequeAction('CASHED')}
                      disabled={updateChequeMutation.isPending || !canAct}
                      title={!canAct ? disabledMsg : undefined}
                      className="bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg shadow-sm disabled:opacity-40"
                    >
                      <Banknote className="w-4 h-4 mr-2" /> Mark as Cashed
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => onChequeAction('RETURNED')}
                      disabled={updateChequeMutation.isPending || !canAct}
                      title={!canAct ? disabledMsg : undefined}
                      className="rounded-lg shadow-sm disabled:opacity-40"
                    >
                      <ArrowLeft className="w-4 h-4 mr-2" /> Mark as Returned
                    </Button>
                  </div>
                  {!canAct && (
                    <p className="text-[10px] text-muted-foreground max-w-[220px] text-right">{disabledMsg}</p>
                  )}
                </div>
              );
            })()}

          </div>
        </div>

        {orderLoading ? (
          <TableSkeleton rows={4} cols={4} />
        ) : !order ? (
          <div className="flex h-[30vh] items-center justify-center bg-card/50 rounded-3xl border border-white/5 backdrop-blur-xl">
            <p className="text-muted-foreground font-medium">Sales invoice not found.</p>
          </div>
        ) : (
          <>
            {(order.paymentType === 'CHEQUE' || order.chequeStatus === 'RETURNED') && (
              <div className={`p-4 mb-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between border shadow-sm ${order.chequeStatus === 'CASHED' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' : order.chequeStatus === 'RETURNED' ? 'bg-destructive/10 border-destructive/20 text-destructive' : 'bg-amber-500/10 border-amber-500/20 text-amber-600'}`}>
                <div className="flex items-center gap-3">
                  <div className="bg-background/80 p-3 rounded-xl shadow-sm">
                    <FileText className="w-8 h-8 opacity-80" />
                  </div>
                  <div>
                    <p className="font-bold text-lg">Cheque No: <span className="font-mono">{order.chequeNumber}</span></p>
                    <p className="text-sm font-medium opacity-80">Date: {order.chequeDate}</p>
                    <p className="text-[10px] font-bold uppercase tracking-wider opacity-60 mt-1">Bank: {order.bank || 'N/A'}</p>
                  </div>
                </div>
                <div className="mt-4 md:mt-0 font-black uppercase tracking-widest px-4 py-2 rounded-xl bg-background border border-border shadow-sm text-sm">
                  {order.chequeStatus || 'PENDING'}
                </div>
              </div>
            )}
            {/* Invoice Meta Data */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-card border border-border hover:shadow-lg transition-all flex gap-4 items-center">
                <div className="w-12 h-12 rounded-xl bg-violet-500/10 flex items-center justify-center text-violet-500 flex-shrink-0">
                  <Receipt className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Invoice No</p>
                  <p className="font-bold text-foreground">{order.invoiceNo}</p>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-card border border-border hover:shadow-lg transition-all flex gap-4 items-center">
                <div className="w-12 h-12 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500 flex-shrink-0">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">DO Number</p>
                  <p className="font-bold text-foreground">{order.doNumber || '—'}</p>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-card border border-border hover:shadow-lg transition-all flex gap-4 items-center">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
                  <User className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Client / Customer</p>
                  <p className="font-bold text-foreground">{order.customer?.name ?? 'Unknown Client'}</p>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-card border border-border hover:shadow-lg transition-all flex gap-4 items-center">
                <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-500 flex-shrink-0">
                  <MapPin className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Assigned Route</p>
                  <p className="font-bold text-foreground">{order.route?.name ?? 'Unassigned Route'}</p>
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-card border border-border hover:shadow-lg transition-all flex gap-4 items-center">
                <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 flex-shrink-0">
                  <Server className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Provisioning Hub</p>
                  <p className="font-bold text-foreground">{order.warehouse?.name || 'Default Server Room'}</p>
                </div>
              </div>
            </div>

            {order.status === 'CONFIRMED' && (
              <div className="mt-6 space-y-4">
                <div className="p-5 rounded-2xl bg-card border border-border shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                    <div>
                      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-1">Payment Status</p>
                      <p className="font-bold text-lg text-foreground">{formatPaymentTypeLabel(order.paymentType || 'N/A')}</p>
                    </div>
                    <div className="grid grid-cols-3 gap-3 sm:gap-6 text-right">
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Invoice Total</p>
                        <p className="font-bold text-foreground">{formatPrice(totalAmount)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Paid</p>
                        <p className="font-bold text-emerald-600">{formatPrice(paidAmount)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Balance</p>
                        <p className={`font-bold ${outstandingAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                          {formatPrice(outstandingAmount)}
                        </p>
                      </div>
                    </div>
                  </div>

                  {orderPayments.length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-3 flex items-center gap-2">
                        <History className="w-3.5 h-3.5 text-primary" />
                        Payment Breakdown
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-border/60">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-border/60 bg-muted/30 text-left">
                              <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Date</th>
                              <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Method</th>
                              <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Details</th>
                              <th className="px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {orderPayments.map((payment) => {
                              const amount = Number(payment.amount);
                              const isNegative = amount < 0;
                              const details = payment.paymentType === 'CHEQUE' || payment.paymentType === 'CHEQUE_RETURN'
                                ? [payment.bank, payment.chequeNumber ? `#${payment.chequeNumber}` : null, payment.chequeDate].filter(Boolean).join(' • ')
                                : payment.paymentType === 'BANK' || payment.paymentType === 'ONLINE'
                                  ? payment.bank || payment.notes || '—'
                                  : payment.notes || '—';
                              return (
                                <tr key={payment.id} className="border-b border-border/40 last:border-0">
                                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                                    {new Date(payment.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                                  </td>
                                  <td className="px-4 py-3 font-semibold text-xs uppercase tracking-wide">
                                    {formatPaymentTypeLabel(payment.paymentType)}
                                  </td>
                                  <td className="px-4 py-3 text-xs text-muted-foreground">{details}</td>
                                  <td className={`px-4 py-3 text-right font-bold whitespace-nowrap ${isNegative ? 'text-destructive' : 'text-emerald-600'}`}>
                                    {isNegative ? '−' : ''}{formatPrice(Math.abs(amount))}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Main Layout Grid */}
            <div className="grid lg:grid-cols-12 gap-6 items-start mt-8">

              {/* Product Catalog (Left side on desktop if editing) */}
              {canEdit && (
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between bg-card p-4 rounded-2xl border border-border shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-500">
                        <Package className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="font-bold text-foreground">Available Services</h2>
                        <p className="text-xs text-muted-foreground">Select packages to invoice</p>
                      </div>
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        placeholder="Search packages..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="pl-9 bg-background/50 border-border/50 rounded-xl w-full"
                      />
                    </div>
                  </div>

                  <div className="bg-card/50 backdrop-blur-sm border border-border/50 rounded-2xl p-4 min-h-[400px]">
                    {productsLoading ? (
                      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                          <div key={i} className="h-32 rounded-xl bg-muted/50 animate-pulse border border-border/50" />
                        ))}
                      </div>
                    ) : products.length > 0 ? (
                      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                        {products.map((product, idx) => (
                          <motion.div
                            key={product.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: idx * 0.05 }}
                          >
                            <div
                              onClick={() => openAddProductDialog(product)}
                              className="group cursor-pointer bg-background hover:bg-primary/5 active:bg-primary/10 border border-border/60 hover:border-primary/40 rounded-xl p-4 transition-all duration-200 shadow-sm hover:shadow-md"
                            >
                              <div className="flex justify-between items-start mb-2">
                                <div className="font-semibold text-sm line-clamp-2 text-foreground group-hover:text-primary transition-colors">
                                  {product.name}
                                </div>
                              </div>
                              <div className="flex items-center justify-between mt-4">
                                <span className="font-bold text-primary">
                                  {formatPrice(product.selling ?? product.mrp ?? 0)}
                                </span>
                                <span className="text-xs bg-muted text-muted-foreground px-2 py-1 rounded-md font-medium">
                                  Qty: {getAvailableQty(product.id) ?? '...'}
                                </span>
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-48 text-center text-muted-foreground">
                        <Layers className="w-12 h-12 mb-3 opacity-20" />
                        <p>No services or packages found matching &quot;{searchQuery}&quot;</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Order Lines (Right side or full width) */}
              <div className={canEdit ? 'lg:col-span-5' : 'lg:col-span-12'}>
                <div className="bg-card glass border border-border rounded-2xl shadow-xl overflow-hidden sticky top-8">
                  <div className="p-5 border-b border-border/50 flex items-center justify-between bg-muted/20">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                        <ShoppingCart className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="font-bold text-foreground">Invoice Lines</h2>
                        <p className="text-xs text-muted-foreground">{lines.length} service(s) selected</p>
                      </div>
                    </div>
                  </div>

                  <div className="p-0">
                    {lines.length === 0 ? (
                      <div className="p-8 text-center text-muted-foreground flex flex-col items-center">
                        <ShoppingCart className="w-12 h-12 opacity-20 mb-3" />
                        <p>No items in this invoice yet.</p>
                        {canEdit && <p className="text-xs mt-1">Select packages from the catalog to add them.</p>}
                      </div>
                    ) : (
                      <div className="flex flex-col max-h-[500px] overflow-y-auto">
                        <AnimatePresence initial={false}>
                          {lines.map((line: SalesOrderLineItem) => (
                            <motion.div
                              key={line.id}
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              className="border-b border-border/30 p-4 hover:bg-muted/20 transition-colors flex flex-col gap-2"
                            >
                              <div className="flex justify-between items-start">
                                <div className="font-semibold text-sm text-foreground">
                                  {line.product?.name ?? line.productId}
                                </div>
                                {canEdit && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive hover:bg-destructive/10 -mt-1 -mr-1"
                                    onClick={() => removeLineMutation.mutate(line.id)}
                                    disabled={removeLineMutation.isPending}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                              <div className="flex justify-between items-center text-sm">
                                <div className="text-muted-foreground flex items-center gap-2">
                                  <span>{line.quantity}x</span>
                                  <span>{formatPrice(line.unitPrice ?? 0)}</span>
                                </div>
                                <div className="font-bold text-primary">
                                  {formatPrice(Number(line.quantity) * Number(line.unitPrice ?? 0))}
                                </div>
                              </div>
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>

                  {/* Summary Footer built into the card for non-edit mode or desktop view */}
                  {!canEdit && lines.length > 0 && (
                    <div className="p-5 bg-muted/10 border-t border-border/50 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="font-medium text-muted-foreground uppercase tracking-wider text-xs">Total Amount</span>
                        <span className="text-2xl font-extrabold text-foreground">{formatPrice(totalAmount)}</span>
                      </div>
                      {order.status === 'CONFIRMED' && (
                        <>
                          <div className="flex justify-between items-center text-sm">
                            <span className="text-muted-foreground">Paid</span>
                            <span className="font-bold text-emerald-600">{formatPrice(paidAmount)}</span>
                          </div>
                          <div className="flex justify-between items-center text-sm pt-1 border-t border-border/40">
                            <span className="font-medium text-muted-foreground uppercase tracking-wider text-xs">Balance Due</span>
                            <span className={`font-bold ${outstandingAmount > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                              {formatPrice(outstandingAmount)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* Floating Action Bar (Checkout) */}
        {canEdit && lines.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            className="fixed bottom-6 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none"
          >
            <div className="glass max-w-2xl w-full rounded-full p-2 pl-6 pr-2 shadow-2xl flex items-center justify-between border border-primary/20 pointer-events-auto bg-card/90">
              <div className="flex-1">
                <p className="text-xs text-muted-foreground uppercase tracking-widest font-bold mb-0.5">Grand Total</p>
                <div className="flex items-baseline gap-2">
                  <p className="text-xl sm:text-2xl font-extrabold text-primary">{formatPrice(totalAmount)}</p>
                  <p className="text-xs text-muted-foreground hidden sm:inline-block">({totalItems} items)</p>
                </div>
              </div>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  size="lg"
                  className="rounded-full px-8 h-12 bg-gradient-to-r from-primary to-blue-600 hover:from-primary hover:to-blue-500 shadow-lg shadow-primary/30"
                  onClick={() => handleOpenPaymentDialog('CONFIRM')}
                  disabled={confirmMutation.isPending}
                >
                  <span className="flex items-center text-md">Order Now <ArrowRight className="w-5 h-5 ml-2" /></span>
                </Button>
              </motion.div>
            </div>
          </motion.div>
        )}

        {/* Add Product Dialog */}
        <Dialog open={productDialogOpen} onOpenChange={setProductDialogOpen}>
          <DialogContent className="sm:max-w-md border-border/50 bg-card/95 backdrop-blur-xl rounded-2xl shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <Package className="w-5 h-5 text-primary" />
                Add Service to Invoice
              </DialogTitle>
              <DialogDescription>
                {selectedProduct?.name}
              </DialogDescription>
            </DialogHeader>
            <div className="py-2 space-y-6">
              <div className="flex justify-between items-center p-4 bg-primary/5 rounded-xl border border-primary/10">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Available Allocation</p>
                  <p className="text-2xl font-black text-foreground">
                    {availabilityLoading ? <span className="animate-pulse">...</span> : available}
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="add-price" className="text-sm font-semibold text-foreground">Unit Price (LKR)</Label>
                  <Input
                    id="add-price"
                    type="number"
                    step="0.01"
                    min={0}
                    value={addUnitPrice}
                    onChange={(e) => setAddUnitPrice(e.target.value)}
                    className="border-border/50 bg-background/50 h-14 text-xl px-4 rounded-xl font-bold focus:ring-primary/20 transition-all font-mono"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="add-qty" className="text-sm font-semibold text-foreground">Quantity to Invoice</Label>
                <div className="relative">
                  <Input
                    id="add-qty"
                    type="number"
                    min={1}
                    max={available}
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="border-border/50 bg-background/50 h-14 text-xl pl-4 pr-16 rounded-xl font-bold focus:ring-primary/20 transition-all"
                  />
                  <div className="absolute right-3 top-1/2 -translate-y-1/2 flex gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setAddQty(String(Math.max(1, parseInt(addQty || '1') - 1)))}
                      className="h-8 w-8 rounded-lg"
                    >-</Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setAddQty(String(Math.min(available, parseInt(addQty || '1') + 1)))}
                      className="h-8 w-8 rounded-lg"
                    >+</Button>
                  </div>
                </div>
                {!availabilityLoading && available < 1 && (
                  <p className="text-sm font-medium text-destructive mt-2 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-destructive inline-block" /> Insufficient allocation available.
                  </p>
                )}
                </div>
              </div>
            </div>
            <DialogFooter className="mt-2">
              <Button variant="ghost" onClick={() => setProductDialogOpen(false)} className="rounded-xl h-12 hover:bg-muted/50">
                Cancel
              </Button>
              <Button
                onClick={handleAddLine}
                className="rounded-xl h-12 px-6 bg-primary hover:bg-primary/90 text-white shadow-lg shadow-primary/20"
                disabled={
                  addLineMutation.isPending ||
                  availabilityLoading ||
                  available < 1 ||
                  !(parseInt(addQty, 10) > 0 && parseInt(addQty, 10) <= available)
                }
              >
                {addLineMutation.isPending ? 'Adding...' : 'Confirm Addition'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Payment Type Dialog */}
        <Dialog open={paymentDialogOpen} onOpenChange={(o) => { if (!o) { setPaymentDialogOpen(false); resetPaymentForm(); } }}>
          <DialogContent className="sm:max-w-md w-[95%] border-border/50 bg-card/95 backdrop-blur-xl rounded-2xl shadow-2xl overflow-hidden p-0">
            <div className="flex flex-col max-h-[90vh]">
            <DialogHeader className="px-6 pt-6 pb-0 shrink-0">
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-primary" />
                {paymentDialogMode === 'SETTLE' ? 'Settle Outstanding' : 'Select Payment Type'}
              </DialogTitle>
              <DialogDescription>
                {paymentDialogMode === 'SETTLE'
                  ? 'Add one or more payment methods to settle this invoice.'
                  : 'Choose how this invoice is being paid before confirming the order.'}
              </DialogDescription>
            </DialogHeader>

            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4 custom-scrollbar">
              {/* Total Summary */}
              <div className="flex items-center justify-between p-4 rounded-xl bg-primary/5 border border-primary/15">
                <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  {paymentDialogMode === 'SETTLE' ? 'Outstanding Balance' : 'Invoice Total'}
                </span>
                <span className="text-xl font-extrabold text-primary">
                  {formatPrice(paymentDialogMode === 'SETTLE' ? getOutstandingAmount() : totalAmount)}
                </span>
              </div>

              {paymentDialogMode === 'SETTLE' ? (
                <MixedPaymentLinesForm
                  lines={paymentLines}
                  onChange={setPaymentLines}
                  selectedOutstanding={getOutstandingAmount()}
                />
              ) : (
              <>
              {/* Payment Type Grid */}
              <div className="grid grid-cols-2 gap-3">
                {PAYMENT_TYPES.map((pt) => {
                  const isSelected = selectedPayment === pt.value;
                  const colorCls = isSelected ? colorMap[pt.color] : 'border-border/50 bg-background/50 text-muted-foreground hover:bg-muted/30';
                  return (
                    <button
                      key={pt.value}
                      type="button"
                      onClick={() => setSelectedPayment(pt.value)}
                      className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all duration-200 font-semibold cursor-pointer ${colorCls}`}
                    >
                      {pt.icon}
                      <span className="text-sm">{pt.label}</span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 mt-1" />}
                    </button>
                  );
                })}
              </div>

              {/* Cheque/Bank Fields — only when CHEQUE or BANK is selected */}
              <AnimatePresence>
                {['CHEQUE', 'BANK'].includes(selectedPayment as string) && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-3 overflow-hidden"
                  >
                    <div className="space-y-2">
                      <Label htmlFor="bank-name" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Bank {selectedPayment === 'CHEQUE' && <span className="text-destructive">*</span>}
                      </Label>
                      <BankSelect
                        id="bank-name"
                        value={bank}
                        onValueChange={setBank}
                        placeholder="Search bank..."
                        className="h-11 rounded-xl bg-background/50 border-border/50"
                      />
                    </div>
                    {selectedPayment === 'CHEQUE' && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="cheque-number" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Cheque Number <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="cheque-number"
                            type="text"
                            placeholder="e.g. 0012345"
                            value={chequeNumber}
                            onChange={(e) => setChequeNumber(e.target.value)}
                            className="border-border/50 bg-background/50 h-11 rounded-xl focus:ring-primary/20"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="cheque-date" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Cheque Date <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="cheque-date"
                            type="date"
                            value={chequeDate}
                            onChange={(e) => setChequeDate(e.target.value)}
                            className="border-border/50 bg-background/50 h-11 rounded-xl focus:ring-primary/20"
                          />
                        </div>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              </>
              )}
            </div>

            <DialogFooter className="px-6 pb-6 pt-3 shrink-0 border-t border-border/50 gap-2">
              <Button
                variant="ghost"
                onClick={() => { setPaymentDialogOpen(false); resetPaymentForm(); }}
                className="rounded-xl h-11 hover:bg-muted/50"
              >
                Cancel
              </Button>
              <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                <Button
                  onClick={handleConfirmPayment}
                  disabled={confirmMutation.isPending || settleMutation.isPending || (paymentDialogMode !== 'SETTLE' && !selectedPayment)}
                  className="rounded-xl h-11 px-6 bg-gradient-to-r from-primary to-blue-600 hover:from-primary hover:to-blue-500 shadow-lg shadow-primary/20 text-white border-0"
                >
                  {confirmMutation.isPending || settleMutation.isPending ? (
                    <span className="flex items-center"><span className="w-4 h-4 border-2 border-white/50 border-t-white rounded-full animate-spin mr-2" />Processing...</span>
                  ) : paymentDialogMode === 'SETTLE' ? (
                    <span className="flex items-center">Settle Payment <CheckCircle2 className="w-4 h-4 ml-2" /></span>
                  ) : (
                    <span className="flex items-center">Confirm Order <CheckCircle2 className="w-4 h-4 ml-2" /></span>
                  )}
                </Button>
              </motion.div>
            </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent className="sm:max-w-md border-border/50 bg-card/95 backdrop-blur-xl rounded-2xl shadow-2xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <Pencil className="w-5 h-5 text-primary" />
                Edit Invoice Details
              </DialogTitle>
              <DialogDescription>
                Update the invoice number and delivery order (DO) number for this sales invoice.
              </DialogDescription>
            </DialogHeader>
            <div className="py-2 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-invoice-no" className="text-sm font-semibold">Invoice Number</Label>
                <Input
                  id="edit-invoice-no"
                  value={editInvoiceNo}
                  onChange={(e) => setEditInvoiceNo(e.target.value)}
                  placeholder="e.g. INV0205"
                  className="border-border/50 bg-background/50 h-11 rounded-xl"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-do-number" className="text-sm font-semibold">DO Number</Label>
                <Input
                  id="edit-do-number"
                  value={editDoNumber}
                  onChange={(e) => setEditDoNumber(e.target.value)}
                  placeholder="Enter delivery order number"
                  className="border-border/50 bg-background/50 h-11 rounded-xl"
                />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={updateDetailsMutation.isPending}>
                Cancel
              </Button>
              <Button onClick={handleSaveInvoiceDetails} disabled={updateDetailsMutation.isPending}>
                {updateDetailsMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Invoice PDF / HTML Print Preview Dialog */}
        <InvoicePdfViewerDialog
          open={pdfModalOpen}
          onOpenChange={setPdfModalOpen}
          pdfBlob={pdfBlob}
          invoiceNo={pdfInvoiceNo}
          loading={pdfLoading}
          onClose={() => {
            setPdfBlob(null);
            setPdfInvoiceNo('');
          }}
        />
      </div>
    </PageTransition>
  );
}
