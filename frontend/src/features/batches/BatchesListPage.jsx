import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  createBatch,
  listBatches,
  listDocuments,
  listProducts,
  listSites,
} from "../../api/catalogBatches";
import {
  BATCH_STATUS,
  formatEnumLabel,
  QUALITY_REVIEW_STATUS,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

export default function BatchesListPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const orgId = auth.activeOrgId;
  const canReadSites = usePermission("site.read");
  const canReadProducts = usePermission("product.read");
  const canReadDocs = usePermission("document.read");
  const canCreateBatch = usePermission("batch.create");

  const initialProductId = searchParams.get("product_id") || "";

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [qFilter, setQFilter] = useState("");
  const [batchNumberFilter, setBatchNumberFilter] = useState("");
  const [siteFilter, setSiteFilter] = useState("");
  const [productFilter, setProductFilter] = useState(initialProductId);
  const [statusFilter, setStatusFilter] = useState("");
  const [qrStatusFilter, setQrStatusFilter] = useState("");

  const [sites, setSites] = useState([]);
  const [products, setProducts] = useState([]);
  const [docs, setDocs] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Create Batch modal
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [form, setForm] = useState({
    site_id: "",
    product_id: initialProductId,
    batch_number: "",
    manufacturing_order_no: "",
    manufacturing_date: "",
    expiry_date: "",
    batch_size_value: "",
    batch_size_unit: "TABLETS",
    packaging_configuration: "",
    primary_document_id: "",
    initial_status: "PLANNED",
    reason: "",
  });

  useEffect(() => {
    if (!canReadSites || !orgId) {
      setSites([]);
      return;
    }
    let cancelled = false;
    listSites(orgId, { page: 1, page_size: 50 })
      .then((res) => {
        if (!cancelled) setSites(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadSites, orgId]);

  useEffect(() => {
    if (!canReadProducts) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    listProducts({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setProducts(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadProducts]);

  useEffect(() => {
    if (!canReadDocs || !createOpen) return;
    let cancelled = false;
    listDocuments({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setDocs(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadDocs, createOpen]);

  const siteMap = useMemo(() => {
    const map = {};
    sites.forEach((s) => {
      map[s.id] = `${s.site_code} · ${s.site_name}`;
    });
    return map;
  }, [sites]);

  const productMap = useMemo(() => {
    const map = {};
    products.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [products]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listBatches({
        site_id: siteFilter || undefined,
        product_id: productFilter.trim() || undefined,
        batch_status: statusFilter || undefined,
        quality_review_status: qrStatusFilter || undefined,
        batch_number: batchNumberFilter.trim() || undefined,
        q: qFilter.trim() || undefined,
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
  }, [
    siteFilter,
    productFilter,
    statusFilter,
    qrStatusFilter,
    batchNumberFilter,
    qFilter,
    page,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setQFilter("");
    setBatchNumberFilter("");
    setSiteFilter("");
    setProductFilter("");
    setStatusFilter("");
    setQrStatusFilter("");
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const openCreateModal = () => {
    const defaultSite = sites[0]?.id || "";
    setForm({
      site_id: siteFilter || defaultSite,
      product_id: productFilter || "",
      batch_number: "",
      manufacturing_order_no: "",
      manufacturing_date: "",
      expiry_date: "",
      batch_size_value: "",
      batch_size_unit: "TABLETS",
      packaging_configuration: "",
      primary_document_id: "",
      initial_status: "PLANNED",
      reason: "",
    });
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);

    if (!form.site_id.trim()) {
      setCreateError("Site is required.");
      return;
    }
    if (!form.product_id.trim()) {
      setCreateError("Product is required.");
      return;
    }
    if (form.batch_number.trim().length < 2) {
      setCreateError("Batch number must be at least 2 characters.");
      return;
    }
    if (!form.manufacturing_date || !form.expiry_date) {
      setCreateError("Manufacturing date and expiry date are required.");
      return;
    }
    if (form.expiry_date <= form.manufacturing_date) {
      setCreateError("Expiry date must be strictly after manufacturing date.");
      return;
    }
    if (!(Number(form.batch_size_value) > 0)) {
      setCreateError("Batch size value must be greater than 0.");
      return;
    }
    if (!form.batch_size_unit.trim()) {
      setCreateError("Batch size unit is required.");
      return;
    }

    setCreating(true);
    try {
      const created = await createBatch({
        site_id: form.site_id.trim(),
        product_id: form.product_id.trim(),
        batch_number: form.batch_number.trim(),
        manufacturing_order_no: form.manufacturing_order_no.trim() || null,
        manufacturing_date: form.manufacturing_date,
        expiry_date: form.expiry_date,
        batch_size_value: Number(form.batch_size_value),
        batch_size_unit: form.batch_size_unit.trim(),
        packaging_configuration: form.packaging_configuration.trim() || null,
        primary_document_id: form.primary_document_id.trim() || null,
        initial_status: form.initial_status,
        reason: form.reason.trim() || null,
      });
      toast.success(`Batch ${created.batch_number} created.`);
      setCreateOpen(false);
      await load();
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
    }
  };

  const columns = [
    {
      key: "batch_number",
      label: "Batch #",
      render: (row) => (
        <div>
          <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>{row.batch_number}</span>
          {row.manufacturing_order_no && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              MO: {row.manufacturing_order_no}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "product_id",
      label: "Product",
      render: (row) => {
        const prod = productMap[row.product_id];
        if (prod) {
          return (
            <div>
              <strong>{prod.product_code}</strong>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>
                {prod.generic_name}
              </div>
            </div>
          );
        }
        return <span className="qms-muted">{row.product_id.slice(0, 8)}…</span>;
      },
    },
    {
      key: "site_id",
      label: "Site",
      render: (row) => siteMap[row.site_id] || `${row.site_id.slice(0, 8)}…`,
    },
    {
      key: "manufacturing_date",
      label: "Mfg / Expiry",
      render: (row) => (
        <div>
          <div>Mfg: {row.manufacturing_date}</div>
          <div className="qms-muted" style={{ fontSize: 11.5 }}>
            Exp: {row.expiry_date}
          </div>
        </div>
      ),
    },
    {
      key: "batch_size_value",
      label: "Size / Yield",
      render: (row) => (
        <div>
          <span>
            {row.batch_size_value} {row.batch_size_unit}
          </span>
          {row.actual_yield_value != null && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              Yield: {row.actual_yield_value} {row.batch_size_unit}
            </div>
          )}
        </div>
      ),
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
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">Manufacturing & Release Control</div>
          <h1>Batches</h1>
          <p>
            Track manufacturing batches, operational lifecycle, material consumption, QA
            disposition, genealogy, and forward/backward traceability.
          </p>
        </div>
        <PermissionGate permission="batch.create">
          <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateModal}>
            + Create Batch
          </button>
        </PermissionGate>
      </div>

      <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            gap: 12,
            alignItems: "end",
          }}
        >
          <div className="qms-field">
            <label htmlFor="batch-q">Search</label>
            <input
              id="batch-q"
              className="qms-input"
              value={qFilter}
              onChange={(e) => {
                setQFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Batch #, MO #, packaging..."
            />
          </div>

          <div className="qms-field">
            <label htmlFor="batch-num">Exact Batch #</label>
            <input
              id="batch-num"
              className="qms-input"
              value={batchNumberFilter}
              onChange={(e) => {
                setBatchNumberFilter(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. PCM-2026-001"
            />
          </div>

          {canReadProducts && (
            <div className="qms-field">
              <label htmlFor="batch-prod">Product</label>
              <select
                id="batch-prod"
                className="qms-select"
                value={productFilter}
                onChange={(e) => {
                  setProductFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.product_code} · {p.generic_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {canReadSites && (
            <div className="qms-field">
              <label htmlFor="batch-site">Site</label>
              <select
                id="batch-site"
                className="qms-select"
                value={siteFilter}
                onChange={(e) => {
                  setSiteFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.site_code} · {s.site_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="qms-field">
            <label htmlFor="batch-status">Batch Status</label>
            <select
              id="batch-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {BATCH_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div className="qms-field">
            <label htmlFor="batch-qr">QA Review</label>
            <select
              id="batch-qr"
              className="qms-select"
              value={qrStatusFilter}
              onChange={(e) => {
                setQrStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All QA Statuses</option>
              {QUALITY_REVIEW_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      <div className="qms-card">
        <DataTable
          columns={columns}
          data={items}
          total={total}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          loading={loading}
          emptyTitle="No batches found"
          emptyDescription={
            canCreateBatch
              ? "No batches match the current filters. Create a batch to get started."
              : "No batches match the current filters."
          }
          onRowClick={(row) => navigate(`/batches/${row.id}`)}
        />
      </div>

      {/* Create Batch Modal */}
      {createOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(680px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleCreateSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Create Manufacturing Batch</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={createError} onDismiss={() => setCreateError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Site *</label>
                {canReadSites ? (
                  <select
                    className="qms-select"
                    value={form.site_id}
                    onChange={(e) => setForm({ ...form, site_id: e.target.value })}
                    required
                  >
                    <option value="">Select site...</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_code} · {s.site_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={form.site_id}
                    onChange={(e) => setForm({ ...form, site_id: e.target.value })}
                    placeholder="Site UUID"
                    required
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Product *</label>
                {canReadProducts ? (
                  <select
                    className="qms-select"
                    value={form.product_id}
                    onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                    required
                  >
                    <option value="">Select product...</option>
                    {products.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={
                          p.product_status === "BLOCKED" || p.product_status === "DISCONTINUED"
                        }
                      >
                        {p.product_code} · {p.generic_name} ({p.product_status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={form.product_id}
                    onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                    placeholder="Product UUID"
                    required
                  />
                )}
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Batch Number *</label>
                <input
                  className="qms-input"
                  value={form.batch_number}
                  onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
                  placeholder="e.g. PCM-2026-003"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Mfg Order #</label>
                <input
                  className="qms-input"
                  value={form.manufacturing_order_no}
                  onChange={(e) => setForm({ ...form, manufacturing_order_no: e.target.value })}
                  placeholder="Optional MO #"
                />
              </div>
              <div className="qms-field">
                <label>Initial Status *</label>
                <select
                  className="qms-select"
                  value={form.initial_status}
                  onChange={(e) => setForm({ ...form, initial_status: e.target.value })}
                >
                  <option value="PLANNED">Planned</option>
                  <option value="IN_PROCESS">In Process</option>
                </select>
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Manufacturing Date *</label>
                <input
                  type="date"
                  className="qms-input"
                  value={form.manufacturing_date}
                  onChange={(e) => setForm({ ...form, manufacturing_date: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label>Expiry Date * (strictly after Mfg Date)</label>
                <input
                  type="date"
                  className="qms-input"
                  value={form.expiry_date}
                  onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Batch Size Value *</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={form.batch_size_value}
                  onChange={(e) => setForm({ ...form, batch_size_value: e.target.value })}
                  placeholder="e.g. 100000"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Batch Size Unit *</label>
                <input
                  className="qms-input"
                  value={form.batch_size_unit}
                  onChange={(e) => setForm({ ...form, batch_size_unit: e.target.value })}
                  placeholder="e.g. TABLETS, KG"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Packaging Config</label>
                <input
                  className="qms-input"
                  value={form.packaging_configuration}
                  onChange={(e) =>
                    setForm({ ...form, packaging_configuration: e.target.value })
                  }
                  placeholder="e.g. 10x10 Blister"
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Primary BMR Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={form.primary_document_id}
                    onChange={(e) => setForm({ ...form, primary_document_id: e.target.value })}
                  >
                    <option value="">None</option>
                    {docs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.document_code ? `${d.document_code} · ` : ""}
                        {d.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={form.primary_document_id}
                    onChange={(e) => setForm({ ...form, primary_document_id: e.target.value })}
                    placeholder="Optional Document UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Creation Rationale</label>
                <input
                  className="qms-input"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Optional creation note"
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creating}>
                {creating ? "Creating..." : "Create Batch"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
