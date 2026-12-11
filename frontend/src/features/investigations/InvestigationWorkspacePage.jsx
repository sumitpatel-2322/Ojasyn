import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getInvestigation, reviewInvestigation } from "../../api/investigations";
import { APPROVAL_DECISION, formatEnumLabel } from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import { PermissionGate } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import RunsTab from "./workspace/RunsTab";
import EvidenceComplianceTab from "./workspace/EvidenceComplianceTab";
import FindingsHypothesesTab from "./workspace/FindingsHypothesesTab";
import ReportsReviewTab from "./workspace/ReportsReviewTab";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function InvestigationWorkspacePage() {
  const { investigationId } = useParams();
  const toast = useToast();

  const [investigation, setInvestigation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("runs");

  // QA Review Investigation modal state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDecision, setReviewDecision] = useState("APPROVED");
  const [reviewComments, setReviewComments] = useState("");
  const [closureReason, setClosureReason] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  const loadInvestigation = useCallback(
    async ({ silent = false } = {}) => {
      if (!investigationId) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await getInvestigation(investigationId);
        setInvestigation(data);
        if (silent) {
          setError(null);
        }
      } catch (err) {
        if (!silent) {
          setError(err);
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [investigationId]
  );

  useEffect(() => {
    loadInvestigation();
  }, [loadInvestigation]);

  const openReviewModal = () => {
    setReviewDecision("APPROVED");
    setReviewComments("");
    setClosureReason(investigation?.closure_reason || "");
    setReviewError(null);
    setReviewOpen(true);
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!investigation) return;
    if (reviewComments.trim().length < 3) {
      setReviewError("QA comments must be at least 3 characters.");
      return;
    }

    setReviewing(true);
    setReviewError(null);
    try {
      const payload = {
        row_version: investigation.row_version,
        decision: reviewDecision,
        comments: reviewComments.trim(),
      };
      if (closureReason.trim()) {
        payload.closure_reason = closureReason.trim();
      }
      const updated = await reviewInvestigation(investigation.id, payload);
      toast.success(
        `Investigation ${updated.investigation_number} QA decision recorded (${formatEnumLabel(
          updated.qa_decision
        )}).`
      );
      setReviewOpen(false);
      await loadInvestigation();
    } catch (err) {
      setReviewError(err);
    } finally {
      setReviewing(false);
    }
  };

  if (loading && !investigation) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading investigation workspace..." />
      </div>
    );
  }

  if (!investigation) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner
          error={error || "Investigation not found."}
          onReload={() => loadInvestigation()}
        />
        <div>
          <Link to="/investigations" className="qms-btn">
            ← Back to Investigations
          </Link>
        </div>
      </div>
    );
  }

  const runsCount = (investigation.runs || []).length;
  const evidenceCount = (investigation.evidence_references || []).length;
  const complianceCount = (investigation.compliance_results || []).length;
  const findingsCount = (investigation.findings || []).length;
  const hypothesesCount = (investigation.hypotheses || []).length;
  const reportsCount = (investigation.reports || []).length;

  const tabs = [
    { id: "runs", label: `AI Runs (${runsCount})` },
    {
      id: "evidence",
      label: `Evidence & SOP Compliance (${evidenceCount} / ${complianceCount})`,
    },
    {
      id: "findings",
      label: `Findings & Hypotheses (${findingsCount} / ${hypothesesCount})`,
    },
    { id: "reports", label: `Reports & Review (${reportsCount})` },
  ];

  const isClosed = investigation.status === "CLOSED";

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">
            <Link
              to="/investigations"
              style={{ color: "var(--c-a78bfa)", textDecoration: "none" }}
            >
              ← INVESTIGATIONS
            </Link>{" "}
            / WORKSPACE
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0 }}>{investigation.investigation_number}</h1>
            <StatusBadge status={investigation.status} />
            <span className="qms-badge qms-badge-neutral">
              {formatEnumLabel(investigation.trigger_type)}
            </span>
            {investigation.qa_decision && (
              <StatusBadge
                status={investigation.qa_decision}
                label={`QA: ${formatEnumLabel(investigation.qa_decision)}`}
              />
            )}
            <span className="qms-badge qms-badge-neutral">v{investigation.row_version}</span>
          </div>
          <p style={{ fontWeight: 600, color: "var(--c-eef2f7)" }}>{investigation.title}</p>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {investigation.complaint_id && (
            <Link
              to={`/complaints/${investigation.complaint_id}`}
              className="qms-btn qms-btn-sm qms-btn-secondary"
            >
              View Complaint →
            </Link>
          )}
          {investigation.deviation_id && (
            <Link
              to={`/deviations/${investigation.deviation_id}`}
              className="qms-btn qms-btn-sm qms-btn-secondary"
            >
              View Deviation →
            </Link>
          )}
          <button
            type="button"
            className="qms-btn qms-btn-sm"
            onClick={() => loadInvestigation()}
          >
            ↻ Refresh
          </button>
          {!isClosed && (
            <PermissionGate permission="investigation.review">
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={openReviewModal}
              >
                QA Review Investigation
              </button>
            </PermissionGate>
          )}
        </div>
      </div>

      <ErrorBanner
        error={error}
        onReload={() => loadInvestigation()}
        onDismiss={() => setError(null)}
      />

      {/* Investigation Context Summary */}
      <div className="qms-card" style={{ padding: "14px 18px" }}>
        <div className="qms-grid-4" style={{ gap: 12 }}>
          <div>
            <div className="qms-muted" style={{ fontSize: 11, textTransform: "uppercase" }}>
              Opened At
            </div>
            <div style={{ fontSize: 13 }}>{formatDate(investigation.opened_at)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11, textTransform: "uppercase" }}>
              Due At
            </div>
            <div style={{ fontSize: 13 }}>{formatDate(investigation.due_at)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11, textTransform: "uppercase" }}>
              Completed At
            </div>
            <div style={{ fontSize: 13 }}>{formatDate(investigation.completed_at)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11, textTransform: "uppercase" }}>
              Linked Batch ID
            </div>
            <div style={{ fontSize: 12.5 }}>
              {investigation.batch_id ? <code>{investigation.batch_id}</code> : "—"}
            </div>
          </div>
        </div>

        {investigation.scope_summary && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--c-202a42)" }}>
            <div className="qms-muted" style={{ fontSize: 11, textTransform: "uppercase", marginBottom: 4 }}>
              Scope Summary
            </div>
            <div style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{investigation.scope_summary}</div>
          </div>
        )}

        {(investigation.qa_decision_comments || investigation.closure_reason) && (
          <div
            style={{
              marginTop: 12,
              paddingTop: 10,
              borderTop: "1px solid var(--c-202a42)",
              display: "flex",
              flexDirection: "column",
              gap: 4,
              fontSize: 12.5,
            }}
          >
            {investigation.qa_decision_comments && (
              <div>
                <strong>QA Review Comments:</strong> {investigation.qa_decision_comments}
                {investigation.qa_reviewed_at && (
                  <span className="qms-muted"> ({formatDate(investigation.qa_reviewed_at)})</span>
                )}
              </div>
            )}
            {investigation.closure_reason && (
              <div>
                <strong>Closure Reason:</strong> {investigation.closure_reason}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Workspace Tabs */}
      <div className="qms-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`qms-tab ${activeTab === t.id ? "active" : ""}`}
            onClick={() => setActiveTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "runs" && (
        <RunsTab investigation={investigation} onReload={loadInvestigation} />
      )}
      {activeTab === "evidence" && (
        <EvidenceComplianceTab investigation={investigation} onReload={loadInvestigation} />
      )}
      {activeTab === "findings" && (
        <FindingsHypothesesTab investigation={investigation} onReload={loadInvestigation} />
      )}
      {activeTab === "reports" && (
        <ReportsReviewTab investigation={investigation} onReload={loadInvestigation} />
      )}

      {/* QA Review Investigation Modal */}
      {reviewOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !reviewing) setReviewOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            onSubmit={handleReviewSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>
              QA Review — {investigation.investigation_number}
            </h3>
            <div className="qms-muted">
              Current Status: <StatusBadge status={investigation.status} /> · Row v
              {investigation.row_version}
            </div>

            <ErrorBanner
              error={reviewError}
              onReload={async () => {
                setReviewOpen(false);
                await loadInvestigation();
              }}
              onDismiss={() => setReviewError(null)}
            />

            <div className="qms-field">
              <label htmlFor="inv-review-decision">QA Decision *</label>
              <select
                id="inv-review-decision"
                className="qms-select"
                value={reviewDecision}
                onChange={(e) => setReviewDecision(e.target.value)}
              >
                {APPROVAL_DECISION.map((d) => (
                  <option key={d} value={d}>
                    {formatEnumLabel(d)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label htmlFor="inv-review-comments">QA Review Comments *</label>
              <textarea
                id="inv-review-comments"
                className="qms-textarea"
                rows={4}
                required
                minLength={3}
                maxLength={2000}
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                placeholder="Provide QA review rationale (minimum 3 characters)..."
              />
            </div>

            <div className="qms-field">
              <label htmlFor="inv-review-closure">Closure Reason (optional)</label>
              <textarea
                id="inv-review-closure"
                className="qms-textarea"
                rows={2}
                maxLength={2000}
                value={closureReason}
                onChange={(e) => setClosureReason(e.target.value)}
                placeholder="Optional closure rationale..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={reviewing}
                onClick={() => setReviewOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={reviewing}>
                {reviewing ? "Submitting Review..." : "Submit QA Review"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
