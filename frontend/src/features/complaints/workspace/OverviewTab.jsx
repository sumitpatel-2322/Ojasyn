import React, { useEffect, useState } from "react";
import { updateComplaint } from "../../../api/complaints";
import { DEFECT_CATEGORIES, formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

function fmtDate(val) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleString();
  } catch {
    return val;
  }
}

export default function OverviewTab({ complaint, onReload }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const [form, setForm] = useState({
    reported_product_name: "",
    reported_batch_number: "",
    reported_manufacturer: "",
    reported_strength: "",
    reported_dosage_form: "",
    reported_manufacturing_date: "",
    reported_expiry_date: "",
    defect_category: "",
    description: "",
    reason: "",
  });

  useEffect(() => {
    if (!complaint) return;
    setForm({
      reported_product_name: complaint.reported_product_name || "",
      reported_batch_number: complaint.reported_batch_number || "",
      reported_manufacturer: complaint.reported_manufacturer || "",
      reported_strength: complaint.reported_strength || "",
      reported_dosage_form: complaint.reported_dosage_form || "",
      reported_manufacturing_date: complaint.reported_manufacturing_date || "",
      reported_expiry_date: complaint.reported_expiry_date || "",
      defect_category: complaint.defect_category || "",
      description: complaint.description || "",
      reason: "",
    });
  }, [complaint]);

  const setField = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSave = async (e) => {
    e.preventDefault();
    setError(null);
    if (!form.description || form.description.trim().length < 5) {
      setError("Description must be at least 5 characters.");
      return;
    }
    setSaving(true);
    try {
      await updateComplaint(complaint.id, {
        row_version: complaint.row_version,
        reported_product_name: form.reported_product_name.trim() || null,
        reported_batch_number: form.reported_batch_number.trim() || null,
        reported_manufacturer: form.reported_manufacturer.trim() || null,
        reported_strength: form.reported_strength.trim() || null,
        reported_dosage_form: form.reported_dosage_form.trim() || null,
        reported_manufacturing_date: form.reported_manufacturing_date || null,
        reported_expiry_date: form.reported_expiry_date || null,
        defect_category: form.defect_category || null,
        description: form.description.trim(),
        reason: form.reason.trim() || null,
      });
      toast.success("Complaint details updated.");
      setEditing(false);
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const clocks = complaint.sla_clocks || [];
  const events = complaint.events || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={onReload} onDismiss={() => setError(null)} />

      {/* Product, Batch & Complaint Details */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>Complaint Details</h3>
          <PermissionGate permission="complaint.update">
            {!editing && (
              <button type="button" className="qms-btn qms-btn-sm qms-btn-secondary" onClick={() => setEditing(true)}>
                Edit Details
              </button>
            )}
          </PermissionGate>
        </div>

        {editing ? (
          <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Product Name</label>
                <input className="qms-input" value={form.reported_product_name} onChange={setField("reported_product_name")} />
              </div>
              <div className="qms-field">
                <label>Batch Number</label>
                <input className="qms-input" value={form.reported_batch_number} onChange={setField("reported_batch_number")} />
              </div>
              <div className="qms-field">
                <label>Manufacturer</label>
                <input className="qms-input" value={form.reported_manufacturer} onChange={setField("reported_manufacturer")} />
              </div>
              <div className="qms-field">
                <label>Strength</label>
                <input className="qms-input" value={form.reported_strength} onChange={setField("reported_strength")} />
              </div>
              <div className="qms-field">
                <label>Dosage Form</label>
                <input className="qms-input" value={form.reported_dosage_form} onChange={setField("reported_dosage_form")} />
              </div>
              <div className="qms-field">
                <label>Defect Category</label>
                <select className="qms-select" value={form.defect_category} onChange={setField("defect_category")}>
                  <option value="">Select category</option>
                  {DEFECT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {formatEnumLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qms-field">
                <label>Manufacturing Date</label>
                <input type="date" className="qms-input" value={form.reported_manufacturing_date} onChange={setField("reported_manufacturing_date")} />
              </div>
              <div className="qms-field">
                <label>Expiry Date</label>
                <input type="date" className="qms-input" value={form.reported_expiry_date} onChange={setField("reported_expiry_date")} />
              </div>
              <div className="qms-field">
                <label>Edit Reason (Audit)</label>
                <input className="qms-input" value={form.reason} onChange={setField("reason")} placeholder="Reason for update" />
              </div>
            </div>
            <div className="qms-field">
              <label>Description *</label>
              <textarea className="qms-textarea" rows={4} value={form.description} onChange={setField("description")} required />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn" disabled={saving} onClick={() => setEditing(false)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="qms-grid-3">
              <div>
                <div className="qms-muted">Reported Product</div>
                <strong>{complaint.reported_product_name || "—"}</strong>
              </div>
              <div>
                <div className="qms-muted">Reported Batch</div>
                <strong>{complaint.reported_batch_number || "—"}</strong>
              </div>
              <div>
                <div className="qms-muted">Defect Category</div>
                <strong>{complaint.defect_category ? formatEnumLabel(complaint.defect_category) : "—"}</strong>
              </div>
              <div>
                <div className="qms-muted">Manufacturer</div>
                <span>{complaint.reported_manufacturer || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Strength / Dosage Form</div>
                <span>{[complaint.reported_strength, complaint.reported_dosage_form].filter(Boolean).join(" · ") || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Mfg / Expiry Dates</div>
                <span>
                  {complaint.reported_manufacturing_date || "—"} / {complaint.reported_expiry_date || "—"}
                </span>
              </div>
              <div>
                <div className="qms-muted">Purchase Info</div>
                <span>
                  {complaint.purchase_location || "—"}
                  {complaint.purchase_date ? ` (${complaint.purchase_date})` : ""}
                </span>
              </div>
              <div>
                <div className="qms-muted">Affected Quantity</div>
                <span>
                  {complaint.affected_quantity_value
                    ? `${complaint.affected_quantity_value} ${complaint.affected_quantity_unit || ""}`
                    : "—"}
                </span>
              </div>
              <div>
                <div className="qms-muted">Source Channel</div>
                <span>{formatEnumLabel(complaint.source_channel)}</span>
              </div>
            </div>

            <div style={{ paddingTop: 10, borderTop: "1px solid var(--c-202a42)" }}>
              <div className="qms-muted" style={{ marginBottom: 4 }}>Description</div>
              <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{complaint.description}</div>
            </div>

            {complaint.closure_reason && (
              <div className="qms-banner qms-banner-info">
                <div>
                  <strong>Closure Reason ({fmtDate(complaint.closed_at)}):</strong> {complaint.closure_reason}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SLA Clocks */}
      <div className="qms-card">
        <h3 style={{ marginTop: 0 }}>SLA Clocks</h3>
        {clocks.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No SLA clocks recorded.</p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Stage</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Due</th>
                  <th>Completed / Breached</th>
                  <th>Paused (s)</th>
                </tr>
              </thead>
              <tbody>
                {clocks.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{formatEnumLabel(c.sla_stage)}</strong></td>
                    <td><StatusBadge status={c.status} /></td>
                    <td>{fmtDate(c.started_at)}</td>
                    <td>{fmtDate(c.due_at)}</td>
                    <td>{fmtDate(c.completed_at || c.breached_at)}</td>
                    <td>{c.accumulated_pause_seconds || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Events Timeline */}
      <div className="qms-card">
        <h3 style={{ marginTop: 0 }}>Lifecycle Event Timeline</h3>
        {events.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No lifecycle events recorded yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {events.map((ev) => (
              <div
                key={ev.id}
                style={{
                  padding: "10px 13px",
                  borderRadius: 9,
                  border: "1px solid var(--c-30415a)",
                  background: "var(--c-0d1726)",
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 12.5 }}>{formatEnumLabel(ev.event_type)}</strong>
                    {ev.to_status && (
                      <span className="qms-muted" style={{ fontSize: 11.5 }}>
                        {ev.from_status ? `${ev.from_status} → ` : ""}
                        {ev.to_status}
                      </span>
                    )}
                  </div>
                  <div className="qms-muted" style={{ marginTop: 3 }}>{ev.summary}</div>
                </div>
                <span className="qms-muted" style={{ fontSize: 11.5 }}>{fmtDate(ev.occurred_at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
