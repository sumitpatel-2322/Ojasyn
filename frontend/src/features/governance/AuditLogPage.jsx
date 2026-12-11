import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { listAuditEvents } from "../../api/governance";
import DataTable from "../../components/common/DataTable";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENTITY_TYPE_PRESETS = [
  { value: "", label: "All Entity Types" },
  { value: "complaints", label: "complaints" },
  { value: "investigations", label: "investigations" },
  { value: "deviations", label: "deviations" },
  { value: "capas", label: "capas" },
  { value: "products", label: "products" },
  { value: "materials", label: "materials" },
  { value: "batches", label: "batches" },
  { value: "documents", label: "documents" },
  { value: "SOP", label: "SOP" },
  { value: "SOPRevision", label: "SOPRevision" },
  { value: "SOPStep", label: "SOPStep" },
  { value: "audit_events", label: "audit_events" },
];

const CUSTOM_OPTION = "__custom__";

function isValidUuid(value) {
  return UUID_REGEX.test(String(value || "").trim());
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso);
  }
}

function shortId(value) {
  if (!value) return "—";
  const str = String(value);
  return str.length > 12 ? `${str.slice(0, 8)}…` : str;
}

function escapeCsvCell(rawValue) {
  if (rawValue === null || rawValue === undefined) return "";
  let str =
    typeof rawValue === "object" ? JSON.stringify(rawValue) : String(rawValue);

  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildAuditCsv(rows) {
  const headers = [
    "id",
    "occurred_at",
    "action",
    "entity_type",
    "entity_id",
    "actor_type",
    "actor_id",
    "correlation_id",
    "source_ip",
    "reason",
    "before_hash",
    "after_hash",
    "organization_id",
    "site_id",
    "metadata_json",
  ];
  const lines = [headers.join(",")];
  for (const row of rows) {
    const values = headers.map((key) => escapeCsvCell(row?.[key]));
    lines.push(values.join(","));
  }
  return lines.join("\r\n");
}

function todayStamp() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export default function AuditLogPage() {
  const toast = useToast();
  const auth = useSelector((state) => state.auth);
  const canReadAudit = usePermission("audit.read");
  const canExportAudit = usePermission("audit.export");
  const activeOrgId = auth.activeOrgId;

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  // Draft form controls
  const [entityTypeMode, setEntityTypeMode] = useState("");
  const [customEntityType, setCustomEntityType] = useState("");
  const [entityIdInput, setEntityIdInput] = useState("");
  const [correlationIdInput, setCorrelationIdInput] = useState("");
  const [validationError, setValidationError] = useState(null);

  // Applied filters sent to backend
  const [appliedFilters, setAppliedFilters] = useState({
    entity_type: "",
    entity_id: "",
    correlation_id: "",
  });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(null);

  // Inspection modal state
  const [selectedEvent, setSelectedEvent] = useState(null);

  const loadAuditEvents = useCallback(async () => {
    if (!canReadAudit || !activeOrgId) {
      setItems([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await listAuditEvents({
        entity_type: appliedFilters.entity_type || undefined,
        entity_id: appliedFilters.entity_id || undefined,
        correlation_id: appliedFilters.correlation_id || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res?.items || []);
      setTotal(res?.total || 0);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [canReadAudit, activeOrgId, appliedFilters, page]);

  useEffect(() => {
    loadAuditEvents();
  }, [loadAuditEvents]);

  useEffect(() => {
    if (!selectedEvent) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedEvent(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedEvent]);

  const handleApplyFilters = (e) => {
    e.preventDefault();
    const trimmedEntityId = entityIdInput.trim();
    if (trimmedEntityId && !isValidUuid(trimmedEntityId)) {
      setValidationError(
        "Entity ID must be a valid UUID (e.g. 550e8400-e29b-41d4-a716-446655440000)."
      );
      return;
    }
    setValidationError(null);

    const resolvedEntityType =
      entityTypeMode === CUSTOM_OPTION
        ? customEntityType.trim()
        : entityTypeMode.trim();

    setPage(1);
    setAppliedFilters({
      entity_type: resolvedEntityType,
      entity_id: trimmedEntityId,
      correlation_id: correlationIdInput.trim(),
    });
  };

  const handleClearFilters = () => {
    setEntityTypeMode("");
    setCustomEntityType("");
    setEntityIdInput("");
    setCorrelationIdInput("");
    setValidationError(null);
    setPage(1);
    setAppliedFilters({
      entity_type: "",
      entity_id: "",
      correlation_id: "",
    });
  };

  const handleExportCsv = async () => {
    if (!canExportAudit || !activeOrgId) return;
    setExporting(true);
    setError(null);
    try {
      const res = await listAuditEvents({
        entity_type: appliedFilters.entity_type || undefined,
        entity_id: appliedFilters.entity_id || undefined,
        correlation_id: appliedFilters.correlation_id || undefined,
        page: 1,
        page_size: 100,
      });
      const rows = res?.items || [];
      if (rows.length === 0) {
        toast.info("No audit events match the current filters to export.");
        return;
      }

      const csvContent = buildAuditCsv(rows);
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      const filename = `ojasyn-audit-events-${todayStamp()}.csv`;
      link.href = blobUrl;
      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      const truncatedNote =
        (res?.total || rows.length) > rows.length
          ? ` (exported first ${rows.length} of ${res.total})`
          : "";
      toast.success(`Downloaded ${filename}${truncatedNote}.`);
    } catch (err) {
      setError(err);
      toast.error(err?.friendlyMessage || "Failed to export audit CSV.");
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "occurred_at",
        label: "Occurred At",
        render: (row) => (
          <span style={{ whiteSpace: "nowrap" }}>{formatDate(row.occurred_at)}</span>
        ),
      },
      {
        key: "action",
        label: "Action",
        render: (row) => (
          <span className="qms-badge qms-badge-purple">{row.action || "—"}</span>
        ),
      },
      {
        key: "entity_type",
        label: "Entity",
        render: (row) => (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <strong style={{ color: "var(--c-f2f5fa)" }}>{row.entity_type || "—"}</strong>
            <span
              className="qms-muted"
              style={{ fontSize: 11, fontFamily: "monospace" }}
              title={row.entity_id || ""}
            >
              {shortId(row.entity_id)}
            </span>
          </div>
        ),
      },
      {
        key: "actor_type",
        label: "Actor",
        render: (row) => (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="qms-badge qms-badge-info" style={{ alignSelf: "flex-start" }}>
              {row.actor_type || "—"}
            </span>
            {row.actor_id && (
              <span
                className="qms-muted"
                style={{ fontSize: 11, fontFamily: "monospace" }}
                title={row.actor_id}
              >
                {shortId(row.actor_id)}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "correlation_id",
        label: "Correlation ID",
        render: (row) => (
          <span
            style={{ fontFamily: "monospace", fontSize: 12, color: "var(--c-aab7c9)" }}
            title={row.correlation_id || ""}
          >
            {shortId(row.correlation_id)}
          </span>
        ),
      },
      {
        key: "reason",
        label: "Reason / IP",
        render: (row) => (
          <div style={{ display: "flex", flexDirection: "column", gap: 2, maxWidth: 240 }}>
            <span style={{ fontSize: 12.5 }}>{row.reason || "—"}</span>
            {row.source_ip && (
              <span className="qms-muted" style={{ fontSize: 11, fontFamily: "monospace" }}>
                IP: {row.source_ip}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "inspect",
        label: "Details",
        render: (row) => (
          <button
            type="button"
            className="qms-btn qms-btn-sm qms-btn-secondary"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedEvent(row);
            }}
          >
            Inspect
          </button>
        ),
      },
    ],
    []
  );

  const hasActiveFilters = Boolean(
    appliedFilters.entity_type || appliedFilters.entity_id || appliedFilters.correlation_id
  );

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">21 CFR Part 11 / ALCOA+ Governance</div>
          <h1>Audit Log Explorer</h1>
          <p>
            Immutable tenant audit trail with hash-chain digests, actor attribution, and correlation tracing.
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <PermissionGate permission="audit.export">
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={handleExportCsv}
              disabled={loading || exporting || !activeOrgId}
            >
              {exporting ? "Exporting CSV..." : "Export CSV"}
            </button>
          </PermissionGate>
          <button
            type="button"
            className="qms-btn qms-btn-primary"
            onClick={loadAuditEvents}
            disabled={loading}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadAuditEvents} onDismiss={() => setError(null)} />

      <form className="qms-card" onSubmit={handleApplyFilters}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 14,
            alignItems: "end",
          }}
        >
          <div className="qms-field">
            <label htmlFor="audit-entity-type">Entity Type</label>
            <select
              id="audit-entity-type"
              className="qms-select"
              value={entityTypeMode}
              onChange={(e) => setEntityTypeMode(e.target.value)}
            >
              {ENTITY_TYPE_PRESETS.map((opt) => (
                <option key={opt.value || "all"} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              <option value={CUSTOM_OPTION}>Custom entity type...</option>
            </select>
          </div>

          {entityTypeMode === CUSTOM_OPTION && (
            <div className="qms-field">
              <label htmlFor="audit-custom-entity-type">Custom Entity Type</label>
              <input
                id="audit-custom-entity-type"
                type="text"
                className="qms-input"
                placeholder="e.g. SOP, organizations, qc_test_results"
                value={customEntityType}
                onChange={(e) => setCustomEntityType(e.target.value)}
              />
            </div>
          )}

          <div className="qms-field">
            <label htmlFor="audit-entity-id">Entity ID (UUID)</label>
            <input
              id="audit-entity-id"
              type="text"
              className="qms-input"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={entityIdInput}
              onChange={(e) => {
                const val = e.target.value;
                setEntityIdInput(val);
                if (validationError && (!val.trim() || isValidUuid(val))) {
                  setValidationError(null);
                }
              }}
            />
          </div>

          <div className="qms-field">
            <label htmlFor="audit-correlation-id">Correlation ID</label>
            <input
              id="audit-correlation-id"
              type="text"
              className="qms-input"
              placeholder="Trace or request correlation ID"
              value={correlationIdInput}
              onChange={(e) => setCorrelationIdInput(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button type="submit" className="qms-btn qms-btn-primary" disabled={loading}>
              Apply
            </button>
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={handleClearFilters}
              disabled={
                loading &&
                !hasActiveFilters &&
                !entityTypeMode &&
                !entityIdInput &&
                !correlationIdInput
              }
            >
              Clear
            </button>
          </div>
        </div>

        {validationError && (
          <div
            role="alert"
            style={{
              marginTop: 10,
              fontSize: 12.5,
              color: "#ff949e",
              fontWeight: 600,
            }}
          >
            {validationError}
          </div>
        )}
      </form>

      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <span className="qms-muted">
            Click any audit row or <strong>Inspect</strong> to view hash digests and metadata payload.
          </span>
          {hasActiveFilters && (
            <span className="qms-badge qms-badge-info">
              Filtered ({total} total)
            </span>
          )}
        </div>

        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          onRowClick={(row) => setSelectedEvent(row)}
          emptyTitle="No audit events found"
          emptyDescription="Adjust entity type, entity UUID, or correlation ID filters and apply again."
        />
      </div>

      {selectedEvent && (
        <div
          className="qms-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="audit-detail-modal-title"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="qms-modal"
            style={{ width: "min(760px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 12,
                marginBottom: 16,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="qms-eyebrow">Audit Event Inspection</div>
                <h2 id="audit-detail-modal-title" style={{ margin: 0, overflowWrap: "anywhere" }}>
                  {selectedEvent.action || "Audit Event"}
                </h2>
                <div className="qms-muted" style={{ marginTop: 4 }}>
                  {formatDate(selectedEvent.occurred_at)}
                </div>
              </div>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                style={{ flexShrink: 0 }}
                onClick={() => setSelectedEvent(null)}
                aria-label="Close audit event modal"
              >
                Close
              </button>
            </div>

            <div className="qms-grid-2" style={{ gap: 12, marginBottom: 16 }}>
              <DetailItem label="Event ID" value={selectedEvent.id} mono />
              <DetailItem label="Correlation ID" value={selectedEvent.correlation_id} mono />
              <DetailItem label="Entity Type" value={selectedEvent.entity_type} />
              <DetailItem label="Entity ID" value={selectedEvent.entity_id} mono />
              <DetailItem label="Actor Type" value={selectedEvent.actor_type} />
              <DetailItem label="Actor ID" value={selectedEvent.actor_id} mono />
              <DetailItem label="Organization ID" value={selectedEvent.organization_id} mono />
              <DetailItem label="Site ID" value={selectedEvent.site_id} mono />
              <DetailItem label="Source IP" value={selectedEvent.source_ip} mono />
              <DetailItem label="Reason" value={selectedEvent.reason} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              <DetailItem label="Before Hash (SHA-256)" value={selectedEvent.before_hash} mono />
              <DetailItem label="After Hash (SHA-256)" value={selectedEvent.after_hash} mono />
            </div>

            <div className="qms-field">
              <label>Metadata JSON</label>
              <pre
                style={{
                  margin: 0,
                  padding: 12,
                  borderRadius: 8,
                  border: "1px solid var(--c-30415a)",
                  background: "var(--c-0d1726)",
                  color: "var(--c-eef2f7)",
                  fontSize: 12,
                  lineHeight: 1.45,
                  overflowX: "auto",
                  maxHeight: 260,
                }}
              >
                {selectedEvent.metadata_json
                  ? JSON.stringify(selectedEvent.metadata_json, null, 2)
                  : "null"}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailItem({ label, value, mono = false }) {
  return (
    <div
      style={{
        padding: "10px 12px",
        borderRadius: 8,
        border: "1px solid var(--c-202a42)",
        background: "var(--c-0d1726)",
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.6px",
          color: "var(--c-9eacc0)",
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 12.5,
          color: "var(--c-f2f5fa)",
          fontFamily: mono ? "monospace" : "inherit",
          wordBreak: "break-all",
        }}
      >
        {value || "—"}
      </div>
    </div>
  );
}
