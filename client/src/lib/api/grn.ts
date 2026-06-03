import api from './client';
import type { ApiResponse } from '@/types';

export interface GRNLineItem {
  id: number;
  productId: number;
  orderedQuantity: number;
  receivedQuantity: number;
  unitPrice: number;
  mrp?: number | null;
  costing?: number | null;
  selling?: number | null;
  product?: { id: number; code: string; name: string; mrp?: number; costing?: number; selling?: number };
}

export interface GRNItem {
  id: number;
  grnNumber: string;
  purchaseOrderId?: number | null;
  warehouseId: number;
  status: 'Pending' | 'Completed';
  grnDate?: string;
  warehouse?: { id: number; code: string; name: string };
  lineItems?: GRNLineItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface GRNListResult {
  items: GRNItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface GRNSummary {
  pendingGRNs: number;
  completedGRNs: number;
}

export const grnApi = {
  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<ApiResponse<GRNListResult>>('/grn', { params }).then((r) => r.data?.data),

  getById: (id: number | string) =>
    api.get<ApiResponse<GRNItem>>(`/grn/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<GRNSummary>>('/grn/summary').then((r) => r.data?.data),

  create: (data: { warehouseId: number; purchaseOrderId?: number; grnDate?: string; lineItems: { productId: number; orderedQuantity: number; receivedQuantity?: number; unitPrice: number }[] }) =>
    api.post<ApiResponse<GRNItem>>('/grn', data).then((r) => r.data?.data),

  updateLines: (id: number | string, lines: { id: number; receivedQuantity?: number; unitPrice?: number }[]) =>
    api.patch<ApiResponse<GRNItem>>(`/grn/${id}/lines`, { lines }).then((r) => r.data?.data),

  setLines: (id: number | string, lineItems: { productId: number; orderedQuantity?: number; receivedQuantity?: number; unitPrice?: number; mrp?: number; costing?: number; selling?: number }[]) =>
    api.put<ApiResponse<GRNItem>>(`/grn/${id}/lines`, { lineItems }).then((r) => r.data?.data),

  revoke: (id: number | string) =>
    api.post<ApiResponse<{ id: number }>>(`/grn/${id}/revoke`).then((r) => r.data?.data),

  complete: (
    id: number | string,
    lineItems?: {
      productId: number;
      orderedQuantity?: number;
      receivedQuantity?: number;
      unitPrice?: number;
      mrp?: number;
      costing?: number;
      selling?: number;
    }[],
  ) =>
    api
      .post<ApiResponse<GRNItem & { supplierPayable?: { amount: number; expenseId?: number } }>>(
        `/grn/${id}/complete`,
        lineItems?.length ? { lineItems } : {},
      )
      .then((r) => r.data?.data),
};
