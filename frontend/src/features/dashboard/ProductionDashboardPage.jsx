import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import DataTable from "../../components/common/DataTable";
import EmptyState from "../../components/common/EmptyState";
import { usePermission } from "../../components/common/PermissionGate";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner } from "../../components/common/Toast";
import {
  buildConicGradient,
  exportCsv,
  fetchPageTotal,
  formatDate,
  pct,
  safeGet,
  shortId,
} from "./dashboardUtils";
import "./dashboard.css";

const BATCH_STATUS_COLORS = {
  PLANNED: "#4bb8cc",
  IN_PROCESS: "#8965ff",
  QUARANTINED: "#e9a65b",
  RELEASED: "#42b883",
};

export default function ProductionDashboardPage() {
  const activeOrgId = useSelector((state) => state.auth.activeOrgId);

  const canReadBatches = usePermission("batch.read");
  const canReadProducts = usePermission("product.read");
  const canManageMbr = usePermission("mbr.manage");
  const canManageEquipment = usePermission("equipment.manage");
  const canReadSites = usePermission("site.read");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [batchKpis, setBatchKpis] = useState({
    total: 0,
    planned: 0,
    inProcess: 0,
    quarantined: 0,
    released: 0,
  });
  const [opsKpis, setOpsKpis] = useState({
    products: null,
    mbrsUnderReview: null,
    equipment: null,
  });
  const [sites, setSites] = useState([]);
  const [productsMap, setProductsMap] = useState({});
  const [batches, setBatches] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const loadDashboard = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const [
        totalRes,
        plannedRes,
        inProcessRes,
        quarantinedRes,
        releasedRes,
        batchesListRes,
        productsTotalRes,
        productsLookupRes,
        mbrsRes,
        equipRes,
        sitesRes,
      ] = await Promise.all([
        canReadBatches ? fetchPageTotal("/batches") : Promise.resolve(null),
        canReadBatches
          ? fetchPageTotal("/batches", { batch_status: "PLANNED" })
          : Promise.resolve(null),
        canReadBatches
          ? fetchPageTotal("/batches", { batch_status: "IN_PROCESS" })
          : Promise.resolve(null),
        canReadBatches
          ? fetchPageTotal("/batches", { batch_status: "QUARANTINED" })
          : Promise.resolve(null),
        canReadBatches
          ? fetchPageTotal("/batches", { batch_status: "RELEASED" })
          : Promise.resolve(null),
        canReadBatches
          ? safeGet("/batches", { params: { page: 1, page_size: 10 } })
          : Promise.resolve(null),
        canReadProducts ? fetchPageTotal("/products") : Promise.resolve(null),
        canReadProducts
          ? safeGet("/products", { params: { page: 1, page_size: 100 } })
          : Promise.resolve(null),
        canManageMbr
          ? fetchPageTotal("/mbrs", { approval_status: "UNDER_REVIEW" })
          : Promise.resolve(null),
        canManageEquipment ? fetchPageTotal("/equipment") : Promise.resolve(null),
        canReadSites
          ? safeGet(`/organizations/${activeOrgId}/sites`, { params: { page: 1, page_size: 10 } })
          : Promise.resolve(null),
      ]);

      if (batchesListRes && !batchesListRes.ok && !batchesListRes.forbidden) {
        setError(batchesListRes.error);
      }

      setBatchKpis({
        total: totalRes?.ok ? totalRes.total : 0,
        planned: plannedRes?.ok ? plannedRes.total : 0,
        inProcess: inProcessRes?.ok ? inProcessRes.total : 0,
        quarantined: quarantinedRes?.ok ? quarantinedRes.total : 0,
        released: releasedRes?.ok ? releasedRes.total : 0,
      });

      setOpsKpis({
        products: productsTotalRes?.ok ? productsTotalRes.total : null,
        mbrsUnderReview: mbrsRes?.ok ? mbrsRes.total : null,
        equipment: equipRes?.ok ? equipRes.total : null,
      });

      setSites(sitesRes?.ok ? sitesRes.data?.items || [] : []);

      const nextProdMap = {};
      if (productsLookupRes?.ok) {
        for (const p of productsLookupRes.data?.items || []) {
          nextProdMap[p.id] = p.brand_name
            ? `${p.brand_name} (${p.product_code})`
            : `${p.generic_name} (${p.product_code})`;
        }
      }
      setProductsMap(nextProdMap);
      setBatches(batchesListRes?.ok ? batchesListRes.data?.items || [] : []);
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, canReadBatches, canReadProducts, canManageMbr, canManageEquipment, canReadSites]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const sitesMap = useMemo(() => {
    const map = {};
    for (const s of sites) {
      map[s.id] = `${s.site_name} (${s.site_code})`;
    }
    return map;
  }, [sites]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches.filter((b) => {
      const matchesStatus = statusFilter === "ALL" || b.batch_status === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const prodLabel = productsMap[b.product_id] || b.product_id || "";
      const siteLabel = sitesMap[b.site_id] || b.site_id || "";
      const haystack = [b.batch_number, b.manufacturing_order_no, prodLabel, siteLabel, b.batch_status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [batches, search, statusFilter, productsMap, sitesMap]);

  const handleExportCsv = () => {
    exportCsv(
      "qms-production-batches.csv",
      [
        "Batch Number",
        "Manufacturing Order",
        "Product",
        "Site",
        "Batch Status",
        "QA Review Status",
        "Batch Size",
        "Mfg Date",
        "Expiry Date",
      ],
      filteredBatches.map((b) => [
        b.batch_number,
        b.manufacturing_order_no || "",
        productsMap[b.product_id] || b.product_id,
        sitesMap[b.site_id] || b.site_id,
        b.batch_status,
        b.quality_review_status,
        `${b.batch_size_value} ${b.batch_size_unit}`,
        b.manufacturing_date,
        b.expiry_date,
      ])
    );
  };

  const statusSegments = [
    { key: "PLANNED", label: "Planned", value: batchKpis.planned, color: BATCH_STATUS_COLORS.PLANNED },
    { key: "IN_PROCESS", label: "In Process", value: batchKpis.inProcess, color: BATCH_STATUS_COLORS.IN_PROCESS },
    { key: "QUARANTINED", label: "Quarantined", value: batchKpis.quarantined, color: BATCH_STATUS_COLORS.QUARANTINED },
    { key: "RELEASED", label: "Released", value: batchKpis.released, color: BATCH_STATUS_COLORS.RELEASED },
  ];
  const segmentSum = statusSegments.reduce((sum, s) => sum + s.value, 0);
  const donutGradient = buildConicGradient(statusSegments);

  const batchColumns = [
    {
      key: "batch_number",
      label: "Batch / MO",
      render: (row) => (
        <div>
          <strong style={{ color: "var(--c-a78bfa)" }}>{row.batch_number}</strong>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.manufacturing_order_no ? `MO: ${row.manufacturing_order_no}` : `${row.batch_size_value} ${row.batch_size_unit}`}
          </div>
        </div>
      ),
    },
    {
      key: "product_id",
      label: "Product",
      render: (row) => productsMap[row.product_id] || shortId(row.product_id),
    },
    {
      key: "site_id",
      label: "Site",
      render: (row) => sitesMap[row.site_id] || shortId(row.site_id),
    },
    {
      key: "batch_status",
      label: "Batch Status",
      render: (row) => <StatusBadge status={row.batch_status} />,
    },
    {
      key: "quality_review_status",
      label: "QA Review",
      render: (row) => <StatusBadge status={row.quality_review_status} />,
    },
    {
      key: "manufacturing_date",
      label: "Mfg / Expiry",
      render: (row) => (
        <div>
          <span>{formatDate(row.manufacturing_date)}</span>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            Exp: {formatDate(row.expiry_date)}
          </div>
        </div>
      ),
    },
  ];

  if (!canReadBatches) {
    return (
      <div className="qms-page-wrap">
        <div className="qms-card">
          <EmptyState
            icon="🔒"
            title="Production Dashboard Access Restricted"
            description="Your active role does not include batch.read permission in this organization."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">MANUFACTURING QUALITY OPERATIONS</div>
          <h1>Production Dashboard</h1>
          <p>Track production batches, manufacturing records under review, equipment, and sites.</p>
        </div>
        <div className="dash-header-actions">
          <button
            type="button"
            className="qms-btn qms-btn-secondary"
            onClick={handleExportCsv}
            disabled={filteredBatches.length === 0}
          >
            ↓ Export Batches CSV
          </button>
          <button type="button" className="qms-btn qms-btn-primary" onClick={loadDashboard}>
            ↻ Refresh
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadDashboard} onDismiss={() => setError(null)} />

      <section className="qms-grid-4">
        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Total Batches</span>
            <i className="dash-kpi-icon purple">▤</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : batchKpis.total}</div>
          <div className="qms-kpi-foot">{batchKpis.planned} planned batches</div>
          <div className="dash-progress">
            <div className="dash-progress-bar" style={{ width: batchKpis.total > 0 ? "100%" : "0%" }} />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>In Process</span>
            <i className="dash-kpi-icon info">◷</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : batchKpis.inProcess}</div>
          <div className="qms-kpi-foot">
            {pct(batchKpis.inProcess, batchKpis.total)}% actively manufacturing
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar info"
              style={{ width: `${pct(batchKpis.inProcess, batchKpis.total)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Released Batches</span>
            <i className="dash-kpi-icon success">✓</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : batchKpis.released}</div>
          <div className="qms-kpi-foot">
            {pct(batchKpis.released, batchKpis.total)}% release rate
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar success"
              style={{ width: `${pct(batchKpis.released, batchKpis.total)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Quarantined</span>
            <i className="dash-kpi-icon warning">⚑</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : batchKpis.quarantined}</div>
          <div className="qms-kpi-foot">
            {batchKpis.quarantined > 0 ? "Requires QA hold review" : "No batches quarantined"}
          </div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar warning"
              style={{ width: `${pct(batchKpis.quarantined, batchKpis.total)}%` }}
            />
          </div>
        </article>
      </section>

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Batch Lifecycle Distribution</h2>
              <p>Real-time batch counts across primary operational states</p>
            </div>
          </div>

          <div className="dash-donut-wrap">
            <div className="dash-donut" style={{ background: donutGradient }}>
              <div className="dash-donut-center">
                <strong>{loading ? "…" : batchKpis.total}</strong>
                <small>Batches</small>
              </div>
            </div>

            <div className="dash-legend">
              {statusSegments.map((seg) => {
                const ratio = pct(seg.value, segmentSum || batchKpis.total);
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
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Operations & Facility Readiness</h2>
              <p>Catalog products, master batch records, equipment, and sites</p>
            </div>
          </div>

          <div className="dash-stat-list" style={{ marginBottom: 14 }}>
            <div className="dash-stat-row">
              <div className="dash-stat-row-left">
                <i className="dash-kpi-icon purple">▣</i>
                <div>
                  <strong>Active Products Catalog</strong>
                  <small>{canReadProducts ? "Registered products" : "Requires product.read"}</small>
                </div>
              </div>
              <div className="dash-stat-count">
                {canReadProducts ? (loading ? "…" : opsKpis.products ?? 0) : "Restricted"}
              </div>
            </div>

            <div className="dash-stat-row">
              <div className="dash-stat-row-left">
                <i className="dash-kpi-icon warning">◈</i>
                <div>
                  <strong>MBRs Under Review</strong>
                  <small>
                    {canManageMbr
                      ? "Master Batch Records awaiting approval"
                      : "Requires mbr.manage"}
                  </small>
                </div>
              </div>
              <div className="dash-stat-count">
                {canManageMbr ? (loading ? "…" : opsKpis.mbrsUnderReview ?? 0) : "Restricted"}
              </div>
            </div>

            <div className="dash-stat-row">
              <div className="dash-stat-row-left">
                <i className="dash-kpi-icon info">⚙</i>
                <div>
                  <strong>Registered Equipment</strong>
                  <small>
                    {canManageEquipment
                      ? "Manufacturing & lab equipment"
                      : "Requires equipment.manage"}
                  </small>
                </div>
              </div>
              <div className="dash-stat-count">
                {canManageEquipment ? (loading ? "…" : opsKpis.equipment ?? 0) : "Restricted"}
              </div>
            </div>
          </div>

          {canReadSites && sites.length > 0 && (
            <div>
              <div className="qms-muted" style={{ fontWeight: 700, fontSize: 11, marginBottom: 8 }}>
                MANUFACTURING SITES ({sites.length})
              </div>
              <div className="dash-stat-list">
                {sites.slice(0, 4).map((site) => (
                  <div className="dash-stat-row" key={site.id}>
                    <div>
                      <strong>{site.site_name}</strong>
                      <small>
                        {site.site_code} · {site.site_type}
                      </small>
                    </div>
                    <StatusBadge status={site.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      </section>

      <section className="qms-card">
        <div className="dash-panel-head">
          <div>
            <h2>Recent Production Batches</h2>
            <p>Latest manufacturing lots in the active organization</p>
          </div>
        </div>

        <div className="dash-toolbar">
          <input
            type="search"
            className="qms-input"
            placeholder="Filter batches by number, MO, product, or site..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter batches"
          />
          <select
            className="qms-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by batch status"
          >
            <option value="ALL">All statuses</option>
            <option value="PLANNED">PLANNED</option>
            <option value="IN_PROCESS">IN_PROCESS</option>
            <option value="QUARANTINED">QUARANTINED</option>
            <option value="UNDER_QUALITY_REVIEW">UNDER_QUALITY_REVIEW</option>
            <option value="RELEASED">RELEASED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        </div>

        <DataTable
          columns={batchColumns}
          data={filteredBatches}
          total={filteredBatches.length}
          loading={loading}
          emptyTitle="No batches found"
          emptyDescription="No production batches match your current filter."
        />
      </section>
    </div>
  );
}
