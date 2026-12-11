import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listComplaints } from "../../api/complaints";
import {
  COMPLAINT_SOURCE,
  COMPLAINT_STATUS,
  SEVERITY,
  formatEnumLabel,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner } from "../../components/common/Toast";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function ComplaintsListPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [statusFilter, setStatusFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listComplaints({
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
        source_channel: sourceFilter || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, severityFilter, sourceFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setStatusFilter("");
    setSeverityFilter("");
    setSourceFilter("");
    setPage(1);
  };

  const columns = [
    {
      key: "complaint_number",
      label: "Complaint #",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>{row.complaint_number}</span>
      ),
    },
    {
      key: "reported_product_name",
      label: "Product & Batch",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.reported_product_name || "Unspecified Product"}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            Batch: {row.reported_batch_number || "—"}
          </div>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "severity",
      label: "Severity",
      render: (row) => {
        const sev = row.final_severity || row.ai_severity;
        return sev ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <StatusBadge status={sev} />
            {!row.final_severity && row.ai_severity && (
              <span className="qms-muted" style={{ fontSize: 10.5 }}>
                (AI)
              </span>
            )}
          </div>
        ) : (
          <span className="qms-muted">Pending</span>
        );
      },
    },
    {
      key: "priority",
      label: "Priority",
      render: (row) => {
        const prio = row.final_priority || row.ai_priority;
        return prio ? <StatusBadge status={prio} /> : <span className="qms-muted">—</span>;
      },
    },
    {
      key: "source_channel",
      label: "Source",
      render: (row) => formatEnumLabel(row.source_channel),
    },
    {
      key: "due_at",
      label: "Due At",
      render: (row) => <span className="qms-muted">{formatDate(row.due_at)}</span>,
    },
    {
      key: "created_at",
      label: "Created",
      render: (row) => <span className="qms-muted">{formatDate(row.created_at)}</span>,
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">QUALITY COMPLAINT REGISTER</div>
          <h1>Complaints</h1>
          <p>Review incoming complaints, triage severity, verify batches, and coordinate investigations.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link to="/complaints/copilot" className="qms-btn qms-btn-primary">
            ✦ AI Copilot Intake
          </Link>
          <Link to="/complaints/new" className="qms-btn qms-btn-secondary">
            ＋ Manual Complaint
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "flex-end",
            marginBottom: 16,
          }}
        >
          <div className="qms-field" style={{ minWidth: 180, flex: "1 1 180px" }}>
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {COMPLAINT_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 160, flex: "1 1 160px" }}>
            <label htmlFor="filter-severity">Severity</label>
            <select
              id="filter-severity"
              className="qms-select"
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Severities</option>
              {SEVERITY.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field" style={{ minWidth: 170, flex: "1 1 170px" }}>
            <label htmlFor="filter-source">Source Channel</label>
            <select
              id="filter-source"
              className="qms-select"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Sources</option>
              {COMPLAINT_SOURCE.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="qms-btn" onClick={handleResetFilters}>
              Reset
            </button>
            <button type="button" className="qms-btn qms-btn-secondary" onClick={load}>
              ↻ Refresh
            </button>
          </div>
        </div>

        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No complaints found"
          emptyDescription="No complaints match the selected filters."
          onRowClick={(row) => navigate(`/complaints/${row.id}`)}
        />
      </div>
    </div>
  );
}
