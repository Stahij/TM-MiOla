import type { StaffPermission } from "@prisma/client";

export function hasStaffPermission(
  isSuperAdmin: boolean,
  grantedPermissions: readonly StaffPermission[],
  requiredPermission: StaffPermission,
): boolean {
  return isSuperAdmin || grantedPermissions.includes(requiredPermission);
}

export function canAccessAdminRoute(
  isStaff: boolean,
  isSuperAdmin: boolean,
  grantedPermissions: readonly StaffPermission[],
  requiredPermission: StaffPermission | undefined,
): boolean {
  if (!isStaff) return true;
  if (!requiredPermission) return false;
  return hasStaffPermission(isSuperAdmin, grantedPermissions, requiredPermission);
}
