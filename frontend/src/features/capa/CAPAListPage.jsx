import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  checkOverdueCapas,
  createCapa,
  listActiveMemberships,
  listCapas,
} from "../../api/qmsActions";
import {
  CAPA_SOURCE_TYPE,
  CAPA_STATUS,
  CAPA_TYPE,
  SEVERITY,
  formatEnumLabel,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function defaultSourceTypeFromLinks(complaintId, investigationId, deviationId) {
  if (deviationId) return "DEVIATION";
  if (investigationId) return "INVESTIGATION";
  if (complaintId) return "COMPLAINT";
  return "MANUAL";
}

function formatMemberLabel(m) {
  const roles = (m.role_assignments || [])
    .map((r) => r.role_code)
    .filter(Boolean)
    .join(", ");
  const title = m.user?.full_name || m.designation || m.member_type || "Member";
  return `${title}${m.employee_code ? ` (${m.employee_code})` : ""}${roles ? ` · ${roles}` : ""} [${m.id.slice(0, 8)}]`;
}

export default function CAPAListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canManage = usePermission("capa.manage");
  const canReadMemberships = usePermission("membership.read");
  const myMembershipId = auth.permissions?.membership_id || "";
  const orgId = auth.activeOrgId;

  const initialComplaintId = searchParams.get("complaint_id") || "";
  const initialInvestigationId = searchParams.get("investigation_id") || "";
  const initialDeviationId = searchParams.get("deviation_id") || "";
  const initialCreate = searchParams.get("create") === "1";

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [statusFilter, setStatusFilter] = useState("");
  const [capaTypeFilter, setCapaTypeFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [complaintIdFilter, setComplaintIdFilter] = useState(initialComplaintId);
  const [investigationIdFilter, setInvestigationIdFilter] = useState(initialInvestigationId);
  const [deviationIdFilter, setDeviationIdFilter] = useState(initialDeviationId);

  const [loading, setLoading] = useState(true);
  const [checkingOverdue, setCheckingOverdue] = useState(false);
  const [error, setError] = useState(null);

  const [members, setMembers] = useState([]);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [form, setForm] = useState(() => ({
    title: "",
    description: "",
    capa_type: "CORRECTIVE",
    source_type: defaultSourceTypeFromLinks(
      initialComplaintId,
      initialInvestigationId,
      initialDeviationId
    ),
    severity: "MEDIUM",
    is_mandatory_for_complaint_closure: true,
    owner_membership_id: myMembershipId,
    due_at: "",
    root_cause_summary: "",
    complaint_id: initialComplaintId,
    investigation_id: initialInvestigationId,
    deviation_id: initialDeviationId,
  }));

  useEffect(() => {
    if (initialCreate && canManage) {
      setForm({
        title: "",
        description: "",
        capa_type: "CORRECTIVE",
        source_type: defaultSourceTypeFromLinks(
          initialComplaintId,
          initialInvestigationId,
          initialDeviationId
        ),
        severity: "MEDIUM",
        is_mandatory_for_complaint_closure: true,
        owner_membership_id: myMembershipId,
        due_at: "",
        root_cause_summary: "",
        complaint_id: initialComplaintId,
        investigation_id: initialInvestigationId,
        deviation_id: initialDeviationId,
      });
      setCreateError(null);
      setCreateOpen(true);
    }
  }, [
    initialCreate,
    initialComplaintId,
    initialInvestigationId,
    initialDeviationId,
    canManage,
    myMembershipId,
  ]);

  useEffect(() => {
    if (!canReadMemberships || !orgId) return;
    let cancelled = false;
    listActiveMemberships(orgId)
      .then((res) => {
        if (!cancelled) setMembers(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadMemberships, orgId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listCapas({
        status: statusFilter || undefined,
        capa_type: capaTypeFilter || undefined,
        source_type: sourceFilter || undefined,
        severity: severityFilter || undefined,
        complaint_id: complaintIdFilter.trim() || undefined,
        investigation_id: investigationIdFilter.trim() || undefined,
        deviation_id: deviationIdFilter.trim() || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [
    statusFilter,
    capaTypeFilter,
    sourceFilter,
    severityFilter,
    complaintIdFilter,
    investigationIdFilter,
    deviationIdFilter,
    page,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setStatusFilter("");
    setCapaTypeFilter("");
    setSourceFilter("");
    setSeverityFilter("");
    setComplaintIdFilter("");
    setInvestigationIdFilter("");
    setDeviationIdFilter("");
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const handleOverdueCheck = async () => {
    setCheckingOverdue(true);
    setError(null);
    try {
      const res = await checkOverdueCapas();
      toast.success(
        `Overdue CAPA check queued: ${res.enqueued_count ?? 0} notification(s) enqueued.`
      );
    } catch (err) {
      setError(err);
    } finally {
      setCheckingOverdue(false);
    }
  };

  const openCreateModal = () => {
    setForm({
      title: "",
      description: "",
      capa_type: "CORRECTIVE",
      source_type: defaultSourceTypeFromLinks(
        complaintIdFilter,
        investigationIdFilter,
        deviationIdFilter
      ),
      severity: "MEDIUM",
      is_mandatory_for_complaint_closure: true,
      owner_membership_id: myMembershipId,
      due_at: "",
      root_cause_summary: "",
      complaint_id: complaintIdFilter.trim(),
      investigation_id: investigationIdFilter.trim(),
      deviation_id: deviationIdFilter.trim(),
    });
    setCreateError(null);
    setCreateOpen(true);
  };

  const closeCreateModal = () => {
    if (creating) return;
    setCreateOpen(false);
    if (searchParams.get("create") === "1") {
      const next = new URLSearchParams(searchParams);
      next.delete("create");
      setSearchParams(next, { replace: true });
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);

    if (form.title.trim().length < 3) {
      setCreateError("Title must be at least 3 characters.");
      return;
    }

    setCreating(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        capa_type: form.capa_type,
        source_type: form.source_type,
        severity: form.severity,
        is_mandatory_for_complaint_closure: Boolean(form.is_mandatory_for_complaint_closure),
        owner_membership_id: form.owner_membership_id.trim() || null,
        due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
        root_cause_summary: form.root_cause_summary.trim() || null,
        complaint_id: form.complaint_id.trim() || null,
        investigation_id: form.investigation_id.trim() || null,
        deviation_id: form.deviation_id.trim() || null,
      };
      const created = await createCapa(payload);
      toast.success(`CAPA ${created.capa_number} created.`);
      setCreateOpen(false);
      if (searchParams.get("create") === "1") {
        const next = new URLSearchParams(searchParams);
        next.delete("create");
        setSearchParams(next, { replace: true });
      }
      await load();
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    {
      key: "capa_number",
      label: "CAPA #",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>{row.capa_number}</span>
      ),
    },
    {
      key: "title",
      label: "Title",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.title}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            {row.is_mandatory_for_complaint_closure
              ? "Mandatory for complaint closure"
              : "Non-mandatory"}
          </div>
        </div>
      ),
    },
    {
      key: "capa_type",
      label: "Type",
      render: (row) => <StatusBadge status={row.capa_type} />,
    },
    {
      key: "severity",
      label: "Severity",
      render: (row) => <StatusBadge status={row.severity} />,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "source_type",
      label: "Source",
      render: (row) => formatEnumLabel(row.source_type),
    },
    {
      key: "due_at",
      label: "Due At",
      render: (row) => <span className="qms-muted">{formatDate(row.due_at)}</span>,
    },
    {
      key: "created_at",
      label: "Created",
      render: (row) => <span className="qms-muted">{formatDate(row.created_at)}</span>,
    },
  ];

  const hasLinkedFilter = Boolean(
    complaintIdFilter.trim() || investigationIdFilter.trim() || deviationIdFilter.trim()
  );

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">CORRECTIVE &amp; PREVENTIVE ACTIONS</div>
          <h1>CAPA Register</h1>
          <p>
            Manage corrective and preventive action plans, track action execution, and verify effectiveness.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PermissionGate permission="capa.manage">
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              disabled={checkingOverdue}
              onClick={handleOverdueCheck}
            >
              {checkingOverdue ? "Checking..." : "Run Overdue Check"}
            </button>
            <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateModal}>
              + Create CAPA
            </button>
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "flex-end",
            marginBottom: 16,
          }}
        >
          <div className="qms-field" style={{ minWidth: 165, flex: "1 1 165px" }}>
            <label htmlFor="capa-filter-status">Status</label>
            <select
              id="capa-filter-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {CAPA_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 150, flex: "1 1 150px" }}>
            <label htmlFor="capa-filter-type">CAPA Type</label>
            <select
              id="capa-filter-type"
              className="qms-select"
              value={capaTypeFilter}
              onChange={(e) => {
                setCapaTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Types</option>
              {CAPA_TYPE.map((t) => (
                <option key={t} value={t}>
                  {formatEnumLabel(t)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 160, flex: "1 1 160px" }}>
            <label htmlFor="capa-filter-source">Source Type</label>
            <select
              id="capa-filter-source"
              className="qms-select"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Sources</option>
              {CAPA_SOURCE_TYPE.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 145, flex: "1 1 145px" }}>
            <label htmlFor="capa-filter-severity">Severity</label>
            <select
              id="capa-filter-severity"
              className="qms-select"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Severities</option>
              {SEVERITY.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="qms-btn" onClick={handleResetFilters}>
              Reset
            </button>
            <button type="button" className="qms-btn qms-btn-secondary" onClick={load}>
              ↻ Refresh
            </button>
          </div>
        </div>

        {hasLinkedFilter && (
          <div
            className="qms-banner qms-banner-info"
            style={{ marginBottom: 14, alignItems: "center" }}
          >
            <div>
              Filtered by linked record:{" "}
              {deviationIdFilter.trim() && <span>Deviation <code>{deviationIdFilter}</code> </span>}
              {investigationIdFilter.trim() && (
                <span>Investigation <code>{investigationIdFilter}</code> </span>
              )}
              {complaintIdFilter.trim() && <span>Complaint <code>{complaintIdFilter}</code> </span>}
            </div>
            <button type="button" className="qms-btn qms-btn-sm" onClick={handleResetFilters}>
              Clear
            </button>
          </div>
        )}

        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No CAPAs found"
          emptyDescription="No CAPAs match the selected filters."
          onRowClick={(row) => navigate(`/capas/${row.id}`)}
        />
      </div>

      {createOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCreateModal();
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-capa-title"
            onSubmit={handleCreateSubmit}
            style={{ width: "min(640px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="create-capa-title" style={{ margin: 0 }}>
                Create CAPA
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={closeCreateModal}
                disabled={creating}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <ErrorBanner error={createError} onDismiss={() => setCreateError(null)} />

            <div className="qms-field">
              <label htmlFor="capa-create-title">Title *</label>
              <input
                id="capa-create-title"
                className="qms-input"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="CAPA title (minimum 3 characters)"
                required
                minLength={3}
                maxLength={255}
              />
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label htmlFor="capa-create-type">CAPA Type *</label>
                <select
                  id="capa-create-type"
                  className="qms-select"
                  value={form.capa_type}
                  onChange={(e) => setForm((f) => ({ ...f, capa_type: e.target.value }))}
                >
                  {CAPA_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="capa-create-source">Source Type *</label>
                <select
                  id="capa-create-source"
                  className="qms-select"
                  value={form.source_type}
                  onChange={(e) => setForm((f) => ({ ...f, source_type: e.target.value }))}
                >
                  {CAPA_SOURCE_TYPE.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="capa-create-severity">Severity *</label>
                <select
                  id="capa-create-severity"
                  className="qms-select"
                  value={form.severity}
                  onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
                >
                  {SEVERITY.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="capa-create-desc">Description</label>
              <textarea
                id="capa-create-desc"
                className="qms-textarea"
                rows={3}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Scope, problem statement, and corrective/preventive objectives..."
                maxLength={10000}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="capa-create-rca">Root Cause Summary</label>
              <textarea
                id="capa-create-rca"
                className="qms-textarea"
                rows={2}
                value={form.root_cause_summary}
                onChange={(e) => setForm((f) => ({ ...f, root_cause_summary: e.target.value }))}
                placeholder="Root cause summary being addressed..."
                maxLength={5000}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="capa-create-owner">Owner Membership ID *</label>
                {canReadMemberships && members.length > 0 ? (
                  <select
                    id="capa-create-owner"
                    className="qms-select"
                    value={form.owner_membership_id}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                  >
                    <option value="">-- Default to current member --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatMemberLabel(m)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="capa-create-owner"
                    className="qms-input"
                    value={form.owner_membership_id}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                    placeholder="Owner Membership UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="capa-create-due">Due At</label>
                <input
                  id="capa-create-due"
                  type="datetime-local"
                  className="qms-input"
                  value={form.due_at}
                  onChange={(e) => setForm((f) => ({ ...f, due_at: e.target.value }))}
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label htmlFor="capa-create-complaint">Complaint ID</label>
                <input
                  id="capa-create-complaint"
                  className="qms-input"
                  value={form.complaint_id}
                  onChange={(e) => setForm((f) => ({ ...f, complaint_id: e.target.value }))}
                  placeholder="Optional UUID"
                />
              </div>

              <div className="qms-field">
                <label htmlFor="capa-create-investigation">Investigation ID</label>
                <input
                  id="capa-create-investigation"
                  className="qms-input"
                  value={form.investigation_id}
                  onChange={(e) => setForm((f) => ({ ...f, investigation_id: e.target.value }))}
                  placeholder="Optional UUID"
                />
              </div>

              <div className="qms-field">
                <label htmlFor="capa-create-deviation">Deviation ID</label>
                <input
                  id="capa-create-deviation"
                  className="qms-input"
                  value={form.deviation_id}
                  onChange={(e) => setForm((f) => ({ ...f, deviation_id: e.target.value }))}
                  placeholder="Optional UUID"
                />
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13,
                color: "var(--c-f2f5fa)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={form.is_mandatory_for_complaint_closure}
                onChange={(e) =>
                  setForm((f) => ({ ...f, is_mandatory_for_complaint_closure: e.target.checked }))
                }
              />
              Mandatory for linked complaint closure
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={closeCreateModal}
                disabled={creating}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creating}>
                {creating ? "Creating..." : "Create CAPA"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
