import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  createDeviation,
  listActiveMemberships,
  listDeviations,
} from "../../api/qmsActions";
import {
  DEVIATION_CLASSIFICATION,
  DEVIATION_SOURCE_TYPE,
  DEVIATION_STATUS,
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

function defaultSourceTypeFromLinks(complaintId, investigationId) {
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

export default function DeviationsListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canCreate = usePermission("deviation.create");
  const canReadMemberships = usePermission("membership.read");
  const myMembershipId = auth.permissions?.membership_id || "";
  const orgId = auth.activeOrgId;

  const initialComplaintId = searchParams.get("complaint_id") || "";
  const initialInvestigationId = searchParams.get("investigation_id") || "";
  const initialCreate = searchParams.get("create") === "1";

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [statusFilter, setStatusFilter] = useState("");
  const [classificationFilter, setClassificationFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [complaintIdFilter, setComplaintIdFilter] = useState(initialComplaintId);
  const [investigationIdFilter, setInvestigationIdFilter] = useState(initialInvestigationId);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [members, setMembers] = useState([]);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [form, setForm] = useState(() => ({
    title: "",
    description: "",
    classification: "MAJOR",
    source_type: defaultSourceTypeFromLinks(initialComplaintId, initialInvestigationId),
    is_mandatory_for_closure: true,
    immediate_containment: "",
    impact_assessment: "",
    complaint_id: initialComplaintId,
    investigation_id: initialInvestigationId,
    owner_membership_id: myMembershipId,
  }));

  useEffect(() => {
    if (initialCreate && canCreate) {
      setForm({
        title: "",
        description: "",
        classification: "MAJOR",
        source_type: defaultSourceTypeFromLinks(initialComplaintId, initialInvestigationId),
        is_mandatory_for_closure: true,
        immediate_containment: "",
        impact_assessment: "",
        complaint_id: initialComplaintId,
        investigation_id: initialInvestigationId,
        owner_membership_id: myMembershipId,
      });
      setCreateError(null);
      setCreateOpen(true);
    }
  }, [initialCreate, initialComplaintId, initialInvestigationId, canCreate, myMembershipId]);

  useEffect(() => {
    if (!canReadMemberships || !orgId) return;
    let cancelled = false;
    listActiveMemberships(orgId)
      .then((res) => {
        if (!cancelled) setMembers(res.items || []);
      })
      .catch(() => {
        // Fallback to manual UUID entry
      });
    return () => {
      cancelled = true;
    };
  }, [canReadMemberships, orgId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listDeviations({
        status: statusFilter || undefined,
        classification: classificationFilter || undefined,
        source_type: sourceFilter || undefined,
        complaint_id: complaintIdFilter.trim() || undefined,
        investigation_id: investigationIdFilter.trim() || undefined,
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
    classificationFilter,
    sourceFilter,
    complaintIdFilter,
    investigationIdFilter,
    page,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setStatusFilter("");
    setClassificationFilter("");
    setSourceFilter("");
    setComplaintIdFilter("");
    setInvestigationIdFilter("");
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const openCreateModal = () => {
    setForm({
      title: "",
      description: "",
      classification: "MAJOR",
      source_type: defaultSourceTypeFromLinks(complaintIdFilter, investigationIdFilter),
      is_mandatory_for_closure: true,
      immediate_containment: "",
      impact_assessment: "",
      complaint_id: complaintIdFilter.trim(),
      investigation_id: investigationIdFilter.trim(),
      owner_membership_id: myMembershipId,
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
    if (form.description.trim().length < 5) {
      setCreateError("Description must be at least 5 characters.");
      return;
    }

    setCreating(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        classification: form.classification,
        source_type: form.source_type,
        is_mandatory_for_closure: Boolean(form.is_mandatory_for_closure),
        immediate_containment: form.immediate_containment.trim() || null,
        impact_assessment: form.impact_assessment.trim() || null,
        complaint_id: form.complaint_id.trim() || null,
        investigation_id: form.investigation_id.trim() || null,
        owner_membership_id: form.owner_membership_id.trim() || null,
      };
      const created = await createDeviation(payload);
      toast.success(`Deviation ${created.deviation_number} raised.`);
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
      key: "deviation_number",
      label: "Deviation #",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>{row.deviation_number}</span>
      ),
    },
    {
      key: "title",
      label: "Title",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.title}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            {row.is_mandatory_for_closure ? "Mandatory for closure" : "Non-mandatory"}
          </div>
        </div>
      ),
    },
    {
      key: "classification",
      label: "Classification",
      render: (row) => <StatusBadge status={row.classification} />,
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

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">QMS DEVIATION MANAGEMENT</div>
          <h1>Deviations</h1>
          <p>Log quality deviations, coordinate containment and impact assessments, and route for QA closure.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PermissionGate permission="deviation.create">
            <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateModal}>
              + Raise Deviation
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
            <label htmlFor="dev-filter-status">Status</label>
            <select
              id="dev-filter-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {DEVIATION_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 155, flex: "1 1 155px" }}>
            <label htmlFor="dev-filter-class">Classification</label>
            <select
              id="dev-filter-class"
              className="qms-select"
              value={classificationFilter}
              onChange={(e) => {
                setClassificationFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Classifications</option>
              {DEVIATION_CLASSIFICATION.map((c) => (
                <option key={c} value={c}>
                  {formatEnumLabel(c)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 170, flex: "1 1 170px" }}>
            <label htmlFor="dev-filter-source">Source Type</label>
            <select
              id="dev-filter-source"
              className="qms-select"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Sources</option>
              {DEVIATION_SOURCE_TYPE.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 175, flex: "1 1 175px" }}>
            <label htmlFor="dev-filter-complaint">Complaint ID</label>
            <input
              id="dev-filter-complaint"
              className="qms-input"
              value={complaintIdFilter}
              onChange={(e) => {
                setComplaintIdFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Optional UUID"
            />
          </div>

          <div className="qms-field" style={{ minWidth: 175, flex: "1 1 175px" }}>
            <label htmlFor="dev-filter-investigation">Investigation ID</label>
            <input
              id="dev-filter-investigation"
              className="qms-input"
              value={investigationIdFilter}
              onChange={(e) => {
                setInvestigationIdFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Optional UUID"
            />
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

        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No deviations found"
          emptyDescription="No deviations match the selected filters."
          onRowClick={(row) => navigate(`/deviations/${row.id}`)}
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
            aria-labelledby="raise-dev-title"
            onSubmit={handleCreateSubmit}
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="raise-dev-title" style={{ margin: 0 }}>
                Raise Deviation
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
              <label htmlFor="dev-create-title">Title *</label>
              <input
                id="dev-create-title"
                className="qms-input"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Brief summary of the deviation (min 3 characters)"
                required
                minLength={3}
                maxLength={255}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="dev-create-class">Classification *</label>
                <select
                  id="dev-create-class"
                  className="qms-select"
                  value={form.classification}
                  onChange={(e) => setForm((f) => ({ ...f, classification: e.target.value }))}
                >
                  {DEVIATION_CLASSIFICATION.map((c) => (
                    <option key={c} value={c}>
                      {formatEnumLabel(c)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="dev-create-source">Source Type *</label>
                <select
                  id="dev-create-source"
                  className="qms-select"
                  value={form.source_type}
                  onChange={(e) => setForm((f) => ({ ...f, source_type: e.target.value }))}
                >
                  {DEVIATION_SOURCE_TYPE.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="dev-create-desc">Description *</label>
              <textarea
                id="dev-create-desc"
                className="qms-textarea"
                rows={4}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Describe what deviated from expected procedure, specification, or GMP requirement (min 5 characters)..."
                required
                minLength={5}
                maxLength={10000}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="dev-create-containment">Immediate Containment</label>
              <textarea
                id="dev-create-containment"
                className="qms-textarea"
                rows={2}
                value={form.immediate_containment}
                onChange={(e) => setForm((f) => ({ ...f, immediate_containment: e.target.value }))}
                placeholder="Containment steps taken immediately..."
                maxLength={5000}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="dev-create-impact">Impact Assessment</label>
              <textarea
                id="dev-create-impact"
                className="qms-textarea"
                rows={2}
                value={form.impact_assessment}
                onChange={(e) => setForm((f) => ({ ...f, impact_assessment: e.target.value }))}
                placeholder="Product quality, patient safety, or batch impact assessment..."
                maxLength={5000}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="dev-create-complaint">Linked Complaint ID</label>
                <input
                  id="dev-create-complaint"
                  className="qms-input"
                  value={form.complaint_id}
                  onChange={(e) => setForm((f) => ({ ...f, complaint_id: e.target.value }))}
                  placeholder="Optional Complaint UUID"
                />
              </div>

              <div className="qms-field">
                <label htmlFor="dev-create-investigation">Linked Investigation ID</label>
                <input
                  id="dev-create-investigation"
                  className="qms-input"
                  value={form.investigation_id}
                  onChange={(e) => setForm((f) => ({ ...f, investigation_id: e.target.value }))}
                  placeholder="Optional Investigation UUID"
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="dev-create-owner">Owner Membership ID</label>
              {canReadMemberships && members.length > 0 ? (
                <select
                  id="dev-create-owner"
                  className="qms-select"
                  value={form.owner_membership_id}
                  onChange={(e) => setForm((f) => ({ ...f, owner_membership_id: e.target.value }))}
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
                  id="dev-create-owner"
                  className="qms-input"
                  value={form.owner_membership_id}
                  onChange={(e) => setForm((f) => ({ ...f, owner_membership_id: e.target.value }))}
                  placeholder="Optional Membership UUID (defaults to your membership)"
                />
              )}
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
                checked={form.is_mandatory_for_closure}
                onChange={(e) =>
                  setForm((f) => ({ ...f, is_mandatory_for_closure: e.target.checked }))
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
                {creating ? "Raising..." : "Raise Deviation"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
