import React, { useMemo, useState } from "react";
import {
  downloadReport,
  generateReport,
  reviewReport,
} from "../../../api/investigations";
import { APPROVAL_DECISION, formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import EmptyState from "../../../components/common/EmptyState";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

const TERMINAL_REPORT_STATUSES = new Set(["APPROVED", "SUPERSEDED"]);

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function ReportsReviewTab({ investigation, onReload }) {
  const toast = useToast();

  const [error, setError] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  // Generate report modal state
  const [genOpen, setGenOpen] = useState(false);
  const [reportTitle, setReportTitle] = useState("");
  const [selectedRunId, setSelectedRunId] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(null);

  // Review report modal state
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewDecision, setReviewDecision] = useState("APPROVED");
  const [reviewComments, setReviewComments] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState(null);

  const reports = useMemo(
    () =>
      [...(investigation?.reports || [])].sort(
        (a, b) => (b.version_number || 0) - (a.version_number || 0)
      ),
    [investigation?.reports]
  );

  const runs = useMemo(
    () =>
      [...(investigation?.runs || [])].sort(
        (a, b) => (b.run_number || 0) - (a.run_number || 0)
      ),
    [investigation?.runs]
  );

  const openGenerateModal = () => {
    setReportTitle(`${investigation.investigation_number} — ${investigation.title}`.slice(0, 255));
    setSelectedRunId(runs[0]?.id || "");
    setGenError(null);
    setGenOpen(true);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!investigation?.id) return;
    const trimmedTitle = reportTitle.trim();
    if (trimmedTitle && trimmedTitle.length < 3) {
      setGenError("Report title must be at least 3 characters if provided.");
      return;
    }

    const payload = {};
    if (trimmedTitle) payload.title = trimmedTitle;
    if (selectedRunId) payload.run_id = selectedRunId;

    setGenerating(true);
    setGenError(null);
    try {
      const created = await generateReport(investigation.id, payload);
      toast.success(
        `Report ${created.report_number} (v${created.version_number}) generated.`
      );
      setGenOpen(false);
      await onReload?.();
    } catch (err) {
      setGenError(err);
    } finally {
      setGenerating(false);
    }
  };

  const openReviewModal = (rep) => {
    setReviewDecision("APPROVED");
    setReviewComments("");
    setReviewError(null);
    setReviewTarget(rep);
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTarget || !investigation?.id) return;
    if (reviewComments.trim().length < 3) {
      setReviewError("Review comments must be at least 3 characters.");
      return;
    }

    setReviewing(true);
    setReviewError(null);
    try {
      const updated = await reviewReport(investigation.id, reviewTarget.id, {
        row_version: reviewTarget.row_version,
        decision: reviewDecision,
        comments: reviewComments.trim(),
      });
      toast.success(
        `Report ${updated.report_number} reviewed (${formatEnumLabel(updated.status)}).`
      );
      setReviewTarget(null);
      await onReload?.();
    } catch (err) {
      setReviewError(err);
    } finally {
      setReviewing(false);
    }
  };

  const handleDownload = async (rep) => {
    if (!investigation?.id) return;
    setDownloadingId(rep.id);
    setError(null);
    try {
      const filename = `${rep.report_number}-v${rep.version_number}.docx`;
      await downloadReport(investigation.id, rep.id, filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      setError(err);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={() => onReload?.()} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>Investigation DOCX Reports ({reports.length})</h3>
            <span className="qms-muted">
              Generate versioned DOCX investigation reports, submit QA review decisions, and
              download controlled artifacts.
            </span>
          </div>

          <PermissionGate permission="report.generate">
            <button
              type="button"
              className="qms-btn qms-btn-primary"
              onClick={openGenerateModal}
            >
              + Generate DOCX Report
            </button>
          </PermissionGate>
        </div>

        {reports.length === 0 ? (
          <EmptyState
            icon="⎙"
            title="No reports generated yet"
            description="Generate a DOCX investigation report to compile evidence, SOP checks, and hypotheses for QA review."
          />
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Report #</th>
                  <th>Ver</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Generated At</th>
                  <th>Review Comments</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((rep) => {
                  const canReview = !TERMINAL_REPORT_STATUSES.has(rep.status);
                  return (
                    <tr key={rep.id}>
                      <td>
                        <strong style={{ color: "var(--c-d0bdff)" }}>{rep.report_number}</strong>
                      </td>
                      <td>
                        <span className="qms-badge qms-badge-neutral">v{rep.version_number}</span>
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        <div style={{ fontWeight: 600 }}>{rep.title}</div>
                        {rep.checksum_sha256 && (
                          <div className="qms-muted" style={{ fontSize: 11 }}>
                            SHA-256: <code>{rep.checksum_sha256.slice(0, 12)}...</code>
                          </div>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={rep.status} />
                      </td>
                      <td className="qms-muted">{formatDate(rep.generated_at)}</td>
                      <td style={{ maxWidth: 260 }}>
                        {rep.review_comments ? (
                          <div>
                            <div>{rep.review_comments}</div>
                            {rep.reviewed_at && (
                              <div className="qms-muted" style={{ fontSize: 11 }}>
                                {formatDate(rep.reviewed_at)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="qms-muted">—</span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          {canReview && (
                            <PermissionGate anyPermissions={["report.review", "investigation.review"]}>
                              <button
                                type="button"
                                className="qms-btn qms-btn-sm qms-btn-secondary"
                                onClick={() => openReviewModal(rep)}
                              >
                                Review Report
                              </button>
                            </PermissionGate>
                          )}
                          <PermissionGate permission="report.download">
                            <button
                              type="button"
                              className="qms-btn qms-btn-sm"
                              disabled={downloadingId === rep.id}
                              onClick={() => handleDownload(rep)}
                            >
                              {downloadingId === rep.id ? "Downloading..." : "Download DOCX"}
                            </button>
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Generate DOCX Report Modal */}
      {genOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !generating) setGenOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            onSubmit={handleGenerate}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>Generate DOCX Investigation Report</h3>
            <p className="qms-muted" style={{ margin: 0 }}>
              Compiles case metadata, traceability, SOP compliance checks, findings, and
              hypotheses into a controlled DOCX report.
            </p>

            <ErrorBanner error={genError} onDismiss={() => setGenError(null)} />

            <div className="qms-field">
              <label htmlFor="rep-title">Report Title (optional)</label>
              <input
                id="rep-title"
                className="qms-input"
                value={reportTitle}
                onChange={(e) => setReportTitle(e.target.value)}
                maxLength={255}
                placeholder="Leave blank for default title..."
              />
            </div>

            <div className="qms-field">
              <label htmlFor="rep-run">Link AI Run (optional)</label>
              <select
                id="rep-run"
                className="qms-select"
                value={selectedRunId}
                onChange={(e) => setSelectedRunId(e.target.value)}
              >
                <option value="">None / Latest available</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    Run #{r.run_number} — {formatEnumLabel(r.status)}
                    {r.model_name ? ` (${r.model_name})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={generating}
                onClick={() => setGenOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={generating}>
                {generating ? "Generating..." : "Generate DOCX"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Review Report Modal */}
      {reviewTarget && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !reviewing) setReviewTarget(null);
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
              Review Report — {reviewTarget.report_number} (v{reviewTarget.version_number})
            </h3>
            <div className="qms-muted">
              Current Status: <StatusBadge status={reviewTarget.status} /> · Row v
              {reviewTarget.row_version}
            </div>

            <ErrorBanner
              error={reviewError}
              onReload={async () => {
                setReviewTarget(null);
                await onReload?.();
              }}
              onDismiss={() => setReviewError(null)}
            />

            <div className="qms-field">
              <label htmlFor="rep-rev-decision">Decision *</label>
              <select
                id="rep-rev-decision"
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
              <label htmlFor="rep-rev-comments">Review Comments *</label>
              <textarea
                id="rep-rev-comments"
                className="qms-textarea"
                rows={4}
                required
                minLength={3}
                maxLength={2000}
                value={reviewComments}
                onChange={(e) => setReviewComments(e.target.value)}
                placeholder="Enter QA review comments (minimum 3 characters)..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={reviewing}
                onClick={() => setReviewTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={reviewing}>
                {reviewing ? "Submitting..." : "Submit Review"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
