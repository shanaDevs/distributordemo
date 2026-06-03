'use client';

import { useAuthStore } from '@/store';

export function useCan(resource: string, action: string): boolean {
  const user = useAuthStore((s) => s.user);
  const permissions = user?.permissions ?? [];
  const roleName = user?.role?.name;
  // Full access: no permissions loaded (legacy) or super_admin / admin
  const hasFullAccess =
    permissions.length === 0 ||
    roleName === 'super_admin' ||
    roleName === 'admin';
  if (hasFullAccess) return true;
  return permissions.some((p) => p.resource === resource && p.action === action);
}
