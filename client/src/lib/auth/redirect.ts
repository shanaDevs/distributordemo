import type { User } from '@/types';

const ADMIN_ROLES = new Set(['admin', 'super_admin', 'manager', 'staff', 'pharmacist', 'cashier', 'super_cashier']);
const ADMIN_LEVEL_THRESHOLD = 20;

export function getLandingPath(user: User | null | undefined) {
  const roleName = user?.role?.name?.toLowerCase() || '';
  const roleLevel = user?.role?.level ?? 0;
  const isRefUser = user?.refId != null || roleName === 'ref';

  if (isRefUser) {
    return '/ref';
  }

  if (roleLevel >= ADMIN_LEVEL_THRESHOLD || ADMIN_ROLES.has(roleName)) {
    return '/admin';
  }

  return '/admin';
}