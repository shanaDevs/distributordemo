import api from './client';
import type { ApiResponse } from '@/types';

export interface ExpenseCategoryItem {
  id: number;
  name: string;
  description?: string;
  parentId?: number | null;
  parent?: { id: number | null; name: string };
  children?: ExpenseCategoryItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ExpenseItem {
  id: number;
  expenseCategoryId: number;
  category?: { id: number; name: string };
  supplierId?: number | null;
  supplier?: { id: number; name: string };
  sourceType?: string | null;
  sourceId?: number | null;
  amount: number;
  expenseDate: string;
  notes?: string;
  paymentMethod?: string;
  referenceNumber?: string;
  createdBy?: number;
  creator?: { id: number; name: string };
  createdAt?: string;
  updatedAt?: string;
}

export const expensesApi = {
  // Categories
  listCategories: (params?: { parentId?: number | string | null }) =>
    api.get<ApiResponse<ExpenseCategoryItem[]>>('/expenses/categories', { params }).then((r) => r.data?.data ?? []),

  categoryTree: () =>
    api.get<ApiResponse<ExpenseCategoryItem[]>>('/expenses/categories/tree').then((r) => r.data?.data ?? []),

  createCategory: (data: { name: string; description?: string; parentId?: number | null }) =>
    api.post<ApiResponse<ExpenseCategoryItem>>('/expenses/categories', data).then((r) => r.data?.data),

  updateCategory: (id: number | string, data: { name?: string; description?: string; parentId?: number | null }) =>
    api.put<ApiResponse<ExpenseCategoryItem>>(`/expenses/categories/${id}`, data).then((r) => r.data?.data),

  deleteCategory: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/expenses/categories/${id}`).then((r) => r.data),

  // Expenses
  list: (params?: { categoryId?: number | string; startDate?: string; endDate?: string; page?: number; limit?: number }) =>
    api.get<ApiResponse<{ items: ExpenseItem[]; total: number; page: number; limit: number; totalPages: number }>>('/expenses', { params }).then((r) => r.data?.data ?? { items: [], total: 0, page: 1, limit: 25, totalPages: 0 }),

  create: (data: { categoryId: number; amount: number; expenseDate?: string; notes?: string; paymentMethod?: string; referenceNumber?: string }) =>
    api.post<ApiResponse<ExpenseItem>>('/expenses', data).then((r) => r.data?.data),

  update: (id: number | string, data: Partial<ExpenseItem>) =>
    api.put<ApiResponse<ExpenseItem>>(`/expenses/${id}`, data).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/expenses/${id}`).then((r) => r.data),
};
