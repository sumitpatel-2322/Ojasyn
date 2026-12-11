import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  createProduct,
  listDocuments,
  listProducts,
  listSites,
} from "../../api/catalogBatches";
import { formatEnumLabel, PRODUCT_STATUS } from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return iso;
  }
}

const INITIAL_FORM = {
  product_code: "",
  generic_name: "",
  brand_name: "",
  dosage_form: "TABLET",
  strength_value: "",
  strength_unit: "",
  route_of_administration: "",
  product_category: "",
  therapeutic_class: "",
  manufacturer_name: "",
  pack_description: "",
  shelf_life_months: "",
  storage_conditions: "",
  site_id: "",
  specification_document_id: "",
};

export default function ProductsListPage() {
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const orgId = auth.activeOrgId;
  const canReadSites = usePermission("site.read");
  const canReadDocs = usePermission("document.read");
  const canManage = usePermission("product.manage");

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [siteFilter, setSiteFilter] = useState("");

  const [sites, setSites] = useState([]);
  const [docs, setDocs] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);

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
      .catch(() => {
        if (!cancelled) setSites([]);
      });
    return () => {
      cancelled = true;
    };
  }, [canReadSites, orgId]);

  useEffect(() => {
    if (!canReadDocs || !createOpen) return;
    let cancelled = false;
    listDocuments({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setDocs(res.items || []);
      })
      .catch(() => {
        if (!cancelled) setDocs([]);
      });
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

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listProducts({
        status: statusFilter || undefined,
        site_id: siteFilter || undefined,
        search: search.trim() || undefined,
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
  }, [statusFilter, siteFilter, search, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("");
    setSiteFilter("");
    setPage(1);
  };

  const openCreateModal = () => {
    setForm(INITIAL_FORM);
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);

    if (form.product_code.trim().length < 2) {
      setCreateError("Product code must be at least 2 characters.");
      return;
    }
    if (form.generic_name.trim().length < 2) {
      setCreateError("Generic name must be at least 2 characters.");
      return;
    }
    if (form.dosage_form.trim().length < 2) {
      setCreateError("Dosage form must be at least 2 characters.");
      return;
    }
    if (form.strength_value !== "" && Number(form.strength_value) <= 0) {
      setCreateError("Strength value must be greater than 0.");
      return;
    }
    if (form.shelf_life_months !== "" && Number(form.shelf_life_months) < 1) {
      setCreateError("Shelf life must be at least 1 month.");
      return;
    }

    setCreating(true);
    try {
      const payload = {
        site_id: form.site_id.trim() || null,
        product_code: form.product_code.trim().toUpperCase(),
        brand_name: form.brand_name.trim() || null,
        generic_name: form.generic_name.trim(),
        product_category: form.product_category.trim() || null,
        dosage_form: form.dosage_form.trim().toUpperCase(),
        strength_value: form.strength_value !== "" ? Number(form.strength_value) : null,
        strength_unit: form.strength_unit.trim() ? form.strength_unit.trim().toUpperCase() : null,
        route_of_administration: form.route_of_administration.trim() || null,
        manufacturer_name: form.manufacturer_name.trim() || null,
        pack_description: form.pack_description.trim() || null,
        therapeutic_class: form.therapeutic_class.trim() || null,
        shelf_life_months:
          form.shelf_life_months !== "" ? parseInt(form.shelf_life_months, 10) : null,
        storage_conditions: form.storage_conditions.trim() || null,
        specification_document_id: form.specification_document_id.trim() || null,
      };
      const created = await createProduct(payload);
      toast.success(`Product ${created.product_code} created.`);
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
      key: "product_code",
      label: "Product Code",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>{row.product_code}</span>
      ),
    },
    {
      key: "generic_name",
      label: "Product Name",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.generic_name}</div>
          {row.brand_name && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              Brand: {row.brand_name}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "dosage_form",
      label: "Dosage & Strength",
      render: (row) => (
        <span>
          {row.dosage_form}
          {row.strength_value
            ? ` · ${row.strength_value}${row.strength_unit ? ` ${row.strength_unit}` : ""}`
            : ""}
        </span>
      ),
    },
    {
      key: "site_id",
      label: "Site Scope",
      render: (row) =>
        row.site_id ? siteMap[row.site_id] || `${row.site_id.slice(0, 8)}…` : "Org-Wide",
    },
    {
      key: "version_number",
      label: "Version",
      render: (row) => <span>v{row.version_number}</span>,
    },
    {
      key: "product_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.product_status} />,
    },
    {
      key: "updated_at",
      label: "Updated",
      render: (row) => <span className="qms-muted">{formatDate(row.updated_at)}</span>,
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">Catalog & Master Specifications</div>
          <h1>Products</h1>
          <p>
            Manage pharmaceutical product specifications, regulatory authorizations, and bills of
            materials.
          </p>
        </div>
        <PermissionGate permission="product.manage">
          <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateModal}>
            + Create Product
          </button>
        </PermissionGate>
      </div>

      <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

      <div className="qms-card">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
            alignItems: "end",
          }}
        >
          <div className="qms-field">
            <label htmlFor="prod-search">Search</label>
            <input
              id="prod-search"
              className="qms-input"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Code, generic or brand name..."
            />
          </div>

          <div className="qms-field">
            <label htmlFor="prod-status">Status</label>
            <select
              id="prod-status"
              className="qms-select"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {PRODUCT_STATUS.map((s) => (
                <option key={s} value={s}>
                  {formatEnumLabel(s)}
                </option>
              ))}
            </select>
          </div>

          {canReadSites && (
            <div className="qms-field">
              <label htmlFor="prod-site">Site</label>
              <select
                id="prod-site"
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

          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="qms-btn qms-btn-secondary" onClick={handleResetFilters}>
              Reset Filters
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
          emptyTitle="No products found"
          emptyDescription={
            canManage
              ? "No products match the current filters. Create a product to get started."
              : "No products match the current filters."
          }
          onRowClick={(row) => navigate(`/products/${row.id}`)}
        />
      </div>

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
              <h3 style={{ margin: 0 }}>Create Product</h3>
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
                <label>Product Code *</label>
                <input
                  className="qms-input"
                  value={form.product_code}
                  onChange={(e) => setForm({ ...form, product_code: e.target.value })}
                  placeholder="e.g. PROD-PCM-500"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Dosage Form *</label>
                <input
                  className="qms-input"
                  value={form.dosage_form}
                  onChange={(e) => setForm({ ...form, dosage_form: e.target.value })}
                  placeholder="e.g. TABLET, CAPSULE"
                  required
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Generic Name *</label>
                <input
                  className="qms-input"
                  value={form.generic_name}
                  onChange={(e) => setForm({ ...form, generic_name: e.target.value })}
                  placeholder="e.g. Paracetamol 500 mg Tablets"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Brand Name</label>
                <input
                  className="qms-input"
                  value={form.brand_name}
                  onChange={(e) => setForm({ ...form, brand_name: e.target.value })}
                  placeholder="Optional brand name"
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Strength Value</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={form.strength_value}
                  onChange={(e) => setForm({ ...form, strength_value: e.target.value })}
                  placeholder="e.g. 500"
                />
              </div>
              <div className="qms-field">
                <label>Strength Unit</label>
                <input
                  className="qms-input"
                  value={form.strength_unit}
                  onChange={(e) => setForm({ ...form, strength_unit: e.target.value })}
                  placeholder="e.g. MG"
                />
              </div>
              <div className="qms-field">
                <label>Shelf Life (Months)</label>
                <input
                  type="number"
                  min="1"
                  className="qms-input"
                  value={form.shelf_life_months}
                  onChange={(e) => setForm({ ...form, shelf_life_months: e.target.value })}
                  placeholder="e.g. 36"
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Route of Administration</label>
                <input
                  className="qms-input"
                  value={form.route_of_administration}
                  onChange={(e) => setForm({ ...form, route_of_administration: e.target.value })}
                  placeholder="e.g. ORAL"
                />
              </div>
              <div className="qms-field">
                <label>Product Category</label>
                <input
                  className="qms-input"
                  value={form.product_category}
                  onChange={(e) => setForm({ ...form, product_category: e.target.value })}
                  placeholder="e.g. FDF, ANALGESIC"
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Therapeutic Class</label>
                <input
                  className="qms-input"
                  value={form.therapeutic_class}
                  onChange={(e) => setForm({ ...form, therapeutic_class: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Manufacturer Name</label>
                <input
                  className="qms-input"
                  value={form.manufacturer_name}
                  onChange={(e) => setForm({ ...form, manufacturer_name: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Pack Description</label>
                <input
                  className="qms-input"
                  value={form.pack_description}
                  onChange={(e) => setForm({ ...form, pack_description: e.target.value })}
                  placeholder="e.g. 10x10 Alu-PVC Blister"
                />
              </div>
              <div className="qms-field">
                <label>Storage Conditions</label>
                <input
                  className="qms-input"
                  value={form.storage_conditions}
                  onChange={(e) => setForm({ ...form, storage_conditions: e.target.value })}
                  placeholder="e.g. Store below 25°C"
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Site (Optional)</label>
                {canReadSites ? (
                  <select
                    className="qms-select"
                    value={form.site_id}
                    onChange={(e) => setForm({ ...form, site_id: e.target.value })}
                  >
                    <option value="">Organization-Wide</option>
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
                    placeholder="Optional Site UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Specification Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={form.specification_document_id}
                    onChange={(e) =>
                      setForm({ ...form, specification_document_id: e.target.value })
                    }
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
                    value={form.specification_document_id}
                    onChange={(e) =>
                      setForm({ ...form, specification_document_id: e.target.value })
                    }
                    placeholder="Optional Document UUID"
                  />
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creating}>
                {creating ? "Creating..." : "Create Product"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
