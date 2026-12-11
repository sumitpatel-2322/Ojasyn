import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import DataTable from "../../components/common/DataTable";
import EmptyState from "../../components/common/EmptyState";
import { usePermission } from "../../components/common/PermissionGate";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner } from "../../components/common/Toast";
import { SEVERITY } from "../../constants/enums";
import {
  buildConicGradient,
  exportCsv,
  fetchPageTotal,
  formatDate,
  pct,
  safeGet,
} from "./dashboardUtils";
import "./dashboard.css";

const SEVERITY_COLORS = {
  CRITICAL: "#d45c72",
  HIGH: "#e9a65b",
  MEDIUM: "#8965ff",
  LOW: "#42b883",
};

export default function QADashboardPage() {
  const navigate = useNavigate();
  const activeOrgId = useSelector((state) => state.auth.activeOrgId);

  const canReadComplaints = usePermission("complaint.read");
  const canReadInvestigations = usePermission("investigation.read");
  const canReadDeviations = usePermission("deviation.read");
  const canReadCapas = usePermission("capa.read");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [kpis, setKpis] = useState({
    total: 0,
    received: 0,
    investigationOpen: 0,
    closed: 0,
  });
  const [severityCounts, setSeverityCounts] = useState({
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  });
  const [crossModule, setCrossModule] = useState({
    investigations: null,
    deviations: null,
    capas: null,
  });
  const [complaints, setComplaints] = useState([]);
  const [search, setSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");

  const loadDashboard = useCallback(async () => {
    if (!activeOrgId || !canReadComplaints) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [
        totalRes,
        receivedRes,
        invOpenRes,
        closedRes,
        critRes,
        highRes,
        medRes,
        lowRes,
        recentRes,
        invTotalRes,
        devTotalRes,
        capaTotalRes,
      ] = await Promise.all([
        fetchPageTotal("/complaints"),
        fetchPageTotal("/complaints", { status: "RECEIVED" }),
        fetchPageTotal("/complaints", { status: "INVESTIGATION_OPEN" }),
        fetchPageTotal("/complaints", { status: "CLOSED" }),
        fetchPageTotal("/complaints", { severity: "CRITICAL" }),
        fetchPageTotal("/complaints", { severity: "HIGH" }),
        fetchPageTotal("/complaints", { severity: "MEDIUM" }),
        fetchPageTotal("/complaints", { severity: "LOW" }),
        safeGet("/complaints", { params: { page: 1, page_size: 8 } }),
        canReadInvestigations ? fetchPageTotal("/investigations") : Promise.resolve(null),
        canReadDeviations ? fetchPageTotal("/deviations") : Promise.resolve(null),
        canReadCapas ? fetchPageTotal("/capas") : Promise.resolve(null),
      ]);

      if (!recentRes.ok && !recentRes.forbidden) {
        setError(recentRes.error);
      }

      setKpis({
        total: totalRes.total ?? 0,
        received: receivedRes.total ?? 0,
        investigationOpen: invOpenRes.total ?? 0,
        closed: closedRes.total ?? 0,
      });

      setSeverityCounts({
        CRITICAL: critRes.total ?? 0,
        HIGH: highRes.total ?? 0,
        MEDIUM: medRes.total ?? 0,
        LOW: lowRes.total ?? 0,
      });

      setCrossModule({
        investigations: invTotalRes?.ok ? invTotalRes.total : null,
        deviations: devTotalRes?.ok ? devTotalRes.total : null,
        capas: capaTotalRes?.ok ? capaTotalRes.total : null,
      });

      setComplaints(recentRes.ok ? recentRes.data?.items || [] : []);
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, canReadComplaints, canReadInvestigations, canReadDeviations, canReadCapas]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const filteredComplaints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((item) => {
      const sev = String(item.final_severity || item.ai_severity || "").toUpperCase();
      const matchesSev = severityFilter === "ALL" || sev === severityFilter;
      if (!matchesSev) return false;
      if (!q) return true;
      const haystack = [
        item.complaint_number,
        item.reported_product_name,
        item.reported_batch_number,
        item.defect_category,
        item.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [complaints, search, severityFilter]);

  const handleExportCsv = () => {
    exportCsv(
      "qms-qa-complaints.csv",
      [
        "Complaint Number",
        "Product",
        "Batch",
        "Defect Category",
        "Severity",
        "Priority",
        "Status",
        "Source",
        "Created At",
      ],
      filteredComplaints.map((c) => [
        c.complaint_number,
        c.reported_product_name || "",
        c.reported_batch_number || "",
        c.defect_category || "",
        c.final_severity || c.ai_severity || "",
        c.final_priority || c.ai_priority || "",
        c.status,
        c.source_channel,
        c.created_at,
      ])
    );
  };

  const severityTotal =
    severityCounts.CRITICAL +
    severityCounts.HIGH +
    severityCounts.MEDIUM +
    severityCounts.LOW;

  const donutGradient = buildConicGradient(
    SEVERITY.map((sev) => ({
      value: severityCounts[sev] || 0,
      color: SEVERITY_COLORS[sev],
    }))
  );

  const columns = [
    {
      key: "complaint_number",
      label: "Complaint",
      render: (row) => (
        <div>
          <strong style={{ color: "var(--c-a78bfa)" }}>{row.complaint_number}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.defect_category || row.source_channel || "—"}
          </div>
        </div>
      ),
    },
    {
      key: "reported_product_name",
      label: "Product / Batch",
      render: (row) => (
        <div>
          <strong>{row.reported_product_name || "Unspecified Product"}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            Batch: {row.reported_batch_number || "Pending resolution"}
          </div>
        </div>
      ),
    },
    {
      key: "severity",
      label: "Severity",
      render: (row) => {
        const sev = row.final_severity || row.ai_severity;
        return sev ? <StatusBadge status={sev} /> : <span className="qms-muted">Untriaged</span>;
      },
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "created_at",
      label: "Reported",
      render: (row) => formatDate(row.created_at),
    },
  ];

  if (!canReadComplaints) {
    return (
      <div className="qms-page-wrap">
        <div className="qms-card">
          <EmptyState
            icon="🔒"
            title="QA Dashboard Access Restricted"
            description="Your active role does not include complaint.read permission in this organization."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">QUALITY ASSURANCE WORKSPACE</div>
          <h1>QA Dashboard</h1>
          <p>Monitor incoming complaints, severity distribution, and QMS investigations.</p>
        </div>
        <div className="dash-header-actions">
          <button
            type="button"
            className="qms-btn qms-btn-secondary"
            onClick={handleExportCsv}
            disabled={filteredComplaints.length === 0}
          >
            ↓ Export CSV
          </button>
          <Link to="/complaints/copilot" className="qms-btn qms-btn-secondary">
            ✦ Open AI Copilot
          </Link>
          <Link to="/complaints" className="qms-btn qms-btn-primary">
            View All Complaints →
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadDashboard} onDismiss={() => setError(null)} />

      <section className="qms-grid-4">
        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Total Complaints</span>
            <i className="dash-kpi-icon purple">▤</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : kpis.total}</div>
          <div className="qms-kpi-foot">All recorded complaints in active org</div>
          <div className="dash-progress">
            <div className="dash-progress-bar" style={{ width: kpis.total > 0 ? "100%" : "0%" }} />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>New / Unreviewed</span>
            <i className="dash-kpi-icon info">◷</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : kpis.received}</div>
          <div className="qms-kpi-foot">
            {pct(kpis.received, kpis.total)}% of total · Status: RECEIVED
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar info"
              style={{ width: `${pct(kpis.received, kpis.total)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Under Investigation</span>
            <i className="dash-kpi-icon warning">⌕</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : kpis.investigationOpen}</div>
          <div className="qms-kpi-foot">
            {pct(kpis.investigationOpen, kpis.total)}% of total · Active RCA
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar warning"
              style={{ width: `${pct(kpis.investigationOpen, kpis.total)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Closed Complaints</span>
            <i className="dash-kpi-icon success">✓</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : kpis.closed}</div>
          <div className="qms-kpi-foot">
            {pct(kpis.closed, kpis.total)}% closure rate
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar success"
              style={{ width: `${pct(kpis.closed, kpis.total)}%` }}
            />
          </div>
        </article>
      </section>

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Severity Breakdown</h2>
              <p>Live complaint distribution across final/AI severity tiers</p>
            </div>
            <StatusBadge status={severityCounts.CRITICAL > 0 ? "CRITICAL" : "ACTIVE"} label={severityCounts.CRITICAL > 0 ? `${severityCounts.CRITICAL} Critical` : "No Critical"} />
          </div>

          <div className="dash-donut-wrap">
            <div className="dash-donut" style={{ background: donutGradient }}>
              <div className="dash-donut-center">
                <strong>{loading ? "…" : severityTotal}</strong>
                <small>Classified</small>
              </div>
            </div>

            <div className="dash-legend">
              {[...SEVERITY].reverse().map((sev) => {
                const count = severityCounts[sev] || 0;
                const ratio = pct(count, severityTotal);
                return (
                  <div className="dash-legend-row" key={sev}>
                    <div className="dash-legend-top">
                      <span className="dash-legend-label">
                        <span className="dash-dot" style={{ background: SEVERITY_COLORS[sev] }} />
                        {sev}
                      </span>
                      <strong>
                        {count} <span className="qms-muted">({ratio}%)</span>
                      </strong>
                    </div>
                    <div className="dash-progress">
                      <div
                        className="dash-progress-bar"
                        style={{ width: `${ratio}%`, background: SEVERITY_COLORS[sev] }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {severityCounts.CRITICAL > 0 && (
            <div className="dash-callout" style={{ marginTop: 10 }}>
              <span className="dash-callout-icon" aria-hidden="true">
                ⚑
              </span>
              <div>
                <strong>Priority QA attention required:</strong> {severityCounts.CRITICAL} critical{" "}
                {severityCounts.CRITICAL === 1 ? "complaint" : "complaints"} require immediate
                review and investigation oversight.
              </div>
            </div>
          )}
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Cross-Module QMS Summary</h2>
              <p>Linked quality assurance records across active organization</p>
            </div>
            <button type="button" className="qms-btn qms-btn-sm" onClick={loadDashboard}>
              ↻ Refresh
            </button>
          </div>

          <div className="dash-stat-list">
            <div className="dash-stat-row">
              <div className="dash-stat-row-left">
                <i className="dash-kpi-icon purple">⌁</i>
                <div>
                  <strong>Investigations</strong>
                  <small>
                    {canReadInvestigations
                      ? "Root-cause analysis workspaces"
                      : "Requires investigation.read permission"}
                  </small>
                </div>
              </div>
              <div className="dash-stat-count">
                {canReadInvestigations
                  ? loading
                    ? "…"
                    : crossModule.investigations ?? "—"
                  : "Restricted"}
              </div>
            </div>

            <div className="dash-stat-row">
              <div className="dash-stat-row-left">
                <i className="dash-kpi-icon warning">!</i>
                <div>
                  <strong>Deviations</strong>
                  <small>
                    {canReadDeviations
                      ? "Quality & SOP compliance deviations"
                      : "Requires deviation.read permission"}
                  </small>
                </div>
              </div>
              <div className="dash-stat-count">
                {canReadDeviations
                  ? loading
                    ? "…"
                    : crossModule.deviations ?? "—"
                  : "Restricted"}
              </div>
            </div>

            <div className="dash-stat-row">
              <div className="dash-stat-row-left">
                <i className="dash-kpi-icon success">✓</i>
                <div>
                  <strong>CAPAs</strong>
                  <small>
                    {canReadCapas
                      ? "Corrective & preventive action plans"
                      : "Requires capa.read permission"}
                  </small>
                </div>
              </div>
              <div className="dash-stat-count">
                {canReadCapas ? (loading ? "…" : crossModule.capas ?? "—") : "Restricted"}
              </div>
            </div>
          </div>
        </article>
      </section>

      <section className="qms-card">
        <div className="dash-panel-head">
          <div>
            <h2>Recent Complaints</h2>
            <p>Latest records in your organization — click any row to open its workspace</p>
          </div>
          <Link to="/complaints" className="qms-btn qms-btn-sm">
            Open Full Queue →
          </Link>
        </div>

        <div className="dash-toolbar">
          <input
            type="search"
            className="qms-input"
            placeholder="Filter loaded complaints by number, product, batch, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter recent complaints"
          />
          <select
            className="qms-select"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Filter by severity"
          >
            <option value="ALL">All severities</option>
            {SEVERITY.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <DataTable
          columns={columns}
          data={filteredComplaints}
          total={filteredComplaints.length}
          loading={loading}
          emptyTitle="No complaints found"
          emptyDescription="No complaints match the current filter criteria."
          onRowClick={(row) => navigate(`/complaints/${row.id}`)}
        />
      </section>
    </div>
  );
}
