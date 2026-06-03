import api from './client';
import type { ApiResponse, PaginatedResponse, User } from '@/types';

export interface UserSummary {
  activeUsers: number;
  totalUsers: number;
}

export interface UserListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
}

export interface UserListResult {
  items: User[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const usersApi = {
  list: (params?: UserListParams) =>
    api.get<ApiResponse<UserListResult>>('/users', { params }).then((r) => r.data?.data),

  getById: (id: number | string) =>
    api.get<ApiResponse<User>>(`/users/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<UserSummary>>('/users/summary').then((r) => r.data?.data),

  create: (data: Partial<User> & { password: string; name: string; email: string; mobile?: string; phone?: string; roleId?: number; refId?: number | null }) =>
    api.post<ApiResponse<User>>('/users', data).then((r) => r.data?.data),

  update: (id: number | string, data: Partial<User> & { password?: string; refId?: number | null }) =>
    api.put<ApiResponse<User>>(`/users/${id}`, data).then((r) => r.data?.data),

  updatePermissions: (id: number | string, permissions: { resource: string; action: string }[]) =>
    api.put<ApiResponse<User>>(`/users/${id}/permissions`, { permissions }).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<unknown>>(`/users/${id}`).then((r) => r.data),
};
