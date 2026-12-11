import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import DataTable from "../../components/common/DataTable";
import EmptyState from "../../components/common/EmptyState";
import { useAnyPermission, usePermission } from "../../components/common/PermissionGate";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner } from "../../components/common/Toast";
import { buildConicGradient, formatDate, pct, safeGet } from "./dashboardUtils";
import "./dashboard.css";

export default function QCDashboardPage() {
  const activeOrgId = useSelector((state) => state.auth.activeOrgId);

  const canTestDefs = useAnyPermission([
    "qc_def.manage",
    "qc_result.read",
    "qc_result.record",
    "qc_result.approve",
  ]);
  const canEquipment = useAnyPermission([
    "equipment.manage",
    "calibration.record",
    "execution.read",
    "qc_result.read",
  ]);
  const canDeviations = usePermission("deviation.read");
  const canBatches = usePermission("batch.read");
  const canQcHistory = useAnyPermission([
    "qc_result.read",
    "qc_result.record",
    "qc_result.approve",
  ]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [testDefs, setTestDefs] = useState([]);
  const [testDefsTotal, setTestDefsTotal] = useState(0);
  const [equipment, setEquipment] = useState([]);
  const [equipmentTotal, setEquipmentTotal] = useState(0);
  const [deviations, setDeviations] = useState([]);
  const [deviationsTotal, setDeviationsTotal] = useState(0);
  const [batchQcRows, setBatchQcRows] = useState([]);
  const [qcTotals, setQcTotals] = useState({
    samples: 0,
    results: 0,
    passed: 0,
    failed: 0,
    pendingReview: 0,
    oosFlagged: 0,
  });

  const loadDashboard = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [testDefRes, equipRes, devRes, batchesRes] = await Promise.all([
        canTestDefs
          ? safeGet("/qc/test-definitions", { params: { page: 1, page_size: 10 } })
          : Promise.resolve(null),
        canEquipment
          ? safeGet("/equipment", { params: { page: 1, page_size: 10 } })
          : Promise.resolve(null),
        canDeviations
          ? safeGet("/deviations", { params: { page: 1, page_size: 10 } })
          : Promise.resolve(null),
        canBatches
          ? safeGet("/batches", { params: { page: 1, page_size: 5 } })
          : Promise.resolve(null),
      ]);

      const firstErr = [testDefRes, equipRes, devRes, batchesRes].find(
        (r) => r && !r.ok && !r.forbidden
      );
      if (firstErr) {
        setError(firstErr.error);
      }

      setTestDefs(testDefRes?.ok ? testDefRes.data?.items || [] : []);
      setTestDefsTotal(testDefRes?.ok ? testDefRes.data?.total ?? 0 : 0);

      setEquipment(equipRes?.ok ? equipRes.data?.items || [] : []);
      setEquipmentTotal(equipRes?.ok ? equipRes.data?.total ?? 0 : 0);

      setDeviations(devRes?.ok ? devRes.data?.items || [] : []);
      setDeviationsTotal(devRes?.ok ? devRes.data?.total ?? 0 : 0);

      const batchItems = batchesRes?.ok ? batchesRes.data?.items || [] : [];
      if (batchItems.length > 0 && canQcHistory) {
        const historyResults = await Promise.allSettled(
          batchItems.map((b) => safeGet(`/batches/${b.id}/qc-history`))
        );

        const aggregated = {
          samples: 0,
          results: 0,
          passed: 0,
          failed: 0,
          pendingReview: 0,
          oosFlagged: 0,
        };

        const mergedRows = batchItems.map((batch, idx) => {
          const settled = historyResults[idx];
          const hist =
            settled?.status === "fulfilled" && settled.value?.ok
              ? settled.value.data
              : null;
          if (hist) {
            aggregated.samples += hist.total_samples || 0;
            aggregated.results += hist.total_results || 0;
            aggregated.passed += hist.passed_count || 0;
            aggregated.failed += hist.failed_count || 0;
            aggregated.pendingReview += hist.pending_review_count || 0;
            aggregated.oosFlagged += hist.oos_flagged_count || 0;
          }
          return {
            id: batch.id,
            batch_number: batch.batch_number,
            batch_status: batch.batch_status,
            quality_review_status: batch.quality_review_status,
            total_samples: hist?.total_samples ?? 0,
            total_results: hist?.total_results ?? 0,
            passed_count: hist?.passed_count ?? 0,
            failed_count: hist?.failed_count ?? 0,
            pending_review_count: hist?.pending_review_count ?? 0,
            has_out_of_specification: Boolean(hist?.has_out_of_specification),
          };
        });

        setBatchQcRows(mergedRows);
        setQcTotals(aggregated);
      } else {
        setBatchQcRows(
          batchItems.map((b) => ({
            id: b.id,
            batch_number: b.batch_number,
            batch_status: b.batch_status,
            quality_review_status: b.quality_review_status,
            total_samples: 0,
            total_results: 0,
            passed_count: 0,
            failed_count: 0,
            pending_review_count: 0,
            has_out_of_specification: false,
          }))
        );
        setQcTotals({
          samples: 0,
          results: 0,
          passed: 0,
          failed: 0,
          pendingReview: 0,
          oosFlagged: 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, canTestDefs, canEquipment, canDeviations, canBatches, canQcHistory]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const qcBreakdown = [
    { key: "passed", label: "Passed", value: qcTotals.passed, color: "#42b883" },
    { key: "pending", label: "Pending Review", value: qcTotals.pendingReview, color: "#e9a65b" },
    { key: "failed", label: "Failed", value: qcTotals.failed, color: "#d45c72" },
  ];
  const qcBreakdownTotal = qcTotals.passed + qcTotals.pendingReview + qcTotals.failed;
  const donutGradient = buildConicGradient(qcBreakdown);

  const batchQcColumns = [
    {
      key: "batch_number",
      label: "Batch",
      render: (row) => (
        <div>
          <strong style={{ color: "var(--c-a78bfa)" }}>{row.batch_number}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.total_samples} samples · {row.total_results} results
          </div>
        </div>
      ),
    },
    {
      key: "batch_status",
      label: "Batch Status",
      render: (row) => <StatusBadge status={row.batch_status} />,
    },
    {
      key: "passed_count",
      label: "Pass / Fail / Pending",
      render: (row) => (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <StatusBadge status="PASS" label={`${row.passed_count} Pass`} />
          {row.failed_count > 0 && (
            <StatusBadge status="FAIL" label={`${row.failed_count} Fail`} />
          )}
          {row.pending_review_count > 0 && (
            <StatusBadge status="PENDING_REVIEW" label={`${row.pending_review_count} Review`} />
          )}
        </div>
      ),
    },
    {
      key: "has_out_of_specification",
      label: "OOS",
      render: (row) =>
        row.has_out_of_specification ? (
          <StatusBadge status="CRITICAL" label="OOS Flagged" />
        ) : (
          <StatusBadge status="PASS" label="Clear" />
        ),
    },
  ];

  const equipmentColumns = [
    {
      key: "equipment_name",
      label: "Instrument / Equipment",
      render: (row) => (
        <div>
          <strong>{row.equipment_name}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.equipment_code} · {row.equipment_category}
          </div>
        </div>
      ),
    },
    {
      key: "operational_status",
      label: "Operational",
      render: (row) => <StatusBadge status={row.operational_status} />,
    },
    {
      key: "qualification_status",
      label: "Qualification",
      render: (row) => <StatusBadge status={row.qualification_status} />,
    },
  ];

  const testDefColumns = [
    {
      key: "test_name",
      label: "Test Method",
      render: (row) => (
        <div>
          <strong>{row.test_name}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.test_code} v{row.version_number} · {row.test_type}
          </div>
        </div>
      ),
    },
    {
      key: "acceptance_criteria",
      label: "Acceptance Criteria",
      render: (row) => (
        <div>
          <span>{row.acceptance_criteria}</span>
          {(row.min_limit !== null || row.max_limit !== null) && (
            <div className="qms-muted" style={{ fontSize: 11 }}>
              Range: {row.min_limit ?? "—"} to {row.max_limit ?? "—"} {row.expected_unit_code || ""}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const deviationColumns = [
    {
      key: "deviation_number",
      label: "Deviation",
      render: (row) => (
        <div>
          <strong style={{ color: "var(--c-a78bfa)" }}>{row.deviation_number}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.title}
          </div>
        </div>
      ),
    },
    {
      key: "classification",
      label: "Classification",
      render: (row) => <StatusBadge status={row.classification} />,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "occurred_at",
      label: "Occurred",
      render: (row) => formatDate(row.occurred_at),
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">QUALITY CONTROL LABORATORY</div>
          <h1>QC Dashboard</h1>
          <p>
            Review batch QC test outcomes, pending approvals, test definitions, lab equipment, and
            deviations.
          </p>
        </div>
        <div className="dash-header-actions">
          <button type="button" className="qms-btn qms-btn-primary" onClick={loadDashboard}>
            ↻ Refresh Lab Data
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadDashboard} onDismiss={() => setError(null)} />

      <section className="qms-grid-4">
        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>QC Passed Results</span>
            <i className="dash-kpi-icon success">✓</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : qcTotals.passed}</div>
          <div className="qms-kpi-foot">
            Across {batchQcRows.length} recent batches ({qcTotals.results} total results)
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar success"
              style={{ width: `${pct(qcTotals.passed, qcTotals.results)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Pending QC Review</span>
            <i className="dash-kpi-icon warning">◷</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : qcTotals.pendingReview}</div>
          <div className="qms-kpi-foot">{qcTotals.samples} samples logged across batches</div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar warning"
              style={{ width: `${pct(qcTotals.pendingReview, qcTotals.results)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Failed / OOS Results</span>
            <i className="dash-kpi-icon danger">!</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : qcTotals.failed}</div>
          <div className="qms-kpi-foot">
            {qcTotals.oosFlagged} out-of-specification flagged
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar danger"
              style={{ width: `${pct(qcTotals.failed, qcTotals.results)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Test Definitions & Lab</span>
            <i className="dash-kpi-icon purple">◈</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : testDefsTotal}</div>
          <div className="qms-kpi-foot">
            {equipmentTotal} equipment · {deviationsTotal} deviations
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar"
              style={{ width: testDefsTotal > 0 ? "100%" : "0%" }}
            />
          </div>
        </article>
      </section>

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Batch QC Outcomes (Top {batchQcRows.length} Batches)</h2>
              <p>Live pass, fail, and pending review counts aggregated from batch QC histories</p>
            </div>
          </div>

          <div className="dash-donut-wrap">
            <div className="dash-donut" style={{ background: donutGradient }}>
              <div className="dash-donut-center">
                <strong>{loading ? "…" : qcTotals.results}</strong>
                <small>QC Results</small>
              </div>
            </div>
            <div className="dash-legend">
              {qcBreakdown.map((seg) => {
                const ratio = pct(seg.value, qcBreakdownTotal);
                return (
                  <div className="dash-legend-row" key={seg.key}>
                    <div className="dash-legend-top">
                      <span className="dash-legend-label">
                        <span className="dash-dot" style={{ background: seg.color }} />
                        {seg.label}
                      </span>
                      <strong>
                        {seg.value} <span className="qms-muted">({ratio}%)</span>
                      </strong>
                    </div>
                    <div className="dash-progress">
                      <div
                        className="dash-progress-bar"
                        style={{ width: `${ratio}%`, background: seg.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {canBatches ? (
            <DataTable
              columns={batchQcColumns}
              data={batchQcRows}
              total={batchQcRows.length}
              loading={loading}
              emptyTitle="No batches found"
              emptyDescription="No batches available for QC inspection."
            />
          ) : (
            <EmptyState
              icon="🔒"
              title="Batch QC Restricted"
              description="Requires batch.read permission."
            />
          )}
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Equipment & Qualification ({equipmentTotal})</h2>
              <p>Laboratory instruments and operational readiness</p>
            </div>
          </div>

          {canEquipment ? (
            <DataTable
              columns={equipmentColumns}
              data={equipment}
              total={equipmentTotal}
              loading={loading}
              emptyTitle="No equipment registered"
              emptyDescription="No laboratory or production equipment found."
            />
          ) : (
            <EmptyState
              icon="🔒"
              title="Equipment Restricted"
              description="Requires equipment.manage, calibration.record, or qc_result.read."
            />
          )}
        </article>
      </section>

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>QC Test Definitions ({testDefsTotal})</h2>
              <p>Approved specifications and acceptance limits</p>
            </div>
          </div>

          {canTestDefs ? (
            <DataTable
              columns={testDefColumns}
              data={testDefs}
              total={testDefsTotal}
              loading={loading}
              emptyTitle="No QC test definitions"
              emptyDescription="No test definitions have been configured yet."
            />
          ) : (
            <EmptyState
              icon="🔒"
              title="Test Definitions Restricted"
              description="Requires qc_def.manage or qc_result.read permission."
            />
          )}
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Deviations ({deviationsTotal})</h2>
              <p>Recent quality and OOS-linked deviations</p>
            </div>
          </div>

          {canDeviations ? (
            <DataTable
              columns={deviationColumns}
              data={deviations}
              total={deviationsTotal}
              loading={loading}
              emptyTitle="No deviations recorded"
              emptyDescription="No deviations found in the active organization."
            />
          ) : (
            <EmptyState
              icon="🔒"
              title="Deviations Restricted"
              description="Requires deviation.read permission."
            />
          )}
        </article>
      </section>
    </div>
  );
}
