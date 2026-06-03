import api from './client';
import type { ApiResponse } from '@/types';

export interface RefItem {
  id: number;
  name: string;
  mobile?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  warehouseId?: number | null;
  warehouse?: { id: number; code: string; name: string } | null;
  createdAt?: string;
  updatedAt?: string;
  customers?: any[];
}

export interface RefListResult {
  items: RefItem[];
  total: number;
  totalPages: number;
}

export const refsApi = {
  list: (params?: { page?: number; limit?: number; search?: string }) =>
    api
      .get<ApiResponse<RefListResult>>('/refs', { params })
      .then((r) => r.data?.data ?? { items: [], totalPages: 0, total: 0 }),

  getById: (id: number | string) =>
    api.get<ApiResponse<RefItem>>(`/refs/${id}`).then((r) => r.data?.data),

  create: (data: { name: string; mobile?: string; email?: string; address?: string; notes?: string }) =>
    api.post<ApiResponse<RefItem>>('/refs', data).then((r) => r.data?.data),

  update: (
    id: number | string,
    data: { name?: string; mobile?: string; email?: string; address?: string; notes?: string }
  ) => api.put<ApiResponse<RefItem>>(`/refs/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/refs/${id}`).then((r) => r.data),

  sendWelcomeEmail: (id: number | string) =>
    api
      .post<ApiResponse<{ email: string; sent: boolean }>>(`/refs/${id}/send-welcome-email`)
      .then((r) => r.data),
};
