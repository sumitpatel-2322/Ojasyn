import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getBatchGenealogy,
  getBatchMovements,
  getBatchTraceability,
} from "../../api/catalogBatches";
import { formatEnumLabel } from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import { ErrorBanner } from "../../components/common/Toast";

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function BatchGenealogyTab({ batchId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getBatchGenealogy(batchId);
      setData(res);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <Spinner label="Loading batch genealogy..." />;

  const edgeColumns = [
    {
      key: "parent_batch_number",
      label: "Parent Batch",
      render: (row) => (
        <Link to={`/batches/${row.parent_batch_id}`} style={{ color: "var(--c-d0bdff)" }}>
          {row.parent_batch_number || row.parent_batch_id}
        </Link>
      ),
    },
    {
      key: "relation_type",
      label: "Relation",
      render: (row) => <StatusBadge status={row.relation_type} />,
    },
    {
      key: "child_batch_number",
      label: "Child Batch",
      render: (row) => (
        <Link to={`/batches/${row.child_batch_id}`} style={{ color: "var(--c-d0bdff)" }}>
          {row.child_batch_number || row.child_batch_id}
        </Link>
      ),
    },
    {
      key: "quantity",
      label: "Quantity",
      render: (row) =>
        row.quantity != null ? `${row.quantity} ${row.unit_code || ""}` : "—",
    },
    {
      key: "event_at",
      label: "Event Time",
      render: (row) => <span className="qms-muted">{formatDateTime(row.event_at)}</span>,
    },
  ];

  const batchSummaryColumns = [
    {
      key: "batch_number",
      label: "Batch #",
      render: (row) => (
        <Link to={`/batches/${row.batch_id}`} style={{ color: "var(--c-d0bdff)", fontWeight: 700 }}>
          {row.batch_number}
        </Link>
      ),
    },
    {
      key: "product_code",
      label: "Product",
      render: (row) => row.product_code || row.product_name || row.product_id,
    },
    {
      key: "batch_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.batch_status} />,
    },
    {
      key: "quality_review_status",
      label: "QA Review",
      render: (row) => <StatusBadge status={row.quality_review_status} />,
    },
    {
      key: "batch_size_value",
      label: "Batch Size",
      render: (row) => `${row.batch_size_value} ${row.batch_size_unit}`,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

      {data && (
        <>
          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>Genealogy Edges</h3>
            <DataTable
              columns={edgeColumns}
              data={data.genealogy_edges || []}
              rowKey="relationship_id"
              emptyTitle="No genealogy edges"
              emptyDescription="No parent or child batch splits/merges/reworks are linked."
            />
          </div>

          <div className="qms-grid-2">
            <div className="qms-card">
              <h3 style={{ marginBottom: 12 }}>
                Upstream Parent Batches ({(data.parent_batches || []).length})
              </h3>
              <DataTable
                columns={batchSummaryColumns}
                data={data.parent_batches || []}
                rowKey="batch_id"
                emptyTitle="No parent batches"
                emptyDescription="This batch has no upstream parent batches."
              />
            </div>

            <div className="qms-card">
              <h3 style={{ marginBottom: 12 }}>
                Downstream Child Batches ({(data.child_batches || []).length})
              </h3>
              <DataTable
                columns={batchSummaryColumns}
                data={data.child_batches || []}
                rowKey="batch_id"
                emptyTitle="No child batches"
                emptyDescription="This batch has no downstream child batches."
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function BatchTraceabilityTab({ batchId }) {
  const [trace, setTrace] = useState(null);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError(null);
    try {
      const [traceRes, movRes] = await Promise.all([
        getBatchTraceability(batchId),
        getBatchMovements(batchId),
      ]);
      setTrace(traceRes);
      setMovements(movRes || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [batchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !trace) return <Spinner label="Loading batch traceability & movements..." />;

  const materialColumns = [
    {
      key: "material_code",
      label: "Material",
      render: (row) => (
        <div>
          <strong>{row.material_code}</strong>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            {row.material_name} ({formatEnumLabel(row.material_type)})
          </div>
        </div>
      ),
    },
    {
      key: "internal_lot_number",
      label: "Supplier Lot",
      render: (row) => (
        <div>
          <strong>{row.internal_lot_number}</strong>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            Vendor Lot: {row.supplier_lot_number}
          </div>
        </div>
      ),
    },
    {
      key: "supplier_name",
      label: "Supplier",
      render: (row) => row.supplier_name || row.supplier_partner_id,
    },
    {
      key: "quantity_consumed",
      label: "Consumed",
      render: (row) => `${row.quantity_consumed} ${row.unit_code}`,
    },
    {
      key: "lot_status",
      label: "Lot Status",
      render: (row) => <StatusBadge status={row.lot_status} />,
    },
    {
      key: "verified_by_membership_id",
      label: "Verified",
      render: (row) =>
        row.verified_by_membership_id ? (
          <StatusBadge status="VERIFIED" />
        ) : (
          <StatusBadge status="PENDING" label="Unverified" />
        ),
    },
  ];

  const shipmentColumns = [
    { key: "shipment_number", label: "Shipment #" },
    {
      key: "partner_name",
      label: "Partner / Site",
      render: (row) => (
        <div>
          <strong>{row.partner_name || row.partner_id}</strong>
          {row.partner_site_name && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              {row.partner_site_name}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "quantity",
      label: "Dispatched / Received",
      render: (row) => (
        <span>
          {row.quantity} {row.unit_code}
          {row.received_quantity != null ? ` (Rec: ${row.received_quantity})` : ""}
        </span>
      ),
    },
    {
      key: "shipment_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.shipment_status} />,
    },
    {
      key: "dispatched_at",
      label: "Dispatched",
      render: (row) => <span className="qms-muted">{formatDateTime(row.dispatched_at)}</span>,
    },
  ];

  const complaintColumns = [
    {
      key: "complaint_number",
      label: "Complaint #",
      render: (row) => (
        <Link to={`/complaints/${row.complaint_id}`} style={{ color: "var(--c-d0bdff)" }}>
          {row.complaint_number}
        </Link>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "final_severity",
      label: "Severity",
      render: (row) => (row.final_severity ? <StatusBadge status={row.final_severity} /> : "—"),
    },
    {
      key: "match_status",
      label: "Match Status",
      render: (row) => <StatusBadge status={row.match_status} />,
    },
    {
      key: "created_at",
      label: "Reported",
      render: (row) => <span className="qms-muted">{formatDateTime(row.created_at)}</span>,
    },
  ];

  const movementColumns = [
    {
      key: "event_type",
      label: "Event",
      render: (row) => <StatusBadge status={row.event_type} />,
    },
    {
      key: "quantity",
      label: "Quantity",
      render: (row) =>
        row.quantity != null ? `${row.quantity} ${row.unit_code || ""}` : "—",
    },
    {
      key: "occurred_at",
      label: "Occurred At",
      render: (row) => <span className="qms-muted">{formatDateTime(row.occurred_at)}</span>,
    },
    { key: "notes", label: "Notes" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

      {trace && (
        <>
          {Array.isArray(trace.missing_links) && trace.missing_links.length > 0 && (
            <div className="qms-banner">
              <div>
                <strong>Traceability Gaps Detected</strong>
                <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                  {trace.missing_links.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>
              Backward Material & Supplier Lot Traceability (
              {(trace.backward_materials || []).length})
            </h3>
            <DataTable
              columns={materialColumns}
              data={trace.backward_materials || []}
              rowKey="consumption_id"
              emptyTitle="No backward materials"
              emptyDescription="No material consumptions recorded for this batch."
            />
          </div>

          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>
              Forward Distribution Shipments ({(trace.forward_shipments || []).length})
            </h3>
            <DataTable
              columns={shipmentColumns}
              data={trace.forward_shipments || []}
              rowKey="shipment_line_id"
              emptyTitle="No forward shipments"
              emptyDescription="This batch has not been dispatched in any shipment."
            />
          </div>

          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>
              Linked Complaints ({(trace.linked_complaints || []).length})
            </h3>
            <DataTable
              columns={complaintColumns}
              data={trace.linked_complaints || []}
              rowKey="complaint_id"
              emptyTitle="No linked complaints"
              emptyDescription="No quality complaints are currently linked to this batch."
            />
          </div>

          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>
              Batch Movement Ledger ({movements.length})
            </h3>
            <DataTable
              columns={movementColumns}
              data={movements}
              emptyTitle="No movement events"
              emptyDescription="No inventory or distribution movements recorded."
            />
          </div>
        </>
      )}
    </div>
  );
}
