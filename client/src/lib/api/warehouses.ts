import api from './client';
import type { ApiResponse } from '@/types';

export interface WarehouseItem {
  id: number;
  code: string;
  name: string;
  type?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WarehouseSummary {
  totalWarehouses: number;
}

export const warehousesApi = {
  list: () =>
    api.get<ApiResponse<WarehouseItem[]>>('/warehouses').then((r) => r.data?.data ?? []),

  getById: (id: number | string) =>
    api.get<ApiResponse<WarehouseItem>>(`/warehouses/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<WarehouseSummary>>('/warehouses/summary').then((r) => r.data?.data),

  create: (data: { code: string; name: string; type?: string }) =>
    api.post<ApiResponse<WarehouseItem>>('/warehouses', data).then((r) => r.data?.data),

  update: (id: number | string, data: { code?: string; name?: string; type?: string }) =>
    api.put<ApiResponse<WarehouseItem>>(`/warehouses/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/warehouses/${id}`).then((r) => r.data),
};
