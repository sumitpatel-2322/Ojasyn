import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  createSession,
  getSession,
  sendMessage,
  submitSession,
  uploadAttachment,
} from "../../api/complaints";
import { DEFAULT_ORGANIZATION_ID } from "../../api/client";
import { saveTrackedComplaint } from "./trackingStore";
import StatusBadge from "../../components/common/StatusBadge";
import FileUploader from "../../components/common/FileUploader";
import Spinner from "../../components/common/Spinner";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import { usePermission } from "../../components/common/PermissionGate";
import { formatEnumLabel } from "../../constants/enums";

const GUEST_SESSION_STORAGE_KEY = "ojasyn_copilot_guest_session_v1";

const FIELD_LABELS = {
  description: "Defect / Complaint Description",
  reported_product_name: "Product Name",
  reporter_contact: "Reporter Contact (Email or Phone)",
  reported_batch_number: "Batch / Lot Number",
  reported_expiry_date: "Expiry Date",
  reported_manufacturing_date: "Manufacturing Date",
  reported_manufacturer: "Manufacturer",
  reported_strength: "Strength",
  reported_dosage_form: "Dosage Form",
  defect_category: "Defect Category",
  purchase_location: "Purchase Location",
  reporter_name: "Reporter Name",
  reporter_email: "Reporter Email",
  reporter_phone: "Reporter Phone",
};

const QUICK_PROMPTS = {
  description: "The issue observed is: ",
  reported_product_name: "The product name is ",
  reporter_contact: "My contact email is ",
  reported_batch_number: "The batch number is ",
  reported_expiry_date: "The expiry date is ",
  reported_manufacturer: "The manufacturer is ",
  defect_category: "The defect category is ",
  purchase_location: "I purchased it from ",
};

function labelForField(field) {
  return FIELD_LABELS[field] || formatEnumLabel(field);
}

function loadGuestSession() {
  try {
    const raw = sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveGuestSession(data) {
  try {
    if (!data?.sessionId || !data?.sessionToken) {
      sessionStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage failures
  }
}

function DraftValueBox({ label, value, status = "normal", onQuickFill }) {
  const isMissingMandatory = status === "mandatory";
  const isMissingAdvisory = status === "advisory";
  const borderColor = isMissingMandatory
    ? "rgba(239, 83, 80, 0.55)"
    : isMissingAdvisory
    ? "rgba(240, 180, 92, 0.45)"
    : "var(--c-30415a)";

  return (
    <div
      style={{
        padding: "11px 13px",
        borderRadius: 9,
        border: `1px solid ${borderColor}`,
        background: "var(--c-0d1726)",
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--c-aab7c9)", textTransform: "uppercase" }}>
          {label}
        </span>
        {isMissingMandatory && <span className="qms-badge qms-badge-danger">Required</span>}
        {isMissingAdvisory && <span className="qms-badge qms-badge-warning">Advisory</span>}
      </div>
      <div
        style={{
          fontSize: 13.5,
          color: value ? "var(--c-f2f5fa)" : "var(--c-9eacc0)",
          fontStyle: value ? "normal" : "italic",
          wordBreak: "break-word",
        }}
      >
        {value || "Not captured yet"}
      </div>
      {!value && onQuickFill && (
        <div>
          <button
            type="button"
            className="qms-btn qms-btn-sm"
            onClick={onQuickFill}
            style={{ fontSize: 11, padding: "4px 8px" }}
          >
            Reply to fill
          </button>
        </div>
      )}
    </div>
  );
}

export default function CopilotIntakePage({ isPublic = false }) {
  const auth = useSelector((state) => state.auth);
  const canReadComplaints = usePermission("complaint.read");
  const toast = useToast();

  const defaultOrg = auth.activeOrgId || DEFAULT_ORGANIZATION_ID || "";
  const [targetOrgId, setTargetOrgId] = useState(defaultOrg);
  const [session, setSession] = useState(null);
  const [sessionToken, setSessionToken] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [rateLimitNotice, setRateLimitNotice] = useState("");
  const [error, setError] = useState(null);
  const [submittedComplaint, setSubmittedComplaint] = useState(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [uploadedAttachments, setUploadedAttachments] = useState([]);
  const [quickReplyField, setQuickReplyField] = useState(null);
  const [quickReplyValue, setQuickReplyValue] = useState("");

  const messagesEndRef = useRef(null);
  const chatInputRef = useRef(null);

  const isGuest = !auth.accessToken;
  const scopeKey = auth.user?.email || "guest";

  const sourceChannel = useMemo(() => {
    if (auth.chemistProfile) return "CHEMIST";
    if (auth.activeOrgId) return "STAFF";
    return "WEBSITE";
  }, [auth.chemistProfile, auth.activeOrgId]);

  useEffect(() => {
    if (auth.activeOrgId && !session) {
      setTargetOrgId(auth.activeOrgId);
    }
  }, [auth.activeOrgId, session]);

  // Restore guest session from sessionStorage if present
  useEffect(() => {
    if (!isGuest) return;
    const saved = loadGuestSession();
    if (!saved?.sessionId || !saved?.sessionToken) return;
    let cancelled = false;
    setRestoring(true);
    getSession(saved.sessionId, saved.sessionToken, { skipAuth: true })
      .then((res) => {
        if (cancelled) return;
        setSession(res);
        setSessionToken(saved.sessionToken);
        if (res.organization_id) {
          setTargetOrgId(res.organization_id);
        }
      })
      .catch(() => {
        if (!cancelled) saveGuestSession(null);
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isGuest]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [session?.messages?.length, sending]);

  const handleStartNew = () => {
    setSession(null);
    setSessionToken(null);
    setSubmittedComplaint(null);
    setUploadedAttachments([]);
    setError(null);
    setRateLimitNotice("");
    setQuickReplyField(null);
    setQuickReplyValue("");
    saveGuestSession(null);
  };

  const dispatchChatTurn = async (text) => {
    const trimmed = String(text || "").trim();
    if (!trimmed || sending || submittedComplaint) return;

    setSending(true);
    setError(null);
    setRateLimitNotice("");

    try {
      const cleanOrg = targetOrgId.trim() || null;
      const skipOrgHeader = !cleanOrg || (auth.activeOrgId && cleanOrg !== auth.activeOrgId);

      if (!session) {
        const res = await createSession(
          {
            organization_id: cleanOrg,
            initial_message: trimmed,
          },
          { skipOrgHeader, skipAuth: isGuest }
        );
        setSession(res);
        if (res.session_token) {
          setSessionToken(res.session_token);
          if (isGuest) {
            saveGuestSession({ sessionId: res.id, sessionToken: res.session_token });
          }
        }
      } else {
        const res = await sendMessage(session.id, trimmed, sessionToken, {
          skipAuth: isGuest,
        });
        setSession(res);
      }
      setInput("");
      setQuickReplyField(null);
      setQuickReplyValue("");
    } catch (err) {
      if (err?.status === 429 || err?.error_code === "RATE_LIMIT_EXCEEDED") {
        setRateLimitNotice(
          "Copilot rate limit reached (40 messages/minute). Please wait a few seconds before sending your next message."
        );
      } else {
        setError(err);
      }
    } finally {
      setSending(false);
    }
  };

  const handleSendSubmit = (e) => {
    e.preventDefault();
    dispatchChatTurn(input);
  };

  const handleQuickPrompt = (field) => {
    setQuickReplyField(field);
    setQuickReplyValue("");
    const starter = QUICK_PROMPTS[field] || `${labelForField(field)}: `;
    setInput(starter);
    chatInputRef.current?.focus();
  };

  const handleQuickReplySubmit = (e) => {
    e.preventDefault();
    if (!quickReplyValue.trim() || !quickReplyField) return;
    const prefix = QUICK_PROMPTS[quickReplyField] || `${labelForField(quickReplyField)}: `;
    dispatchChatTurn(`${prefix}${quickReplyValue.trim()}`);
  };

  const handleSubmitComplaint = async () => {
    if (!session || submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const cleanOrg = targetOrgId.trim() || null;
      const skipOrgHeader = !cleanOrg || (auth.activeOrgId && cleanOrg !== auth.activeOrgId);
      const res = await submitSession(
        session.id,
        {
          organization_id: cleanOrg,
          source_channel: sourceChannel,
        },
        sessionToken,
        { skipOrgHeader, skipAuth: isGuest }
      );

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

      setSubmittedComplaint(res);
      saveGuestSession(null);
      toast.success(`Complaint ${res.complaint_number} submitted successfully.`);
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAttachmentUpload = async (file, caption) => {
    if (!submittedComplaint?.id) return;
    setUploadingAttachment(true);
    setError(null);
    try {
      const att = await uploadAttachment(submittedComplaint.id, file, {
        caption,
        is_external_visible: true,
        trackingToken: submittedComplaint.tracking_token,
      });
      setUploadedAttachments((prev) => [att, ...prev]);
      toast.success(`Attached ${file.name}.`);
    } catch (err) {
      setError(err);
    } finally {
      setUploadingAttachment(false);
    }
  };

  const copyText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied to clipboard.`);
    } catch {
      toast.info(`${label}: ${value}`);
    }
  };

  const draft = session?.draft_state_json || {};
  const missingMandatory = session?.missing_mandatory_fields || [];
  const missingAdvisory = session?.missing_advisory_fields || [];
  const isComplete = Boolean(session?.is_complete);
  const trackPath = submittedComplaint
    ? isPublic
      ? `/public/track/${submittedComplaint.id}`
      : `/track/${submittedComplaint.id}`
    : isPublic
    ? "/public/track"
    : "/track";

  const content = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: isPublic ? "100%" : "calc(100vh - 102px)",
        minHeight: 580,
      }}
    >
      <div className="qms-page-heading" style={{ paddingLeft: isPublic ? 24 : 4, paddingRight: isPublic ? 24 : 4 }}>
        <div>
          <div className="qms-eyebrow">AI INTAKE COPILOT</div>
          <h1>Report a Quality Complaint</h1>
          <p>
            Describe the product defect naturally. The AI Copilot extracts structured QMS fields in real time.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {session && (
            <StatusBadge
              status={isComplete ? "COMPLETED" : "DRAFT"}
              label={isComplete ? "Ready to Submit" : "Draft In Progress"}
            />
          )}
          <button type="button" className="qms-btn qms-btn-sm" onClick={handleStartNew}>
            + New Session
          </button>
          <Link to={isPublic ? "/public/track" : "/complaints/new"} className="qms-btn qms-btn-sm qms-btn-secondary">
            {isPublic ? "Track Existing" : "Manual Form"}
          </Link>
        </div>
      </div>

      {error && (
        <div style={{ margin: isPublic ? "0 20px 12px" : "0 0 12px" }}>
          <ErrorBanner error={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {rateLimitNotice && (
        <div className="qms-banner" style={{ margin: isPublic ? "0 20px 12px" : "0 0 12px" }} role="status">
          <span>{rateLimitNotice}</span>
          <button type="button" className="qms-btn qms-btn-sm" onClick={() => setRateLimitNotice("")}>
            Dismiss
          </button>
        </div>
      )}

      <div className="app-shell" style={{ paddingLeft: isPublic ? 20 : 0, paddingRight: isPublic ? 20 : 0 }}>
        {/* Left Pane: Chat Panel */}
        <section className="chat-panel" style={{ width: 380, flex: "0 0 380px" }}>
          <div className="copilot-chat-root" style={{ display: "flex", flexDirection: "column", height: "100%" }}>
            <div
              style={{
                padding: "14px 16px",
                borderBottom: "1px solid var(--c-30415a)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <strong style={{ fontSize: 14, color: "var(--c-f2f5fa)" }}>
                ✦ Copilot Conversation
              </strong>
              <span className="qms-badge qms-badge-purple">{sourceChannel}</span>
            </div>

            <div className="copilot-upload-area" style={{ padding: "10px 14px", borderBottom: "1px solid var(--c-30415a)" }}>
              <div className="qms-field">
                <label htmlFor="copilot-org-id">Target Organization ID (leave blank for unrouted)</label>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    id="copilot-org-id"
                    type="text"
                    className="qms-input"
                    style={{ fontSize: 11.5, padding: "6px 9px" }}
                    value={targetOrgId}
                    onChange={(e) => setTargetOrgId(e.target.value)}
                    disabled={Boolean(session)}
                    placeholder="Unrouted (Platform Triage)"
                  />
                  {!session && targetOrgId && (
                    <button
                      type="button"
                      className="qms-btn qms-btn-sm"
                      onClick={() => setTargetOrgId("")}
                      title="Clear to submit unrouted"
                    >
                      Clear
                    </button>
                  )}
                  {!session && !targetOrgId && defaultOrg && (
                    <button
                      type="button"
                      className="qms-btn qms-btn-sm"
                      onClick={() => setTargetOrgId(defaultOrg)}
                    >
                      Demo Org
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div
              className="copilot-messages"
              style={{
                padding: "14px",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              {restoring ? (
                <Spinner label="Restoring copilot session..." />
              ) : (session?.messages || []).length === 0 ? (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    border: "1px solid var(--c-30415a)",
                    background: "var(--c-0d1726)",
                    fontSize: 12.5,
                    color: "var(--c-aab7c9)",
                    lineHeight: 1.55,
                  }}
                >
                  <strong style={{ color: "var(--c-f2f5fa)", display: "block", marginBottom: 6 }}>
                    How to start
                  </strong>
                  Describe the product, batch number (if known), defect observed, and your contact details.
                  <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 6 }}>
                    <button
                      type="button"
                      className="qms-btn qms-btn-sm"
                      onClick={() =>
                        setInput(
                          "We noticed discolored tablets in Paracetamol 500 mg Tablets batch PCM-2026-001. Please reach me at reporter@example.com."
                        )
                      }
                    >
                      Try sample message
                    </button>
                  </div>
                </div>
              ) : (
                session.messages.map((msg) => {
                  const isUser = String(msg.role).toUpperCase() === "USER";
                  return (
                    <div
                      key={msg.id}
                      style={{
                        alignSelf: isUser ? "flex-end" : "flex-start",
                        maxWidth: "90%",
                        padding: "10px 13px",
                        borderRadius: 10,
                        background: isUser ? "var(--c-6741e8)" : "var(--c-111e30)",
                        border: isUser ? "none" : "1px solid var(--c-30415a)",
                        color: isUser ? "#fff" : "var(--c-eef2f7)",
                        fontSize: 13,
                        lineHeight: 1.5,
                        wordBreak: "break-word",
                      }}
                    >
                      <div style={{ fontSize: 10, opacity: 0.75, marginBottom: 4, fontWeight: 700 }}>
                        {isUser ? "YOU" : "OJASYN COPILOT"}
                        {msg.intent_type ? ` · ${msg.intent_type}` : ""}
                      </div>
                      <div>{msg.message_text}</div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div style={{ padding: "8px 0" }}>
                  <Spinner inline label="Extracting fields & evaluating completeness..." />
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div
              className="copilot-composer"
              style={{
                padding: "12px",
                borderTop: "1px solid var(--c-30415a)",
                background: "var(--c-172438)",
              }}
            >
              <form onSubmit={handleSendSubmit} style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <textarea
                  ref={chatInputRef}
                  rows={2}
                  className="qms-textarea"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendSubmit(e);
                    }
                  }}
                  disabled={sending || Boolean(submittedComplaint)}
                  placeholder={
                    submittedComplaint
                      ? "Complaint already submitted. Start a new session to file another."
                      : "Describe the issue, product, batch, or add missing details..."
                  }
                  style={{ resize: "none", minHeight: 48 }}
                />
                <button
                  type="submit"
                  className="qms-btn qms-btn-primary"
                  disabled={sending || !input.trim() || Boolean(submittedComplaint)}
                >
                  Send
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Right Pane: Live Draft & Submission Confirmation */}
        <section className="form-panel" style={{ padding: "22px 26px" }}>
          {submittedComplaint ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="qms-banner qms-banner-success">
                <div>
                  <strong style={{ fontSize: 15 }}>Complaint Registered Successfully</strong>
                  <div className="qms-muted" style={{ marginTop: 4 }}>
                    Save your complaint number and tracking token below to monitor investigation updates or upload evidence.
                  </div>
                </div>
                <StatusBadge status={submittedComplaint.status} />
              </div>

              <div className="qms-grid-2">
                <div className="qms-kpi-card">
                  <div className="qms-kpi-top">
                    <span>Complaint Number</span>
                    <button
                      type="button"
                      className="qms-btn qms-btn-sm"
                      onClick={() => copyText(submittedComplaint.complaint_number, "Complaint Number")}
                    >
                      Copy
                    </button>
                  </div>
                  <div className="qms-kpi-value" style={{ fontSize: 20 }}>
                    {submittedComplaint.complaint_number}
                  </div>
                  <div className="qms-kpi-foot">ID: {submittedComplaint.id}</div>
                </div>

                <div className="qms-kpi-card">
                  <div className="qms-kpi-top">
                    <span>Tracking Token (Shown Once)</span>
                    {submittedComplaint.tracking_token && (
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm"
                        onClick={() => copyText(submittedComplaint.tracking_token, "Tracking Token")}
                      >
                        Copy Token
                      </button>
                    )}
                  </div>
                  <div
                    style={{
                      fontFamily: "monospace",
                      fontSize: 12.5,
                      wordBreak: "break-all",
                      color: "var(--c-f2f5fa)",
                    }}
                  >
                    {submittedComplaint.tracking_token || "Saved on creation"}
                  </div>
                  <div className="qms-kpi-foot">Stored locally for your My Complaints tracker</div>
                </div>
              </div>

              <div className="qms-card">
                <h3 style={{ marginTop: 0 }}>Attach Supporting Evidence (Optional)</h3>
                <p className="qms-muted" style={{ marginTop: 0, marginBottom: 12 }}>
                  Upload photos, batch labels, or PDF documents (max 10 MB; PDF, JPEG, PNG, TIFF).
                </p>
                <FileUploader
                  onUpload={handleAttachmentUpload}
                  uploading={uploadingAttachment}
                  buttonLabel="Attach Evidence"
                />
                {uploadedAttachments.length > 0 && (
                  <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 6 }}>
                    <strong style={{ fontSize: 12 }}>Uploaded Attachments ({uploadedAttachments.length})</strong>
                    {uploadedAttachments.map((att) => (
                      <div key={att.id} className="qms-muted">
                        • {att.caption || "Evidence file"} ({att.attachment_type})
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link to={trackPath} className="qms-btn qms-btn-primary">
                  Open Public Tracker
                </Link>
                {!isPublic && (
                  <Link to="/dashboard" className="qms-btn qms-btn-secondary">
                    Go to Dashboard
                  </Link>
                )}
                {canReadComplaints && (
                  <Link to={`/complaints/${submittedComplaint.id}`} className="qms-btn qms-btn-secondary">
                    Open in QA Workspace
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 18 }}>Live Extracted Draft</h2>
                  <span className="qms-muted">
                    {session
                      ? `Session ${session.id.slice(0, 8)} · Version ${session.row_version}`
                      : "Send your first message on the left to initialize a copilot session."}
                  </span>
                </div>
                {session && (
                  <StatusBadge
                    status={isComplete ? "COMPLETED" : "WAITING_INFO"}
                    label={isComplete ? "All Mandatory Fields Captured" : `${missingMandatory.length} Required Missing`}
                  />
                )}
              </div>

              {/* Completeness Badges */}
              {session && (missingMandatory.length > 0 || missingAdvisory.length > 0) && (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    border: "1px solid var(--c-30415a)",
                    background: "var(--c-111d2e)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  {missingMandatory.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "#ff949e" }}>
                        Missing Mandatory:
                      </span>
                      {missingMandatory.map((f) => (
                        <button
                          key={f}
                          type="button"
                          className="qms-badge qms-badge-danger"
                          style={{ cursor: "pointer" }}
                          onClick={() => handleQuickPrompt(f)}
                          title="Click to reply for this field"
                        >
                          + {labelForField(f)}
                        </button>
                      ))}
                    </div>
                  )}

                  {missingAdvisory.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: "var(--c-e9bd75)" }}>
                        Advisory (Optional):
                      </span>
                      {missingAdvisory.map((f) => (
                        <button
                          key={f}
                          type="button"
                          className="qms-badge qms-badge-warning"
                          style={{ cursor: "pointer" }}
                          onClick={() => handleQuickPrompt(f)}
                          title="Click to add this advisory detail"
                        >
                          + {labelForField(f)}
                        </button>
                      ))}
                    </div>
                  )}

                  {quickReplyField && (
                    <form
                      onSubmit={handleQuickReplySubmit}
                      style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}
                    >
                      <input
                        type="text"
                        className="qms-input"
                        value={quickReplyValue}
                        onChange={(e) => setQuickReplyValue(e.target.value)}
                        placeholder={`Enter ${labelForField(quickReplyField)}...`}
                        style={{ flex: 1 }}
                      />
                      <button type="submit" className="qms-btn qms-btn-sm qms-btn-primary" disabled={sending}>
                        Send Reply
                      </button>
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm"
                        onClick={() => setQuickReplyField(null)}
                      >
                        Cancel
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Draft Sections */}
              <div>
                <h3 style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: "var(--c-aab7c9)" }}>
                  Product & Batch Identification
                </h3>
                <div className="qms-grid-2">
                  <DraftValueBox
                    label="Product Name"
                    value={draft.reported_product_name}
                    status={missingMandatory.includes("reported_product_name") ? "mandatory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("reported_product_name") : null}
                  />
                  <DraftValueBox
                    label="Batch / Lot Number"
                    value={draft.reported_batch_number}
                    status={missingAdvisory.includes("reported_batch_number") ? "advisory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("reported_batch_number") : null}
                  />
                  <DraftValueBox
                    label="Manufacturer"
                    value={draft.reported_manufacturer}
                    status={missingAdvisory.includes("reported_manufacturer") ? "advisory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("reported_manufacturer") : null}
                  />
                  <DraftValueBox label="Strength / Dosage Form" value={[draft.reported_strength, draft.reported_dosage_form].filter(Boolean).join(" · ")} />
                  <DraftValueBox
                    label="Expiry Date"
                    value={draft.reported_expiry_date}
                    status={missingAdvisory.includes("reported_expiry_date") ? "advisory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("reported_expiry_date") : null}
                  />
                  <DraftValueBox label="Manufacturing Date" value={draft.reported_manufacturing_date} />
                </div>
              </div>

              <div>
                <h3 style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: "var(--c-aab7c9)" }}>
                  Defect & Context
                </h3>
                <div className="qms-grid-2" style={{ marginBottom: 12 }}>
                  <DraftValueBox
                    label="Defect Category"
                    value={draft.defect_category}
                    status={missingAdvisory.includes("defect_category") ? "advisory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("defect_category") : null}
                  />
                  <DraftValueBox
                    label="Purchase Location"
                    value={draft.purchase_location}
                    status={missingAdvisory.includes("purchase_location") ? "advisory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("purchase_location") : null}
                  />
                </div>
                <DraftValueBox
                  label="Complaint Description"
                  value={draft.description}
                  status={missingMandatory.includes("description") ? "mandatory" : "normal"}
                  onQuickFill={session ? () => handleQuickPrompt("description") : null}
                />
              </div>

              <div>
                <h3 style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 1, color: "var(--c-aab7c9)" }}>
                  Reporter Identity & Contact
                </h3>
                <div className="qms-grid-3">
                  <DraftValueBox label="Reporter Name" value={draft.reporter_name || auth.user?.full_name} />
                  <DraftValueBox
                    label="Reporter Email"
                    value={draft.reporter_email || auth.user?.email}
                    status={missingMandatory.includes("reporter_contact") ? "mandatory" : "normal"}
                    onQuickFill={session ? () => handleQuickPrompt("reporter_contact") : null}
                  />
                  <DraftValueBox
                    label="Reporter Phone"
                    value={draft.reporter_phone}
                    status={missingMandatory.includes("reporter_contact") ? "mandatory" : "normal"}
                  />
                </div>
              </div>

              <div
                style={{
                  borderTop: "1px solid var(--c-30415a)",
                  paddingTop: 16,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <span className="qms-muted">
                  {!session
                    ? "Start chatting to populate the draft."
                    : isComplete
                    ? "Mandatory fields are satisfied. Ready to register complaint."
                    : "Provide the missing mandatory fields in chat before submitting."}
                </span>
                <button
                  type="button"
                  className="qms-btn qms-btn-primary"
                  disabled={!session || submitting}
                  onClick={handleSubmitComplaint}
                >
                  {submitting ? "Submitting Complaint..." : "Submit Complaint to QMS"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );

  if (isPublic) {
    return (
      <div className="qms-layout" data-theme="dark">
        <div className="qms-content">
          <header className="qms-topbar">
            <div className="qms-topbar-label" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Link to="/" style={{ color: "var(--c-f2f5fa)", fontWeight: 800, textDecoration: "none" }}>
                ▣ OJASYN QMS
              </Link>
              <span style={{ color: "var(--c-7467a9)" }}>/</span>
              <span>Public Complaint Intake Copilot</span>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <Link to="/public/track" className="qms-btn qms-btn-sm">
                Track Complaint
              </Link>
              <Link to="/login" className="qms-btn qms-btn-sm qms-btn-primary">
                Sign In
              </Link>
            </div>
          </header>
          <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>{content}</div>
        </div>
      </div>
    );
  }

  return content;
}
