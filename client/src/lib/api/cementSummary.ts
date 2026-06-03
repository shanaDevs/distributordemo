import api from './client';

export interface CementSummaryItem {
  id: number;
  reportDate: string | null;
  customerName: string;
  billNo: string | null;
  totalQty: number;
  bagPrice: number;
  totalAmount: number;
  receivedAmount: number;
  balance: number;
  salesRep: string | null;
  importBatch: string | null;
  dueDaysLabel: string | null;
  paymentStatus?: string | null;
  paymentType?: string | null;
  chequeStatus?: string | null;
  invoiceNo?: string | null;
  createdAt: string;
}

export interface CementSummaryStats {
  byRep: Array<{
    salesRep: string;
    billCount: number;
    customerCount: number;
    totalAmount: number;
    totalReceived: number;
    totalBalance: number;
  }>;
  topCustomers: Array<{ customerName: string; salesRep: string; totalBalance: number }>;
  batches: string[];
}

export interface CementBatch {
  importBatch: string;
  count: number;
}

export const cementSummaryApi = {
  list: (params?: {
    salesRep?: string;
    customerName?: string;
    importBatch?: string;
    balanceOnly?: boolean;
    page?: number;
    limit?: number;
  }) =>
    api
      .get<{ success: boolean; data: { items: CementSummaryItem[]; total: number; page: number } }>(
        '/cement-summary',
        {
          params: {
            ...params,
            balanceOnly: params?.balanceOnly ? 'true' : undefined,
          },
        }
      )
      .then((r) => r.data.data),

  getStats: (params?: {
    salesRep?: string;
    importBatch?: string;
    balanceOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
  }) =>
    api
      .get<{ success: boolean; data: CementSummaryStats }>('/cement-summary/stats', {
        params: {
          ...params,
          balanceOnly: params?.balanceOnly ? 'true' : undefined,
          dateFrom: params?.dateFrom,
          dateTo: params?.dateTo,
        },
      })
      .then((r) => r.data.data),

  getBatches: () =>
    api
      .get<{ success: boolean; data: CementBatch[] }>('/cement-summary/batches')
      .then((r) => r.data.data),

  import: (file: File, batchName?: string, clearExisting?: boolean) => {
    const form = new FormData();
    form.append('file', file);
    if (batchName) form.append('batchName', batchName);
    if (clearExisting) form.append('clearExisting', 'true');
    return api
      .post<{
        success: boolean;
        data: {
          total: number;
          sheets: any[];
          batch: string;
          orders?: {
            created: number;
            updated?: number;
            skipped: number;
            customersCreated: number;
            ledgerBackfilled?: number;
            errors: string[];
          };
        };
        message: string;
      }>(
        '/cement-summary/import',
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      )
      .then((r) => r.data);
  },

  exportUrl: (params: {
    salesRep?: string;
    customerName?: string;
    importBatch?: string;
    balanceOnly?: boolean;
    format: 'excel' | 'pdf';
    filterDesc?: string;
  }) => {
    const baseUrl = (api.defaults.baseURL || '').replace(/\/$/, '');
    const qs = new URLSearchParams();
    if (params.salesRep) qs.set('salesRep', params.salesRep);
    if (params.customerName) qs.set('customerName', params.customerName);
    if (params.importBatch) qs.set('importBatch', params.importBatch);
    if (params.balanceOnly) qs.set('balanceOnly', 'true');
    if (params.filterDesc) qs.set('filterDesc', params.filterDesc);
    qs.set('format', params.format);
    return `${baseUrl}/cement-summary/export?${qs.toString()}`;
  },

  deleteBatch: (batch: string) =>
    api
      .delete<{ success: boolean; message: string }>(`/cement-summary/batch/${encodeURIComponent(batch)}`)
      .then((r) => r.data),
};
