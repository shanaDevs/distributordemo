import api from './client';
import type { ApiResponse } from '@/types';

export interface SupplierItem {
  id: number;
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  category?: string | null;
  defaultTaxInfo?: string | null;
  terms?: string | null;
  outstandingBalance?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface LanwaSupplierSummary {
  id: number;
  name: string;
  outstandingBalance: number;
}

export interface SupplierPOItem {
  id: number;
  orderNumber: string;
  status: string;
  orderDate?: string | null;
  warehouseId: number;
  warehouse?: { id: number; name: string };
}

export interface SupplierPaymentItem {
  id: number;
  amount: number | string;
  expenseDate: string;
  notes?: string | null;
  paymentMethod?: string | null;
  referenceNumber?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupplierPaymentsResponse {
  supplier: { id: number; name: string; outstandingBalance: number };
  items: SupplierPaymentItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const suppliersApi = {
  list: (params?: { search?: string; page?: number; limit?: number }) =>
    api
      .get<ApiResponse<{ items: SupplierItem[]; total: number; page: number; limit: number; totalPages: number }>>('/suppliers', { params: params ?? {} })
      .then((r) => r.data?.data ?? { items: [], total: 0, page: 1, limit: 25, totalPages: 0 }),

  getById: (id: number | string) =>
    api
      .get<ApiResponse<SupplierItem>>(`/suppliers/${id}`)
      .then((r) => r.data?.data),

  create: (data: {
    name: string;
    contactPerson?: string;
    phone?: string;
    email?: string;
    address?: string;
    category?: string;
    defaultTaxInfo?: string;
    terms?: string;
  }) =>
    api
      .post<ApiResponse<SupplierItem>>('/suppliers', data)
      .then((r) => r.data?.data),

  update: (
    id: number | string,
    data: Partial<{
      name: string;
      contactPerson: string | null;
      phone: string | null;
      email: string | null;
      address: string | null;
      category: string | null;
      defaultTaxInfo: string | null;
      terms: string | null;
    }>
  ) =>
    api
      .put<ApiResponse<SupplierItem>>(`/suppliers/${id}`, data)
      .then((r) => r.data?.data),

  delete: (id: number | string) =>
    api
      .delete<ApiResponse<unknown>>(`/suppliers/${id}`)
      .then((r) => r.data),

  getPurchaseOrders: (supplierId: number | string) =>
    api
      .get<ApiResponse<SupplierPOItem[]>>(`/suppliers/${supplierId}/purchase-orders`)
      .then((r) => r.data?.data ?? []),

  lanwaSummary: () =>
    api
      .get<ApiResponse<LanwaSupplierSummary>>('/suppliers/lanwa/summary')
      .then((r) => r.data?.data),

  recordLanwaPayment: (data: {
    amount: number;
    paymentMethod?: string;
    referenceNumber?: string;
    notes?: string;
    paymentDate?: string;
  }) =>
    api
      .post<ApiResponse<{ amountPaid: number; outstandingBalance: number }>>('/suppliers/lanwa/payment', data)
      .then((r) => r.data?.data),

  listPayments: (supplierId: number | string, params?: { page?: number; limit?: number }) =>
    api
      .get<ApiResponse<SupplierPaymentsResponse>>(`/suppliers/${supplierId}/payments`, { params: params ?? {} })
      .then((r) => r.data?.data),

  recordPayment: (
    supplierId: number | string,
    data: {
      amount?: number;
      paymentMethod?: string;
      referenceNumber?: string;
      notes?: string;
      paymentDate?: string;
      payments?: Array<{
        paymentType: string;
        amount: number;
        bank?: string;
        chequeNumber?: string;
        chequeDate?: string;
        notes?: string;
      }>;
    }
  ) =>
    api
      .post<ApiResponse<{ amountPaid: number; outstandingBalance: number }>>(`/suppliers/${supplierId}/payments`, data)
      .then((r) => r.data?.data),

  updatePayment: (
    supplierId: number | string,
    paymentId: number | string,
    data: Partial<{
      amount: number;
      paymentMethod: string;
      referenceNumber: string | null;
      notes: string | null;
      paymentDate: string;
    }>
  ) =>
    api
      .put<ApiResponse<{ outstandingBalance: number; payment: SupplierPaymentItem }>>(
        `/suppliers/${supplierId}/payments/${paymentId}`,
        data
      )
      .then((r) => r.data?.data),
};
