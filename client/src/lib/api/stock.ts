import api from './client';
import type { ApiResponse } from '@/types';

export interface StockTransactionDetailItem {
  id: number;
  productId: number;
  quantity: number;
  unitCost: number;
  product?: { id: number; code: string; name: string };
}

export interface StockTransactionItem {
  id: number;
  warehouseId: number;
  referenceType: string;
  referenceId?: number | null;
  transactionDate: string;
  warehouse?: { id: number; code: string; name: string };
  details?: StockTransactionDetailItem[];
  createdAt?: string;
}

export interface StockListResult {
  items: StockTransactionItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface StockSummary {
  totalStockValue: number;
  transactionCount: number;
}

export interface WarehouseStockItem {
  id: number;
  warehouseId: number;
  productId: number;
  quantity: number;
  warehouse?: { id: number; code: string; name: string };
  product?: { id: number; code: string; name: string; costing?: string };
}

export interface StockLedgerItem {
  id: number;
  warehouseId: number;
  productId: number;
  type: string;
  quantity: number;
  referenceType?: string;
  referenceId?: number;
  createdAt: string;
  warehouse?: { id: number; code: string; name: string };
  product?: { id: number; code: string; name: string };
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const stockApi = {
  list: (params?: { page?: number; limit?: number; warehouseId?: number | string }) =>
    api.get<ApiResponse<StockListResult>>('/stock', { params }).then((r) => r.data?.data),

  getById: (id: number | string) =>
    api.get<ApiResponse<StockTransactionItem>>(`/stock/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<StockSummary>>('/stock/summary').then((r) => r.data?.data),

  clear: () =>
    api.post<ApiResponse<{ cleared: boolean }>>('/stock/clear').then((r) => r.data?.data),

  availability: (params?: { page?: number; limit?: number; warehouseId?: string }) =>
    api.get<ApiResponse<PaginatedResult<WarehouseStockItem>>>('/stock/availability', { params }).then((r) => r.data?.data),

  ledger: (params?: { page?: number; limit?: number; warehouseId?: string; productId?: string }) =>
    api.get<ApiResponse<PaginatedResult<StockLedgerItem>>>('/stock/ledger', { params }).then((r) => r.data?.data),
};
