import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { getComplaint, uploadAttachment } from "../../api/complaints";
import { getTrackedComplaints, removeTrackedComplaint, saveTrackedComplaint } from "./trackingStore";
import { formatEnumLabel } from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import FileUploader from "../../components/common/FileUploader";
import { ErrorBanner, useToast } from "../../components/common/Toast";

function fmtDate(val) {
  if (!val) return "—";
  try {
    return new Date(val).toLocaleString();
  } catch {
    return val;
  }
}

export default function PublicTrackerPage({ isPublic = false }) {
  const { complaintId: paramId } = useParams();
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const scopeKey = auth.user?.email || "guest";
  const [trackedList, setTrackedList] = useState(() => getTrackedComplaints(scopeKey));

  const initialEntry = useMemo(
    () => (paramId ? trackedList.find((t) => t.id === paramId) : trackedList[0]) || null,
    [paramId, trackedList]
  );

  const [complaintId, setComplaintId] = useState(paramId || initialEntry?.id || "");
  const [trackingToken, setTrackingToken] = useState(initialEntry?.tracking_token || "");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const list = getTrackedComplaints(scopeKey);
    setTrackedList(list);
  }, [scopeKey]);

  const fetchStatus = useCallback(
    async (targetId, targetToken) => {
      const cleanId = String(targetId || "").trim();
      const cleanToken = String(targetToken || "").trim();
      if (!cleanId) return;
      if (!cleanToken && !auth.accessToken) {
        setError("Please enter your Tracking Token to view complaint status.");
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const res = await getComplaint(cleanId, cleanToken || undefined);
        setData(res);
        if (cleanToken) {
          const updated = saveTrackedComplaint(
            {
              id: res.id,
              complaint_number: res.complaint_number,
              tracking_token: cleanToken,
              reported_product_name: res.reported_product_name,
              reported_batch_number: res.reported_batch_number,
              status: res.status,
              created_at: res.created_at,
            },
            scopeKey
          );
          setTrackedList(updated);
        }
      } catch (err) {
        setData(null);
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [auth.accessToken, scopeKey]
  );

  useEffect(() => {
    if (paramId) {
      setComplaintId(paramId);
      const match = getTrackedComplaints(scopeKey).find((t) => t.id === paramId);
      const tok = match?.tracking_token || "";
      setTrackingToken(tok);
      if (tok || auth.accessToken) {
        fetchStatus(paramId, tok);
      }
    }
  }, [paramId, scopeKey, auth.accessToken, fetchStatus]);

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    if (!complaintId.trim()) {
      setError("Please enter a Complaint ID.");
      return;
    }
    fetchStatus(complaintId, trackingToken);
  };

  const handleSelectTracked = (entry) => {
    setComplaintId(entry.id);
    setTrackingToken(entry.tracking_token);
    navigate(isPublic ? `/public/track/${entry.id}` : `/track/${entry.id}`);
    fetchStatus(entry.id, entry.tracking_token);
  };

  const handleRemoveTracked = (e, id) => {
    e.stopPropagation();
    const next = removeTrackedComplaint(id, scopeKey);
    setTrackedList(next);
    if (data?.id === id) {
      setData(null);
    }
  };

  const handleAttachmentUpload = async (file, caption) => {
    if (!data?.id) return;
    setUploading(true);
    setError(null);
    try {
      await uploadAttachment(data.id, file, {
        caption,
        is_external_visible: true,
        trackingToken: trackingToken.trim() || undefined,
      });
      toast.success(`Uploaded ${file.name}.`);
      await fetchStatus(data.id, trackingToken);
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  };

  const inner = (
    <div className="qms-page-wrap" style={isPublic ? { padding: "24px 20px" } : undefined}>
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">COMPLAINT STATUS TRACKER</div>
          <h1>Track Your Complaint</h1>
          <p>
            Look up live status, timeline events, public QA updates, and upload supporting evidence using your tracking token.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <Link to={isPublic ? "/public/copilot" : "/complaints/copilot"} className="qms-btn qms-btn-primary">
            ✦ Report New Complaint
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div className="qms-grid-2" style={{ alignItems: "start" }}>
        {/* Left: Lookup Form */}
        <form className="qms-card" onSubmit={handleLookupSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0 }}>Lookup by Complaint ID &amp; Token</h3>
          <div className="qms-field">
            <label htmlFor="track-complaint-id">Complaint ID (UUID)</label>
            <input
              id="track-complaint-id"
              className="qms-input"
              value={complaintId}
              onChange={(e) => setComplaintId(e.target.value)}
              placeholder="e.g. 8d6c2ca6-8bf2-4a19-a788-537e5872e182"
              required
            />
          </div>
          <div className="qms-field">
            <label htmlFor="track-token">Tracking Token</label>
            <input
              id="track-token"
              className="qms-input"
              value={trackingToken}
              onChange={(e) => setTrackingToken(e.target.value)}
              placeholder="Paste tracking token..."
            />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="qms-btn qms-btn-primary" disabled={loading}>
              {loading ? "Checking Status..." : "Check Status"}
            </button>
          </div>
        </form>

        {/* Right: Saved Local Complaints */}
        <div className="qms-card">
          <h3 style={{ marginTop: 0 }}>Saved on This Device ({trackedList.length})</h3>
          {trackedList.length === 0 ? (
            <p className="qms-muted" style={{ margin: 0 }}>
              Complaints you submit from this browser appear here automatically for quick 1-click tracking.
            </p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {trackedList.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => handleSelectTracked(entry)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === "Enter" && handleSelectTracked(entry)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 9,
                    border: `1px solid ${entry.id === data?.id ? "var(--c-8965ff)" : "var(--c-30415a)"}`,
                    background: "var(--c-0d1726)",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{entry.complaint_number || entry.id.slice(0, 8)}</div>
                    <div className="qms-muted" style={{ fontSize: 11.5 }}>
                      {entry.reported_product_name || "Complaint"}
                      {entry.reported_batch_number ? ` · ${entry.reported_batch_number}` : ""}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <StatusBadge status={entry.status} />
                    <button
                      type="button"
                      className="qms-btn qms-btn-sm"
                      onClick={(e) => handleRemoveTracked(e, entry.id)}
                      title="Remove from saved list"
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {loading && <Spinner label="Fetching live complaint status..." />}

      {data && !loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Summary Card */}
          <div className="qms-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0 }}>{data.complaint_number}</h2>
                <span className="qms-muted">Created {fmtDate(data.created_at)}</span>
              </div>
              <StatusBadge status={data.status} />
            </div>

            <div className="qms-grid-4">
              <div>
                <div className="qms-muted">Product</div>
                <strong>{data.reported_product_name || "—"}</strong>
              </div>
              <div>
                <div className="qms-muted">Batch Number</div>
                <strong>{data.reported_batch_number || "—"}</strong>
              </div>
              <div>
                <div className="qms-muted">Defect Category</div>
                <strong>{data.defect_category ? formatEnumLabel(data.defect_category) : "—"}</strong>
              </div>
              <div>
                <div className="qms-muted">Target / Closed</div>
                <span>{data.closed_at ? `Closed ${fmtDate(data.closed_at)}` : fmtDate(data.due_at)}</span>
              </div>
            </div>
          </div>

          {/* Timeline & Public Communications */}
          <div className="qms-grid-2">
            <div className="qms-card">
              <h3 style={{ marginTop: 0 }}>Progress Timeline ({(data.events || []).length})</h3>
              {(data.events || []).length === 0 ? (
                <p className="qms-muted" style={{ margin: 0 }}>No events recorded yet.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {data.events.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 9,
                        border: "1px solid var(--c-30415a)",
                        background: "var(--c-0d1726)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ fontSize: 12.5 }}>{formatEnumLabel(ev.event_type)}</strong>
                        <span className="qms-muted" style={{ fontSize: 11 }}>{fmtDate(ev.occurred_at)}</span>
                      </div>
                      <div className="qms-muted" style={{ marginTop: 4 }}>{ev.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="qms-card">
              <h3 style={{ marginTop: 0 }}>QA Updates &amp; Messages ({(data.communications || []).length})</h3>
              {(data.communications || []).length === 0 ? (
                <p className="qms-muted" style={{ margin: 0 }}>No external messages posted yet.</p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {data.communications.map((c) => (
                    <div
                      key={c.id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 9,
                        border: "1px solid var(--c-30415a)",
                        background: "var(--c-0d1726)",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
                        <span className="qms-badge qms-badge-purple">{formatEnumLabel(c.communication_type)}</span>
                        <span className="qms-muted" style={{ fontSize: 11 }}>{fmtDate(c.sent_at)}</span>
                      </div>
                      {c.subject && <strong style={{ display: "block", marginBottom: 4 }}>{c.subject}</strong>}
                      <div style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{c.body_text}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Public Attachments & Upload */}
          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>Attachments ({(data.attachments || []).length})</h3>
            {(data.attachments || []).length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14 }}>
                {data.attachments.map((att) => (
                  <div key={att.id} className="qms-muted">
                    • {att.caption || "Evidence document"} ({att.attachment_type}) — {fmtDate(att.created_at)}
                  </div>
                ))}
              </div>
            )}
            <FileUploader onUpload={handleAttachmentUpload} uploading={uploading} buttonLabel="Upload Additional Evidence" />
          </div>
        </div>
      )}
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
              <span>Public Complaint Tracker</span>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <Link to="/public/copilot" className="qms-btn qms-btn-sm">
                ✦ AI Copilot
              </Link>
              <Link to="/login" className="qms-btn qms-btn-sm qms-btn-primary">
                Sign In
              </Link>
            </div>
          </header>
          <main className="qms-main-scroll">{inner}</main>
        </div>
      </div>
    );
  }

  return inner;
}
