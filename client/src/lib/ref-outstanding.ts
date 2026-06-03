import { formatAmount } from '@/lib/format-amount';

export function getOrderTotal(order: { lines?: { quantity: number | string; unitPrice?: number | string }[] }) {
  return (order.lines ?? []).reduce(
    (sum, line) => sum + Number(line.quantity) * Number(line.unitPrice || 0),
    0,
  );
}

export function getOrderOutstanding(order: {
  lines?: { quantity: number | string; unitPrice?: number | string }[];
  paidAmount?: number | string | null;
  creditAmount?: number | string | null;
  status?: string;
  paymentType?: string | null;
  chequeStatus?: string | null;
}) {
  const total = getOrderTotal(order);
  if (order.creditAmount != null && order.creditAmount !== '') {
    return Math.max(0, Number(order.creditAmount));
  }
  if (order.status === 'CONFIRMED') {
    return Math.max(0, total - Number(order.paidAmount || 0));
  }
  return 0;
}

export function isOutstanding(order: {
  status?: string;
  paymentType?: string | null;
  chequeStatus?: string | null;
  creditAmount?: number | string | null;
  paidAmount?: number | string | null;
  lines?: { quantity: number | string; unitPrice?: number | string }[];
}) {
  if (order.status !== 'CONFIRMED') return false;
  if (order.paymentType === 'CREDIT') return true;
  if (order.chequeStatus === 'PENDING' || order.chequeStatus === 'RETURNED') return true;
  if (order.creditAmount != null && Number(order.creditAmount) > 0) return true;
  if (order.paymentType === 'PARTIAL') return getOrderOutstanding(order) > 0;
  return false;
}

export function isSettleEligible(order: {
  status?: string;
  paymentType?: string | null;
  chequeStatus?: string | null;
  creditAmount?: number | string | null;
  paidAmount?: number | string | null;
  lines?: { quantity: number | string; unitPrice?: number | string }[];
}) {
  if (order.status !== 'CONFIRMED') return false;
  if (order.chequeStatus === 'RETURNED') return true;
  if (order.paymentType === 'CREDIT' || order.paymentType === 'PARTIAL') return true;
  if (order.creditAmount != null && Number(order.creditAmount) > 0) return true;
  return false;
}

export function formatRefAmount(value: number) {
  return formatAmount(value);
}

export function formatPaymentTypeLabel(type: string) {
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

export interface RefPaymentRecord {
  id: number;
  orderId: number;
  invoiceNo: string;
  customerName: string;
  paymentType: string;
  amount: number;
  createdAt: string;
  bank?: string | null;
  chequeNumber?: string | null;
  notes?: string | null;
}

export function buildPaymentRecords(orders: any[]): RefPaymentRecord[] {
  const records: RefPaymentRecord[] = [];
  for (const order of orders) {
    for (const payment of order.payments ?? []) {
      const amount = Number(payment.amount);
      if (amount === 0) continue;
      records.push({
        id: payment.id,
        orderId: order.id,
        invoiceNo: order.invoiceNo,
        customerName: order.customer?.name || 'Walk-in',
        paymentType: payment.paymentType,
        amount,
        createdAt: payment.createdAt,
        bank: payment.bank,
        chequeNumber: payment.chequeNumber,
        notes: payment.notes,
      });
    }
  }
  return records.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export interface CustomerOutstandingEntry {
  customer: { id: number; name: string; mobile?: string | null; nic?: string | null };
  outstanding: number;
  invoiceCount: number;
  outstandingOrders: any[];
}

export function buildCustomerOutstandingList(customers: any[], orders: any[]): CustomerOutstandingEntry[] {
  return customers
    .map((customer) => {
      const outstandingOrders = orders.filter(
        (order) => order.customer?.id === customer.id && isOutstanding(order),
      );
      const outstanding = outstandingOrders.reduce((sum, order) => sum + getOrderOutstanding(order), 0);
      return {
        customer,
        outstanding,
        invoiceCount: outstandingOrders.length,
        outstandingOrders,
      };
    })
    .sort((a, b) => b.outstanding - a.outstanding || a.customer.name.localeCompare(b.customer.name));
}
