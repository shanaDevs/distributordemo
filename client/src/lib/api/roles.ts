import api from './client';
import type { ApiResponse } from '@/types';

export interface RoleWithPermissions {
  id: number;
  name: string;
  description?: string;
  permissions?: { id: number; resource: string; action: string }[];
}

export const rolesApi = {
  list: () =>
    api.get<ApiResponse<RoleWithPermissions[]>>('/roles').then((r) => r.data?.data ?? []),
};
