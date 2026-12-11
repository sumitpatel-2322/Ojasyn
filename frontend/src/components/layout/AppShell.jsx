import React, { useCallback, useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axios from "axios";
import { NAV_ITEMS } from "../../constants/nav";
import { API_BASE_URL, apiClient } from "../../api/client";
import { logoutUser, switchOrganization } from "../../features/auth/authSlice";
import { usePermission } from "../common/PermissionGate";
import StatusBadge from "../common/StatusBadge";

function SystemStatusIndicator() {
  const [status, setStatus] = useState("checking");
  const [tooltip, setTooltip] = useState("Checking API health...");

  const checkHealth = useCallback(async () => {
    try {
      const readyRes = await axios.get(`${API_BASE_URL}/health/ready`, { timeout: 5000 });
      const readyState = readyRes.data?.status || "ready";
      let liveState = "ok";
      try {
        const liveRes = await axios.get(`${API_BASE_URL}/health/live`, { timeout: 3000 });
        liveState = liveRes.data?.status || "ok";
      } catch {
        liveState = "unknown";
      }
      setStatus(readyState === "ready" ? "ready" : "degraded");
      setTooltip(`Live: ${liveState} | Ready: ${readyState}`);
    } catch {
      setStatus("degraded");
      setTooltip("API health check failed or degraded");
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const id = setInterval(checkHealth, 60000);
    return () => clearInterval(id);
  }, [checkHealth]);

  const isReady = status === "ready";
  const dotColor = status === "checking" ? "#94a3b8" : isReady ? "#22c55e" : "#f59e0b";

  return (
    <button
      type="button"
      onClick={checkHealth}
      title={tooltip}
      className="qms-theme-toggle"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        fontSize: 12,
        padding: "5px 10px",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          backgroundColor: dotColor,
          display: "inline-block",
        }}
      />
      <span>{status === "checking" ? "Checking..." : isReady ? "API Ready" : "API Degraded"}</span>
    </button>
  );
}

export default function AppShell({ theme, setTheme }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);
  const canReadNotifications = usePermission("notification.read");

  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add("qms-workspace-active");
    return () => {
      document.documentElement.classList.remove("qms-workspace-active");
    };
  }, []);

  const loadUnreadCount = useCallback(async () => {
    if (!canReadNotifications || !auth.activeOrgId) return;
    try {
      const res = await apiClient.get("/notifications/unread-count");
      setUnreadCount(res.data?.unread_count || 0);
    } catch {
      // ignore transient errors
    }
  }, [canReadNotifications, auth.activeOrgId]);

  useEffect(() => {
    loadUnreadCount();
    if (!canReadNotifications || !auth.activeOrgId) return;
    const id = setInterval(loadUnreadCount, 30000);
    return () => clearInterval(id);
  }, [loadUnreadCount, canReadNotifications, auth.activeOrgId]);

  const toggleNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && canReadNotifications) {
      setNotifLoading(true);
      try {
        const res = await apiClient.get("/notifications?page=1&page_size=12");
        setNotifications(res.data?.items || []);
      } catch {
        setNotifications([]);
      } finally {
        setNotifLoading(false);
      }
    }
  };

  const handleMarkRead = async (n) => {
    try {
      if (!n.read_at) {
        await apiClient.patch(`/notifications/${n.id}/read`);
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === n.id ? { ...item, read_at: new Date().toISOString() } : item
          )
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // ignore
    }
    const aggType = String(n.aggregate_type || "").toUpperCase();
    if (n.aggregate_id) {
      if (aggType === "COMPLAINT") {
        setNotifOpen(false);
        navigate(`/complaints/${n.aggregate_id}`);
      } else if (aggType === "INVESTIGATION") {
        setNotifOpen(false);
        navigate(`/investigations/${n.aggregate_id}`);
      } else if (aggType === "DEVIATION") {
        setNotifOpen(false);
        navigate(`/deviations/${n.aggregate_id}`);
      } else if (aggType === "CAPA") {
        setNotifOpen(false);
        navigate(`/capas/${n.aggregate_id}`);
      } else if (aggType === "BATCH") {
        setNotifOpen(false);
        navigate(`/batches/${n.aggregate_id}`);
      } else if (aggType === "DOCUMENT") {
        setNotifOpen(false);
        navigate(`/documents/${n.aggregate_id}`);
      } else if (aggType === "SOP") {
        setNotifOpen(false);
        navigate(`/sops/${n.aggregate_id}`);
      } else if (aggType === "PRODUCT") {
        setNotifOpen(false);
        navigate(`/products/${n.aggregate_id}`);
      }
    }
  };

  const visibleNav = useMemo(() => {
    const permSet = new Set(auth.permissions?.permission_codes || []);
    const isSuperAdmin = auth.user?.platform_role === "PLATFORM_SUPER_ADMIN";
    const isExternal = Boolean(auth.customerProfile || auth.chemistProfile) && (auth.memberships || []).length === 0;

    return NAV_ITEMS.filter((item) => {
      if (item.platformRole) return auth.user?.platform_role === item.platformRole;
      if (item.allowSuperAdmin && isSuperAdmin) return true;
      if (item.hideForSuperAdmin && isSuperAdmin) return false;
      if (item.hideForExternalProfile && isExternal) return false;
      if (item.permission) return permSet.has(item.permission);
      if (item.anyPermissions) return item.anyPermissions.some((p) => permSet.has(p));
      return true;
    });
  }, [auth.permissions, auth.user, auth.customerProfile, auth.chemistProfile, auth.memberships]);

  const activeMembership = (auth.memberships || []).find(
    (m) => m.organization_id === auth.activeOrgId
  );

  const initials = (auth.user?.full_name || "OQ")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const handleLogout = async () => {
    await dispatch(logoutUser());
    navigate("/login", { replace: true });
  };

  return (
    <div className="qms-layout" data-theme={theme}>
      <aside className="qms-sidebar">
        <div className="qms-brand" style={{ paddingBottom: 18 }}>
          <div className="qms-brand-mark">▣</div>
          <div>
            <strong>OJASYN</strong>
            <small>QMS Platform</small>
          </div>
        </div>

        <nav
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 4,
            marginTop: 14,
            overflowY: "auto",
            flex: 1,
          }}
          aria-label="Main navigation"
        >
          {visibleNav.map((item) => (
            <NavLink
              key={item.id}
              to={item.path}
              className={({ isActive }) => `qms-nav-link ${isActive ? "active" : ""}`}
            >
              <span aria-hidden="true" style={{ width: 18, textAlign: "center" }}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="qms-sidebar-bottom">
          <div style={{ fontWeight: 700, color: "var(--c-dce3ed)" }}>
            {activeMembership?.organization_name ||
              (auth.user?.platform_role === "PLATFORM_SUPER_ADMIN"
                ? "Platform Governance"
                : "External Portal")}
          </div>
          {activeMembership?.role_codes?.join(", ") ||
            auth.user?.platform_role ||
            (auth.chemistProfile ? "Chemist Account" : auth.customerProfile ? "Customer Account" : "User")}
          <div style={{ marginTop: 10 }}>
            <button
              type="button"
              className="qms-btn qms-btn-sm"
              style={{ width: "100%" }}
              onClick={handleLogout}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="qms-content">
        <header className="qms-topbar" style={{ gap: 12 }}>
          <div
            className="qms-topbar-label"
            style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 140px", minWidth: 0 }}
          >
            <span>Ojasyn QMS</span>
            {activeMembership && (
              <>
                <span style={{ color: "var(--c-7467a9)" }}>/</span>
                <strong
                  style={{
                    color: "var(--c-f2f5fa)",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {activeMembership.organization_name}
                </strong>
                <StatusBadge status={activeMembership.organization_status} />
              </>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              position: "relative",
              flexShrink: 0,
            }}
          >
            <SystemStatusIndicator />

            {(auth.memberships || []).length > 0 && (
              <select
                aria-label="Active organization"
                className="qms-select"
                style={{
                  width: "auto",
                  minWidth: 140,
                  maxWidth: 210,
                  padding: "6px 10px",
                  fontSize: 12,
                }}
                value={auth.activeOrgId || ""}
                onChange={(e) => dispatch(switchOrganization(e.target.value))}
              >
                {auth.memberships.map((m) => (
                  <option key={m.organization_id} value={m.organization_id}>
                    {m.organization_name} ({m.membership_status})
                  </option>
                ))}
              </select>
            )}

            {canReadNotifications && (
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  className="qms-theme-toggle"
                  onClick={toggleNotifications}
                  aria-label="Notifications"
                >
                  <span>🔔</span>
                  <span>{unreadCount}</span>
                </button>
                {notifOpen && (
                  <div
                    className="qms-card"
                    style={{
                      position: "absolute",
                      right: 0,
                      top: "calc(100% + 8px)",
                      width: 340,
                      maxHeight: 380,
                      overflowY: "auto",
                      zIndex: 70,
                      padding: 14,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 10,
                      }}
                    >
                      <strong style={{ fontSize: 13 }}>Notifications</strong>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="qms-btn qms-btn-sm"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate("/notifications");
                          }}
                        >
                          View all
                        </button>
                        <button
                          type="button"
                          className="qms-btn qms-btn-sm"
                          onClick={() => setNotifOpen(false)}
                        >
                          Close
                        </button>
                      </div>
                    </div>
                    {notifLoading ? (
                      <div className="qms-muted">Loading...</div>
                    ) : notifications.length === 0 ? (
                      <div className="qms-muted">No notifications yet.</div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleMarkRead(n)}
                            style={{
                              textAlign: "left",
                              padding: 10,
                              borderRadius: 8,
                              border: "1px solid var(--c-30415a)",
                              background: n.read_at ? "transparent" : "rgba(137, 101, 255, 0.12)",
                              color: "var(--c-f2f5fa)",
                              cursor: "pointer",
                            }}
                          >
                            <div style={{ fontSize: 12, fontWeight: 700 }}>{n.title}</div>
                            <div className="qms-muted" style={{ fontSize: 11, marginTop: 3 }}>
                              {n.body}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <button
              className="qms-theme-toggle"
              type="button"
              onClick={() => setTheme((c) => (c === "dark" ? "light" : "dark"))}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            >
              <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
              {theme === "dark" ? "Light" : "Dark"}
            </button>

            <button
              type="button"
              onClick={() => navigate("/profile")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "none",
                border: 0,
                color: "var(--c-eef2f7)",
                cursor: "pointer",
                padding: 0,
              }}
            >
              <span className="qms-avatar">{initials}</span>
              <span style={{ textAlign: "left", fontSize: 12, fontWeight: 600 }}>
                {auth.user?.full_name || "User"}
              </span>
            </button>

            <button
              type="button"
              className="qms-btn qms-btn-sm"
              onClick={handleLogout}
              aria-label="Sign out"
            >
              Sign out
            </button>
          </div>
        </header>

        <main className="qms-main-scroll">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
