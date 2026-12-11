import React from "react";
import { useSelector } from "react-redux";

export function usePermission(permissionCode) {
  const { permissions, user } = useSelector((state) => state.auth);
  if (!permissionCode) return true;
  if (user?.platform_role === "PLATFORM_SUPER_ADMIN") {
    // Platform admin permissions are enforced via platform endpoints; UI uses platformRole
    return (permissions?.permission_codes || []).includes(permissionCode);
  }
  return (permissions?.permission_codes || []).includes(permissionCode);
}

export function useAnyPermission(codes = []) {
  const { permissions } = useSelector((state) => state.auth);
  if (!codes || codes.length === 0) return true;
  const set = new Set(permissions?.permission_codes || []);
  return codes.some((c) => set.has(c));
}

export function useSiteAccess(siteId) {
  const { permissions } = useSelector((state) => state.auth);
  if (!siteId) return true;
  if (!permissions) return false;
  if (permissions.is_org_wide) return true;
  return (permissions.allowed_site_ids || []).includes(siteId);
}

export function PermissionGate({
  permission,
  anyPermissions,
  platformRole,
  fallback = null,
  children,
}) {
  const { permissions, user } = useSelector((state) => state.auth);
  if (platformRole && user?.platform_role !== platformRole) {
    return fallback;
  }
  const permSet = new Set(permissions?.permission_codes || []);
  if (permission && !permSet.has(permission)) {
    return fallback;
  }
  if (anyPermissions && anyPermissions.length > 0 && !anyPermissions.some((c) => permSet.has(c))) {
    return fallback;
  }
  return children;
}
