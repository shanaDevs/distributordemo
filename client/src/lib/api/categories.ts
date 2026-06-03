import api from './client';
import type { ApiResponse } from '@/types';

export interface CategoryItem {
  id: number;
  name: string;
  code?: string;
  parentId?: number | null;
  parent?: { id: number | null; name: string; code?: string };
  children?: CategoryItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CategorySummary {
  totalCategories: number;
}

export const categoriesApi = {
  list: (params?: { parentId?: number | string | null }) =>
    api.get<ApiResponse<CategoryItem[]>>('/categories', { params }).then((r) => r.data?.data ?? []),

  tree: () =>
    api.get<ApiResponse<CategoryItem[]>>('/categories/tree').then((r) => r.data?.data ?? []),

  getById: (id: number | string) =>
    api.get<ApiResponse<CategoryItem>>(`/categories/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<CategorySummary>>('/categories/summary').then((r) => r.data?.data),

  create: (data: { name: string; code?: string; parentId?: number | null }) =>
    api.post<ApiResponse<CategoryItem>>('/categories', data).then((r) => r.data?.data),

  update: (id: number | string, data: { name?: string; code?: string; parentId?: number | null }) =>
    api.put<ApiResponse<CategoryItem>>(`/categories/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/categories/${id}`).then((r) => r.data),
};
