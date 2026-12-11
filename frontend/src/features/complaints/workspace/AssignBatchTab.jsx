import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import {
  assignComplaint,
  listMemberships,
  resolveBatchCandidates,
  searchBatches,
} from "../../../api/complaints";
import { formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import { PermissionGate, usePermission } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

export default function AssignBatchTab({ complaint, onReload }) {
  const auth = useSelector((state) => state.auth);
  const canReadMemberships = usePermission("membership.read");
  const canReadBatches = usePermission("batch.read");
  const toast = useToast();

  const [members, setMembers] = useState([]);
  const [assigneeId, setAssigneeId] = useState(complaint.owner_membership_id || "");
  const [assignRole, setAssignRole] = useState("OWNER");
  const [assignReason, setAssignReason] = useState("");
  const [assigning, setAssigning] = useState(false);

  const [batchQuery, setBatchQuery] = useState(complaint.reported_batch_number || "");
  const [batchResults, setBatchResults] = useState([]);
  const [searchingBatches, setSearchingBatches] = useState(false);
  const [manualBatchNumber, setManualBatchNumber] = useState(complaint.reported_batch_number || "");
  const [batchNotes, setBatchNotes] = useState("");
  const [resolvingBatch, setResolvingBatch] = useState(false);

  const [error, setError] = useState(null);

  const myMembershipId = auth.permissions?.membership_id || "";
  const orgId = auth.activeOrgId || complaint.organization_id;

  useEffect(() => {
    setAssigneeId(complaint.owner_membership_id || "");
    setManualBatchNumber(complaint.reported_batch_number || "");
    setBatchQuery(complaint.reported_batch_number || "");
  }, [complaint]);

  useEffect(() => {
    if (!canReadMemberships || !orgId) return;
    let cancelled = false;
    listMemberships(orgId, { status: "ACTIVE", page_size: 100 })
      .then((res) => {
        if (!cancelled) setMembers(res.items || []);
      })
      .catch(() => {
        // Fallback to manual UUID input
      });
    return () => {
      cancelled = true;
    };
  }, [canReadMemberships, orgId]);

  const handleAssign = async (targetMembershipId, reasonText) => {
    setError(null);
    const chosenId = (targetMembershipId || "").trim();
    const chosenReason = (reasonText || "").trim();
    if (!chosenId) {
      setError("Please select or enter an assignee membership UUID.");
      return;
    }
    if (chosenReason.length < 3) {
      setError("Assignment reason must be at least 3 characters.");
      return;
    }
    setAssigning(true);
    try {
      await assignComplaint(complaint.id, {
        assignee_membership_id: chosenId,
        assignment_role: assignRole,
        reason: chosenReason,
        row_version: complaint.row_version,
      });
      toast.success("Complaint owner assigned.");
      setAssignReason("");
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setAssigning(false);
    }
  };

  const handleSearchBatches = async (e) => {
    e?.preventDefault();
    setSearchingBatches(true);
    setError(null);
    try {
      const res = await searchBatches({ q: batchQuery.trim() || undefined, page_size: 20 });
      setBatchResults(res.items || []);
    } catch (err) {
      setError(err);
    } finally {
      setSearchingBatches(false);
    }
  };

  const handleBatchAction = async (payload) => {
    setError(null);
    setResolvingBatch(true);
    try {
      await resolveBatchCandidates(complaint.id, {
        ...payload,
        notes: batchNotes.trim() || undefined,
        row_version: complaint.row_version,
      });
      toast.success(`Batch resolution (${payload.action}) recorded.`);
      setBatchNotes("");
      await onReload();
    } catch (err) {
      setError(err);
    } finally {
      setResolvingBatch(false);
    }
  };

  const links = complaint.batch_links || [];
  const assignments = complaint.assignments || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={onReload} onDismiss={() => setError(null)} />

      {/* Owner Assignment Section */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0 }}>Owner Assignment</h3>
            <span className="qms-muted">
              Current Owner Membership: {complaint.owner_membership_id || "Unassigned"}
            </span>
          </div>
          <PermissionGate permission="complaint.assign">
            {myMembershipId && (
              <button
                type="button"
                className="qms-btn qms-btn-sm qms-btn-primary"
                disabled={assigning}
                onClick={() =>
                  handleAssign(myMembershipId, assignReason.trim() || "Self-assigned by QA owner")
                }
              >
                Assign to Me
              </button>
            )}
          </PermissionGate>
        </div>

        <PermissionGate permission="complaint.assign">
          <div className="qms-grid-3" style={{ marginBottom: 12 }}>
            {canReadMemberships && members.length > 0 && (
              <div className="qms-field">
                <label>Select Active Member</label>
                <select
                  className="qms-select"
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                >
                  <option value="">-- Choose member --</option>
                  {members.map((m) => {
                    const roles = (m.role_assignments || []).map((r) => r.role_code).filter(Boolean).join(", ");
                    return (
                      <option key={m.id} value={m.id}>
                        {m.designation || m.member_type} {m.employee_code ? `(${m.employee_code})` : ""}
                        {roles ? ` · ${roles}` : ""} [{m.id.slice(0, 8)}]
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="qms-field">
              <label>Assignee Membership UUID</label>
              <input
                className="qms-input"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                placeholder="Membership UUID"
              />
            </div>

            <div className="qms-field">
              <label>Assignment Role</label>
              <select className="qms-select" value={assignRole} onChange={(e) => setAssignRole(e.target.value)}>
                <option value="OWNER">OWNER</option>
                <option value="CO_INVESTIGATOR">CO_INVESTIGATOR</option>
                <option value="REVIEWER">REVIEWER</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
            <div className="qms-field" style={{ flex: 1, minWidth: 220 }}>
              <label>Assignment Reason *</label>
              <input
                className="qms-input"
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
                placeholder="Reason for assigning owner (min 3 chars)"
              />
            </div>
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              disabled={assigning}
              onClick={() => handleAssign(assigneeId, assignReason)}
            >
              {assigning ? "Assigning..." : "Assign Member"}
            </button>
          </div>
        </PermissionGate>

        {assignments.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <strong style={{ fontSize: 12 }}>Assignment History</strong>
            <div className="qms-table-wrap" style={{ marginTop: 6 }}>
              <table className="qms-table">
                <thead>
                  <tr>
                    <th>Assignee Membership</th>
                    <th>Role</th>
                    <th>Active</th>
                    <th>Reason</th>
                    <th>Assigned At</th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.map((a) => (
                    <tr key={a.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>{a.assignee_membership_id}</td>
                      <td>{a.assignment_role}</td>
                      <td>
                        <StatusBadge status={a.is_active ? "ACTIVE" : "INACTIVE"} label={a.is_active ? "Active" : "Past"} />
                      </td>
                      <td>{a.reason || "—"}</td>
                      <td>{new Date(a.assigned_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Batch Resolution Section */}
      <div className="qms-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0 }}>Batch Candidate Resolution</h3>
            <span className="qms-muted">
              Reported Batch Number: {complaint.reported_batch_number || "Not reported"}
            </span>
          </div>
          <PermissionGate permission="complaint.batch_resolve">
            <button
              type="button"
              className="qms-btn qms-btn-sm qms-btn-danger"
              disabled={resolvingBatch}
              onClick={() =>
                handleBatchAction({ action: "MARK_NOT_FOUND_OR_INSUFFICIENT" })
              }
            >
              Mark Not Found / Insufficient Info
            </button>
          </PermissionGate>
        </div>

        <div className="qms-field" style={{ marginBottom: 14 }}>
          <label>Resolution Notes (optional)</label>
          <input
            className="qms-input"
            value={batchNotes}
            onChange={(e) => setBatchNotes(e.target.value)}
            placeholder="Verification notes or rationale..."
          />
        </div>

        {/* Existing Candidate Links */}
        {links.length === 0 ? (
          <p className="qms-muted">No candidate batch links proposed yet.</p>
        ) : (
          <div className="qms-table-wrap" style={{ marginBottom: 16 }}>
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Reported Batch</th>
                  <th>Linked Batch ID</th>
                  <th>Outcome</th>
                  <th>Match Status</th>
                  <th>Method / Score</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {links.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.reported_batch_number || "—"}</strong></td>
                    <td style={{ fontFamily: "monospace", fontSize: 12 }}>{l.batch_id || "—"}</td>
                    <td><StatusBadge status={l.resolution_outcome} /></td>
                    <td><StatusBadge status={l.match_status} /></td>
                    <td>
                      {l.match_method || "—"}
                      {l.match_score != null ? ` (${Number(l.match_score).toFixed(2)})` : ""}
                    </td>
                    <td>
                      <PermissionGate permission="complaint.batch_resolve">
                        {l.match_status !== "VERIFIED" && l.match_status !== "MANUAL_LINK" && (
                          <button
                            type="button"
                            className="qms-btn qms-btn-sm qms-btn-primary"
                            disabled={resolvingBatch}
                            onClick={() =>
                              handleBatchAction({
                                action: "VERIFY_CANDIDATE",
                                candidate_link_id: l.id,
                              })
                            }
                          >
                            Verify Candidate
                          </button>
                        )}
                      </PermissionGate>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Batch Search & Manual Link */}
        <PermissionGate permission="complaint.batch_resolve">
          <div style={{ paddingTop: 14, borderTop: "1px solid var(--c-202a42)" }}>
            <strong style={{ fontSize: 13, display: "block", marginBottom: 10 }}>
              Search Organization Batches &amp; Manual Link
            </strong>
            {canReadBatches && (
              <form onSubmit={handleSearchBatches} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <input
                  className="qms-input"
                  value={batchQuery}
                  onChange={(e) => setBatchQuery(e.target.value)}
                  placeholder="Search batch number (e.g. PCM-2026-001)..."
                />
                <button type="submit" className="qms-btn qms-btn-secondary" disabled={searchingBatches}>
                  {searchingBatches ? "Searching..." : "Search Batches"}
                </button>
              </form>
            )}

            {batchResults.length > 0 && (
              <div className="qms-table-wrap" style={{ marginBottom: 14 }}>
                <table className="qms-table">
                  <thead>
                    <tr>
                      <th>Batch Number</th>
                      <th>Batch Status</th>
                      <th>QA Review</th>
                      <th>Expiry</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResults.map((b) => (
                      <tr key={b.id}>
                        <td><strong>{b.batch_number}</strong></td>
                        <td><StatusBadge status={b.batch_status} /></td>
                        <td><StatusBadge status={b.quality_review_status} /></td>
                        <td>{b.expiry_date || "—"}</td>
                        <td>
                          <button
                            type="button"
                            className="qms-btn qms-btn-sm qms-btn-primary"
                            disabled={resolvingBatch}
                            onClick={() =>
                              handleBatchAction({
                                action: "MANUAL_LINK",
                                batch_id: b.id,
                                reported_batch_number: b.batch_number,
                              })
                            }
                          >
                            Manual Link
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
              <div className="qms-field" style={{ flex: 1, minWidth: 200 }}>
                <label>Or Link by Reported Batch Number</label>
                <input
                  className="qms-input"
                  value={manualBatchNumber}
                  onChange={(e) => setManualBatchNumber(e.target.value)}
                  placeholder="Enter batch number..."
                />
              </div>
              <button
                type="button"
                className="qms-btn"
                disabled={resolvingBatch || !manualBatchNumber.trim()}
                onClick={() =>
                  handleBatchAction({
                    action: "MANUAL_LINK",
                    reported_batch_number: manualBatchNumber.trim(),
                  })
                }
              >
                Link Batch Number
              </button>
            </div>
          </div>
        </PermissionGate>
      </div>
    </div>
  );
}
