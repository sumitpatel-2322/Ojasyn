import React, { useCallback, useEffect, useState } from "react";
import { listUnrouted, routeComplaint } from "../../api/complaints";
import { DEFAULT_ORGANIZATION_ID } from "../../api/client";
import { formatEnumLabel } from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner, useToast } from "../../components/common/Toast";

export default function UnroutedComplaintsPage() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [routeTarget, setRouteTarget] = useState(null);
  const [orgId, setOrgId] = useState(DEFAULT_ORGANIZATION_ID || "");
  const [siteId, setSiteId] = useState("");
  const [reason, setReason] = useState("");
  const [routing, setRouting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listUnrouted({ page, page_size: 20 });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    load();
  }, [load]);

  const openRouteModal = (row) => {
    setRouteTarget(row);
    setOrgId(DEFAULT_ORGANIZATION_ID || "");
    setSiteId("");
    setReason("");
  };

  const handleRouteSubmit = async (e) => {
    e.preventDefault();
    if (!routeTarget) return;
    if (!orgId.trim()) {
      setError("Target organization UUID is required.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Routing reason must be at least 3 characters.");
      return;
    }
    setRouting(true);
    setError(null);
    try {
      const updated = await routeComplaint(routeTarget.id, {
        row_version: routeTarget.row_version,
        organization_id: orgId.trim(),
        site_id: siteId.trim() || null,
        reason: reason.trim(),
      });
      toast.success(`Complaint ${updated.complaint_number} routed to organization.`);
      setRouteTarget(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setRouting(false);
    }
  };

  const columns = [
    {
      key: "complaint_number",
      label: "Complaint #",
      render: (row) => <strong>{row.complaint_number}</strong>,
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
      key: "source_channel",
      label: "Source",
      render: (row) => formatEnumLabel(row.source_channel),
    },
    {
      key: "created_at",
      label: "Created",
      render: (row) => <span className="qms-muted">{new Date(row.created_at).toLocaleString()}</span>,
    },
    {
      key: "actions",
      label: "Action",
      render: (row) => (
        <button
          type="button"
          className="qms-btn qms-btn-sm qms-btn-primary"
          onClick={(e) => {
            e.stopPropagation();
            openRouteModal(row);
          }}
        >
          Route to Organization
        </button>
      ),
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">PLATFORM SUPER ADMIN</div>
          <h1>Unrouted Complaints Queue</h1>
          <p>Assign unrouted public or external complaints to the responsible manufacturer organization.</p>
        </div>
        <button type="button" className="qms-btn qms-btn-secondary" onClick={load}>
          ↻ Refresh
        </button>
      </div>

      <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={20}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No unrouted complaints"
          emptyDescription="All incoming complaints have been routed to an organization."
          onRowClick={openRouteModal}
        />
      </div>

      {routeTarget && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !routing && setRouteTarget(null)}
        >
          <form className="qms-modal" onSubmit={handleRouteSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <h3 style={{ margin: 0 }}>Route {routeTarget.complaint_number}</h3>
            <div className="qms-muted">
              Product: {routeTarget.reported_product_name || "—"} · Batch: {routeTarget.reported_batch_number || "—"} · v{routeTarget.row_version}
            </div>

            <div className="qms-field">
              <label>Target Organization UUID *</label>
              <input
                className="qms-input"
                value={orgId}
                onChange={(e) => setOrgId(e.target.value)}
                required
                placeholder="Organization UUID"
              />
            </div>

            <div className="qms-field">
              <label>Target Site UUID (optional)</label>
              <input
                className="qms-input"
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                placeholder="Optional site UUID"
              />
            </div>

            <div className="qms-field">
              <label>Routing Rationale *</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={3}
                placeholder="Explain why this complaint belongs to the target organization..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn" disabled={routing} onClick={() => setRouteTarget(null)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={routing}>
                {routing ? "Routing..." : "Route Complaint"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
