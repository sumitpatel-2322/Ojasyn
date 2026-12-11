import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { COMPLAINT_STATUS } from "../../constants/enums";
import { formatDate, pct } from "./dashboardUtils";

/**
 * Shared KPI strip + live-hydrated Tracked Complaints table for Customer and Chemist portals.
 */
export default function TrackedComplaintsPanel({
  title = "My Complaints",
  subtitle = "Live status hydrated from Ojasyn QMS using your stored tracking tokens",
  emptyTitle = "No tracked complaints on this device",
  emptyDescription = "Submit a complaint or open Track Complaint with an existing Complaint ID and Tracking Token.",
  userEmail,
  items,
  loading,
  stats,
  onReload,
}) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        String(item.status || "").toUpperCase() === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const haystack = [
        item.complaint_number,
        item.id,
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
  }, [items, search, statusFilter]);

  const columns = [
    {
      key: "complaint_number",
      label: "Complaint",
      render: (row) => (
        <div>
          <Link
            to={`/track/${row.id}`}
            state={{ trackingToken: row.tracking_token }}
            style={{ color: "var(--c-a78bfa)", fontWeight: 700, textDecoration: "none" }}
            onClick={(e) => e.stopPropagation()}
          >
            {row.complaint_number || row.id}
          </Link>
          <div className="qms-muted" style={{ fontSize: 11 }}>
            {row.defect_category || "Quality Complaint"}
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
            Batch: {row.reported_batch_number || "Not provided"}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      label: "Live Status",
      render: (row) => (
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <StatusBadge status={row.status} />
          {!row.hydrated && !loading && (
            <span className="qms-muted" style={{ fontSize: 11 }} title="Using cached local status">
              (cached)
            </span>
          )}
        </div>
      ),
    },
    {
      key: "activity",
      label: "Updates",
      render: (row) => (
        <div className="qms-muted" style={{ fontSize: 12 }}>
          {row.eventsCount} events · {row.communicationsCount} messages
        </div>
      ),
    },
    {
      key: "created_at",
      label: "Submitted",
      render: (row) => formatDate(row.created_at),
    },
    {
      key: "action",
      label: "",
      render: (row) => (
        <Link
          to={`/track/${row.id}`}
          state={{ trackingToken: row.tracking_token }}
          className="qms-btn qms-btn-sm"
          onClick={(e) => e.stopPropagation()}
        >
          Track →
        </Link>
      ),
    },
  ];

  return (
    <>
      <div className="dash-callout info">
        <span className="dash-callout-icon" aria-hidden="true">
          ℹ
        </span>
        <div>
          <strong>Per-device complaint tracking:</strong> Your tracked complaint tokens for{" "}
          <strong>{userEmail || "your account"}</strong> are saved locally in this browser and
          refreshed live via your tracking token. To check a complaint submitted from another
          device, open{" "}
          <Link to="/track" style={{ color: "var(--c-a78bfa)", fontWeight: 700 }}>
            Track Complaint
          </Link>{" "}
          with its Complaint ID and Tracking Token.
        </div>
      </div>

      <section className="qms-grid-4">
        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Total Tracked</span>
            <i className="dash-kpi-icon purple">▤</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : stats.total}</div>
          <div className="qms-kpi-foot">Saved complaints on this device</div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar"
              style={{ width: stats.total > 0 ? "100%" : "0%" }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>In Progress</span>
            <i className="dash-kpi-icon warning">◷</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : stats.inProgress}</div>
          <div className="qms-kpi-foot">Under QA review or active investigation</div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar warning"
              style={{ width: `${pct(stats.inProgress, stats.total)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>Closed Cases</span>
            <i className="dash-kpi-icon success">✓</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : stats.closed}</div>
          <div className="qms-kpi-foot">Completed complaint reviews</div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar success"
              style={{ width: `${pct(stats.closed, stats.total)}%` }}
            />
          </div>
        </article>

        <article className="qms-kpi-card dash-kpi-card">
          <div className="qms-kpi-top">
            <span>QA Messages</span>
            <i className="dash-kpi-icon info">✉</i>
          </div>
          <div className="qms-kpi-value">{loading ? "…" : stats.communications}</div>
          <div className="qms-kpi-foot">Public communications across tracked cases</div>
          <div className="dash-progress">
            <div
              className="dash-progress-bar info"
              style={{ width: stats.communications > 0 ? "100%" : "0%" }}
            />
          </div>
        </article>
      </section>

      <section className="qms-card">
        <div className="dash-panel-head">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="qms-btn qms-btn-sm" onClick={onReload}>
            ↻ Refresh Status
          </button>
        </div>

        <div className="dash-toolbar">
          <input
            type="search"
            className="qms-input"
            placeholder="Search by complaint number, product, or batch..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={`Search ${title.toLowerCase()}`}
          />
          <select
            className="qms-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter complaints by status"
          >
            <option value="ALL">All statuses</option>
            {COMPLAINT_STATUS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <DataTable
          columns={columns}
          data={filtered}
          total={filtered.length}
          loading={loading}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          onRowClick={(row) =>
            navigate(`/track/${row.id}`, {
              state: { trackingToken: row.tracking_token },
            })
          }
        />
      </section>
    </>
  );
}
