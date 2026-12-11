import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  createConnection,
  getInbound,
  listConnections,
  listInbound,
  listTriageQueue,
  syncConnection,
  triageInbound,
  updateConnection,
} from "../../api/complaints";
import {
  EMAIL_PROVIDER_TYPE,
  INBOUND_EMAIL_TRIAGE_STATUS,
  formatEnumLabel,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import { usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

export default function EmailIntakePage() {
  const canTriage = usePermission("email_intake.triage");
  const canAdmin = usePermission("email_intake.admin");
  const toast = useToast();

  const [activeTab, setActiveTab] = useState(canTriage ? "triage" : "connections");
  const [error, setError] = useState(null);

  // Triage Queue & Inbound Emails state
  const [queueItems, setQueueItems] = useState([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [queuePage, setQueuePage] = useState(1);
  const [queueLoading, setQueueLoading] = useState(false);

  const [inboundItems, setInboundItems] = useState([]);
  const [inboundTotal, setInboundTotal] = useState(0);
  const [inboundPage, setInboundPage] = useState(1);
  const [inboundStatusFilter, setInboundStatusFilter] = useState("");
  const [inboundLoading, setInboundLoading] = useState(false);

  // Detail & Triage modal
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [triageDecision, setTriageDecision] = useState("CREATE_COMPLAINT");
  const [triageComplaintId, setTriageComplaintId] = useState("");
  const [triageProductName, setTriageProductName] = useState("");
  const [triageBatchNumber, setTriageBatchNumber] = useState("");
  const [triageDescription, setTriageDescription] = useState("");
  const [triageNotes, setTriageNotes] = useState("");
  const [triaging, setTriaging] = useState(false);

  // Connections state
  const [connections, setConnections] = useState([]);
  const [connTotal, setConnTotal] = useState(0);
  const [connPage, setConnPage] = useState(1);
  const [connLoading, setConnLoading] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState(null);

  const [connModalOpen, setConnModalOpen] = useState(false);
  const [editingConn, setEditingConn] = useState(null);
  const [connForm, setConnForm] = useState({
    name: "",
    provider_type: "MOCK",
    mailbox_address: "",
    auto_create_threshold: "0.75",
    is_active: true,
    rotate_webhook_secret: false,
  });
  const [savingConn, setSavingConn] = useState(false);

  const loadTriageQueue = useCallback(async () => {
    if (!canTriage) return;
    setQueueLoading(true);
    try {
      const res = await listTriageQueue({ page: queuePage, page_size: 20 });
      setQueueItems(res.items || []);
      setQueueTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setQueueLoading(false);
    }
  }, [canTriage, queuePage]);

  const loadInbound = useCallback(async () => {
    if (!canTriage) return;
    setInboundLoading(true);
    try {
      const res = await listInbound({
        triage_status: inboundStatusFilter || undefined,
        page: inboundPage,
        page_size: 20,
      });
      setInboundItems(res.items || []);
      setInboundTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setInboundLoading(false);
    }
  }, [canTriage, inboundStatusFilter, inboundPage]);

  const loadConnections = useCallback(async () => {
    if (!canAdmin) return;
    setConnLoading(true);
    try {
      const res = await listConnections({ page: connPage, page_size: 20 });
      setConnections(res.items || []);
      setConnTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setConnLoading(false);
    }
  }, [canAdmin, connPage]);

  useEffect(() => {
    if (activeTab === "triage") loadTriageQueue();
    if (activeTab === "inbound") loadInbound();
    if (activeTab === "connections") loadConnections();
  }, [activeTab, loadTriageQueue, loadInbound, loadConnections]);

  const openEmailDetail = async (row) => {
    setDetailLoading(true);
    setError(null);
    try {
      const detail = await getInbound(row.id);
      setSelectedEmail(detail);
      setTriageDecision("CREATE_COMPLAINT");
      setTriageComplaintId(detail.complaint_id || "");
      setTriageProductName("");
      setTriageBatchNumber("");
      setTriageDescription(detail.body_text || "");
      setTriageNotes("");
    } catch (err) {
      setError(err);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleTriageSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEmail) return;
    setTriaging(true);
    setError(null);
    try {
      const payload = {
        row_version: selectedEmail.row_version,
        decision: triageDecision,
        ...(triageDecision === "LINK_EXISTING_COMPLAINT" && triageComplaintId.trim()
          ? { complaint_id: triageComplaintId.trim() }
          : {}),
        ...(triageDecision === "CREATE_COMPLAINT"
          ? {
              reported_product_name: triageProductName.trim() || undefined,
              reported_batch_number: triageBatchNumber.trim() || undefined,
              description: triageDescription.trim() || undefined,
            }
          : {}),
        triage_notes: triageNotes.trim() || undefined,
      };
      const updated = await triageInbound(selectedEmail.id, payload);
      setSelectedEmail(updated);
      toast.success(`Inbound email triaged (${triageDecision}).`);
      await loadTriageQueue();
      await loadInbound();
    } catch (err) {
      setError(err);
    } finally {
      setTriaging(false);
    }
  };

  const openCreateConnection = () => {
    setEditingConn(null);
    setConnForm({
      name: "",
      provider_type: "MOCK",
      mailbox_address: "",
      auto_create_threshold: "0.75",
      is_active: true,
      rotate_webhook_secret: false,
    });
    setConnModalOpen(true);
  };

  const openEditConnection = (conn) => {
    setEditingConn(conn);
    setConnForm({
      name: conn.name,
      provider_type: conn.provider_type,
      mailbox_address: conn.mailbox_address,
      auto_create_threshold: String(conn.auto_create_threshold ?? "0.75"),
      is_active: Boolean(conn.is_active),
      rotate_webhook_secret: false,
    });
    setConnModalOpen(true);
  };

  const handleSaveConnection = async (e) => {
    e.preventDefault();
    setSavingConn(true);
    setError(null);
    try {
      let res;
      if (editingConn) {
        res = await updateConnection(editingConn.id, {
          row_version: editingConn.row_version,
          name: connForm.name.trim(),
          is_active: connForm.is_active,
          auto_create_threshold: Number(connForm.auto_create_threshold),
          rotate_webhook_secret: connForm.rotate_webhook_secret,
        });
        toast.success(`Updated connection "${res.name}".`);
      } else {
        res = await createConnection({
          name: connForm.name.trim(),
          provider_type: connForm.provider_type,
          mailbox_address: connForm.mailbox_address.trim(),
          auto_create_threshold: Number(connForm.auto_create_threshold),
          is_active: connForm.is_active,
        });
        toast.success(`Created connection "${res.name}".`);
      }
      if (res.webhook_secret) {
        setRevealedSecret({ name: res.name, secret: res.webhook_secret });
      }
      setConnModalOpen(false);
      await loadConnections();
    } catch (err) {
      setError(err);
    } finally {
      setSavingConn(false);
    }
  };

  const handleSync = async (conn) => {
    setError(null);
    try {
      const res = await syncConnection(conn.id, 50);
      toast.success(
        `Synced ${conn.name}: fetched ${res.fetched_count}, created ${res.created_count}, deduplicated ${res.deduplicated_count}.`
      );
      await loadConnections();
    } catch (err) {
      setError(err);
    }
  };

  const emailColumns = [
    {
      key: "subject",
      label: "Subject & Sender",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700 }}>{row.subject || "(No subject)"}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            {row.from_name ? `${row.from_name} <${row.from_email}>` : row.from_email}
          </div>
        </div>
      ),
    },
    {
      key: "classification",
      label: "AI Classification",
      render: (row) =>
        row.classification ? (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <StatusBadge status={row.classification === "LIKELY_COMPLAINT" ? "WARNING" : "NEUTRAL"} label={formatEnumLabel(row.classification)} />
            {row.classification_confidence != null && (
              <span className="qms-muted">{Math.round(Number(row.classification_confidence) * 100)}%</span>
            )}
          </div>
        ) : (
          <span className="qms-muted">Pending</span>
        ),
    },
    {
      key: "triage_status",
      label: "Triage Status",
      render: (row) => <StatusBadge status={row.triage_status} />,
    },
    {
      key: "complaint_id",
      label: "Linked Complaint",
      render: (row) =>
        row.complaint_id ? (
          <Link
            to={`/complaints/${row.complaint_id}`}
            onClick={(e) => e.stopPropagation()}
            className="qms-btn qms-btn-sm"
          >
            Open Complaint
          </Link>
        ) : (
          <span className="qms-muted">—</span>
        ),
    },
    {
      key: "received_at",
      label: "Received",
      render: (row) => <span className="qms-muted">{new Date(row.received_at).toLocaleString()}</span>,
    },
  ];

  const connectionColumns = [
    {
      key: "name",
      label: "Connection",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700 }}>{row.name}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>{row.mailbox_address}</div>
        </div>
      ),
    },
    { key: "provider_type", label: "Provider" },
    {
      key: "is_active",
      label: "Status",
      render: (row) => <StatusBadge status={row.is_active ? "ACTIVE" : "INACTIVE"} label={row.is_active ? "Active" : "Inactive"} />,
    },
    {
      key: "auto_create_threshold",
      label: "Auto-Create Threshold",
      render: (row) => `${Math.round(Number(row.auto_create_threshold || 0) * 100)}%`,
    },
    {
      key: "last_synced_at",
      label: "Last Synced",
      render: (row) => (
        <span className="qms-muted">
          {row.last_synced_at ? new Date(row.last_synced_at).toLocaleString() : "Never"}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div style={{ display: "flex", gap: 6 }}>
          <button
            type="button"
            className="qms-btn qms-btn-sm qms-btn-primary"
            onClick={() => handleSync(row)}
          >
            Sync Now
          </button>
          <button
            type="button"
            className="qms-btn qms-btn-sm"
            onClick={() => openEditConnection(row)}
          >
            Edit
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">OMNICHANNEL INTAKE</div>
          <h1>Email Intake &amp; Triage</h1>
          <p>Manage complaint mailboxes, run manual syncs, and triage uncertain inbound emails.</p>
        </div>
        {canAdmin && activeTab === "connections" && (
          <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateConnection}>
            + New Email Connection
          </button>
        )}
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {revealedSecret && (
        <div className="qms-banner qms-banner-info">
          <div>
            <strong>Webhook Secret for {revealedSecret.name} (shown once):</strong>{" "}
            <code style={{ fontFamily: "monospace" }}>{revealedSecret.secret}</code>
          </div>
          <button type="button" className="qms-btn qms-btn-sm" onClick={() => setRevealedSecret(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="qms-tabs">
        {canTriage && (
          <button
            type="button"
            className={`qms-tab ${activeTab === "triage" ? "active" : ""}`}
            onClick={() => setActiveTab("triage")}
          >
            Triage Queue
          </button>
        )}
        {canTriage && (
          <button
            type="button"
            className={`qms-tab ${activeTab === "inbound" ? "active" : ""}`}
            onClick={() => setActiveTab("inbound")}
          >
            All Inbound Emails
          </button>
        )}
        {canAdmin && (
          <button
            type="button"
            className={`qms-tab ${activeTab === "connections" ? "active" : ""}`}
            onClick={() => setActiveTab("connections")}
          >
            Connections
          </button>
        )}
      </div>

      {activeTab === "triage" && canTriage && (
        <div className="qms-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h3 style={{ margin: 0 }}>Manual Triage Queue ({queueTotal})</h3>
            <button type="button" className="qms-btn qms-btn-sm" onClick={loadTriageQueue}>
              ↻ Refresh
            </button>
          </div>
          <DataTable
            columns={emailColumns}
            data={queueItems}
            total={queueTotal}
            page={queuePage}
            pageSize={20}
            onPageChange={setQueuePage}
            loading={queueLoading}
            emptyTitle="Triage queue is clear"
            emptyDescription="No inbound emails are currently awaiting manual triage."
            onRowClick={openEmailDetail}
          />
        </div>
      )}

      {activeTab === "inbound" && canTriage && (
        <div className="qms-card">
          <div style={{ display: "flex", gap: 12, alignItems: "flex-end", marginBottom: 14, flexWrap: "wrap" }}>
            <div className="qms-field" style={{ minWidth: 220 }}>
              <label>Filter by Triage Status</label>
              <select
                className="qms-select"
                value={inboundStatusFilter}
                onChange={(e) => {
                  setInboundStatusFilter(e.target.value);
                  setInboundPage(1);
                }}
              >
                <option value="">All Statuses</option>
                {INBOUND_EMAIL_TRIAGE_STATUS.map((s) => (
                  <option key={s} value={s}>
                    {formatEnumLabel(s)}
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="qms-btn qms-btn-secondary" onClick={loadInbound}>
              ↻ Refresh
            </button>
          </div>
          <DataTable
            columns={emailColumns}
            data={inboundItems}
            total={inboundTotal}
            page={inboundPage}
            pageSize={20}
            onPageChange={setInboundPage}
            loading={inboundLoading}
            emptyTitle="No inbound emails"
            emptyDescription="Sync an email connection or wait for webhook deliveries."
            onRowClick={openEmailDetail}
          />
        </div>
      )}

      {activeTab === "connections" && canAdmin && (
        <div className="qms-card">
          <DataTable
            columns={connectionColumns}
            data={connections}
            total={connTotal}
            page={connPage}
            pageSize={20}
            onPageChange={setConnPage}
            loading={connLoading}
            emptyTitle="No email connections configured"
            emptyDescription="Create an email intake connection to receive complaints via email."
          />
        </div>
      )}

      {/* Inbound Email Detail & Triage Modal */}
      {(selectedEmail || detailLoading) && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !triaging && setSelectedEmail(null)}
        >
          <div className="qms-modal" style={{ width: "min(720px, 100%)" }}>
            {detailLoading ? (
              <Spinner label="Loading inbound email..." />
            ) : (
              selectedEmail && (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                    <h3 style={{ margin: 0 }}>{selectedEmail.subject || "(No Subject)"}</h3>
                    <StatusBadge status={selectedEmail.triage_status} />
                  </div>

                  <div className="qms-muted">
                    From: {selectedEmail.from_name ? `${selectedEmail.from_name} <${selectedEmail.from_email}>` : selectedEmail.from_email} · Received{" "}
                    {new Date(selectedEmail.received_at).toLocaleString()} · v{selectedEmail.row_version}
                  </div>

                  {selectedEmail.classification_rationale && (
                    <div className="qms-banner qms-banner-info">
                      <div>
                        <strong>AI Rationale ({selectedEmail.classification}):</strong> {selectedEmail.classification_rationale}
                      </div>
                    </div>
                  )}

                  <div
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      border: "1px solid var(--c-30415a)",
                      background: "var(--c-0d1726)",
                      maxHeight: 200,
                      overflowY: "auto",
                      whiteSpace: "pre-wrap",
                      fontSize: 13,
                    }}
                  >
                    {selectedEmail.body_text || "(No plain-text body)"}
                  </div>

                  {selectedEmail.complaint_id ? (
                    <div className="qms-banner qms-banner-success">
                      <span>Linked to complaint {selectedEmail.complaint_id}</span>
                      <Link to={`/complaints/${selectedEmail.complaint_id}`} className="qms-btn qms-btn-sm qms-btn-primary">
                        Open Complaint
                      </Link>
                    </div>
                  ) : (
                    <form onSubmit={handleTriageSubmit} style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--c-30415a)", paddingTop: 12 }}>
                      <h4 style={{ margin: 0 }}>Triage Decision</h4>
                      <div className="qms-field">
                        <label>Decision</label>
                        <select
                          className="qms-select"
                          value={triageDecision}
                          onChange={(e) => setTriageDecision(e.target.value)}
                        >
                          <option value="CREATE_COMPLAINT">CREATE_COMPLAINT</option>
                          <option value="MARK_NON_COMPLAINT">MARK_NON_COMPLAINT</option>
                          <option value="LINK_EXISTING_COMPLAINT">LINK_EXISTING_COMPLAINT</option>
                        </select>
                      </div>

                      {triageDecision === "CREATE_COMPLAINT" && (
                        <>
                          <div className="qms-grid-2">
                            <div className="qms-field">
                              <label>Product Name (override)</label>
                              <input
                                className="qms-input"
                                value={triageProductName}
                                onChange={(e) => setTriageProductName(e.target.value)}
                                placeholder="Optional product name"
                              />
                            </div>
                            <div className="qms-field">
                              <label>Batch Number (override)</label>
                              <input
                                className="qms-input"
                                value={triageBatchNumber}
                                onChange={(e) => setTriageBatchNumber(e.target.value)}
                                placeholder="Optional batch number"
                              />
                            </div>
                          </div>
                          <div className="qms-field">
                            <label>Description</label>
                            <textarea
                              className="qms-textarea"
                              rows={3}
                              value={triageDescription}
                              onChange={(e) => setTriageDescription(e.target.value)}
                            />
                          </div>
                        </>
                      )}

                      {triageDecision === "LINK_EXISTING_COMPLAINT" && (
                        <div className="qms-field">
                          <label>Existing Complaint UUID *</label>
                          <input
                            className="qms-input"
                            value={triageComplaintId}
                            onChange={(e) => setTriageComplaintId(e.target.value)}
                            required
                            placeholder="Complaint UUID"
                          />
                        </div>
                      )}

                      <div className="qms-field">
                        <label>Triage Notes</label>
                        <input
                          className="qms-input"
                          value={triageNotes}
                          onChange={(e) => setTriageNotes(e.target.value)}
                          placeholder="Optional QA triage rationale"
                        />
                      </div>

                      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                        <button type="button" className="qms-btn" disabled={triaging} onClick={() => setSelectedEmail(null)}>
                          Close
                        </button>
                        <button type="submit" className="qms-btn qms-btn-primary" disabled={triaging}>
                          {triaging ? "Applying..." : "Submit Triage"}
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedEmail.complaint_id && (
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <button type="button" className="qms-btn" onClick={() => setSelectedEmail(null)}>
                        Close
                      </button>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Connection Modal */}
      {connModalOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !savingConn && setConnModalOpen(false)}
        >
          <form className="qms-modal" onSubmit={handleSaveConnection} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: 0 }}>{editingConn ? "Edit Email Connection" : "Create Email Connection"}</h3>

            <div className="qms-field">
              <label>Connection Name *</label>
              <input
                className="qms-input"
                value={connForm.name}
                onChange={(e) => setConnForm((p) => ({ ...p, name: e.target.value }))}
                required
                minLength={2}
              />
            </div>

            {!editingConn && (
              <>
                <div className="qms-field">
                  <label>Provider Type</label>
                  <select
                    className="qms-select"
                    value={connForm.provider_type}
                    onChange={(e) => setConnForm((p) => ({ ...p, provider_type: e.target.value }))}
                  >
                    {EMAIL_PROVIDER_TYPE.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="qms-field">
                  <label>Mailbox Address *</label>
                  <input
                    type="email"
                    className="qms-input"
                    value={connForm.mailbox_address}
                    onChange={(e) => setConnForm((p) => ({ ...p, mailbox_address: e.target.value }))}
                    required
                    placeholder="complaints@ojasyn.demo"
                  />
                </div>
              </>
            )}

            <div className="qms-field">
              <label>Auto-Create Confidence Threshold (0 to 1)</label>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                className="qms-input"
                value={connForm.auto_create_threshold}
                onChange={(e) => setConnForm((p) => ({ ...p, auto_create_threshold: e.target.value }))}
              />
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={connForm.is_active}
                onChange={(e) => setConnForm((p) => ({ ...p, is_active: e.target.checked }))}
              />
              Connection is Active
            </label>

            {editingConn && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={connForm.rotate_webhook_secret}
                  onChange={(e) => setConnForm((p) => ({ ...p, rotate_webhook_secret: e.target.checked }))}
                />
                Rotate Webhook Secret
              </label>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn" disabled={savingConn} onClick={() => setConnModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingConn}>
                {savingConn ? "Saving..." : "Save Connection"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
