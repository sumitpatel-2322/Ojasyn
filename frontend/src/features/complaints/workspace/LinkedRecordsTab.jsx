import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  listCapas,
  listDeviations,
  listInvestigations,
  openInvestigation,
} from "../../../api/complaints";
import StatusBadge from "../../../components/common/StatusBadge";
import Spinner from "../../../components/common/Spinner";
import { PermissionGate, usePermission } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

export default function LinkedRecordsTab({ complaint, onReload }) {
  const navigate = useNavigate();
  const toast = useToast();
  const canReadInvestigations = usePermission("investigation.read");
  const canReadDeviations = usePermission("deviation.read");
  const canReadCapas = usePermission("capa.read");

  const [investigations, setInvestigations] = useState([]);
  const [deviations, setDeviations] = useState([]);
  const [capas, setCapas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [openModal, setOpenModal] = useState(false);
  const [invTitle, setInvTitle] = useState("");
  const [invScope, setInvScope] = useState("");
  const [creating, setCreating] = useState(false);

  const verifiedBatchLink = useMemo(
    () =>
      (complaint.batch_links || []).find(
        (l) => l.batch_id && (l.match_status === "VERIFIED" || l.match_status === "MANUAL_LINK")
      ),
    [complaint.batch_links]
  );

  const loadLinked = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.allSettled([
        canReadInvestigations
          ? listInvestigations({ complaint_id: complaint.id })
          : Promise.resolve({ items: [] }),
        canReadDeviations
          ? listDeviations({ complaint_id: complaint.id })
          : Promise.resolve({ items: [] }),
        canReadCapas
          ? listCapas({ complaint_id: complaint.id })
          : Promise.resolve({ items: [] }),
      ]);

      if (results[0].status === "fulfilled") setInvestigations(results[0].value?.items || []);
      if (results[1].status === "fulfilled") setDeviations(results[1].value?.items || []);
      if (results[2].status === "fulfilled") setCapas(results[2].value?.items || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [complaint.id, canReadInvestigations, canReadDeviations, canReadCapas]);

  useEffect(() => {
    loadLinked();
  }, [loadLinked]);

  const openModalWithDefaults = () => {
    setInvTitle(
      `RCA: ${complaint.complaint_number} — ${complaint.reported_product_name || "Complaint"}`
    );
    setInvScope(complaint.description || "");
    setOpenModal(true);
  };

  const handleOpenInvestigation = async (e) => {
    e.preventDefault();
    if (!invTitle.trim() || invTitle.trim().length < 3) {
      setError("Investigation title must be at least 3 characters.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const payload = {
        complaint_id: complaint.id,
        trigger_type: "COMPLAINT",
        title: invTitle.trim(),
        scope_summary: invScope.trim() || undefined,
        ...(verifiedBatchLink?.batch_id ? { batch_id: verifiedBatchLink.batch_id } : {}),
        ...(complaint.site_id ? { site_id: complaint.site_id } : {}),
        ...(complaint.product_id ? { product_id: complaint.product_id } : {}),
      };
      const inv = await openInvestigation(payload);
      toast.success(`Investigation ${inv.investigation_number} opened.`);
      setOpenModal(false);
      await loadLinked();
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setCreating(false);
    }
  };

  if (loading) return <Spinner label="Loading linked QMS records..." />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      {/* Investigations */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}>Linked Investigations ({investigations.length})</h3>
            <span className="qms-muted">
              {verifiedBatchLink?.batch_id
                ? `Verified batch ${verifiedBatchLink.reported_batch_number || verifiedBatchLink.batch_id} will be linked automatically.`
                : "Verify or link a batch in Assign & Batch for full manufacturing evidence."}
            </span>
          </div>
          <PermissionGate permission="investigation.open">
            <button type="button" className="qms-btn qms-btn-primary" onClick={openModalWithDefaults}>
              + Open Investigation
            </button>
          </PermissionGate>
        </div>

        {!canReadInvestigations ? (
          <p className="qms-muted" style={{ margin: 0 }}>Requires <code>investigation.read</code> permission.</p>
        ) : investigations.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No investigations linked to this complaint yet.</p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Investigation #</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th>QA Decision</th>
                  <th>Opened At</th>
                </tr>
              </thead>
              <tbody>
                {investigations.map((inv) => (
                  <tr key={inv.id} className="clickable" onClick={() => navigate(`/investigations/${inv.id}`)}>
                    <td><strong>{inv.investigation_number}</strong></td>
                    <td>{inv.title}</td>
                    <td><StatusBadge status={inv.status} /></td>
                    <td>{inv.qa_decision ? <StatusBadge status={inv.qa_decision} /> : "—"}</td>
                    <td>{new Date(inv.opened_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Deviations */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Linked Deviations ({deviations.length})</h3>
          <PermissionGate permission="deviation.create">
            <button
              type="button"
              className="qms-btn qms-btn-secondary qms-btn-sm"
              onClick={() => navigate(`/deviations?complaint_id=${complaint.id}&create=1`)}
            >
              + Raise Deviation
            </button>
          </PermissionGate>
        </div>
        {!canReadDeviations ? (
          <p className="qms-muted" style={{ margin: 0 }}>Requires <code>deviation.read</code> permission.</p>
        ) : deviations.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No deviations linked to this complaint.</p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Deviation #</th>
                  <th>Title</th>
                  <th>Classification</th>
                  <th>Mandatory</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {deviations.map((d) => (
                  <tr key={d.id} className="clickable" onClick={() => navigate(`/deviations/${d.id}`)}>
                    <td><strong>{d.deviation_number}</strong></td>
                    <td>{d.title}</td>
                    <td><StatusBadge status={d.classification} /></td>
                    <td>{d.is_mandatory_for_closure ? "Yes" : "No"}</td>
                    <td><StatusBadge status={d.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CAPAs */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Linked CAPAs ({capas.length})</h3>
          <PermissionGate permission="capa.manage">
            <button
              type="button"
              className="qms-btn qms-btn-secondary qms-btn-sm"
              onClick={() => navigate(`/capas?complaint_id=${complaint.id}&create=1`)}
            >
              + Create CAPA
            </button>
          </PermissionGate>
        </div>
        {!canReadCapas ? (
          <p className="qms-muted" style={{ margin: 0 }}>Requires <code>capa.read</code> permission.</p>
        ) : capas.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>No CAPAs linked to this complaint.</p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>CAPA #</th>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Severity</th>
                  <th>Mandatory</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {capas.map((c) => (
                  <tr key={c.id} className="clickable" onClick={() => navigate(`/capas/${c.id}`)}>
                    <td><strong>{c.capa_number}</strong></td>
                    <td>{c.title}</td>
                    <td>{c.capa_type}</td>
                    <td><StatusBadge status={c.severity} /></td>
                    <td>{c.is_mandatory_for_complaint_closure ? "Yes" : "No"}</td>
                    <td><StatusBadge status={c.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {openModal && (
        <div className="qms-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !creating && setOpenModal(false)}>
          <form className="qms-modal" onSubmit={handleOpenInvestigation} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: 0 }}>Open Root-Cause Investigation</h3>
            <div className="qms-muted">
              Trigger Type: <strong>COMPLAINT</strong> · Complaint: <strong>{complaint.complaint_number}</strong>
            </div>
            <div className="qms-field">
              <label>Investigation Title *</label>
              <input
                className="qms-input"
                value={invTitle}
                onChange={(e) => setInvTitle(e.target.value)}
                required
                minLength={3}
              />
            </div>
            <div className="qms-field">
              <label>Scope Summary</label>
              <textarea
                className="qms-textarea"
                rows={4}
                value={invScope}
                onChange={(e) => setInvScope(e.target.value)}
                placeholder="Describe investigation scope, affected batches, and suspected root causes..."
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn" disabled={creating} onClick={() => setOpenModal(false)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creating}>
                {creating ? "Opening..." : "Open Investigation"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
