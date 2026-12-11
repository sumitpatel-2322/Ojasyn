import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  closeDeviation,
  getDeviation,
  listActiveMemberships,
  listCapas,
  submitDeviationReview,
  updateDeviation,
} from "../../api/qmsActions";
import {
  APPROVAL_DECISION,
  DEVIATION_CLASSIFICATION,
  formatEnumLabel,
} from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import ReasonDialog from "../../components/common/ReasonDialog";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const EDITABLE_DEVIATION_STATUSES = ["OPEN", "UNDER_INVESTIGATION", "CAPA_PENDING"];

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function toDatetimeLocalValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatMemberLabel(m) {
  const roles = (m.role_assignments || [])
    .map((r) => r.role_code)
    .filter(Boolean)
    .join(", ");
  const title = m.user?.full_name || m.designation || m.member_type || "Member";
  return `${title}${m.employee_code ? ` (${m.employee_code})` : ""}${roles ? ` · ${roles}` : ""} [${m.id.slice(0, 8)}]`;
}

export default function DeviationDetailPage() {
  const { deviationId } = useParams();
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canReadCapas = usePermission("capa.read");
  const canReadMemberships = usePermission("membership.read");
  const orgId = auth.activeOrgId;

  const [deviation, setDeviation] = useState(null);
  const [linkedCapas, setLinkedCapas] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null);

  // Submit for QA review dialog
  const [submitReviewOpen, setSubmitReviewOpen] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  // QA Review / Close modal
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeDecision, setCloseDecision] = useState("APPROVED");
  const [closureComments, setClosureComments] = useState("");
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState(null);

  const loadDeviation = useCallback(async () => {
    if (!deviationId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getDeviation(deviationId);
      setDeviation(data);
      if (canReadCapas) {
        try {
          const capaRes = await listCapas({ deviation_id: deviationId, page_size: 50 });
          setLinkedCapas(capaRes.items || []);
        } catch {
          setLinkedCapas([]);
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [deviationId, canReadCapas]);

  useEffect(() => {
    loadDeviation();
  }, [loadDeviation]);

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

  const openEditModal = () => {
    if (!deviation) return;
    setEditForm({
      title: deviation.title || "",
      description: deviation.description || "",
      classification: deviation.classification || "MAJOR",
      status: EDITABLE_DEVIATION_STATUSES.includes(deviation.status)
        ? deviation.status
        : "OPEN",
      is_mandatory_for_closure: Boolean(deviation.is_mandatory_for_closure),
      immediate_containment: deviation.immediate_containment || "",
      impact_assessment: deviation.impact_assessment || "",
      root_cause_summary: deviation.root_cause_summary || "",
      owner_membership_id: deviation.owner_membership_id || "",
      due_at: toDatetimeLocalValue(deviation.due_at),
      reason: "",
    });
    setEditError(null);
    setEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!deviation) return;
    setEditError(null);

    if (editForm.title.trim().length < 3) {
      setEditError("Title must be at least 3 characters.");
      return;
    }
    if (editForm.description.trim().length < 5) {
      setEditError("Description must be at least 5 characters.");
      return;
    }

    setSavingEdit(true);
    try {
      const payload = {
        row_version: deviation.row_version,
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        classification: editForm.classification,
        status: editForm.status,
        is_mandatory_for_closure: Boolean(editForm.is_mandatory_for_closure),
        immediate_containment: editForm.immediate_containment.trim() || null,
        impact_assessment: editForm.impact_assessment.trim() || null,
        root_cause_summary: editForm.root_cause_summary.trim() || null,
        owner_membership_id: editForm.owner_membership_id.trim() || null,
        due_at: editForm.due_at ? new Date(editForm.due_at).toISOString() : null,
        reason: editForm.reason.trim() || null,
      };
      const updated = await updateDeviation(deviation.id, payload);
      setDeviation(updated);
      toast.success(`Deviation ${updated.deviation_number} updated (v${updated.row_version}).`);
      setEditOpen(false);
    } catch (err) {
      setEditError(err);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSubmitForReview = async ({ reason }) => {
    if (!deviation) return;
    setSubmittingReview(true);
    setError(null);
    try {
      const updated = await submitDeviationReview(deviation.id, {
        row_version: deviation.row_version,
        comments: reason,
      });
      setDeviation(updated);
      toast.success(`Deviation ${updated.deviation_number} submitted for QA Review.`);
      setSubmitReviewOpen(false);
    } catch (err) {
      setError(err);
      setSubmitReviewOpen(false);
    } finally {
      setSubmittingReview(false);
    }
  };

  const openCloseModal = () => {
    setCloseDecision(
      deviation?.status === "QA_REVIEW" ? "APPROVED" : "REQUEST_MORE_WORK"
    );
    setClosureComments("");
    setCloseError(null);
    setCloseModalOpen(true);
  };

  const handleCloseSubmit = async (e) => {
    e.preventDefault();
    if (!deviation) return;
    if (closureComments.trim().length < 3) {
      setCloseError("Closure comments must be at least 3 characters.");
      return;
    }
    setClosing(true);
    setCloseError(null);
    try {
      const updated = await closeDeviation(deviation.id, {
        row_version: deviation.row_version,
        decision: closeDecision,
        closure_comments: closureComments.trim(),
      });
      setDeviation(updated);
      toast.success(
        updated.status === "CLOSED"
          ? `Deviation ${updated.deviation_number} closed.`
          : `Deviation ${updated.deviation_number} returned for further work.`
      );
      setCloseModalOpen(false);
    } catch (err) {
      setCloseError(err);
    } finally {
      setClosing(false);
    }
  };

  if (loading && !deviation) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading deviation details..." />
      </div>
    );
  }

  if (!deviation) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error || "Deviation not found."} onReload={loadDeviation} />
        <div>
          <Link to="/deviations" className="qms-btn">
            ← Back to Deviations
          </Link>
        </div>
      </div>
    );
  }

  const canSubmitReview = EDITABLE_DEVIATION_STATUSES.includes(deviation.status);
  const isClosed = deviation.status === "CLOSED";
  const isQaReview = deviation.status === "QA_REVIEW";
  const myUserId = auth.user?.id;
  const myMembershipId = auth.permissions?.membership_id;
  const isMakerCheckerSelf =
    (myUserId &&
      (deviation.created_by_user_id === myUserId ||
        deviation.submitted_for_review_by_user_id === myUserId)) ||
    (myMembershipId && deviation.submitted_for_review_by_membership_id === myMembershipId);

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
            <Link to="/deviations" className="qms-btn qms-btn-sm">
              ← Deviations
            </Link>
            <span className="qms-eyebrow" style={{ marginBottom: 0 }}>
              {deviation.deviation_number}
            </span>
            <StatusBadge status={deviation.status} />
            <StatusBadge status={deviation.classification} />
            <span
              className={`qms-badge ${
                deviation.is_mandatory_for_closure ? "qms-badge-warning" : "qms-badge-neutral"
              }`}
            >
              {deviation.is_mandatory_for_closure ? "Mandatory for Closure" : "Non-mandatory"}
            </span>
            <span className="qms-muted" style={{ fontSize: 11.5 }}>
              v{deviation.row_version}
            </span>
          </div>
          <h1>{deviation.title}</h1>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 6 }}>
            {deviation.complaint_id && (
              <Link
                to={`/complaints/${deviation.complaint_id}`}
                style={{ color: "var(--c-d0bdff)", fontSize: 12.5, fontWeight: 600 }}
              >
                View Linked Complaint →
              </Link>
            )}
            {deviation.investigation_id && (
              <Link
                to={`/investigations/${deviation.investigation_id}`}
                style={{ color: "var(--c-d0bdff)", fontSize: 12.5, fontWeight: 600 }}
              >
                View Linked Investigation →
              </Link>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <PermissionGate permission="deviation.manage">
            {!isClosed && (
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={isQaReview}
                title={
                  isQaReview
                    ? "Deviations in QA Review cannot be edited directly."
                    : "Edit deviation details"
                }
                onClick={openEditModal}
              >
                Edit
              </button>
            )}
          </PermissionGate>

          <PermissionGate anyPermissions={["deviation.manage", "deviation.create"]}>
            {canSubmitReview && (
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={() => setSubmitReviewOpen(true)}
              >
                Submit for QA Review
              </button>
            )}
          </PermissionGate>

          <PermissionGate permission="deviation.close">
            {!isClosed && (
              <button
                type="button"
                className="qms-btn qms-btn-danger"
                onClick={openCloseModal}
              >
                QA Review / Close
              </button>
            )}
          </PermissionGate>

          <PermissionGate permission="capa.manage">
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={() =>
                navigate(
                  `/capas?deviation_id=${deviation.id}${
                    deviation.complaint_id ? `&complaint_id=${deviation.complaint_id}` : ""
                  }${
                    deviation.investigation_id
                      ? `&investigation_id=${deviation.investigation_id}`
                      : ""
                  }&create=1`
                )
              }
            >
              + Create Linked CAPA
            </button>
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner
        error={error}
        onReload={loadDeviation}
        onDismiss={() => setError(null)}
      />

      <div className="qms-grid-2">
        <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0 }}>Deviation Details & Assessment</h3>

          <div>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
              Description
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
              {deviation.description || "—"}
            </div>
          </div>

          <div>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
              Immediate Containment
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
              {deviation.immediate_containment || "—"}
            </div>
          </div>

          <div>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
              Impact Assessment
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
              {deviation.impact_assessment || "—"}
            </div>
          </div>

          <div>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
              Root Cause Summary
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
              {deviation.root_cause_summary || "—"}
            </div>
          </div>
        </div>

        <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ margin: 0 }}>Lifecycle & Traceability</h3>

          <div className="qms-grid-2" style={{ gap: 12 }}>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Source Type</div>
              <div style={{ fontWeight: 600 }}>{formatEnumLabel(deviation.source_type)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Occurred At</div>
              <div>{formatDate(deviation.occurred_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Due At</div>
              <div>{formatDate(deviation.due_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Owner Membership ID</div>
              <div style={{ fontSize: 12, fontFamily: "monospace" }}>
                {deviation.owner_membership_id || "—"}
              </div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Submitted for QA Review</div>
              <div>{formatDate(deviation.submitted_for_review_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Closed At</div>
              <div>{formatDate(deviation.closed_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Created At</div>
              <div>{formatDate(deviation.created_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Updated At</div>
              <div>{formatDate(deviation.updated_at)}</div>
            </div>
          </div>

          {deviation.closure_comments && (
            <div style={{ marginTop: 6, paddingTop: 12, borderTop: "1px solid var(--c-202a42)" }}>
              <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
                QA Review / Closure Comments
              </div>
              <div style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>
                {deviation.closure_comments}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Linked CAPAs */}
      {canReadCapas && (
        <div className="qms-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Linked CAPAs ({linkedCapas.length})</h3>
          </div>
          {linkedCapas.length === 0 ? (
            <p className="qms-muted" style={{ margin: 0 }}>
              No CAPAs linked to this deviation yet.
            </p>
          ) : (
            <div className="qms-table-wrap">
              <table className="qms-table">
                <thead>
                  <tr>
                    <th>CAPA #</th>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Severity</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {linkedCapas.map((c) => (
                    <tr
                      key={c.id}
                      className="clickable"
                      onClick={() => navigate(`/capas/${c.id}`)}
                    >
                      <td>
                        <strong style={{ color: "var(--c-d0bdff)" }}>{c.capa_number}</strong>
                      </td>
                      <td>{c.title}</td>
                      <td>{formatEnumLabel(c.capa_type)}</td>
                      <td><StatusBadge status={c.severity} /></td>
                      <td><StatusBadge status={c.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Edit Modal */}
      {editOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-dev-title"
            onSubmit={handleEditSubmit}
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="edit-dev-title" style={{ margin: 0 }}>
                Edit {deviation.deviation_number}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={savingEdit}
                onClick={() => setEditOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={editError}
              onReload={() => {
                setEditOpen(false);
                loadDeviation();
              }}
              onDismiss={() => setEditError(null)}
            />

            <div className="qms-field">
              <label htmlFor="dev-edit-title">Title *</label>
              <input
                id="dev-edit-title"
                className="qms-input"
                value={editForm.title}
                onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                required
                minLength={3}
                maxLength={255}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="dev-edit-class">Classification</label>
                <select
                  id="dev-edit-class"
                  className="qms-select"
                  value={editForm.classification}
                  onChange={(e) => setEditForm((f) => ({ ...f, classification: e.target.value }))}
                >
                  {DEVIATION_CLASSIFICATION.map((c) => (
                    <option key={c} value={c}>
                      {formatEnumLabel(c)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="dev-edit-status">Status</label>
                <select
                  id="dev-edit-status"
                  className="qms-select"
                  value={editForm.status}
                  onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                >
                  {EDITABLE_DEVIATION_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="dev-edit-desc">Description *</label>
              <textarea
                id="dev-edit-desc"
                className="qms-textarea"
                rows={3}
                value={editForm.description}
                onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                required
                minLength={5}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="dev-edit-containment">Immediate Containment</label>
              <textarea
                id="dev-edit-containment"
                className="qms-textarea"
                rows={2}
                value={editForm.immediate_containment}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, immediate_containment: e.target.value }))
                }
              />
            </div>

            <div className="qms-field">
              <label htmlFor="dev-edit-impact">Impact Assessment</label>
              <textarea
                id="dev-edit-impact"
                className="qms-textarea"
                rows={2}
                value={editForm.impact_assessment}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, impact_assessment: e.target.value }))
                }
              />
            </div>

            <div className="qms-field">
              <label htmlFor="dev-edit-root-cause">Root Cause Summary</label>
              <textarea
                id="dev-edit-root-cause"
                className="qms-textarea"
                rows={2}
                value={editForm.root_cause_summary}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, root_cause_summary: e.target.value }))
                }
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="dev-edit-owner">Owner Membership ID</label>
                {canReadMemberships && members.length > 0 ? (
                  <select
                    id="dev-edit-owner"
                    className="qms-select"
                    value={editForm.owner_membership_id}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                  >
                    <option value="">-- Select member --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatMemberLabel(m)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="dev-edit-owner"
                    className="qms-input"
                    value={editForm.owner_membership_id}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                    placeholder="Membership UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="dev-edit-due">Due At</label>
                <input
                  id="dev-edit-due"
                  type="datetime-local"
                  className="qms-input"
                  value={editForm.due_at}
                  onChange={(e) => setEditForm((f) => ({ ...f, due_at: e.target.value }))}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="dev-edit-reason">Audit Reason (optional)</label>
              <input
                id="dev-edit-reason"
                className="qms-input"
                value={editForm.reason}
                onChange={(e) => setEditForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Reason for update..."
                maxLength={1000}
              />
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
                checked={Boolean(editForm.is_mandatory_for_closure)}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, is_mandatory_for_closure: e.target.checked }))
                }
              />
              Mandatory for linked complaint closure
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={savingEdit}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Submit for QA Review */}
      <ReasonDialog
        open={submitReviewOpen}
        title="Submit Deviation for QA Review"
        description={`Submit ${deviation.deviation_number} (v${deviation.row_version}) for independent QA review and closure.`}
        reasonLabel="Submission Comments"
        placeholder="Summarize containment, impact assessment, and readiness for QA review..."
        confirmLabel="Submit for QA Review"
        loading={submittingReview}
        onSubmit={handleSubmitForReview}
        onCancel={() => setSubmitReviewOpen(false)}
      />

      {/* QA Review / Close Modal */}
      {closeModalOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !closing) setCloseModalOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-dev-title"
            onSubmit={handleCloseSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="close-dev-title" style={{ margin: 0 }}>
                QA Review & Close {deviation.deviation_number}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={closing}
                onClick={() => setCloseModalOpen(false)}
              >
                ×
              </button>
            </div>

            {isMakerCheckerSelf && (
              <div className="qms-banner" role="note">
                <div>
                  <strong>Maker-Checker Policy Notice:</strong> You created or submitted this
                  deviation for review. Independent QA review requires another authorized user
                  (attempting to close your own deviation will return{" "}
                  <code>MAKER_CHECKER_VIOLATION</code>).
                </div>
              </div>
            )}

            {!isQaReview && (
              <div className="qms-banner qms-banner-info" role="note">
                <div>
                  This deviation is currently in <strong>{formatEnumLabel(deviation.status)}</strong>.
                  Approving &amp; closing requires <strong>QA Review</strong> status first.
                </div>
              </div>
            )}

            <ErrorBanner
              error={closeError}
              onReload={() => {
                setCloseModalOpen(false);
                loadDeviation();
              }}
              onDismiss={() => setCloseError(null)}
            />

            <div className="qms-field">
              <label htmlFor="dev-close-decision">QA Decision *</label>
              <select
                id="dev-close-decision"
                className="qms-select"
                value={closeDecision}
                onChange={(e) => setCloseDecision(e.target.value)}
              >
                {APPROVAL_DECISION.map((d) => (
                  <option key={d} value={d}>
                    {formatEnumLabel(d)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label htmlFor="dev-close-comments">QA Closure / Review Comments *</label>
              <textarea
                id="dev-close-comments"
                className="qms-textarea"
                rows={4}
                value={closureComments}
                onChange={(e) => setClosureComments(e.target.value)}
                placeholder="Enter QA review decision rationale (minimum 3 characters)..."
                required
                minLength={3}
                maxLength={2000}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={closing}
                onClick={() => setCloseModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={closing}>
                {closing ? "Submitting..." : "Submit QA Decision"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
