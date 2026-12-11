import React, { useState } from "react";
import { decideHypothesis } from "../../../api/investigations";
import { HYPOTHESIS_DECISIONS, formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import EmptyState from "../../../components/common/EmptyState";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

const TERMINAL_HYPOTHESIS_STATUSES = new Set(["ACCEPTED", "REJECTED"]);

function formatConfidence(score) {
  if (score === null || score === undefined || score === "") return "—";
  const num = Number(score);
  if (Number.isNaN(num)) return String(score);
  return `${Math.round(num * 100)}% (${num.toFixed(2)})`;
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function FindingsHypothesesTab({ investigation, onReload }) {
  const toast = useToast();

  const [selectedHypothesis, setSelectedHypothesis] = useState(null);
  const [decision, setDecision] = useState("UNDER_REVIEW");
  const [comments, setComments] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState(null);

  const findings = investigation?.findings || [];
  const hypotheses = investigation?.hypotheses || [];

  const openDecisionModal = (hyp) => {
    const defaultDec = HYPOTHESIS_DECISIONS.find((d) => d !== hyp.status) || "UNDER_REVIEW";
    setDecision(defaultDec);
    setComments("");
    setModalError(null);
    setSelectedHypothesis(hyp);
  };

  const handleDecisionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedHypothesis) return;
    if (comments.trim().length < 3) {
      setModalError("Comments must be at least 3 characters.");
      return;
    }

    setSubmitting(true);
    setModalError(null);
    try {
      const updated = await decideHypothesis(selectedHypothesis.id, {
        row_version: selectedHypothesis.row_version,
        decision,
        comments: comments.trim(),
      });
      toast.success(
        `Hypothesis ${updated.hypothesis_code} updated to ${formatEnumLabel(updated.status)}.`
      );
      setSelectedHypothesis(null);
      await onReload?.();
    } catch (err) {
      setModalError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Findings */}
      <div className="qms-card">
        <div style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Investigation Findings ({findings.length})</h3>
          <span className="qms-muted">
            Evidence-cited observations and deterministic compliance findings synthesized during runs.
          </span>
        </div>

        {findings.length === 0 ? (
          <EmptyState
            icon="⚑"
            title="No findings recorded yet"
            description="Run an AI investigation or SOP compliance check to generate findings."
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {findings.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: "1px solid var(--c-30415a)",
                  background: "var(--c-0d1726)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <code style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>
                      {f.finding_code}
                    </code>
                    <span className="qms-badge qms-badge-neutral">
                      {formatEnumLabel(f.category)}
                    </span>
                    {f.severity && <StatusBadge status={f.severity} />}
                    <span
                      className={`qms-badge ${
                        f.is_verified_observation ? "qms-badge-success" : "qms-badge-warning"
                      }`}
                    >
                      {f.is_verified_observation ? "Verified Observation" : "Unverified"}
                    </span>
                  </div>
                  <span className="qms-muted" style={{ fontSize: 11.5 }}>
                    Origin: {f.source_origin} · Evidence Refs: {(f.evidence_ref_ids_json || []).length}
                  </span>
                </div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{f.title}</div>
                <div style={{ fontSize: 13, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>
                  {f.statement}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hypotheses Board */}
      <div className="qms-card">
        <div style={{ marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Root-Cause Hypotheses ({hypotheses.length})</h3>
          <span className="qms-muted">
            QA evaluates proposed hypotheses against supporting &amp; contradicting evidence.
          </span>
        </div>

        {hypotheses.length === 0 ? (
          <EmptyState
            icon="◈"
            title="No root-cause hypotheses yet"
            description="Trigger an AI investigation run to propose ranked root-cause hypotheses."
          />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {hypotheses.map((h) => {
              const isTerminal = TERMINAL_HYPOTHESIS_STATUSES.has(h.status);
              return (
                <div
                  key={h.id}
                  style={{
                    padding: 16,
                    borderRadius: 11,
                    border: "1px solid var(--c-30415a)",
                    background: "var(--c-0d1726)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: "wrap",
                      gap: 10,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <code style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>
                        {h.hypothesis_code}
                      </code>
                      <StatusBadge status={h.status} />
                      <span className="qms-badge qms-badge-neutral">
                        {formatEnumLabel(h.category)}
                      </span>
                      <StatusBadge
                        status={h.uncertainty_level}
                        label={`Uncertainty: ${formatEnumLabel(h.uncertainty_level)}`}
                      />
                      <span className="qms-badge qms-badge-info">
                        Confidence: {formatConfidence(h.confidence_score)}
                      </span>
                      <span className="qms-badge qms-badge-neutral">v{h.row_version}</span>
                    </div>

                    {!isTerminal && (
                      <PermissionGate permission="investigation.review">
                        <button
                          type="button"
                          className="qms-btn qms-btn-primary qms-btn-sm"
                          onClick={() => openDecisionModal(h)}
                        >
                          QA Decision
                        </button>
                      </PermissionGate>
                    )}
                  </div>

                  <div style={{ fontWeight: 700, fontSize: 15 }}>{h.title}</div>
                  <div style={{ fontSize: 13, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
                    {h.description}
                  </div>

                  <div className="qms-grid-2" style={{ gap: 12 }}>
                    <div
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        border: "1px solid var(--c-202a42)",
                        fontSize: 12.5,
                      }}
                    >
                      <div className="qms-muted" style={{ fontWeight: 700, marginBottom: 4 }}>
                        Recommended Verification
                      </div>
                      <div>{h.recommended_verification || "—"}</div>
                    </div>
                    <div
                      style={{
                        padding: 10,
                        borderRadius: 8,
                        border: "1px solid var(--c-202a42)",
                        fontSize: 12.5,
                      }}
                    >
                      <div className="qms-muted" style={{ fontWeight: 700, marginBottom: 4 }}>
                        Limitations &amp; Evidence Balance
                      </div>
                      <div>{h.limitations || "—"}</div>
                      <div className="qms-muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                        Supporting refs: {(h.supporting_evidence_ids_json || []).length} ·
                        Contradicting refs: {(h.contradicting_evidence_ids_json || []).length}
                      </div>
                    </div>
                  </div>

                  {h.review_comments && (
                    <div className="qms-banner qms-banner-info">
                      <div>
                        <strong>QA Review Comments:</strong> {h.review_comments}
                        {h.reviewed_at && (
                          <span className="qms-muted"> ({formatDate(h.reviewed_at)})</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* QA Hypothesis Decision Modal */}
      {selectedHypothesis && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submitting) setSelectedHypothesis(null);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            onSubmit={handleDecisionSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>
              QA Decision — {selectedHypothesis.hypothesis_code}
            </h3>
            <div className="qms-muted">
              {selectedHypothesis.title} · Current:{" "}
              <StatusBadge status={selectedHypothesis.status} /> · v{selectedHypothesis.row_version}
            </div>

            <ErrorBanner
              error={modalError}
              onReload={async () => {
                setSelectedHypothesis(null);
                await onReload?.();
              }}
              onDismiss={() => setModalError(null)}
            />

            <div className="qms-field">
              <label htmlFor="hyp-decision">Decision *</label>
              <select
                id="hyp-decision"
                className="qms-select"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                {HYPOTHESIS_DECISIONS.map((d) => (
                  <option key={d} value={d}>
                    {formatEnumLabel(d)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label htmlFor="hyp-comments">QA Comments *</label>
              <textarea
                id="hyp-comments"
                className="qms-textarea"
                rows={4}
                required
                minLength={3}
                maxLength={2000}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Provide rationale for accepting, rejecting, or requesting more evidence..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={submitting}
                onClick={() => setSelectedHypothesis(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={submitting}>
                {submitting ? "Saving Decision..." : "Submit QA Decision"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
