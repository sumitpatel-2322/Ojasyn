import React, { useEffect, useMemo, useState } from "react";
import { retryRun, triggerRun } from "../../../api/investigations";
import StatusBadge from "../../../components/common/StatusBadge";
import EmptyState from "../../../components/common/EmptyState";
import { PermissionGate } from "../../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../../components/common/Toast";

const RETRYABLE_STATUSES = new Set(["FAILED", "RETRYABLE", "DEAD_LETTER"]);
const ACTIVE_STATUSES = new Set(["QUEUED", "RUNNING"]);

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function RunsTab({ investigation, onReload }) {
  const toast = useToast();
  const [triggering, setTriggering] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [error, setError] = useState(null);

  const runs = useMemo(
    () =>
      [...(investigation?.runs || [])].sort(
        (a, b) => (b.run_number || 0) - (a.run_number || 0)
      ),
    [investigation?.runs]
  );

  const hasActiveRun = useMemo(
    () => runs.some((r) => ACTIVE_STATUSES.has(r.status)),
    [runs]
  );

  useEffect(() => {
    if (!hasActiveRun) return undefined;
    const intervalId = setInterval(() => {
      onReload?.({ silent: true });
    }, 3000);
    return () => clearInterval(intervalId);
  }, [hasActiveRun, onReload]);

  const handleTriggerRun = async () => {
    if (!investigation?.id) return;
    setTriggering(true);
    setError(null);
    try {
      const res = await triggerRun(investigation.id, {});
      toast.success(
        `AI Run #${res.run_number} queued (${res.status})${
          res.idempotent_replay ? " — replayed" : ""
        }.`
      );
      await onReload?.();
    } catch (err) {
      setError(err);
    } finally {
      setTriggering(false);
    }
  };

  const handleRetryRun = async (runId) => {
    if (!investigation?.id) return;
    setRetryingId(runId);
    setError(null);
    try {
      const res = await retryRun(investigation.id, runId);
      toast.success(`Run #${res.run_number} re-queued (${res.status}).`);
      await onReload?.();
    } catch (err) {
      setError(err);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ErrorBanner error={error} onReload={() => onReload?.()} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>AI Root-Cause Analysis Runs ({runs.length})</h3>
            <span className="qms-muted">
              Runs collect evidence, evaluate deterministic SOP compliance checks, and synthesize
              cited RCA findings &amp; hypotheses.
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {hasActiveRun && (
              <span className="qms-badge qms-badge-info">
                <span
                  className="qms-spinner"
                  style={{ width: 12, height: 12, borderWidth: 1.5 }}
                  aria-hidden="true"
                />
                Polling every 3s...
              </span>
            )}
            <PermissionGate permission="investigation.execute">
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                disabled={triggering}
                onClick={handleTriggerRun}
              >
                {triggering ? "Triggering Run..." : "✦ Trigger AI Run"}
              </button>
            </PermissionGate>
          </div>
        </div>
      </div>

      {runs.length === 0 ? (
        <div className="qms-card">
          <EmptyState
            icon="✦"
            title="No AI runs yet"
            description="Trigger an AI investigation run to gather evidence, run SOP checks, and propose hypotheses."
          />
        </div>
      ) : (
        runs.map((run) => {
          const steps = [...(run.steps || [])].sort(
            (a, b) => (a.step_seq || 0) - (b.step_seq || 0)
          );
          const canRetry = RETRYABLE_STATUSES.has(run.status);

          return (
            <div key={run.id} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <h3 style={{ margin: 0 }}>Run #{run.run_number}</h3>
                    <StatusBadge status={run.status} />
                    {run.model_name && (
                      <span className="qms-badge qms-badge-purple">{run.model_name}</span>
                    )}
                    <span className="qms-badge qms-badge-neutral">
                      Attempt {run.attempt_count}/{run.max_attempts}
                    </span>
                  </div>
                  <div className="qms-muted" style={{ fontSize: 12 }}>
                    Workflow: {run.workflow_version}
                    {run.prompt_version ? ` · Prompt: ${run.prompt_version}` : ""}
                    {run.rule_engine_version ? ` · Rules: ${run.rule_engine_version}` : ""}
                    {` · Started: ${formatDate(run.started_at)}`}
                    {run.finished_at ? ` · Finished: ${formatDate(run.finished_at)}` : ""}
                  </div>
                </div>

                {canRetry && (
                  <PermissionGate permission="investigation.execute">
                    <button
                      type="button"
                      className="qms-btn qms-btn-secondary qms-btn-sm"
                      disabled={retryingId === run.id}
                      onClick={() => handleRetryRun(run.id)}
                    >
                      {retryingId === run.id ? "Retrying..." : "↻ Retry Run"}
                    </button>
                  </PermissionGate>
                )}
              </div>

              {run.waiting_reason && (
                <div className="qms-banner qms-banner-info">
                  <span>
                    <strong>Waiting Reason:</strong> {run.waiting_reason}
                  </span>
                </div>
              )}

              {run.last_error && (
                <div className="qms-banner" role="alert">
                  <div>
                    <strong>Last Error:</strong> {run.last_error}
                  </div>
                </div>
              )}

              {run.summary_json && Object.keys(run.summary_json).length > 0 && (
                <div
                  style={{
                    padding: "10px 14px",
                    borderRadius: 9,
                    background: "var(--c-0d1726)",
                    border: "1px solid var(--c-30415a)",
                    fontSize: 12.5,
                  }}
                >
                  {run.summary_json.executive_summary && (
                    <div style={{ marginBottom: 6 }}>
                      <strong>Executive Summary:</strong> {run.summary_json.executive_summary}
                    </div>
                  )}
                  <div className="qms-muted" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    {Object.entries(run.summary_json)
                      .filter(([k]) => k !== "executive_summary")
                      .map(([k, v]) => (
                        <span key={k}>
                          <strong>{k}:</strong>{" "}
                          {typeof v === "object" ? JSON.stringify(v) : String(v)}
                        </span>
                      ))}
                  </div>
                </div>
              )}

              <div>
                <div
                  className="qms-muted"
                  style={{ fontWeight: 700, marginBottom: 8, textTransform: "uppercase", fontSize: 11 }}
                >
                  Execution Step Timeline ({steps.length})
                </div>
                {steps.length === 0 ? (
                  <p className="qms-muted" style={{ margin: 0 }}>
                    No step records logged yet for this run.
                  </p>
                ) : (
                  <div className="qms-table-wrap">
                    <table className="qms-table">
                      <thead>
                        <tr>
                          <th>Seq</th>
                          <th>Node</th>
                          <th>Status</th>
                          <th>Started</th>
                          <th>Finished</th>
                          <th>Error / Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {steps.map((step) => (
                          <tr key={step.id}>
                            <td>
                              <strong>#{step.step_seq}</strong>
                            </td>
                            <td>
                              <code>{step.node_name}</code>
                            </td>
                            <td>
                              <StatusBadge status={step.status} />
                            </td>
                            <td className="qms-muted">{formatDate(step.started_at)}</td>
                            <td className="qms-muted">{formatDate(step.finished_at)}</td>
                            <td>
                              {step.error_message ? (
                                <span style={{ color: "#ff949e" }}>{step.error_message}</span>
                              ) : (
                                <span className="qms-muted">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
