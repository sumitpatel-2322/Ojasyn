import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import DataTable from "../../components/common/DataTable";
import EmptyState from "../../components/common/EmptyState";
import { useAnyPermission, usePermission } from "../../components/common/PermissionGate";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner } from "../../components/common/Toast";
import {
  fetchPageTotal,
  formatDate,
  formatDateTime,
  pct,
  safeGet,
  shortId,
} from "./dashboardUtils";
import "./dashboard.css";

export default function OrgAdminDashboardPage() {
  const activeOrgId = useSelector((state) => state.auth.activeOrgId);

  const canReadOrg = usePermission("org.read");
  const canReadSites = usePermission("site.read");
  const canReadMemberships = usePermission("membership.read");
  const canEmailAdmin = usePermission("email_intake.admin");
  const canEmailAny = useAnyPermission(["email_intake.admin", "email_intake.triage"]);
  const canReadAudit = usePermission("audit.read");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [org, setOrg] = useState(null);
  const [sites, setSites] = useState([]);
  const [sitesTotal, setSitesTotal] = useState(0);
  const [memberships, setMemberships] = useState([]);
  const [memberKpis, setMemberKpis] = useState({
    total: null,
    pendingApproval: null,
    invited: null,
  });
  const [emailConnectionsCount, setEmailConnectionsCount] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [auditTotal, setAuditTotal] = useState(null);

  const loadDashboard = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [
        orgRes,
        sitesRes,
        memTotalRes,
        memPendingRes,
        memInvitedRes,
        memListRes,
        emailRes,
        auditRes,
      ] = await Promise.all([
        canReadOrg
          ? safeGet(`/onboarding/organizations/${activeOrgId}`)
          : Promise.resolve(null),
        canReadSites
          ? safeGet(`/organizations/${activeOrgId}/sites`, { params: { page: 1, page_size: 10 } })
          : Promise.resolve(null),
        canReadMemberships
          ? fetchPageTotal(`/organizations/${activeOrgId}/memberships`)
          : Promise.resolve(null),
        canReadMemberships
          ? fetchPageTotal(`/organizations/${activeOrgId}/memberships`, {
              status: "PENDING_APPROVAL",
            })
          : Promise.resolve(null),
        canReadMemberships
          ? fetchPageTotal(`/organizations/${activeOrgId}/memberships`, { status: "INVITED" })
          : Promise.resolve(null),
        canReadMemberships
          ? safeGet(`/organizations/${activeOrgId}/memberships`, {
              params: { page: 1, page_size: 6 },
            })
          : Promise.resolve(null),
        canEmailAdmin ? fetchPageTotal("/email-intake/connections") : Promise.resolve(null),
        canReadAudit
          ? safeGet("/audit-events", { params: { page: 1, page_size: 6 } })
          : Promise.resolve(null),
      ]);

      if (orgRes && !orgRes.ok && !orgRes.forbidden) {
        setError(orgRes.error);
      }

      setOrg(orgRes?.ok ? orgRes.data : null);
      setSites(sitesRes?.ok ? sitesRes.data?.items || [] : []);
      setSitesTotal(sitesRes?.ok ? sitesRes.data?.total ?? 0 : 0);

      setMemberKpis({
        total: memTotalRes?.ok ? memTotalRes.total : null,
        pendingApproval: memPendingRes?.ok ? memPendingRes.total : null,
        invited: memInvitedRes?.ok ? memInvitedRes.total : null,
      });
      setMemberships(memListRes?.ok ? memListRes.data?.items || [] : []);
      setEmailConnectionsCount(emailRes?.ok ? emailRes.total : null);
      setAuditEvents(auditRes?.ok ? auditRes.data?.items || [] : []);
      setAuditTotal(auditRes?.ok ? auditRes.data?.total ?? 0 : null);
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, canReadOrg, canReadSites, canReadMemberships, canEmailAdmin, canReadAudit]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!activeOrgId) {
    return (
      <div className="qms-page-wrap">
        <div className="qms-card">
          <EmptyState
            icon="◈"
            title="No Active Organization Selected"
            description="Complete organization onboarding or select an organization from the top bar."
            action={
              <Link to="/onboarding" className="qms-btn qms-btn-primary">
                Go to Onboarding →
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const siteColumns = [
    {
      key: "site_name",
      label: "Facility",
      render: (row) => (
        <div>
          <strong>{row.site_name}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.site_code}
            {row.is_primary_site ? " · Primary Site" : ""}
          </div>
        </div>
      ),
    },
    {
      key: "site_type",
      label: "Type",
      render: (row) => <StatusBadge status={row.site_type} />,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const membershipColumns = [
    {
      key: "employee_code",
      label: "Member",
      render: (row) => (
        <div>
          <strong>{row.employee_code || row.designation || `Member ${shortId(row.id)}`}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.designation || row.member_type}
          </div>
        </div>
      ),
    },
    {
      key: "roles",
      label: "Roles",
      render: (row) => {
        const roles = (row.role_assignments || [])
          .map((r) => r.role_code)
          .filter(Boolean);
        return roles.length > 0 ? (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {roles.map((code) => (
              <StatusBadge key={code} status="INFO" label={code} />
            ))}
          </div>
        ) : (
          <span className="qms-muted">No roles assigned</span>
        );
      },
    },
    {
      key: "membership_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.membership_status} />,
    },
  ];

  const auditColumns = [
    {
      key: "action",
      label: "Action",
      render: (row) => (
        <div>
          <strong>{row.action}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.entity_type} · {shortId(row.entity_id)}
          </div>
        </div>
      ),
    },
    {
      key: "actor_type",
      label: "Actor",
      render: (row) => <StatusBadge status={row.actor_type} />,
    },
    {
      key: "reason",
      label: "Reason / Ref",
      render: (row) => (
        <div>
          <span>{row.reason || "—"}</span>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            Ref: {shortId(row.correlation_id)}
          </div>
        </div>
      ),
    },
    {
      key: "occurred_at",
      label: "Occurred At",
      render: (row) => formatDateTime(row.occurred_at),
    },
  ];

  const totalMembers = memberKpis.total ?? 0;
  const pendingTotal = (memberKpis.pendingApproval ?? 0) + (memberKpis.invited ?? 0);

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">ORGANIZATION ADMINISTRATION</div>
          <h1>Organization Dashboard</h1>
          <p>Manage organization profile, registered sites, team memberships, and audit activity.</p>
        </div>
        <div className="dash-header-actions">
          <Link to="/onboarding" className="qms-btn qms-btn-secondary">
            ◈ Org & Onboarding
          </Link>
          {canReadMemberships && (
            <Link to="/organization/members" className="qms-btn qms-btn-primary">
              ♙ Manage Members →
            </Link>
          )}
          {canEmailAny && (
            <Link to="/email-intake" className="qms-btn qms-btn-secondary">
              ✉ Email Intake
            </Link>
          )}
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadDashboard} onDismiss={() => setError(null)} />

      <section className="qms-grid-4">
        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Total Memberships</span>
            <i className="dash-kpi-icon purple">♙</i>
          </div>
          <div className="qms-kpi-value">
            {!canReadMemberships ? "—" : loading ? "…" : memberKpis.total ?? 0}
          </div>
          <div className="qms-kpi-foot">
            {canReadMemberships
              ? `${sitesTotal} registered ${sitesTotal === 1 ? "site" : "sites"}`
              : "Requires membership.read"}
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar"
              style={{ width: totalMembers > 0 ? "100%" : "0%" }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Pending Approval</span>
            <i className="dash-kpi-icon warning">!</i>
          </div>
          <div className="qms-kpi-value">
            {!canReadMemberships ? "—" : loading ? "…" : memberKpis.pendingApproval ?? 0}
          </div>
          <div className="qms-kpi-foot">
            {canReadMemberships
              ? `${pct(memberKpis.pendingApproval ?? 0, totalMembers)}% awaiting QA/Admin sign-off`
              : "Requires membership.read"}
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar warning"
              style={{ width: `${pct(memberKpis.pendingApproval ?? 0, totalMembers)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Invited Members</span>
            <i className="dash-kpi-icon info">✉</i>
          </div>
          <div className="qms-kpi-value">
            {!canReadMemberships ? "—" : loading ? "…" : memberKpis.invited ?? 0}
          </div>
          <div className="qms-kpi-foot">
            {canReadMemberships
              ? `${pendingTotal} total pending onboarding actions`
              : "Requires membership.read"}
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar info"
              style={{ width: `${pct(memberKpis.invited ?? 0, totalMembers)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Email Connections</span>
            <i className="dash-kpi-icon success">⌂</i>
          </div>
          <div className="qms-kpi-value">
            {!canEmailAdmin ? "—" : loading ? "…" : emailConnectionsCount ?? 0}
          </div>
          <div className="qms-kpi-foot">
            {canEmailAdmin
              ? "Configured inbound complaint channels"
              : `${sitesTotal} active facilities`}
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar success"
              style={{ width: (emailConnectionsCount ?? 0) > 0 ? "100%" : "0%" }}
            />
          </div>
        </article>
      </section>

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Active Organization</h2>
              <p>Registered legal entity and onboarding verification status</p>
            </div>
            {org?.status && <StatusBadge status={org.status} />}
          </div>

          {org ? (
            <div className="dash-kv-grid">
              <div className="dash-kv-item">
                <span>Legal Name</span>
                <strong>{org.legal_name}</strong>
              </div>
              <div className="dash-kv-item">
                <span>Organization Type</span>
                <strong>{org.organization_type}</strong>
              </div>
              <div className="dash-kv-item">
                <span>Business Email</span>
                <strong>{org.business_email}</strong>
              </div>
              <div className="dash-kv-item">
                <span>Country / Timezone</span>
                <strong>
                  {org.country_of_registration} · {org.timezone}
                </strong>
              </div>
              <div className="dash-kv-item">
                <span>Verified At</span>
                <strong>{formatDate(org.verified_at)}</strong>
              </div>
              <div className="dash-kv-item">
                <span>Sites Registered</span>
                <strong>{sitesTotal}</strong>
              </div>
            </div>
          ) : (
            <EmptyState
              icon="◈"
              title={canReadOrg ? "Organization details unavailable" : "Restricted"}
              description={
                canReadOrg
                  ? "Could not load details for the selected organization."
                  : "Requires org.read permission to view full organization metadata."
              }
            />
          )}
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Administrative Quick Actions</h2>
              <p>Jump directly to organization setup, team governance, or email intake</p>
            </div>
          </div>

          <div className="dash-action-list">
            <Link to="/onboarding" className="dash-action-link">
              <div>
                <strong>Organization & Sites Setup</strong>
                <small>Review addresses, regulatory licenses, facilities, and departments</small>
              </div>
              <span>→</span>
            </Link>

            {canReadMemberships && (
              <Link to="/organization/members" className="dash-action-link">
                <div>
                  <strong>Team Members & Approvals</strong>
                  <small>
                    Invite staff, assign site-scoped roles, and approve pending memberships
                  </small>
                </div>
                <span>→</span>
              </Link>
            )}

            {canEmailAny && (
              <Link to="/email-intake" className="dash-action-link">
                <div>
                  <strong>Email Intake & Triage</strong>
                  <small>Manage inbound complaint email connections and triage queue</small>
                </div>
                <span>→</span>
              </Link>
            )}
          </div>
        </article>
      </section>

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Sites & Facilities ({sitesTotal})</h2>
              <p>Registered manufacturing, QC, and distribution sites</p>
            </div>
            <Link to="/onboarding" className="qms-btn qms-btn-sm">
              Manage Sites →
            </Link>
          </div>
          {canReadSites ? (
            <DataTable
              columns={siteColumns}
              data={sites}
              total={sitesTotal}
              loading={loading}
              emptyTitle="No sites registered"
              emptyDescription="Add your first manufacturing or QC site in Onboarding."
            />
          ) : (
            <EmptyState
              icon="🔒"
              title="Site List Restricted"
              description="Requires site.read permission."
            />
          )}
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Recent Memberships ({memberKpis.total ?? 0})</h2>
              <p>Latest employee memberships and role assignments</p>
            </div>
            {canReadMemberships && (
              <Link to="/organization/members" className="qms-btn qms-btn-sm">
                View Directory →
              </Link>
            )}
          </div>
          {canReadMemberships ? (
            <DataTable
              columns={membershipColumns}
              data={memberships}
              total={memberships.length}
              loading={loading}
              emptyTitle="No memberships found"
              emptyDescription="Invite team members to join this organization."
            />
          ) : (
            <EmptyState
              icon="🔒"
              title="Memberships Restricted"
              description="Requires membership.read permission."
            />
          )}
        </article>
      </section>

      {canReadAudit && (
        <section className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Recent Audit Events {auditTotal !== null ? `(${auditTotal})` : ""}</h2>
              <p>Immutable compliance and governance trail for the active organization</p>
            </div>
            <button type="button" className="qms-btn qms-btn-sm" onClick={loadDashboard}>
              ↻ Refresh
            </button>
          </div>
          <DataTable
            columns={auditColumns}
            data={auditEvents}
            total={auditEvents.length}
            loading={loading}
            emptyTitle="No audit events recorded"
            emptyDescription="Audit events will appear as organization actions occur."
          />
        </section>
      )}
    </div>
  );
}
