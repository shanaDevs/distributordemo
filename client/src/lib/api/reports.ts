import api from './client';
import type { ApiResponse } from '@/types';

export interface LedgerBillLine {
  productId?: number;
  productCode?: string | null;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface LedgerBillDetails {
  orderId: number;
  invoiceNo?: string | null;
  paymentType?: string | null;
  paidAmount: number;
  creditAmount: number;
  orderTotal: number;
  lines: LedgerBillLine[];
}

export interface FinancialLedgerEntry {
  id: number;
  date: string;
  type: string;
  referenceId?: number | null;
  referenceNo?: string | null;
  customerId: number;
  debit: number;
  credit: number;
  balance: number;
  description?: string | null;
  customer?: { name: string };
  route?: { name: string };
  ref?: { name: string };
  billDetails?: LedgerBillDetails;
}

export const reportsApi = {
  getFinancialLedger: (params?: {
    refId?: number;
    routeId?: number;
    customerId?: number;
    dateFrom?: string;
    dateTo?: string;
    includeBillDetails?: boolean;
    sortOrder?: 'asc' | 'desc';
  }) =>
    api
      .get<ApiResponse<FinancialLedgerEntry[]>>('/reports/financial-ledger', { params })
      .then((r) => r.data?.data ?? []),

  getFinancialLedgerExport: (params: any) =>
    api.get('/reports/financial-ledger/export', { params, responseType: 'blob' }),
};
