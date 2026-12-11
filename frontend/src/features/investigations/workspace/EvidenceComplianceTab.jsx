import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  raiseDeviationFromCompliance,
  runComplianceChecks,
} from "../../../api/investigations";
import { DEVIATION_CLASSIFICATION, formatEnumLabel } from "../../../constants/enums";
import StatusBadge from "../../../components/common/StatusBadge";
import EmptyState from "../../../components/common/EmptyState";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function EvidenceComplianceTab({ investigation, onReload }) {
  const toast = useToast();

  const [runningChecks, setRunningChecks] = useState(false);
  const [error, setError] = useState(null);

  // Raise Deviation modal state
  const [selectedCompliance, setSelectedCompliance] = useState(null);
  const [classification, setClassification] = useState("MAJOR");
  const [raising, setRaising] = useState(false);
  const [raiseError, setRaiseError] = useState(null);
  const [raisedDeviations, setRaisedDeviations] = useState({});

  const evidenceList = investigation?.evidence_references || [];
  const complianceResults = investigation?.compliance_results || [];

  const handleRunCompliance = async () => {
    if (!investigation?.id) return;
    setRunningChecks(true);
    setError(null);
    try {
      const payload = investigation.batch_id ? { batch_id: investigation.batch_id } : {};
      const results = await runComplianceChecks(investigation.id, payload);
      toast.success(`SOP compliance evaluation complete (${results?.length || 0} checks).`);
      await onReload?.();
    } catch (err) {
      setError(err);
    } finally {
      setRunningChecks(false);
    }
  };

  const openRaiseDeviationModal = (cr) => {
    const suggestedClass = cr.suggested_deviation_payload_json?.classification;
    setClassification(
      DEVIATION_CLASSIFICATION.includes(suggestedClass) ? suggestedClass : "MAJOR"
    );
    setRaiseError(null);
    setSelectedCompliance(cr);
  };

  const handleRaiseDeviation = async (e) => {
    e.preventDefault();
    if (!selectedCompliance) return;
    setRaising(true);
    setRaiseError(null);
    try {
      const dev = await raiseDeviationFromCompliance(selectedCompliance.id, classification);
      setRaisedDeviations((prev) => ({
        ...prev,
        [selectedCompliance.id]: dev,
      }));
      toast.success(`Deviation ${dev.deviation_number} raised from compliance failure.`);
      setSelectedCompliance(null);
      await onReload?.();
    } catch (err) {
      setRaiseError(err);
    } finally {
      setRaising(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <ErrorBanner error={error} onReload={() => onReload?.()} onDismiss={() => setError(null)} />

      {/* Evidence References */}
      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>Evidence References ({evidenceList.length})</h3>
            <span className="qms-muted">
              Immutable provenance pointers linking quoted facts to source database records and documents.
            </span>
          </div>
        </div>

        {evidenceList.length === 0 ? (
          <EmptyState
            icon="◫"
            title="No evidence references collected yet"
            description="Trigger an AI Run or SOP compliance check to collect grounded evidence references."
          />
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Source Type</th>
                  <th>Source Table</th>
                  <th>Section / Field Path</th>
                  <th>Quoted Value</th>
                  <th>Collected By</th>
                  <th>Collected At</th>
                </tr>
              </thead>
              <tbody>
                {evidenceList.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <span className="qms-badge qms-badge-info">
                        {formatEnumLabel(ev.source_type)}
                      </span>
                    </td>
                    <td>
                      <code>{ev.source_table}</code>
                    </td>
                    <td>
                      <div>{ev.section_ref || ev.field_path || "—"}</div>
                      {ev.section_ref && ev.field_path && (
                        <div className="qms-muted" style={{ fontSize: 11 }}>
                          <code>{ev.field_path}</code>
                        </div>
                      )}
                      {ev.page_number != null && (
                        <div className="qms-muted" style={{ fontSize: 11 }}>
                          Page {ev.page_number}
                        </div>
                      )}
                    </td>
                    <td style={{ maxWidth: 360 }}>
                      <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                        {ev.quoted_value || "—"}
                      </div>
                    </td>
                    <td>
                      <span className="qms-badge qms-badge-neutral">{ev.collected_by}</span>
                    </td>
                    <td className="qms-muted">{formatDate(ev.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SOP Compliance Checks */}
      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>
              SOP &amp; Deterministic Compliance Checks ({complianceResults.length})
            </h3>
            <span className="qms-muted">
              Evaluates batch execution steps, process limits, calibration validity, and QC
              specifications against active SOP revisions.
            </span>
          </div>
          <PermissionGate permission="investigation.execute">
            <button
              type="button"
              className="qms-btn qms-btn-primary"
              disabled={runningChecks}
              onClick={handleRunCompliance}
            >
              {runningChecks ? "Evaluating..." : "Run SOP Compliance Checks"}
            </button>
          </PermissionGate>
        </div>

        {complianceResults.length === 0 ? (
          <EmptyState
            icon="✓"
            title="No compliance check results recorded"
            description="Click 'Run SOP Compliance Checks' to evaluate deterministic rules for this investigation."
          />
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Check Type</th>
                  <th>Rule</th>
                  <th>Status</th>
                  <th>Expected Requirement</th>
                  <th>Actual Value</th>
                  <th>Explanation</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {complianceResults.map((cr) => {
                  const createdDev = raisedDeviations[cr.id];
                  const canRaise = cr.status === "FAIL" || cr.deviation_suggested;
                  const expectedText =
                    cr.expected_requirement_text ||
                    (cr.expected_min_value != null || cr.expected_max_value != null
                      ? `${cr.expected_min_value ?? "—"} to ${cr.expected_max_value ?? "—"} ${
                          cr.unit_code || ""
                        }`.trim()
                      : "—");
                  const actualText =
                    cr.actual_value_text ||
                    (cr.actual_numeric_value != null
                      ? `${cr.actual_numeric_value} ${cr.unit_code || ""}`.trim()
                      : "—");

                  return (
                    <tr key={cr.id}>
                      <td>
                        <span style={{ fontWeight: 600 }}>
                          {formatEnumLabel(cr.check_type)}
                        </span>
                      </td>
                      <td>
                        <div>
                          <code>{cr.rule_identifier}</code>
                        </div>
                        <div className="qms-muted" style={{ fontSize: 11 }}>
                          v{cr.rule_version}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={cr.status} />
                      </td>
                      <td style={{ maxWidth: 220 }}>{expectedText}</td>
                      <td style={{ maxWidth: 180 }}>{actualText}</td>
                      <td style={{ maxWidth: 320 }}>
                        <div style={{ whiteSpace: "pre-wrap" }}>{cr.explanation}</div>
                        {cr.deviation_suggested && (
                          <div className="qms-muted" style={{ fontSize: 11, marginTop: 4 }}>
                            Deviation suggested
                          </div>
                        )}
                      </td>
                      <td>
                        {createdDev ? (
                          <Link
                            to={`/deviations/${createdDev.id}`}
                            className="qms-btn qms-btn-sm qms-btn-secondary"
                          >
                            View {createdDev.deviation_number}
                          </Link>
                        ) : canRaise ? (
                          <PermissionGate permission="deviation.create">
                            <button
                              type="button"
                              className="qms-btn qms-btn-sm qms-btn-danger"
                              onClick={() => openRaiseDeviationModal(cr)}
                            >
                              Raise Deviation
                            </button>
                          </PermissionGate>
                        ) : (
                          <span className="qms-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Raise Deviation Modal */}
      {selectedCompliance && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !raising) setSelectedCompliance(null);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            onSubmit={handleRaiseDeviation}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>Raise Deviation from Compliance Result</h3>
            <div className="qms-muted">
              Rule: <code>{selectedCompliance.rule_identifier}</code> ·{" "}
              <StatusBadge status={selectedCompliance.status} />
            </div>
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                background: "var(--c-0d1726)",
                border: "1px solid var(--c-30415a)",
                fontSize: 12.5,
              }}
            >
              {selectedCompliance.explanation}
            </div>

            <ErrorBanner error={raiseError} onDismiss={() => setRaiseError(null)} />

            <div className="qms-field">
              <label htmlFor="dev-classification">Deviation Classification *</label>
              <select
                id="dev-classification"
                className="qms-select"
                value={classification}
                onChange={(e) => setClassification(e.target.value)}
              >
                {DEVIATION_CLASSIFICATION.map((c) => (
                  <option key={c} value={c}>
                    {formatEnumLabel(c)}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={raising}
                onClick={() => setSelectedCompliance(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-danger" disabled={raising}>
                {raising ? "Creating Deviation..." : "Raise Deviation"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
