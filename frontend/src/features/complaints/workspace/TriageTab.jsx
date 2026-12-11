import React, { useEffect, useState } from "react";
import { triageComplaint } from "../../../api/complaints";
import { DEFECT_CATEGORIES, PRIORITY, SEVERITY, formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

export default function TriageTab({ complaint, onReload }) {
  const toast = useToast();
  const [severity, setSeverity] = useState(complaint.final_severity || complaint.ai_severity || "MEDIUM");
  const [priority, setPriority] = useState(complaint.final_priority || complaint.ai_priority || "MEDIUM");
  const [defectCategory, setDefectCategory] = useState(complaint.defect_category || "");
  const [targetStatus, setTargetStatus] = useState("TRIAGED");
  const [overrideReason, setOverrideReason] = useState("");
  const [rationale, setRationale] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setSeverity(complaint.final_severity || complaint.ai_severity || "MEDIUM");
    setPriority(complaint.final_priority || complaint.ai_priority || "MEDIUM");
    setDefectCategory(complaint.defect_category || "");
  }, [complaint]);

  const classifications = complaint.classifications || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await triageComplaint(complaint.id, {
        row_version: complaint.row_version,
        severity,
        priority,
        defect_category: defectCategory || null,
        target_status: targetStatus,
        override_reason: overrideReason.trim() || null,
        rationale: rationale.trim() || null,
      });
      toast.success(`Complaint triaged (${severity} / ${priority} → ${targetStatus}).`);
      setOverrideReason("");
      setRationale("");
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={onReload} onDismiss={() => setError(null)} />

      {/* AI & Human Classifications */}
      <div className="qms-card">
        <h3 style={{ marginTop: 0 }}>AI & QA Classifications</h3>
        {classifications.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>
            No classification records yet. AI triage runs asynchronously on complaint intake.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {classifications.map((cls) => (
              <div
                key={cls.id}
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
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <StatusBadge status={cls.source_type === "AI_SUGGESTION" ? "UNDER_REVIEW" : "APPROVED"} label={formatEnumLabel(cls.source_type)} />
                    {cls.suggested_severity && <StatusBadge status={cls.suggested_severity} label={`Sev: ${cls.suggested_severity}`} />}
                    {cls.suggested_priority && <StatusBadge status={cls.suggested_priority} label={`Prio: ${cls.suggested_priority}`} />}
                    {cls.defect_category && <span className="qms-badge qms-badge-neutral">{formatEnumLabel(cls.defect_category)}</span>}
                  </div>
                  <span className="qms-muted" style={{ fontSize: 11.5 }}>
                    {cls.model_name ? `${cls.model_name} · ` : ""}
                    {cls.confidence_score != null ? `Confidence ${Number(cls.confidence_score).toFixed(2)} · ` : ""}
                    {new Date(cls.created_at).toLocaleString()}
                  </span>
                </div>
                {cls.rationale && <div style={{ fontSize: 13 }}>{cls.rationale}</div>}
                {cls.override_reason && (
                  <div className="qms-muted" style={{ fontSize: 12 }}>
                    <strong>Override Reason:</strong> {cls.override_reason}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Human Triage Decision Form */}
      <PermissionGate
        permission="complaint.triage"
        fallback={
          <div className="qms-card">
            <p className="qms-muted" style={{ margin: 0 }}>
              You need <code>complaint.triage</code> permission to submit human triage decisions.
            </p>
          </div>
        }
      >
        <form className="qms-card" onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0 }}>Submit QA Triage Decision</h3>
          <div className="qms-grid-4">
            <div className="qms-field">
              <label>Final Severity</label>
              <select className="qms-select" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                {SEVERITY.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="qms-field">
              <label>Final Priority</label>
              <select className="qms-select" value={priority} onChange={(e) => setPriority(e.target.value)}>
                {PRIORITY.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="qms-field">
              <label>Defect Category</label>
              <select className="qms-select" value={defectCategory} onChange={(e) => setDefectCategory(e.target.value)}>
                <option value="">Keep / Unspecified</option>
                {DEFECT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {formatEnumLabel(c)}
                  </option>
                ))}
              </select>
            </div>
            <div className="qms-field">
              <label>Target Status</label>
              <select className="qms-select" value={targetStatus} onChange={(e) => setTargetStatus(e.target.value)}>
                <option value="TRIAGED">TRIAGED</option>
                <option value="WAITING_INFO">WAITING_INFO</option>
              </select>
            </div>
          </div>

          <div className="qms-grid-2">
            <div className="qms-field">
              <label>QA Rationale</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Clinical/quality assessment rationale..."
              />
            </div>
            <div className="qms-field">
              <label>Override Reason (if overriding AI suggestion)</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Explain why AI severity/priority was adjusted..."
              />
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="qms-btn qms-btn-primary" disabled={saving}>
              {saving ? "Submitting Triage..." : `Confirm Triage → ${targetStatus}`}
            </button>
          </div>
        </form>
      </PermissionGate>
    </div>
  );
}
