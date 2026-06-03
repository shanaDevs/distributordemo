import api from './client';
import type { ApiResponse } from '@/types';

export interface PaymentItem {
  id: number;
  salesOrderId: number;
  amount: number | string;
  paymentType: string;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  bank?: string | null;
  notes?: string | null;
  status?: string | null;
  createdAt: string;
  salesOrder?: {
    id: number;
    invoiceNo: string;
    customerId?: number | null;
    refId?: number | null;
    chequeStatus?: string | null;
    customer?: { id: number; name: string; mobile?: string | null } | null;
    ref?: { id: number; name: string } | null;
  } | null;
  updatedAt?: string;
  urgency?: 'OVERDUE' | 'DUE_TODAY' | 'DUE_SOON_7' | 'DUE_SOON_30' | 'FUTURE' | null;
  canAct?: boolean;
}

export interface ChequeDaySummary {
  count: number;
  total: number;
}

export interface DailyIncomeBucket {
  count: number;
  total: number;
}

export interface DailyIncomeStats {
  periodLabel: string;
  dateFrom: string;
  dateTo: string;
  received: {
    cashBank: DailyIncomeBucket;
    chequesCashed: DailyIncomeBucket;
    total: DailyIncomeBucket;
  };
  pendingToReceive: {
    chequesDue: DailyIncomeBucket;
  };
}

export interface PaymentStats {
  rows: { paymentType: string; status: string; count: string; total: string }[];
  nearExpiry: number;
  overdue: number;
  daily: { day: string; paymentType: string; total: string }[];
  chequeToday?: {
    dueToday: ChequeDaySummary;
    cashedToday: ChequeDaySummary;
    overdue?: ChequeDaySummary;
  };
  dailyIncome?: DailyIncomeStats;
}

export interface PaymentListResult {
  items: PaymentItem[];
  total: number;
  page: number;
  limit?: number;
  totalPages?: number;
}

export interface ChequeListResult {
  items: PaymentItem[];
  total: number;
  page: number;
  limit?: number;
  totalPages?: number;
}

export interface PaymentExportParams {
  format: 'pdf' | 'excel';
  reportType?: 'collections' | 'cheques';
  tab?: string;
  chequeStatus?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  chequeDateFrom?: string;
  chequeDateTo?: string;
  showDailyIncome?: boolean;
  showSummary?: boolean;
  showDetails?: boolean;
}

export const paymentsApi = {
  list: (params?: {
    paymentType?: string;
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) =>
    api
      .get<ApiResponse<PaymentListResult>>('/payments', { params })
      .then((r) => r.data?.data ?? { items: [], total: 0, page: 1 }),

  getStats: (params?: { dateFrom?: string; dateTo?: string; tab?: string; allTime?: boolean; scope?: string }) =>
    api
      .get<ApiResponse<PaymentStats>>('/payments/stats', { params })
      .then((r) => r.data?.data),

  getCheques: (params?: {
    status?: string;
    dateFrom?: string;
    dateTo?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) =>
    api
      .get<ApiResponse<ChequeListResult>>('/payments/cheques', { params })
      .then((r) => r.data?.data ?? { items: [], total: 0, page: 1 }),

  exportReport: (params: PaymentExportParams) =>
    api.get('/payments/export', {
      params: {
        ...params,
        format: params.format === 'excel' ? 'excel' : 'pdf',
      },
      responseType: 'blob',
    }),
};
