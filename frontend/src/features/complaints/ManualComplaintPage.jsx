import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { registerComplaint, uploadAttachment } from "../../api/complaints";
import { DEFAULT_ORGANIZATION_ID } from "../../api/client";
import { saveTrackedComplaint } from "./trackingStore";
import { DEFECT_CATEGORIES, COMPLAINT_SOURCE, formatEnumLabel } from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import FileUploader from "../../components/common/FileUploader";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import { usePermission } from "../../components/common/PermissionGate";

export default function ManualComplaintPage() {
  const auth = useSelector((state) => state.auth);
  const canReadComplaints = usePermission("complaint.read");
  const toast = useToast();

  const defaultOrg = auth.activeOrgId || DEFAULT_ORGANIZATION_ID || "";
  const defaultSource = useMemo(() => {
    if (auth.chemistProfile) return "CHEMIST";
    if (auth.activeOrgId) return "STAFF";
    return "WEBSITE";
  }, [auth.chemistProfile, auth.activeOrgId]);

  const defaultComplainantType = useMemo(() => {
    if (auth.chemistProfile) return "CHEMIST";
    if (auth.activeOrgId) return "STAFF";
    return "CUSTOMER";
  }, [auth.chemistProfile, auth.activeOrgId]);

  const [form, setForm] = useState({
    organization_id: defaultOrg,
    source_channel: defaultSource,
    reported_product_name: "",
    reported_batch_number: "",
    reported_manufacturer: "",
    reported_strength: "",
    reported_dosage_form: "",
    reported_manufacturing_date: "",
    reported_expiry_date: "",
    originating_site_block: "",
    impacted_non_product_material: "",
    defect_category: "",
    description: "",
    purchase_date: "",
    purchase_location: "",
    affected_quantity_value: "",
    affected_quantity_unit: "",
    complainant_type: defaultComplainantType,
    complainant_name: auth.user?.full_name || "",
    complainant_email: auth.user?.email || "",
    complainant_phone: auth.customerProfile?.phone_e164 || auth.chemistProfile?.phone_e164 || "",
    complainant_city: auth.customerProfile?.city || auth.chemistProfile?.city || "",
    complainant_state: auth.customerProfile?.state_region || auth.chemistProfile?.state_region || "",
    complainant_country: "IN",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [attachments, setAttachments] = useState([]);

  const scopeKey = auth.user?.email || "guest";
  const isStaff = Boolean(auth.activeOrgId);

  const setField = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!form.description.trim() || form.description.trim().length < 5) {
      setError("Please enter a complaint description (at least 5 characters).");
      return;
    }

    const cleanOrg = form.organization_id.trim() || null;
    const includeComplainant =
      !auth.accessToken ||
      form.complainant_name.trim().length >= 2 ||
      form.complainant_email.trim() !== "" ||
      form.complainant_phone.trim() !== "";

    if (!auth.accessToken && form.complainant_name.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }

    const payload = {
      organization_id: cleanOrg,
      source_channel: form.source_channel || defaultSource,
      reported_product_name: form.reported_product_name.trim() || null,
      reported_batch_number: form.reported_batch_number.trim() || null,
      reported_manufacturer: form.reported_manufacturer.trim() || null,
      reported_strength: form.reported_strength.trim() || null,
      reported_dosage_form: form.reported_dosage_form.trim() || null,
      reported_manufacturing_date: form.reported_manufacturing_date || null,
      reported_expiry_date: form.reported_expiry_date || null,
      originating_site_block: form.originating_site_block.trim() || null,
      impacted_non_product_material: form.impacted_non_product_material.trim() || null,
      defect_category: form.defect_category || null,
      description: form.description.trim(),
      purchase_date: form.purchase_date || null,
      purchase_location: form.purchase_location.trim() || null,
      affected_quantity_value: form.affected_quantity_value ? Number(form.affected_quantity_value) : null,
      affected_quantity_unit: form.affected_quantity_unit.trim() || null,
      ...(includeComplainant && form.complainant_name.trim().length >= 2
        ? {
            complainant: {
              complainant_type: form.complainant_type || defaultComplainantType,
              full_name: form.complainant_name.trim(),
              email: form.complainant_email.trim() || null,
              phone_e164: form.complainant_phone.trim() || null,
              city: form.complainant_city.trim() || null,
              state_region: form.complainant_state.trim() || null,
              country_code: (form.complainant_country || "IN").trim().slice(0, 2).toUpperCase(),
            },
          }
        : {}),
    };

    setSubmitting(true);
    try {
      const skipOrgHeader = !cleanOrg || (auth.activeOrgId && cleanOrg !== auth.activeOrgId);
      const res = await registerComplaint(payload, { skipOrgHeader });
      saveTrackedComplaint(
        {
          id: res.id,
          complaint_number: res.complaint_number,
          tracking_token: res.tracking_token,
          reported_product_name: res.reported_product_name,
          reported_batch_number: res.reported_batch_number,
          status: res.status,
          created_at: res.created_at,
        },
        scopeKey
      );
      setCreated(res);
      toast.success(`Complaint ${res.complaint_number} registered.`);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttachment = async (file, caption) => {
    if (!created?.id) return;
    setUploading(true);
    setError(null);
    try {
      const att = await uploadAttachment(created.id, file, {
        caption,
        is_external_visible: true,
        trackingToken: created.tracking_token,
      });
      setAttachments((prev) => [att, ...prev]);
      toast.success(`Uploaded ${file.name}.`);
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  };

  const copyText = async (val, label) => {
    try {
      await navigator.clipboard.writeText(val);
      toast.success(`${label} copied.`);
    } catch {
      toast.info(`${label}: ${val}`);
    }
  };

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">STRUCTURED COMPLAINT INTAKE</div>
          <h1>Manual Complaint Registration</h1>
          <p>Submit a full quality complaint record directly to Ojasyn QMS with idempotent tracking.</p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Link to="/complaints/copilot" className="qms-btn qms-btn-secondary">
            ✦ Switch to AI Copilot
          </Link>
          <Link to="/track" className="qms-btn">
            Track Existing
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {created ? (
        <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="qms-banner qms-banner-success">
            <div>
              <strong>Complaint {created.complaint_number} Registered</strong>
              <div className="qms-muted" style={{ marginTop: 4 }}>
                Your complaint has been logged and assigned a tracking token.
              </div>
            </div>
            <StatusBadge status={created.status} />
          </div>

          <div className="qms-grid-2">
            <div className="qms-kpi-card">
              <div className="qms-kpi-top">
                <span>Complaint ID</span>
                <button type="button" className="qms-btn qms-btn-sm" onClick={() => copyText(created.id, "Complaint ID")}>
                  Copy ID
                </button>
              </div>
              <div style={{ fontFamily: "monospace", fontSize: 13 }}>{created.id}</div>
              <div className="qms-kpi-foot">Number: {created.complaint_number}</div>
            </div>
            <div className="qms-kpi-card">
              <div className="qms-kpi-top">
                <span>Tracking Token</span>
                {created.tracking_token && (
                  <button
                    type="button"
                    className="qms-btn qms-btn-sm"
                    onClick={() => copyText(created.tracking_token, "Tracking Token")}
                  >
                    Copy Token
                  </button>
                )}
              </div>
              <div style={{ fontFamily: "monospace", fontSize: 12.5, wordBreak: "break-all" }}>
                {created.tracking_token || "Saved locally"}
              </div>
              <div className="qms-kpi-foot">Keep this token to check updates or upload files</div>
            </div>
          </div>

          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>Post-Submit Evidence Upload</h3>
            <FileUploader onUpload={handleAttachment} uploading={uploading} buttonLabel="Upload Attachment" />
            {attachments.length > 0 && (
              <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                {attachments.map((att) => (
                  <div key={att.id} className="qms-muted">
                    • {att.caption || "Attachment"} ({att.attachment_type})
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link to={`/track/${created.id}`} className="qms-btn qms-btn-primary">
              Track This Complaint
            </Link>
            {canReadComplaints && (
              <Link to={`/complaints/${created.id}`} className="qms-btn qms-btn-secondary">
                Open QA Workspace
              </Link>
            )}
            <button
              type="button"
              className="qms-btn"
              onClick={() => {
                setCreated(null);
                setAttachments([]);
              }}
            >
              Register Another
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>1. Routing & Source</h3>
            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Target Organization ID (leave blank for unrouted)</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="text"
                    className="qms-input"
                    value={form.organization_id}
                    onChange={setField("organization_id")}
                    placeholder="Organization UUID or blank for Unrouted Triage"
                  />
                  {form.organization_id ? (
                    <button
                      type="button"
                      className="qms-btn qms-btn-sm"
                      onClick={() => setForm((p) => ({ ...p, organization_id: "" }))}
                    >
                      Clear
                    </button>
                  ) : (
                    defaultOrg && (
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm"
                        onClick={() => setForm((p) => ({ ...p, organization_id: defaultOrg }))}
                      >
                        Use Default
                      </button>
                    )
                  )}
                </div>
              </div>
              <div className="qms-field">
                <label>Source Channel</label>
                <select
                  className="qms-select"
                  value={form.source_channel}
                  onChange={setField("source_channel")}
                  disabled={!isStaff}
                >
                  {COMPLAINT_SOURCE.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>2. Product & Batch Details</h3>
            <div className="qms-grid-3" style={{ marginBottom: 14 }}>
              <div className="qms-field">
                <label>Reported Product Name *</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.reported_product_name}
                  onChange={setField("reported_product_name")}
                  placeholder="e.g. Paracetamol 500 mg Tablets"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Batch / Lot Number</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.reported_batch_number}
                  onChange={setField("reported_batch_number")}
                  placeholder="e.g. PCM-2026-001"
                />
              </div>
              <div className="qms-field">
                <label>Manufacturer</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.reported_manufacturer}
                  onChange={setField("reported_manufacturer")}
                  placeholder="Ojasyn Pharma Sciences Pvt. Ltd."
                />
              </div>
              <div className="qms-field">
                <label>Strength</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.reported_strength}
                  onChange={setField("reported_strength")}
                  placeholder="e.g. 500 mg"
                />
              </div>
              <div className="qms-field">
                <label>Dosage Form</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.reported_dosage_form}
                  onChange={setField("reported_dosage_form")}
                  placeholder="e.g. Film-coated Tablet"
                />
              </div>
              <div className="qms-field">
                <label>Originating Site / Block</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.originating_site_block}
                  onChange={setField("originating_site_block")}
                  placeholder="Optional facility/block info"
                />
              </div>
              <div className="qms-field">
                <label>Manufacturing Date</label>
                <input
                  type="date"
                  className="qms-input"
                  value={form.reported_manufacturing_date}
                  onChange={setField("reported_manufacturing_date")}
                />
              </div>
              <div className="qms-field">
                <label>Expiry Date</label>
                <input
                  type="date"
                  className="qms-input"
                  value={form.reported_expiry_date}
                  onChange={setField("reported_expiry_date")}
                />
              </div>
              <div className="qms-field">
                <label>Impacted Non-Product Material</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.impacted_non_product_material}
                  onChange={setField("impacted_non_product_material")}
                  placeholder="Optional carton/blister/label"
                />
              </div>
            </div>
          </div>

          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>3. Defect Description & Purchase Info</h3>
            <div className="qms-grid-3" style={{ marginBottom: 14 }}>
              <div className="qms-field">
                <label>Defect Category</label>
                <select className="qms-select" value={form.defect_category} onChange={setField("defect_category")}>
                  <option value="">Select category (optional)</option>
                  {DEFECT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {formatEnumLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qms-field">
                <label>Purchase Date</label>
                <input type="date" className="qms-input" value={form.purchase_date} onChange={setField("purchase_date")} />
              </div>
              <div className="qms-field">
                <label>Purchase Location / Pharmacy</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.purchase_location}
                  onChange={setField("purchase_location")}
                  placeholder="City or pharmacy name"
                />
              </div>
              <div className="qms-field">
                <label>Affected Quantity</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="qms-input"
                  value={form.affected_quantity_value}
                  onChange={setField("affected_quantity_value")}
                  placeholder="e.g. 2"
                />
              </div>
              <div className="qms-field">
                <label>Quantity Unit</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.affected_quantity_unit}
                  onChange={setField("affected_quantity_unit")}
                  placeholder="e.g. strips, packs, bottles"
                />
              </div>
            </div>
            <div className="qms-field">
              <label>Detailed Description *</label>
              <textarea
                className="qms-textarea"
                rows={4}
                value={form.description}
                onChange={setField("description")}
                placeholder="Describe the defect, appearance, packaging issue, or adverse event in detail..."
                required
              />
            </div>
          </div>

          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>4. Complainant Contact</h3>
            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Complainant Type</label>
                <select className="qms-select" value={form.complainant_type} onChange={setField("complainant_type")}>
                  <option value="CUSTOMER">Customer</option>
                  <option value="CHEMIST">Chemist / Pharmacy</option>
                  <option value="STAFF">Internal Staff</option>
                  <option value="HEALTHCARE_PROFESSIONAL">Healthcare Professional</option>
                </select>
              </div>
              <div className="qms-field">
                <label>Full Name {!auth.accessToken ? "*" : ""}</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.complainant_name}
                  onChange={setField("complainant_name")}
                  required={!auth.accessToken}
                />
              </div>
              <div className="qms-field">
                <label>Email</label>
                <input type="email" className="qms-input" value={form.complainant_email} onChange={setField("complainant_email")} />
              </div>
              <div className="qms-field">
                <label>Phone (E.164)</label>
                <input
                  type="text"
                  className="qms-input"
                  value={form.complainant_phone}
                  onChange={setField("complainant_phone")}
                  placeholder="+919876543210"
                />
              </div>
              <div className="qms-field">
                <label>City</label>
                <input type="text" className="qms-input" value={form.complainant_city} onChange={setField("complainant_city")} />
              </div>
              <div className="qms-field">
                <label>State / Region</label>
                <input type="text" className="qms-input" value={form.complainant_state} onChange={setField("complainant_state")} />
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button type="submit" className="qms-btn qms-btn-primary" disabled={submitting}>
              {submitting ? "Registering Complaint..." : "Register Complaint"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
