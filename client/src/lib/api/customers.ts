import api from './client';
import type { ApiResponse } from '@/types';

export interface CustomerItem {
  id: number;
  name: string;
  nic: string;
  mobile: string;
  address?: string;
  routeId?: number | null;
  route?: { id: number; name: string } | null;
  refId?: number | null;
  ref?: { id: number; name: string; mobile?: string | null } | null;
  outstandingBalance?: number;
  oldestOutstandingDate?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerSummary {
  totalCustomers: number;
}

export const customersApi = {
  list: (params?: { page?: number; limit?: number; search?: string; routeId?: number; refId?: number }) =>
    api
      .get<ApiResponse<{ items: CustomerItem[]; totalPages: number; total: number }>>('/customers', { params })
      .then((r) => r.data?.data ?? { items: [], totalPages: 0, total: 0 }),

  getById: (id: number | string) =>
    api.get<ApiResponse<CustomerItem>>(`/customers/${id}`).then((r) => r.data?.data),

  create: (data: { name: string; nic?: string; mobile?: string; address?: string; routeId?: number | null; refId?: number | null }) =>
    api.post<ApiResponse<CustomerItem>>('/customers', data).then((r) => r.data?.data),

  update: (id: number | string, data: { name?: string; nic?: string; mobile?: string; address?: string; routeId?: number | null; refId?: number | null }) =>
    api.put<ApiResponse<CustomerItem>>(`/customers/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/customers/${id}`).then((r) => r.data),

  summary: () =>
    api.get<ApiResponse<CustomerSummary>>('/customers/summary').then((r) => r.data?.data),

  getLedger: (id: number | string, params?: { dateFrom?: string; dateTo?: string }) =>
    api.get<ApiResponse<any[]>>(`/customers/${id}/ledger`, { params }).then((r) => r.data?.data ?? []),

  import: (customers: any[]) =>
    api.post<ApiResponse<any>>('/customers/import', { customers }).then((r) => r.data?.data),
};
