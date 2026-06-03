import api from './client';
import type { ApiResponse } from '@/types';

export interface RouteItem {
  id: number;
  name: string;
  description?: string | null;
  customerCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RouteSummary {
  totalRoutes: number;
}

export const routesApi = {
  list: () =>
    api.get<ApiResponse<RouteItem[]>>('/routes').then((r) => r.data?.data ?? []),

  getById: (id: number | string) =>
    api.get<ApiResponse<RouteItem & { customers?: { id: number; name: string; nic?: string; mobile?: string; address?: string }[] }>>(`/routes/${id}`).then((r) => r.data?.data),

  create: (data: { name: string; description?: string }) =>
    api.post<ApiResponse<RouteItem>>('/routes', data).then((r) => r.data?.data),

  update: (id: number | string, data: { name?: string; description?: string }) =>
    api.put<ApiResponse<RouteItem>>(`/routes/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/routes/${id}`).then((r) => r.data),

  addCustomer: (routeId: number | string, customerId: number) =>
    api.post<ApiResponse<unknown>>(`/routes/${routeId}/customers`, { customerId }).then((r) => r.data),

  removeCustomer: (routeId: number | string, customerId: number) =>
    api.delete<ApiResponse<unknown>>(`/routes/${routeId}/customers/${customerId}`).then((r) => r.data),

  summary: () =>
    api.get<ApiResponse<RouteSummary>>('/routes/summary').then((r) => r.data?.data),
};
