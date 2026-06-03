import api from './client';
import type { ApiResponse } from '@/types';

export interface ProductItem {
  id: number;
  code: string;
  name: string;
  description?: string;
  size?: string;
  mrp: string | number;
  costing: string | number;
  selling: string | number;
  categoryId?: number | null;
  category?: { id: number; name: string; code?: string };
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductListResult {
  items: ProductItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ProductSummary {
  totalProducts: number;
}

export const productsApi = {
  list: (params?: { page?: number; limit?: number; categoryId?: number | string | null; search?: string }) =>
    api.get<ApiResponse<ProductListResult>>('/products', { params }).then((r) => r.data?.data),

  getById: (id: number | string) =>
    api.get<ApiResponse<ProductItem>>(`/products/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<ProductSummary>>('/products/summary').then((r) => r.data?.data),

  create: (data: Partial<ProductItem> & { code: string; name: string }) =>
    api.post<ApiResponse<ProductItem>>('/products', data).then((r) => r.data?.data),

  update: (id: number | string, data: Partial<ProductItem>) =>
    api.put<ApiResponse<ProductItem>>(`/products/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/products/${id}`).then((r) => r.data),
};
