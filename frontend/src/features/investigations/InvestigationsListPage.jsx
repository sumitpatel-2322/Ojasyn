import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createInvestigation, listInvestigations } from "../../api/investigations";
import {
  INVESTIGATION_STATUS,
  INVESTIGATION_TRIGGER_TYPE,
  formatEnumLabel,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { PermissionGate } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function InvestigationsListPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [complaintInput, setComplaintInput] = useState(searchParams.get("complaint_id") || "");
  const [batchInput, setBatchInput] = useState(searchParams.get("batch_id") || "");
  const [appliedComplaintId, setAppliedComplaintId] = useState(
    searchParams.get("complaint_id") || ""
  );
  const [appliedBatchId, setAppliedBatchId] = useState(searchParams.get("batch_id") || "");
  const [filterError, setFilterError] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Open Investigation Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [triggerType, setTriggerType] = useState("MANUAL");
  const [title, setTitle] = useState("");
  const [scopeSummary, setScopeSummary] = useState("");
  const [complaintId, setComplaintId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [deviationId, setDeviationId] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listInvestigations({
        status: statusFilter || undefined,
        complaint_id: appliedComplaintId || undefined,
        batch_id: appliedBatchId || undefined,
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
  }, [statusFilter, appliedComplaintId, appliedBatchId, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    setFilterError(null);
    const trimmedComplaint = complaintInput.trim();
    const trimmedBatch = batchInput.trim();

    if (trimmedComplaint && !UUID_REGEX.test(trimmedComplaint)) {
      setFilterError("Complaint ID filter must be a valid UUID.");
      return;
    }
    if (trimmedBatch && !UUID_REGEX.test(trimmedBatch)) {
      setFilterError("Batch ID filter must be a valid UUID.");
      return;
    }

    setAppliedComplaintId(trimmedComplaint);
    setAppliedBatchId(trimmedBatch);
    setPage(1);
  };

  const handleResetFilters = () => {
    setStatusFilter("");
    setComplaintInput("");
    setBatchInput("");
    setAppliedComplaintId("");
    setAppliedBatchId("");
    setFilterError(null);
    setPage(1);
  };

  const openCreateModal = () => {
    setTriggerType("MANUAL");
    setTitle("");
    setScopeSummary("");
    setComplaintId(appliedComplaintId || "");
    setBatchId(appliedBatchId || "");
    setDeviationId("");
    setDueAt("");
    setCreateError(null);
    setModalOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 3) {
      setCreateError("Investigation title must be at least 3 characters.");
      return;
    }

    const trimmedComplaint = complaintId.trim();
    const trimmedBatch = batchId.trim();
    const trimmedDeviation = deviationId.trim();

    if (trimmedComplaint && !UUID_REGEX.test(trimmedComplaint)) {
      setCreateError("Complaint ID must be a valid UUID.");
      return;
    }
    if (trimmedBatch && !UUID_REGEX.test(trimmedBatch)) {
      setCreateError("Batch ID must be a valid UUID.");
      return;
    }
    if (trimmedDeviation && !UUID_REGEX.test(trimmedDeviation)) {
      setCreateError("Deviation ID must be a valid UUID.");
      return;
    }

    const payload = {
      trigger_type: triggerType,
      title: trimmedTitle,
    };
    if (scopeSummary.trim()) payload.scope_summary = scopeSummary.trim();
    if (trimmedComplaint) payload.complaint_id = trimmedComplaint;
    if (trimmedBatch) payload.batch_id = trimmedBatch;
    if (trimmedDeviation) payload.deviation_id = trimmedDeviation;
    if (dueAt) payload.due_at = new Date(dueAt).toISOString();

    setCreating(true);
    try {
      const created = await createInvestigation(payload);
      toast.success(`Investigation ${created.investigation_number} opened.`);
      setModalOpen(false);
      navigate(`/investigations/${created.id}`);
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    {
      key: "investigation_number",
      label: "Investigation #",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>
          {row.investigation_number}
        </span>
      ),
    },
    {
      key: "title",
      label: "Title & Scope",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.title}</div>
          {row.scope_summary && (
            <div
              className="qms-muted"
              style={{
                fontSize: 11.5,
                maxWidth: 380,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {row.scope_summary}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "trigger_type",
      label: "Trigger",
      render: (row) => (
        <span className="qms-badge qms-badge-neutral">
          {formatEnumLabel(row.trigger_type)}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "qa_decision",
      label: "QA Decision",
      render: (row) =>
        row.qa_decision ? (
          <StatusBadge status={row.qa_decision} />
        ) : (
          <span className="qms-muted">Pending</span>
        ),
    },
    {
      key: "opened_at",
      label: "Opened",
      render: (row) => <span className="qms-muted">{formatDate(row.opened_at)}</span>,
    },
    {
      key: "due_at",
      label: "Due At",
      render: (row) => <span className="qms-muted">{formatDate(row.due_at)}</span>,
    },
    {
      key: "row_version",
      label: "Ver",
      render: (row) => <span className="qms-muted">v{row.row_version}</span>,
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">ROOT-CAUSE ANALYSIS & COMPLIANCE</div>
          <h1>Investigations</h1>
          <p>
            Manage AI-assisted root-cause investigations, deterministic SOP compliance checks,
            hypotheses, and QA-reviewed reports.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PermissionGate permission="investigation.open">
            <button
              type="button"
              className="qms-btn qms-btn-primary"
              onClick={openCreateModal}
            >
              + Open Investigation
            </button>
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error || filterError} onDismiss={() => { setError(null); setFilterError(null); }} />

      <div className="qms-card">
        <form
          onSubmit={handleApplyFilters}
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "flex-end",
            marginBottom: 16,
          }}
        >
          <div className="qms-field" style={{ minWidth: 180, flex: "1 1 180px" }}>
            <label htmlFor="inv-filter-status">Status</label>
            <select
              id="inv-filter-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {INVESTIGATION_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 220, flex: "1 1 220px" }}>
            <label htmlFor="inv-filter-complaint">Complaint ID (UUID)</label>
            <input
              id="inv-filter-complaint"
              className="qms-input"
              value={complaintInput}
              onChange={(e) => setComplaintInput(e.target.value)}
              placeholder="Optional complaint UUID..."
            />
          </div>

          <div className="qms-field" style={{ minWidth: 220, flex: "1 1 220px" }}>
            <label htmlFor="inv-filter-batch">Batch ID (UUID)</label>
            <input
              id="inv-filter-batch"
              className="qms-input"
              value={batchInput}
              onChange={(e) => setBatchInput(e.target.value)}
              placeholder="Optional batch UUID..."
            />
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="qms-btn qms-btn-primary">
              Apply
            </button>
            <button type="button" className="qms-btn" onClick={handleResetFilters}>
              Reset
            </button>
            <button type="button" className="qms-btn qms-btn-secondary" onClick={load}>
              ↻ Refresh
            </button>
          </div>
        </form>

        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No investigations found"
          emptyDescription="No investigations match the selected filters."
          onRowClick={(row) => navigate(`/investigations/${row.id}`)}
        />
      </div>

      {/* Open Investigation Modal */}
      {modalOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creating) setModalOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            onSubmit={handleCreateSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>Open Investigation</h3>
            <p className="qms-muted" style={{ margin: 0 }}>
              Initiate a root-cause investigation linked to a complaint, deviation, batch, or manual trigger.
            </p>

            <ErrorBanner error={createError} onDismiss={() => setCreateError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="inv-create-trigger">Trigger Type *</label>
                <select
                  id="inv-create-trigger"
                  className="qms-select"
                  value={triggerType}
                  onChange={(e) => setTriggerType(e.target.value)}
                >
                  {INVESTIGATION_TRIGGER_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="inv-create-due">Due At (optional)</label>
                <input
                  id="inv-create-due"
                  type="datetime-local"
                  className="qms-input"
                  value={dueAt}
                  onChange={(e) => setDueAt(e.target.value)}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="inv-create-title">Title *</label>
              <input
                id="inv-create-title"
                className="qms-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={3}
                maxLength={255}
                placeholder="e.g., Blister seal integrity investigation for Batch PCM-2026-001"
              />
            </div>

            <div className="qms-field">
              <label htmlFor="inv-create-scope">Scope Summary</label>
              <textarea
                id="inv-create-scope"
                className="qms-textarea"
                rows={3}
                maxLength={5000}
                value={scopeSummary}
                onChange={(e) => setScopeSummary(e.target.value)}
                placeholder="Describe scope, affected materials/batches, and investigation focus..."
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="inv-create-complaint">Complaint ID (optional UUID)</label>
                <input
                  id="inv-create-complaint"
                  className="qms-input"
                  value={complaintId}
                  onChange={(e) => setComplaintId(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                />
              </div>

              <div className="qms-field">
                <label htmlFor="inv-create-batch">Batch ID (optional UUID)</label>
                <input
                  id="inv-create-batch"
                  className="qms-input"
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="inv-create-deviation">Deviation ID (optional UUID)</label>
              <input
                id="inv-create-deviation"
                className="qms-input"
                value={deviationId}
                onChange={(e) => setDeviationId(e.target.value)}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={creating}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creating}>
                {creating ? "Opening..." : "Open Investigation"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
