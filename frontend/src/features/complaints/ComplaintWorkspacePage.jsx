import React, { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { closeComplaint, getComplaint } from "../../api/complaints";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import { PermissionGate } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import OverviewTab from "./workspace/OverviewTab";
import TriageTab from "./workspace/TriageTab";
import AssignBatchTab from "./workspace/AssignBatchTab";
import CommunicationsTab from "./workspace/CommunicationsTab";
import AttachmentsTab from "./workspace/AttachmentsTab";
import LinkedRecordsTab from "./workspace/LinkedRecordsTab";

const TABS = [
  { id: "overview", label: "Overview & Timeline" },
  { id: "triage", label: "Triage" },
  { id: "assign_batch", label: "Assign & Batch" },
  { id: "communications", label: "Communications" },
  { id: "attachments", label: "Attachments" },
  { id: "linked", label: "Linked Records" },
];

export default function ComplaintWorkspacePage() {
  const { complaintId } = useParams();
  const toast = useToast();

  const [complaint, setComplaint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState("overview");

  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closureReason, setClosureReason] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState(null);

  const loadComplaint = useCallback(async () => {
    if (!complaintId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getComplaint(complaintId);
      setComplaint(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    loadComplaint();
  }, [loadComplaint]);

  const handleCloseSubmit = async (e) => {
    e.preventDefault();
    if (!complaint) return;
    if (closureReason.trim().length < 3) {
      setCloseError("Closure reason must be at least 3 characters.");
      return;
    }
    setClosing(true);
    setCloseError(null);
    try {
      await closeComplaint(complaint.id, {
        row_version: complaint.row_version,
        closure_reason: closureReason.trim(),
        resolution_notes: resolutionNotes.trim() || null,
      });
      toast.success(`Complaint ${complaint.complaint_number} closed.`);
      setCloseModalOpen(false);
      setClosureReason("");
      setResolutionNotes("");
      await loadComplaint();
    } catch (err) {
      setCloseError(err);
    } finally {
      setClosing(false);
    }
  };

  if (loading && !complaint) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading complaint workspace..." />
      </div>
    );
  }

  if (!complaint) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error || "Complaint not found."} onReload={loadComplaint} />
        <div>
          <Link to="/complaints" className="qms-btn">
            ← Back to Complaints
          </Link>
        </div>
      </div>
    );
  }

  const isClosedOrRejected = complaint.status === "CLOSED" || complaint.status === "REJECTED";
  const isStaffDetail = typeof complaint.row_version === "number";

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">
            <Link to="/complaints" style={{ color: "var(--c-a78bfa)", textDecoration: "none" }}>
              ← COMPLAINTS
            </Link>{" "}
            / WORKSPACE
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0 }}>{complaint.complaint_number}</h1>
            <StatusBadge status={complaint.status} />
            {isStaffDetail && (
              <span className="qms-badge qms-badge-neutral">v{complaint.row_version}</span>
            )}
          </div>
          <p>
            {complaint.reported_product_name || "Unspecified Product"}
            {complaint.reported_batch_number ? ` · Batch ${complaint.reported_batch_number}` : ""}
            {complaint.due_at ? ` · Due ${new Date(complaint.due_at).toLocaleString()}` : ""}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {complaint.ai_severity && (
            <StatusBadge status={complaint.ai_severity} label={`AI Sev: ${complaint.ai_severity}`} />
          )}
          {complaint.final_severity && (
            <StatusBadge status={complaint.final_severity} label={`Final Sev: ${complaint.final_severity}`} />
          )}
          {complaint.final_priority && (
            <StatusBadge status={complaint.final_priority} label={`Priority: ${complaint.final_priority}`} />
          )}
          <button type="button" className="qms-btn qms-btn-sm" onClick={loadComplaint}>
            ↻ Refresh
          </button>
          {isStaffDetail && !isClosedOrRejected && (
            <PermissionGate permission="complaint.close">
              <button
                type="button"
                className="qms-btn qms-btn-danger"
                onClick={() => {
                  setCloseError(null);
                  setCloseModalOpen(true);
                }}
              >
                Close Complaint
              </button>
            </PermissionGate>
          )}
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadComplaint} onDismiss={() => setError(null)} />

      {!isStaffDetail ? (
        <div className="qms-card">
          <p className="qms-muted">
            Showing sanitized status view. Full QA workspace actions require tenant <code>complaint.read</code> access.
          </p>
          <Link to={`/track/${complaint.id}`} className="qms-btn qms-btn-primary">
            Open Public Tracker View
          </Link>
        </div>
      ) : (
        <>
          <div className="qms-tabs">
            {TABS.map((t) => (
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

          {activeTab === "overview" && <OverviewTab complaint={complaint} onReload={loadComplaint} />}
          {activeTab === "triage" && <TriageTab complaint={complaint} onReload={loadComplaint} />}
          {activeTab === "assign_batch" && <AssignBatchTab complaint={complaint} onReload={loadComplaint} />}
          {activeTab === "communications" && <CommunicationsTab complaint={complaint} onReload={loadComplaint} />}
          {activeTab === "attachments" && <AttachmentsTab complaint={complaint} onReload={loadComplaint} />}
          {activeTab === "linked" && <LinkedRecordsTab complaint={complaint} onReload={loadComplaint} />}
        </>
      )}

      {/* Close Complaint Modal */}
      {closeModalOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !closing && setCloseModalOpen(false)}
        >
          <form
            className="qms-modal"
            onSubmit={handleCloseSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>Close Complaint {complaint.complaint_number}</h3>
            <p className="qms-muted" style={{ margin: 0 }}>
              Guarded closure verifies that all linked investigations/reports are approved and zero mandatory deviations or CAPAs remain open.
            </p>

            {closeError && (
              <div>
                <ErrorBanner
                  error={closeError}
                  onReload={() => {
                    setCloseModalOpen(false);
                    loadComplaint();
                  }}
                />
                {(closeError.details?.open_capa_numbers?.length > 0 ||
                  closeError.details?.open_deviation_numbers?.length > 0) && (
                  <div className="qms-muted" style={{ marginTop: 6, fontSize: 12 }}>
                    {closeError.details?.open_capa_numbers?.length > 0 && (
                      <div>Open CAPAs: {closeError.details.open_capa_numbers.join(", ")}</div>
                    )}
                    {closeError.details?.open_deviation_numbers?.length > 0 && (
                      <div>Open Deviations: {closeError.details.open_deviation_numbers.join(", ")}</div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="qms-field">
              <label>Closure Reason *</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={closureReason}
                onChange={(e) => setClosureReason(e.target.value)}
                required
                minLength={3}
                placeholder="Summarize why this complaint is ready for closure..."
              />
            </div>

            <div className="qms-field">
              <label>Resolution Notes (optional)</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Customer resolution or preventive summary..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn"
                disabled={closing}
                onClick={() => setCloseModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-danger" disabled={closing}>
                {closing ? "Closing..." : "Confirm Close Complaint"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
