import React, { useCallback, useEffect, useState } from "react";
import {
  listCommunications,
  replyCommunication,
  sendAcknowledgement,
  sendClosureMessage,
  sendCommunication,
  sendInfoRequest,
  sendStatusUpdate,
} from "../../../api/complaints";
import { formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import Spinner from "../../../components/common/Spinner";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

const COMPOSER_MODES = [
  { id: "ACK", label: "Acknowledge" },
  { id: "INFO_REQUEST", label: "Info Request" },
  { id: "STATUS_UPDATE", label: "Status Update" },
  { id: "CLOSURE", label: "Closure Message" },
  { id: "GENERAL", label: "General / Internal Note" },
];

export default function CommunicationsTab({ complaint, onReload }) {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [mode, setMode] = useState("ACK");
  const [channel, setChannel] = useState("PORTAL");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [subject, setSubject] = useState("");
  const [bodyText, setBodyText] = useState("");
  const [isInternalOnly, setIsInternalOnly] = useState(false);
  const [transitionToWaiting, setTransitionToWaiting] = useState(true);
  const [sending, setSending] = useState(false);

  const [replyTarget, setReplyTarget] = useState(null);
  const [replyChannel, setReplyChannel] = useState("PORTAL");
  const [replyBody, setReplyBody] = useState("");
  const [replySending, setReplySending] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listCommunications(complaint.id, { include_internal: true, page_size: 50 });
      setItems(res.items || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [complaint.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSend = async (e) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const base = {
        channel: mode === "GENERAL" && isInternalOnly ? "INTERNAL_NOTE" : channel,
        recipient_email: recipientEmail.trim() || undefined,
        recipient_name: recipientName.trim() || undefined,
        subject: subject.trim() || undefined,
        body_text: bodyText.trim() || undefined,
      };

      if (mode === "ACK") {
        await sendAcknowledgement(complaint.id, {
          ...base,
          row_version: complaint.row_version,
          template_code: "ACK_STANDARD",
        });
      } else if (mode === "INFO_REQUEST") {
        if (!bodyText.trim() || bodyText.trim().length < 3) {
          setError("Info request message must be at least 3 characters.");
          setSending(false);
          return;
        }
        await sendInfoRequest(complaint.id, {
          ...base,
          row_version: complaint.row_version,
          transition_to_waiting_info: transitionToWaiting,
        });
      } else if (mode === "STATUS_UPDATE") {
        await sendStatusUpdate(complaint.id, {
          ...base,
          template_code: "STATUS_UPDATE_STANDARD",
        });
      } else if (mode === "CLOSURE") {
        await sendClosureMessage(complaint.id, {
          ...base,
          template_code: "CLOSURE_STANDARD",
        });
      } else {
        if (!bodyText.trim()) {
          setError("Message body is required.");
          setSending(false);
          return;
        }
        await sendCommunication(complaint.id, {
          ...base,
          direction: isInternalOnly ? "INTERNAL" : "OUTBOUND",
          is_internal_only: isInternalOnly,
        });
      }

      toast.success("Communication sent.");
      setSubject("");
      setBodyText("");
      await load();
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setSending(false);
    }
  };

  const handleReplySubmit = async (e) => {
    e.preventDefault();
    if (!replyTarget || !replyBody.trim()) return;
    setReplySending(true);
    setError(null);
    try {
      await replyCommunication(complaint.id, replyTarget.id, {
        row_version: complaint.row_version,
        channel: replyChannel,
        subject: replyTarget.subject ? `Re: ${replyTarget.subject}` : undefined,
        body_text: replyBody.trim(),
      });
      toast.success("Reply recorded.");
      setReplyTarget(null);
      setReplyBody("");
      await load();
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setReplySending(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={onReload} onDismiss={() => setError(null)} />

      {/* Composer */}
      <PermissionGate permission="complaint.communicate">
        <div className="qms-card">
          <h3 style={{ marginTop: 0 }}>Send Communication</h3>
          <div className="qms-tabs" style={{ marginBottom: 14 }}>
            {COMPOSER_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`qms-tab ${mode === m.id ? "active" : ""}`}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSend} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Channel</label>
                <select
                  className="qms-select"
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  disabled={mode === "GENERAL" && isInternalOnly}
                >
                  <option value="PORTAL">PORTAL</option>
                  <option value="EMAIL">EMAIL</option>
                </select>
              </div>
              <div className="qms-field">
                <label>Recipient Email (override or required for EMAIL)</label>
                <input
                  type="email"
                  className="qms-input"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="Optional if complainant email is on file"
                />
              </div>
              <div className="qms-field">
                <label>Recipient Name</label>
                <input
                  type="text"
                  className="qms-input"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Optional override"
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Subject</label>
              <input
                type="text"
                className="qms-input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Optional subject (template default used if omitted)"
              />
            </div>

            <div className="qms-field">
              <label>Message Body {mode === "INFO_REQUEST" || mode === "GENERAL" ? "*" : "(optional for standard templates)"}</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Write message to reporter or internal QA note..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                {mode === "GENERAL" && (
                  <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={isInternalOnly}
                      onChange={(e) => setIsInternalOnly(e.target.checked)}
                    />
                    Internal QA Note only (hidden from complainant)
                  </label>
                )}
                {mode === "INFO_REQUEST" && (
                  <label style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={transitionToWaiting}
                      onChange={(e) => setTransitionToWaiting(e.target.checked)}
                    />
                    Transition status to WAITING_INFO &amp; pause SLA
                  </label>
                )}
              </div>

              <button type="submit" className="qms-btn qms-btn-primary" disabled={sending}>
                {sending ? "Sending..." : `Send ${COMPOSER_MODES.find((x) => x.id === mode)?.label}`}
              </button>
            </div>
          </form>
        </div>
      </PermissionGate>

      {/* Communications Thread */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Communications Thread</h3>
          <button type="button" className="qms-btn qms-btn-sm" onClick={load}>
            ↻ Refresh
          </button>
        </div>

        {loading ? (
          <Spinner label="Loading communications..." />
        ) : items.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No communications recorded yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {items.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: "1px solid var(--c-30415a)",
                  background: c.is_internal_only ? "rgba(137, 101, 255, 0.08)" : "var(--c-0d1726)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <StatusBadge status={c.direction === "INBOUND" ? "RECEIVED" : "COMPLETED"} label={c.direction} />
                    <span className="qms-badge qms-badge-neutral">{c.channel}</span>
                    <span className="qms-badge qms-badge-purple">{formatEnumLabel(c.communication_type)}</span>
                    {c.is_internal_only && <span className="qms-badge qms-badge-warning">Internal Only</span>}
                    {c.delivery_status && c.delivery_status !== "NOT_APPLICABLE" && (
                      <StatusBadge status={c.delivery_status} />
                    )}
                  </div>
                  <span className="qms-muted" style={{ fontSize: 11.5 }}>
                    {new Date(c.sent_at).toLocaleString()}
                  </span>
                </div>

                {c.subject && <strong style={{ fontSize: 13.5 }}>{c.subject}</strong>}
                <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>{c.body_text}</div>
                {c.recipient_email && (
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>
                    To: {c.recipient_name ? `${c.recipient_name} <${c.recipient_email}>` : c.recipient_email}
                  </div>
                )}

                <PermissionGate permission="complaint.communicate">
                  {!c.is_internal_only && (
                    <div style={{ marginTop: 4 }}>
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm"
                        onClick={() => {
                          setReplyTarget(c);
                          setReplyBody("");
                        }}
                      >
                        ↩ Reply
                      </button>
                    </div>
                  )}
                </PermissionGate>
              </div>
            ))}
          </div>
        )}
      </div>

      {replyTarget && (
        <div className="qms-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !replySending && setReplyTarget(null)}>
          <form className="qms-modal" onSubmit={handleReplySubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: 0 }}>Record Reply to Communication</h3>
            <div className="qms-muted">Replying to: {replyTarget.subject || replyTarget.communication_type}</div>
            <div className="qms-field">
              <label>Channel</label>
              <select className="qms-select" value={replyChannel} onChange={(e) => setReplyChannel(e.target.value)}>
                <option value="PORTAL">PORTAL</option>
                <option value="EMAIL">EMAIL</option>
              </select>
            </div>
            <div className="qms-field">
              <label>Reply Message *</label>
              <textarea
                className="qms-textarea"
                rows={4}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                required
                placeholder="Enter reporter or follow-up reply..."
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn" disabled={replySending} onClick={() => setReplyTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={replySending}>
                {replySending ? "Saving..." : "Record Reply"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
