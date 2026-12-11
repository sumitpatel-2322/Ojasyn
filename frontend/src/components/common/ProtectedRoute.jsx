import React from "react";
import { useSelector } from "react-redux";
import { Navigate, useLocation } from "react-router-dom";
import Spinner from "./Spinner";
import EmptyState from "./EmptyState";

export default function ProtectedRoute({
  permission,
  anyPermissions,
  platformRole,
  allowSuperAdmin = false,
  children,
}) {
  const location = useLocation();
  const auth = useSelector((state) => state.auth);

  if (!auth.initialized || (auth.accessToken && !auth.user && auth.loading)) {
    return (
      <div className="qms-auth-shell">
        <Spinner label="Restoring session..." />
      </div>
    );
  }

  if (!auth.accessToken || !auth.user) {
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;
  }

  if (platformRole && auth.user.platform_role !== platformRole) {
    return (
      <div className="qms-page-wrap" style={{ padding: 24 }}>
        <div className="qms-card">
          <EmptyState
            icon="⚑"
            title="Platform Administrator Access Required"
            description="This page is restricted to platform administrators."
          />
        </div>
      </div>
    );
  }

  const isSuperAdmin = auth.user.platform_role === "PLATFORM_SUPER_ADMIN";
  if (allowSuperAdmin && isSuperAdmin) {
    return children;
  }

  const permSet = new Set(auth.permissions?.permission_codes || []);
  if (permission && !permSet.has(permission)) {
    return (
      <div className="qms-page-wrap" style={{ padding: 24 }}>
        <div className="qms-card">
          <EmptyState
            icon="🔒"
            title="Insufficient Permission"
            description={`Missing required permission: ${permission}`}
          />
        </div>
      </div>
    );
  }

  if (
    anyPermissions &&
    anyPermissions.length > 0 &&
    !anyPermissions.some((c) => permSet.has(c))
  ) {
    return (
      <div className="qms-page-wrap" style={{ padding: 24 }}>
        <div className="qms-card">
          <EmptyState
            icon="🔒"
            title="Insufficient Permission"
            description={`Requires one of: ${anyPermissions.join(", ")}`}
          />
        </div>
      </div>
    );
  }

  return children;
}
