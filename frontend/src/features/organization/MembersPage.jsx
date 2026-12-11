import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { apiClient, parseApiError } from "../../api/client";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import ReasonDialog from "../../components/common/ReasonDialog";
import EmptyState from "../../components/common/EmptyState";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const STATUS_FILTERS = ["ALL", "ACTIVE", "PENDING_APPROVAL", "INVITED", "REVOKED"];

function trimOrNull(v) {
  const s = String(v || "").trim();
  return s ? s : null;
}

export default function MembersPage() {
  const toast = useToast();
  const auth = useSelector((state) => state.auth);
  const activeOrgId = auth.activeOrgId;

  const canInvite = usePermission("membership.invite");
  const canApprove = usePermission("membership.approve");
  const canRevokeMember = usePermission("membership.revoke");
  const canAssignRole = usePermission("role.assign");
  const canRevokeRole = usePermission("role.revoke");

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [members, setMembers] = useState([]);
  const [total, setTotal] = useState(0);
  const [rolesCatalog, setRolesCatalog] = useState([]);
  const [sites, setSites] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Selected member drawer/modal
  const [selectedMember, setSelectedMember] = useState(null);

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: "",
    requested_role_codes: [],
    site_ids: [],
    department_id: "",
    employee_code: "",
    designation: "",
    expires_in_hours: 72,
  });
  const [createdInvitation, setCreatedInvitation] = useState(null);

  // Revoke invitation by ID modal (backend constraint #3: no list invitations endpoint)
  const [revokeInvOpen, setRevokeInvOpen] = useState(false);
  const [revokeInvId, setRevokeInvId] = useState("");
  const [revokeInvReason, setRevokeInvReason] = useState("");

  // Member actions state
  const [approveTarget, setApproveTarget] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeRoleTarget, setRevokeRoleTarget] = useState(null);

  const [assignSiteForm, setAssignSiteForm] = useState({
    site_id: "",
    assignment_type: "PRIMARY",
    reason: "",
  });

  const [assignRoleForm, setAssignRoleForm] = useState({
    role_code: "",
    scope_type: "SITE",
    site_id: "",
    reason: "",
  });

  const loadMetadata = useCallback(async () => {
    if (!activeOrgId) return;
    try {
      const [rolesRes, sitesRes, deptRes] = await Promise.all([
        apiClient.get("/roles", { skipOrgHeader: true }),
        apiClient.get(`/organizations/${activeOrgId}/sites?page=1&page_size=100`).catch(() => ({ data: { items: [] } })),
        apiClient.get(`/organizations/${activeOrgId}/departments?page=1&page_size=100`).catch(() => ({ data: { items: [] } })),
      ]);
      const tenantRoles = (rolesRes.data || []).filter(
        (r) => r.status === "ACTIVE" && r.role_scope !== "PLATFORM" && r.role_scope !== "PARTNER"
      );
      setRolesCatalog(tenantRoles);
      const siteList = sitesRes.data?.items || [];
      setSites(siteList);
      setDepartments(deptRes.data?.items || []);

      if (tenantRoles.length > 0) {
        setAssignRoleForm((prev) => ({
          ...prev,
          role_code: prev.role_code || tenantRoles[0].role_code,
        }));
      }
      if (siteList.length > 0) {
        setAssignSiteForm((prev) => ({ ...prev, site_id: prev.site_id || siteList[0].id }));
        setAssignRoleForm((prev) => ({ ...prev, site_id: prev.site_id || siteList[0].id }));
      }
    } catch {
      // metadata failures handled gracefully
    }
  }, [activeOrgId]);

  const loadMemberships = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
      });
      if (statusFilter !== "ALL") {
        params.set("status", statusFilter);
      }
      const res = await apiClient.get(`/organizations/${activeOrgId}/memberships?${params.toString()}`);
      const items = res.data?.items || [];
      setMembers(items);
      setTotal(res.data?.total || 0);
      setSelectedMember((curr) => (curr ? items.find((m) => m.id === curr.id) || curr : null));
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, page, statusFilter]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadMemberships();
  }, [loadMemberships]);

  const siteById = useMemo(() => {
    const map = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const deptById = useMemo(() => {
    const map = {};
    for (const d of departments) map[d.id] = d;
    return map;
  }, [departments]);

  const toggleInviteRole = (roleCode) => {
    setInviteForm((prev) => {
      const exists = prev.requested_role_codes.includes(roleCode);
      return {
        ...prev,
        requested_role_codes: exists
          ? prev.requested_role_codes.filter((c) => c !== roleCode)
          : [...prev.requested_role_codes, roleCode],
      };
    });
  };

  const toggleInviteSite = (siteId) => {
    setInviteForm((prev) => {
      const exists = prev.site_ids.includes(siteId);
      return {
        ...prev,
        site_ids: exists ? prev.site_ids.filter((id) => id !== siteId) : [...prev.site_ids, siteId],
      };
    });
  };

  const handleCreateInvitation = async (e) => {
    e.preventDefault();
    if (inviteForm.requested_role_codes.length === 0) {
      setError({ friendlyMessage: "Select at least one role for the invitation." });
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const payload = {
        email: inviteForm.email.trim().toLowerCase(),
        requested_role_codes: inviteForm.requested_role_codes,
        site_ids: inviteForm.site_ids,
        department_id: trimOrNull(inviteForm.department_id),
        employee_code: trimOrNull(inviteForm.employee_code),
        designation: trimOrNull(inviteForm.designation),
        expires_in_hours: Number(inviteForm.expires_in_hours) || 72,
      };
      const res = await apiClient.post(`/organizations/${activeOrgId}/invitations`, payload);
      setCreatedInvitation(res.data);
      toast.success(`Invitation created for ${res.data.email}.`);
      setInviteForm({
        email: "",
        requested_role_codes: [],
        site_ids: [],
        department_id: "",
        employee_code: "",
        designation: "",
        expires_in_hours: 72,
      });
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeInvitation = async (invId, reasonText) => {
    setError(null);
    setBusy(true);
    try {
      await apiClient.post(`/invitations/${invId.trim()}/revoke`, {
        reason: reasonText.trim(),
      });
      toast.success("Invitation revoked.");
      if (createdInvitation?.id === invId) {
        setCreatedInvitation((prev) => (prev ? { ...prev, status: "REVOKED" } : null));
      }
      setRevokeInvOpen(false);
      setRevokeInvId("");
      setRevokeInvReason("");
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveMembership = async ({ reason }) => {
    if (!approveTarget) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.post(`/memberships/${approveTarget.id}/approve`, {
        row_version: approveTarget.row_version,
        reason,
        approve_pending_roles: true,
        approve_pending_sites: true,
      });
      toast.success("Membership approved.");
      setApproveTarget(null);
      setSelectedMember(res.data);
      await loadMemberships();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeMembership = async ({ reason }) => {
    if (!revokeTarget) return;
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.post(`/memberships/${revokeTarget.id}/revoke`, {
        row_version: revokeTarget.row_version,
        reason,
      });
      toast.success("Membership revoked.");
      setRevokeTarget(null);
      setSelectedMember(res.data);
      await loadMemberships();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAssignSite = async (siteIdOverride) => {
    if (!selectedMember) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.post(`/memberships/${selectedMember.id}/sites`, {
        site_id: siteIdOverride || assignSiteForm.site_id,
        assignment_type: assignSiteForm.assignment_type,
        reason: trimOrNull(assignSiteForm.reason),
      });
      toast.success("Site assigned.");
      setAssignSiteForm((prev) => ({ ...prev, reason: "" }));
      await loadMemberships();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAssignRole = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        role_code: assignRoleForm.role_code,
        scope_type: assignRoleForm.scope_type,
        site_id: assignRoleForm.scope_type === "SITE" ? assignRoleForm.site_id : null,
        reason: assignRoleForm.reason.trim(),
      };
      await apiClient.post(`/memberships/${selectedMember.id}/roles`, payload);
      toast.success(`Role ${assignRoleForm.role_code} assigned.`);
      setAssignRoleForm((prev) => ({ ...prev, reason: "" }));
      await loadMemberships();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeRole = async ({ reason }) => {
    if (!selectedMember || !revokeRoleTarget) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.delete(
        `/memberships/${selectedMember.id}/roles/${revokeRoleTarget.id}?reason=${encodeURIComponent(reason)}`,
        { data: { reason } }
      );
      toast.success(`Role ${revokeRoleTarget.role_code || ""} revoked.`);
      setRevokeRoleTarget(null);
      await loadMemberships();
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      key: "employee_code",
      label: "Employee",
      render: (row) => (
        <div>
          <strong>{row.employee_code || "—"}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.designation || row.member_type}
          </div>
        </div>
      ),
    },
    {
      key: "user_id",
      label: "User ID",
      render: (row) => <code style={{ fontSize: 11 }}>{String(row.user_id).slice(0, 8)}…</code>,
    },
    {
      key: "department_id",
      label: "Department",
      render: (row) =>
        row.department_id ? deptById[row.department_id]?.department_code || "Assigned" : "—",
    },
    {
      key: "roles",
      label: "Roles",
      render: (row) => {
        const activeOrPending = (row.role_assignments || []).filter((r) => r.status !== "REVOKED");
        if (activeOrPending.length === 0) return <span className="qms-muted">None</span>;
        return (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {activeOrPending.map((ra) => (
              <StatusBadge
                key={ra.id}
                status={ra.status}
                label={`${ra.role_code || "ROLE"} (${ra.scope_type})`}
              />
            ))}
          </div>
        );
      },
    },
    {
      key: "sites",
      label: "Sites",
      render: (row) => {
        const activeOrPending = (row.site_assignments || []).filter((s) => s.status !== "REVOKED");
        if (activeOrPending.length === 0) return <span className="qms-muted">Org-wide / None</span>;
        return activeOrPending
          .map((sa) => siteById[sa.site_id]?.site_code || String(sa.site_id).slice(0, 6))
          .join(", ");
      },
    },
    {
      key: "membership_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.membership_status} />,
    },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <button
          type="button"
          className="qms-btn qms-btn-sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedMember(row);
          }}
        >
          Manage
        </button>
      ),
    },
  ];

  if (!activeOrgId) {
    return (
      <div className="qms-page-wrap">
        <div className="qms-card">
          <EmptyState
            title="No Active Organization"
            description="Select an active organization from the top bar to manage team memberships."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">PEOPLE &amp; ACCESS GOVERNANCE</div>
          <h1>Team Members &amp; Invitations</h1>
          <p>
            Manage organization memberships, maker-checker approvals, site assignments, and RBAC roles.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PermissionGate permission="membership.invite">
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={() => setRevokeInvOpen(true)}
            >
              Revoke Invitation by ID
            </button>
            <button
              type="button"
              className="qms-btn qms-btn-primary"
              onClick={() => {
                setCreatedInvitation(null);
                setInviteOpen(true);
              }}
            >
              + Invite Member
            </button>
          </PermissionGate>
          <button type="button" className="qms-btn" onClick={loadMemberships} disabled={loading}>
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          error={error}
          onReload={loadMemberships}
          onDismiss={() => setError(null)}
        />
      )}

      <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div className="qms-tabs" style={{ borderBottom: 0, paddingBottom: 0 }}>
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                className={`qms-tab ${statusFilter === st ? "active" : ""}`}
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
              >
                {st.replaceAll("_", " ")}
              </button>
            ))}
          </div>
          <span className="qms-muted">Total: {total}</span>
        </div>

        <div className="qms-muted" style={{ fontSize: 11.5 }}>
          Note: Pending invitations without acceptance are tracked by invitation token/ID upon creation;
          accepted invitations awaiting approval appear under <strong>PENDING APPROVAL</strong>.
        </div>

        <DataTable
          columns={columns}
          data={members}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          onRowClick={(row) => setSelectedMember(row)}
          emptyTitle="No memberships match this filter"
          emptyDescription="Invite team members or switch the status filter."
        />
      </div>

      {/* Invite Member Modal */}
      {inviteOpen && canInvite && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setInviteOpen(false);
          }}
        >
          <div className="qms-modal" style={{ width: "min(640px, 100%)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Invite Team Member</h3>
              <button type="button" className="qms-btn qms-btn-sm" onClick={() => setInviteOpen(false)}>
                ×
              </button>
            </div>

            {createdInvitation ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="qms-banner qms-banner-success" style={{ flexDirection: "column", gap: 8 }}>
                  <strong>Invitation Created ({createdInvitation.status})</strong>
                  <span>
                    Email: <strong>{createdInvitation.email}</strong> · Invitation ID:{" "}
                    <code>{createdInvitation.id}</code>
                  </span>
                  {createdInvitation.requires_quality_approval && (
                    <span className="qms-muted">
                      Quality-sensitive roles selected: requires QMS_HEAD / two-phase approval on acceptance.
                    </span>
                  )}
                </div>

                {createdInvitation.invite_token && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <label className="qms-muted" style={{ fontSize: 12 }}>
                      Invite Token (shown once)
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <code
                        style={{
                          flex: 1,
                          padding: "8px 10px",
                          borderRadius: 6,
                          background: "var(--c-0d1726)",
                          wordBreak: "break-all",
                          fontSize: 12,
                        }}
                      >
                        {createdInvitation.invite_token}
                      </code>
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(createdInvitation.invite_token);
                          toast.info("Invite token copied.");
                        }}
                      >
                        Copy Token
                      </button>
                    </div>

                    <label className="qms-muted" style={{ fontSize: 12 }}>
                      Shareable Invite URL
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <code
                        style={{
                          flex: 1,
                          padding: "8px 10px",
                          borderRadius: 6,
                          background: "var(--c-0d1726)",
                          wordBreak: "break-all",
                          fontSize: 12,
                        }}
                      >
                        {`${window.location.origin}/invite/${createdInvitation.invite_token}`}
                      </code>
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm qms-btn-primary"
                        onClick={() => {
                          navigator.clipboard?.writeText(
                            `${window.location.origin}/invite/${createdInvitation.invite_token}`
                          );
                          toast.info("Invite URL copied.");
                        }}
                      >
                        Copy URL
                      </button>
                    </div>
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                  {createdInvitation.status === "PENDING" && (
                    <button
                      type="button"
                      className="qms-btn qms-btn-danger"
                      onClick={() =>
                        handleRevokeInvitation(createdInvitation.id, "Revoked by inviting administrator")
                      }
                      disabled={busy}
                    >
                      Revoke This Invitation
                    </button>
                  )}
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="qms-btn qms-btn-secondary"
                      onClick={() => setCreatedInvitation(null)}
                    >
                      Send Another
                    </button>
                    <button
                      type="button"
                      className="qms-btn qms-btn-primary"
                      onClick={() => setInviteOpen(false)}
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateInvitation} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="inv-email">Work email *</label>
                    <input
                      id="inv-email"
                      type="email"
                      className="qms-input"
                      placeholder="colleague@company.com"
                      value={inviteForm.email}
                      onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="inv-hours">Expires in hours</label>
                    <input
                      id="inv-hours"
                      type="number"
                      min={1}
                      max={720}
                      className="qms-input"
                      value={inviteForm.expires_in_hours}
                      onChange={(e) => setInviteForm({ ...inviteForm, expires_in_hours: e.target.value })}
                    />
                  </div>
                </div>

                <div className="qms-grid-3">
                  <div className="qms-field">
                    <label htmlFor="inv-dept">Department</label>
                    <select
                      id="inv-dept"
                      className="qms-select"
                      value={inviteForm.department_id}
                      onChange={(e) => setInviteForm({ ...inviteForm, department_id: e.target.value })}
                    >
                      <option value="">None / Unassigned</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.department_code} — {d.department_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="qms-field">
                    <label htmlFor="inv-empcode">Employee code</label>
                    <input
                      id="inv-empcode"
                      type="text"
                      className="qms-input"
                      placeholder="Optional"
                      value={inviteForm.employee_code}
                      onChange={(e) => setInviteForm({ ...inviteForm, employee_code: e.target.value })}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="inv-desig">Designation</label>
                    <input
                      id="inv-desig"
                      type="text"
                      className="qms-input"
                      placeholder="e.g. QA Specialist"
                      value={inviteForm.designation}
                      onChange={(e) => setInviteForm({ ...inviteForm, designation: e.target.value })}
                    />
                  </div>
                </div>

                <div className="qms-field">
                  <label>Requested Roles * ({inviteForm.requested_role_codes.length} selected)</label>
                  <div
                    style={{
                      maxHeight: 150,
                      overflowY: "auto",
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--c-30415a)",
                      background: "var(--c-0d1726)",
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
                      gap: 6,
                    }}
                  >
                    {rolesCatalog.map((r) => (
                      <label
                        key={r.id}
                        style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, cursor: "pointer" }}
                      >
                        <input
                          type="checkbox"
                          checked={inviteForm.requested_role_codes.includes(r.role_code)}
                          onChange={() => toggleInviteRole(r.role_code)}
                        />
                        <span>
                          {r.role_code} <span className="qms-muted">({r.role_scope})</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="qms-field">
                  <label>Site Assignments (required for SITE-scoped roles)</label>
                  <div
                    style={{
                      maxHeight: 120,
                      overflowY: "auto",
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--c-30415a)",
                      background: "var(--c-0d1726)",
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    {sites.length === 0 ? (
                      <span className="qms-muted">No sites available.</span>
                    ) : (
                      sites.map((s) => (
                        <label
                          key={s.id}
                          style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}
                        >
                          <input
                            type="checkbox"
                            checked={inviteForm.site_ids.includes(s.id)}
                            onChange={() => toggleInviteSite(s.id)}
                          />
                          <span>
                            {s.site_code} — {s.site_name}
                          </span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                  <button type="button" className="qms-btn qms-btn-secondary" onClick={() => setInviteOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                    {busy ? "Creating..." : "Create Invitation"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Revoke Invitation by ID Modal */}
      {revokeInvOpen && canInvite && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setRevokeInvOpen(false);
          }}
        >
          <form
            className="qms-modal"
            onSubmit={(e) => {
              e.preventDefault();
              handleRevokeInvitation(revokeInvId, revokeInvReason);
            }}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>Revoke Pending Invitation</h3>
            <p className="qms-muted" style={{ margin: 0 }}>
              Enter the Invitation UUID returned when the invitation was created.
            </p>
            <div className="qms-field">
              <label>Invitation UUID *</label>
              <input
                type="text"
                className="qms-input"
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                value={revokeInvId}
                onChange={(e) => setRevokeInvId(e.target.value)}
                required
              />
            </div>
            <div className="qms-field">
              <label>Reason * (min 3 chars)</label>
              <textarea
                className="qms-textarea"
                rows={3}
                minLength={3}
                value={revokeInvReason}
                onChange={(e) => setRevokeInvReason(e.target.value)}
                required
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn qms-btn-secondary" onClick={() => setRevokeInvOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-danger" disabled={busy}>
                {busy ? "Revoking..." : "Revoke Invitation"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Member Detail Modal / Drawer */}
      {selectedMember && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setSelectedMember(null);
          }}
        >
          <div className="qms-modal" style={{ width: "min(720px, 100%)", display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div>
                <div className="qms-eyebrow">MEMBERSHIP DETAILS</div>
                <h3 style={{ margin: 0 }}>
                  {selectedMember.employee_code || "Member"}{" "}
                  <StatusBadge status={selectedMember.membership_status} />
                </h3>
                <div className="qms-muted" style={{ fontSize: 12, marginTop: 4 }}>
                  Membership ID: <code>{selectedMember.id}</code> · User ID:{" "}
                  <code>{selectedMember.user_id}</code> · Row v{selectedMember.row_version}
                </div>
              </div>
              <button type="button" className="qms-btn qms-btn-sm" onClick={() => setSelectedMember(null)}>
                ×
              </button>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {canApprove &&
                (selectedMember.membership_status === "PENDING_APPROVAL" ||
                  selectedMember.membership_status === "ACTIVE") && (
                  <button
                    type="button"
                    className="qms-btn qms-btn-primary"
                    onClick={() => setApproveTarget(selectedMember)}
                  >
                    Approve Membership &amp; Pending Roles
                  </button>
                )}

              {canRevokeMember && selectedMember.membership_status !== "REVOKED" && (
                <button
                  type="button"
                  className="qms-btn qms-btn-danger"
                  onClick={() => setRevokeTarget(selectedMember)}
                >
                  Revoke Membership
                </button>
              )}
            </div>

            {/* Site Assignments */}
            <div className="chemist-fields">
              <p className="chemist-fields-title">
                Site Assignments ({(selectedMember.site_assignments || []).length})
              </p>
              {(selectedMember.site_assignments || []).length === 0 ? (
                <div className="qms-muted">No site assignments.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {selectedMember.site_assignments.map((sa) => (
                    <div
                      key={sa.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: "var(--c-0d1726)",
                        border: "1px solid var(--c-30415a)",
                      }}
                    >
                      <span style={{ fontSize: 12.5 }}>
                        <strong>{siteById[sa.site_id]?.site_code || sa.site_id}</strong> (
                        {sa.assignment_type})
                      </span>
                      <StatusBadge status={sa.status} />
                    </div>
                  ))}
                </div>
              )}

              {canAssignRole && sites.length > 0 && (() => {
                const assignedIds = new Set(
                  (selectedMember.site_assignments || [])
                    .filter((sa) => sa.status !== "REVOKED")
                    .map((sa) => sa.site_id)
                );
                const availableSites = sites.filter((s) => !assignedIds.has(s.id));
                if (availableSites.length === 0) {
                  return (
                    <div className="qms-muted" style={{ fontSize: 12, marginTop: 6 }}>
                      All organization sites are already assigned to this member.
                    </div>
                  );
                }
                const effectiveSiteId = availableSites.some((s) => s.id === assignSiteForm.site_id)
                  ? assignSiteForm.site_id
                  : availableSites[0].id;
                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAssignSite(effectiveSiteId);
                    }}
                    style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 6 }}
                  >
                    <div className="qms-field" style={{ flex: 1, minWidth: 160 }}>
                      <label>Site</label>
                      <select
                        className="qms-select"
                        value={effectiveSiteId}
                        onChange={(e) => setAssignSiteForm({ ...assignSiteForm, site_id: e.target.value })}
                        required
                      >
                        {availableSites.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.site_code} — {s.site_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="qms-field" style={{ width: 140 }}>
                      <label>Type</label>
                      <select
                        className="qms-select"
                        value={assignSiteForm.assignment_type}
                        onChange={(e) =>
                          setAssignSiteForm({ ...assignSiteForm, assignment_type: e.target.value })
                        }
                      >
                        <option value="PRIMARY">PRIMARY</option>
                        <option value="SECONDARY">SECONDARY</option>
                        <option value="TEMPORARY">TEMPORARY</option>
                      </select>
                    </div>
                    <div className="qms-field" style={{ flex: 1, minWidth: 150 }}>
                      <label>Reason</label>
                      <input
                        type="text"
                        className="qms-input"
                        placeholder="Optional"
                        value={assignSiteForm.reason}
                        onChange={(e) => setAssignSiteForm({ ...assignSiteForm, reason: e.target.value })}
                      />
                    </div>
                    <button type="submit" className="qms-btn qms-btn-secondary" disabled={busy}>
                      Assign Site
                    </button>
                  </form>
                );
              })()}
            </div>

            {/* Role Assignments */}
            <div className="chemist-fields">
              <p className="chemist-fields-title">
                Role Assignments ({(selectedMember.role_assignments || []).length})
              </p>
              {(selectedMember.role_assignments || []).length === 0 ? (
                <div className="qms-muted">No roles assigned.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {selectedMember.role_assignments.map((ra) => (
                    <div
                      key={ra.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 10px",
                        borderRadius: 8,
                        background: "var(--c-0d1726)",
                        border: "1px solid var(--c-30415a)",
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 12.5 }}>
                        <strong>{ra.role_code || ra.role_id}</strong>{" "}
                        <span className="qms-muted">
                          · {ra.scope_type}
                          {ra.site_id ? ` (${siteById[ra.site_id]?.site_code || ra.site_id})` : ""}
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <StatusBadge status={ra.status} />
                        {canRevokeRole && ra.status === "ACTIVE" && (
                          <button
                            type="button"
                            className="qms-btn qms-btn-sm qms-btn-danger"
                            onClick={() => setRevokeRoleTarget(ra)}
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canAssignRole && (
                <form
                  onSubmit={handleAssignRole}
                  style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}
                >
                  <div className="qms-grid-3">
                    <div className="qms-field">
                      <label>Role *</label>
                      <select
                        className="qms-select"
                        value={assignRoleForm.role_code}
                        onChange={(e) => setAssignRoleForm({ ...assignRoleForm, role_code: e.target.value })}
                        required
                      >
                        {rolesCatalog.map((r) => (
                          <option key={r.id} value={r.role_code}>
                            {r.role_code} ({r.role_scope})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="qms-field">
                      <label>Scope type *</label>
                      <select
                        className="qms-select"
                        value={assignRoleForm.scope_type}
                        onChange={(e) => setAssignRoleForm({ ...assignRoleForm, scope_type: e.target.value })}
                      >
                        <option value="SITE">SITE</option>
                        <option value="ORGANIZATION">ORGANIZATION</option>
                      </select>
                    </div>
                    {assignRoleForm.scope_type === "SITE" && (
                      <div className="qms-field">
                        <label>Site *</label>
                        <select
                          className="qms-select"
                          value={assignRoleForm.site_id}
                          onChange={(e) => setAssignRoleForm({ ...assignRoleForm, site_id: e.target.value })}
                          required
                        >
                          {sites.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.site_code} — {s.site_name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                    <div className="qms-field" style={{ flex: 1 }}>
                      <label>Assignment rationale * (min 3 chars)</label>
                      <input
                        type="text"
                        className="qms-input"
                        minLength={3}
                        placeholder="Reason for granting role"
                        value={assignRoleForm.reason}
                        onChange={(e) => setAssignRoleForm({ ...assignRoleForm, reason: e.target.value })}
                        required
                      />
                    </div>
                    <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                      Assign Role
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <ReasonDialog
        open={Boolean(approveTarget)}
        title="Approve Membership"
        description={`Approve membership ${approveTarget?.employee_code || ""} (v${approveTarget?.row_version || 1}) and any pending roles/sites.`}
        reasonLabel="Approval comments"
        confirmLabel="Approve Membership"
        loading={busy}
        onSubmit={handleApproveMembership}
        onCancel={() => setApproveTarget(null)}
      />

      <ReasonDialog
        open={Boolean(revokeTarget)}
        title="Revoke Membership"
        description={`Revoke membership ${revokeTarget?.employee_code || ""} and all active role assignments.`}
        reasonLabel="Revocation reason"
        confirmLabel="Revoke Membership"
        loading={busy}
        onSubmit={handleRevokeMembership}
        onCancel={() => setRevokeTarget(null)}
      />

      <ReasonDialog
        open={Boolean(revokeRoleTarget)}
        title={`Revoke Role ${revokeRoleTarget?.role_code || ""}`}
        description="Provide an audit reason for revoking this role assignment."
        reasonLabel="Revocation reason"
        confirmLabel="Revoke Role"
        loading={busy}
        onSubmit={handleRevokeRole}
        onCancel={() => setRevokeRoleTarget(null)}
      />
    </div>
  );
}
