import api from './client';
import type { ApiResponse } from '@/types';
import type { PaymentLinePayload } from '@/lib/payment-lines';

export interface SalesOrderLineItem {
  id: number;
  productId: number;
  quantity: number;
  unitPrice: number;
  product?: { id: number; code: string; name: string; mrp?: string | number; selling?: string | number };
}

export interface SalesOrderItem {
  id: number;
  invoiceNo: string;
  doNumber?: string | null;
  warehouseId: number;
  customerId?: number | null;
  routeId?: number | null;
  refId?: number | null;
  status: string;
  paymentType?: string | null;
  chequeNumber?: string | null;
  chequeDate?: string | null;
  bank?: string | null;
  chequeStatus?: string | null;
  loadingCode?: string | null;
  warehouse?: { id: number; code: string; name: string };
  customer?: { id: number; name: string; nic?: string; mobile?: string; address?: string } | null;
  route?: { id: number; name: string } | null;
  ref?: { id: number; name: string } | null;
  payments?: {
    id: number;
    amount: number | string;
    paymentType: string;
    chequeNumber?: string | null;
    chequeDate?: string | null;
    bank?: string | null;
    status?: string | null;
    createdAt: string;
    notes?: string | null;
  }[];
  lines?: SalesOrderLineItem[];
  paidAmount?: number;
  creditAmount?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalesOrderStats {
  totalCount: number;
  totalValue: number;
  totalQuantity?: number;
  pendingCount: number;
  pendingValue: number;
  byPaymentType: { CASH: number; BANK: number; CREDIT: number; CHEQUE: number };
  countByPaymentType: { CASH: number; BANK: number; CREDIT: number; CHEQUE: number };
}

export interface TopOrderCustomerItem {
  customerId: number | null;
  customerName: string;
  refId: number | null;
  refName: string;
  orderCount: number;
  itemCount: number;
}

export interface SalesOrderListResult {
  items: SalesOrderItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const salesOrdersApi = {
  list: (params?: {
    page?: number; limit?: number; status?: string; loadingCode?: string;
    invoiceNo?: string; warehouseId?: string; routeId?: string;
    customerId?: number; refId?: number; paymentType?: string; search?: string;
    dateFrom?: string; dateTo?: string;
  }) =>
    api.get<ApiResponse<SalesOrderListResult>>('/sales-orders', { params }).then((r) => r.data?.data ?? { items: [], total: 0, page: 1, limit: 20, totalPages: 0 }),

  stats: (params?: {
    status?: string; loadingCode?: string; invoiceNo?: string;
    warehouseId?: string; routeId?: string; customerId?: number; refId?: number;
    paymentType?: string; search?: string; dateFrom?: string; dateTo?: string;
  }) =>
    api.get<ApiResponse<SalesOrderStats>>('/sales-orders/stats', { params }).then((r) => r.data?.data),

  topCustomers: (params?: { dateFrom?: string; dateTo?: string; limit?: number; status?: string }) =>
    api
      .get<ApiResponse<TopOrderCustomerItem[]>>('/sales-orders/top-customers', { params })
      .then((r) => r.data?.data ?? []),

  getById: (id: number | string) =>
    api.get<ApiResponse<SalesOrderItem>>(`/sales-orders/${id}`).then((r) => r.data?.data),

  updateDetails: (orderId: number | string, data: { invoiceNo?: string; doNumber?: string | null }) =>
    api.put<ApiResponse<SalesOrderItem>>(`/sales-orders/${orderId}`, data).then((r) => r.data?.data),

  initiate: (data: { warehouseId?: number; customerId?: number | null; routeId?: number | null; refId?: number | null }) =>
    api.post<ApiResponse<SalesOrderItem>>('/sales-orders', data).then((r) => r.data?.data),

  addLine: (orderId: number | string, data: { productId: number; quantity: number; unitPrice?: number }) =>
    api.post<ApiResponse<SalesOrderLineItem>>(`/sales-orders/${orderId}/lines`, data).then((r) => r.data?.data),

  removeLine: (orderId: number | string, lineId: number) =>
    api.delete<ApiResponse<unknown>>(`/sales-orders/${orderId}/lines/${lineId}`).then((r) => r.data),

  updateLine: (orderId: number | string, lineId: number, data: { quantity: number; unitPrice?: number }) =>
    api.put<ApiResponse<SalesOrderLineItem>>(`/sales-orders/${orderId}/lines/${lineId}`, data).then((r) => r.data?.data),

  confirm: (orderId: number | string, payment: { paymentType: string; chequeNumber?: string; chequeDate?: string; bank?: string }) =>
    api.post<ApiResponse<SalesOrderItem>>(`/sales-orders/${orderId}/confirm`, payment).then((r) => r.data?.data),

  submit: (orderId: number | string, payment: { paymentType: string; chequeNumber?: string; chequeDate?: string; bank?: string }) =>
    api.post<ApiResponse<SalesOrderItem>>(`/sales-orders/${orderId}/submit`, payment).then((r) => r.data?.data),

  revoke: (orderId: number | string) =>
    api.post<ApiResponse<SalesOrderItem>>(`/sales-orders/${orderId}/revoke`).then((r) => r.data?.data),

  deleteOrder: (orderId: number | string) =>
    api.delete<ApiResponse<{ deleted: boolean; id: number }>>(`/sales-orders/${orderId}`).then((r) => r.data?.data),

  settle: (
    orderId: number | string,
    payment: { paymentType?: string; chequeNumber?: string; chequeDate?: string; bank?: string; payments?: PaymentLinePayload[] },
  ) =>
    api.post<ApiResponse<SalesOrderItem>>(`/sales-orders/${orderId}/settle`, payment).then((r) => r.data?.data),

  settleBulk: (data: {
    customerId: number;
    amount?: number;
    paymentType?: string;
    payments?: PaymentLinePayload[];
    chequeNumber?: string;
    chequeDate?: string;
    bank?: string;
    orderIds?: number[];
  }) =>
    api.post<ApiResponse<any>>('/sales-orders/settle-bulk', data).then((r) => r.data?.data),

  updateChequeStatus: (orderId: number | string, status: string) =>
    api.post<ApiResponse<SalesOrderItem>>(`/sales-orders/${orderId}/cheque-status`, { status }).then((r) => r.data?.data),

  availability: (params: { warehouseId: number; productId?: number; productIds?: number[] }) => {
    const p: Record<string, string | number> = { warehouseId: params.warehouseId };
    if (params.productIds?.length) p.productIds = params.productIds.join(',');
    else if (params.productId != null) p.productId = params.productId;
    return api.get<ApiResponse<Record<number, number> | { productId: number; available: number }>>('/sales-orders/availability', { params: p }).then((r) => r.data?.data);
  },

  /** Download full sales orders report PDF for the current filter set. */
  fetchSalesOrdersReportPDF: (params?: {
    status?: string; loadingCode?: string; invoiceNo?: string;
    warehouseId?: string; routeId?: string; customerId?: number; refId?: number;
    paymentType?: string; search?: string; dateFrom?: string; dateTo?: string;
    filterDesc?: string;
  }) =>
    api.get<Blob>('/reports/sales-orders-report', { params, responseType: 'blob' }).then((r) => r.data),

  /** Download sales orders report in specific format (pdf or csv). */
  fetchSalesOrdersReportExport: (params?: {
    status?: string; loadingCode?: string; invoiceNo?: string;
    warehouseId?: string; routeId?: string; customerId?: number; refId?: number;
    paymentType?: string; search?: string; dateFrom?: string; dateTo?: string;
    filterDesc?: string; format?: string;
    showSummary?: boolean;
    showInvoiceDetails?: boolean;
    showProductDetails?: boolean;
    showFinancialDetails?: boolean;
  }) =>
    api.get<Blob>('/reports/sales-orders-report/export', { params, responseType: 'blob' }).then((r) => r.data),

  /** Fetch invoice PDF as Blob for preview/download. */
  fetchInvoicePDF: (id: number | string) =>
    api.get<Blob>(`/reports/invoice/${id}`, { responseType: 'blob' }).then((r) => r.data),

  /** Generate a loading batch code for selected order IDs. */
  generateLoading: (orderIds: number[]) =>
    api.post<ApiResponse<{ loadingCode: string; orderCount: number }>>('/sales-orders/generate-loading', { orderIds }).then((r) => r.data?.data),

  /** Fetch loading summary PDF as Blob for the given order IDs. */
  fetchLoadingSummaryPDF: (orderIds: number[], loadingCode?: string | null) =>
    api.post<Blob>('/reports/loading-summary', { orderIds, loadingCode }, { responseType: 'blob' }).then((r) => r.data),

  /** Fetch customer-wise summary PDF as Blob for the given order IDs. */
  fetchCustomerWiseSummaryPDF: (orderIds: number[], loadingCode?: string | null) =>
    api.post<Blob>('/reports/customer-wise-summary', { orderIds, loadingCode }, { responseType: 'blob' }).then((r) => r.data),

  /** Fetch invoice HTML for instant preview. */
  fetchInvoiceHtml: (orderId: number) =>
    api.get<string>(`/reports/invoice-html/${orderId}`, { responseType: 'text' }).then((r) => r.data as unknown as string),

  /** Fetch payment receipt HTML. */
  fetchPaymentReceiptHtml: (paymentId: number) =>
    api.get<string>(`/reports/payment-receipt/${paymentId}`, { responseType: 'text' }).then((r) => r.data as unknown as string),

  /** Fetch 58mm thermal-printer outstanding slip HTML for a customer. */
  fetchOutstandingSlipHtml: (customerId: number) =>
    api.get<string>(`/reports/outstanding-slip/${customerId}`, { responseType: 'text' }).then((r) => r.data as unknown as string),
};

