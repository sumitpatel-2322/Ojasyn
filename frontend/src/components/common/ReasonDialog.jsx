import React, { useEffect, useState } from "react";

export default function ReasonDialog({
  open,
  title = "Provide Rationale",
  description,
  reasonLabel = "Reason / Comments",
  placeholder = "Enter audit rationale (minimum 3 characters)...",
  decisions = null,
  defaultDecision = "",
  confirmLabel = "Submit",
  loading = false,
  minLength = 3,
  onSubmit,
  onCancel,
}) {
  const [reason, setReason] = useState("");
  const [decision, setDecision] = useState(defaultDecision);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (open) {
      setReason("");
      setDecision(defaultDecision || (decisions?.[0]?.value ?? ""));
      setErr("");
    }
  }, [open, defaultDecision, decisions]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < minLength) {
      setErr(`Please enter at least ${minLength} characters.`);
      return;
    }
    onSubmit?.({ reason: trimmed, decision: decisions ? decision : undefined });
  };

  return (
    <div
      className="qms-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel?.();
      }}
    >
      <form
        className="qms-modal"
        role="dialog"
        aria-modal="true"
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 14 }}
      >
        <h3 style={{ margin: 0 }}>{title}</h3>
        {description && <p className="qms-muted" style={{ margin: 0 }}>{description}</p>}

        {decisions && decisions.length > 0 && (
          <div className="qms-field">
            <label>Decision</label>
            <select
              className="qms-select"
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
            >
              {decisions.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="qms-field">
          <label>{reasonLabel}</label>
          <textarea
            className="qms-textarea"
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErr("");
            }}
            placeholder={placeholder}
            required
          />
          {err && <span style={{ color: "#ff949e", fontSize: 12 }}>{err}</span>}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button
            type="button"
            className="qms-btn qms-btn-secondary"
            disabled={loading}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button type="submit" className="qms-btn qms-btn-primary" disabled={loading}>
            {loading ? "Submitting..." : confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
