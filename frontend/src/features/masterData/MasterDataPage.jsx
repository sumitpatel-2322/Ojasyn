import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import {
  createReferenceValue,
  createUnitOfMeasure,
  listReferenceValues,
  listUnitsOfMeasure,
} from "../../api/docsSops";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import { usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function MasterDataPage() {
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const isSuperAdmin = auth.user?.platform_role === "PLATFORM_SUPER_ADMIN";
  const canManageTenantMasterData = usePermission("master_data.manage_tenant");
  const canManageGlobalMasterData = usePermission("master_data.manage_global");

  const canAddRefValue = canManageTenantMasterData || isSuperAdmin;
  const canAddUom = isSuperAdmin || canManageGlobalMasterData;
  const skipOrgHeader = isSuperAdmin && !auth.activeOrgId;

  const [activeTab, setActiveTab] = useState("reference_values");

  // --- Reference Values state ---
  const [refItems, setRefItems] = useState([]);
  const [refTotal, setRefTotal] = useState(0);
  const [refPage, setRefPage] = useState(1);
  const refPageSize = 25;
  const [refCategoryFilter, setRefCategoryFilter] = useState("");
  const [refActiveOnly, setRefActiveOnly] = useState(true);
  const [refLoading, setRefLoading] = useState(true);
  const [refError, setRefError] = useState(null);

  // Add Reference Value modal
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [creatingRef, setCreatingRef] = useState(false);
  const [refCreateError, setRefCreateError] = useState(null);
  const [refForm, setRefForm] = useState({
    category_code: "",
    code: "",
    display_name: "",
    description: "",
    sort_order: 0,
    is_active: true,
    is_global: false,
  });

  // --- Units of Measure state ---
  const [uomItems, setUomItems] = useState([]);
  const [uomTotal, setUomTotal] = useState(0);
  const [uomPage, setUomPage] = useState(1);
  const uomPageSize = 25;
  const [uomDimensionFilter, setUomDimensionFilter] = useState("");
  const [uomActiveOnly, setUomActiveOnly] = useState(true);
  const [uomLoading, setUomLoading] = useState(true);
  const [uomError, setUomError] = useState(null);

  // Add Unit of Measure modal
  const [uomModalOpen, setUomModalOpen] = useState(false);
  const [creatingUom, setCreatingUom] = useState(false);
  const [uomCreateError, setUomCreateError] = useState(null);
  const [uomForm, setUomForm] = useState({
    unit_code: "",
    unit_name: "",
    symbol: "",
    dimension: "",
    base_unit_code: "",
    conversion_factor: "1.000000",
    is_active: true,
  });

  const loadReferenceValues = useCallback(async () => {
    setRefLoading(true);
    setRefError(null);
    try {
      const res = await listReferenceValues(
        {
          category_code: refCategoryFilter.trim() || undefined,
          active_only: refActiveOnly,
          page: refPage,
          page_size: refPageSize,
        },
        { skipOrgHeader }
      );
      setRefItems(res.items || []);
      setRefTotal(res.total || 0);
    } catch (err) {
      setRefError(err);
    } finally {
      setRefLoading(false);
    }
  }, [refCategoryFilter, refActiveOnly, refPage, skipOrgHeader]);

  const loadUoms = useCallback(async () => {
    setUomLoading(true);
    setUomError(null);
    try {
      const res = await listUnitsOfMeasure(
        {
          dimension: uomDimensionFilter.trim() || undefined,
          active_only: uomActiveOnly,
          page: uomPage,
          page_size: uomPageSize,
        },
        { skipOrgHeader }
      );
      setUomItems(res.items || []);
      setUomTotal(res.total || 0);
    } catch (err) {
      setUomError(err);
    } finally {
      setUomLoading(false);
    }
  }, [uomDimensionFilter, uomActiveOnly, uomPage, skipOrgHeader]);

  useEffect(() => {
    loadReferenceValues();
  }, [loadReferenceValues]);

  useEffect(() => {
    loadUoms();
  }, [loadUoms]);

  const openRefModal = () => {
    setRefForm({
      category_code: refCategoryFilter.trim().toUpperCase(),
      code: "",
      display_name: "",
      description: "",
      sort_order: 0,
      is_active: true,
      is_global: isSuperAdmin && !auth.activeOrgId ? true : false,
    });
    setRefCreateError(null);
    setRefModalOpen(true);
  };

  const handleCreateRefSubmit = async (e) => {
    e.preventDefault();
    setRefCreateError(null);

    if (refForm.category_code.trim().length < 2) {
      setRefCreateError("Category code must be at least 2 characters.");
      return;
    }
    if (!refForm.code.trim()) {
      setRefCreateError("Code is required.");
      return;
    }
    if (!refForm.display_name.trim()) {
      setRefCreateError("Display name is required.");
      return;
    }

    const isGlobal = isSuperAdmin && !auth.activeOrgId ? true : Boolean(refForm.is_global);
    setCreatingRef(true);
    try {
      const created = await createReferenceValue(
        {
          category_code: refForm.category_code.trim().toUpperCase(),
          code: refForm.code.trim().toUpperCase(),
          display_name: refForm.display_name.trim(),
          description: refForm.description.trim() || null,
          sort_order: Number(refForm.sort_order) || 0,
          is_active: Boolean(refForm.is_active),
          is_global: isGlobal,
        },
        { skipOrgHeader: skipOrgHeader || isGlobal }
      );
      toast.success(`Reference value ${created.category_code}:${created.code} created.`);
      setRefModalOpen(false);
      await loadReferenceValues();
    } catch (err) {
      setRefCreateError(err);
    } finally {
      setCreatingRef(false);
    }
  };

  const openUomModal = () => {
    setUomForm({
      unit_code: "",
      unit_name: "",
      symbol: "",
      dimension: uomDimensionFilter.trim().toUpperCase(),
      base_unit_code: "",
      conversion_factor: "1.000000",
      is_active: true,
    });
    setUomCreateError(null);
    setUomModalOpen(true);
  };

  const handleCreateUomSubmit = async (e) => {
    e.preventDefault();
    setUomCreateError(null);

    if (!uomForm.unit_code.trim() || !uomForm.unit_name.trim() || !uomForm.symbol.trim()) {
      setUomCreateError("Unit code, unit name, and symbol are required.");
      return;
    }
    if (uomForm.dimension.trim().length < 2) {
      setUomCreateError("Dimension must be at least 2 characters.");
      return;
    }
    const factor = Number(uomForm.conversion_factor);
    if (!Number.isFinite(factor) || factor <= 0) {
      setUomCreateError("Conversion factor must be a positive number.");
      return;
    }

    setCreatingUom(true);
    try {
      const created = await createUnitOfMeasure(
        {
          unit_code: uomForm.unit_code.trim().toUpperCase(),
          unit_name: uomForm.unit_name.trim(),
          symbol: uomForm.symbol.trim(),
          dimension: uomForm.dimension.trim().toUpperCase(),
          base_unit_code: uomForm.base_unit_code.trim()
            ? uomForm.base_unit_code.trim().toUpperCase()
            : null,
          conversion_factor: factor,
          is_active: Boolean(uomForm.is_active),
        },
        { skipOrgHeader: true }
      );
      toast.success(`Unit of measure ${created.unit_code} (${created.symbol}) created.`);
      setUomModalOpen(false);
      await loadUoms();
    } catch (err) {
      setUomCreateError(err);
    } finally {
      setCreatingUom(false);
    }
  };

  const refColumns = [
    {
      key: "category_code",
      label: "Category",
      render: (row) => (
        <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--c-d0bdff)" }}>
          {row.category_code}
        </span>
      ),
    },
    {
      key: "code",
      label: "Code",
      render: (row) => <span style={{ fontFamily: "monospace" }}>{row.code}</span>,
    },
    {
      key: "display_name",
      label: "Display Name",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.display_name}</div>
          {row.description && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              {row.description}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "scope",
      label: "Scope",
      render: (row) => (
        <span
          className={`qms-badge ${
            row.organization_id ? "qms-badge-info" : "qms-badge-purple"
          }`}
        >
          {row.organization_id ? "Tenant" : "Global"}
        </span>
      ),
    },
    {
      key: "sort_order",
      label: "Order",
      render: (row) => <span className="qms-muted">{row.sort_order}</span>,
    },
    {
      key: "is_active",
      label: "Status",
      render: (row) => (
        <StatusBadge
          status={row.is_active ? "ACTIVE" : "INACTIVE"}
          label={row.is_active ? "Active" : "Inactive"}
        />
      ),
    },
    {
      key: "updated_at",
      label: "Updated",
      render: (row) => <span className="qms-muted">{formatDate(row.updated_at)}</span>,
    },
  ];

  const uomColumns = [
    {
      key: "unit_code",
      label: "Unit Code",
      render: (row) => (
        <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--c-d0bdff)" }}>
          {row.unit_code}
        </span>
      ),
    },
    {
      key: "unit_name",
      label: "Name",
      render: (row) => <span style={{ fontWeight: 600 }}>{row.unit_name}</span>,
    },
    {
      key: "symbol",
      label: "Symbol",
      render: (row) => <span className="qms-badge qms-badge-neutral">{row.symbol}</span>,
    },
    {
      key: "dimension",
      label: "Dimension",
      render: (row) => <span style={{ fontFamily: "monospace" }}>{row.dimension}</span>,
    },
    {
      key: "conversion",
      label: "Base / Factor",
      render: (row) => (
        <span className="qms-muted">
          {row.base_unit_code ? `${row.conversion_factor} × ${row.base_unit_code}` : "Base unit (1.0)"}
        </span>
      ),
    },
    {
      key: "is_active",
      label: "Status",
      render: (row) => (
        <StatusBadge
          status={row.is_active ? "ACTIVE" : "INACTIVE"}
          label={row.is_active ? "Active" : "Inactive"}
        />
      ),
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
          <div className="qms-eyebrow">CONTROLLED TAXONOMIES & CATALOGS</div>
          <h1>Master Data</h1>
          <p>
            Manage controlled reference value taxonomies (global and tenant overrides) and standardized units of measure.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {activeTab === "reference_values" && canAddRefValue && (
            <button type="button" className="qms-btn qms-btn-primary" onClick={openRefModal}>
              + Add Reference Value
            </button>
          )}
          {activeTab === "units_of_measure" && canAddUom && (
            <button type="button" className="qms-btn qms-btn-primary" onClick={openUomModal}>
              + Add Unit of Measure
            </button>
          )}
        </div>
      </div>

      <div className="qms-tabs">
        <button
          type="button"
          className={`qms-tab ${activeTab === "reference_values" ? "active" : ""}`}
          onClick={() => setActiveTab("reference_values")}
        >
          Reference Values ({refTotal})
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "units_of_measure" ? "active" : ""}`}
          onClick={() => setActiveTab("units_of_measure")}
        >
          Units of Measure ({uomTotal})
        </button>
      </div>

      {activeTab === "reference_values" && (
        <>
          <ErrorBanner
            error={refError}
            onReload={loadReferenceValues}
            onDismiss={() => setRefError(null)}
          />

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
              <div className="qms-field" style={{ minWidth: 220, flex: "1.3 1 220px" }}>
                <label htmlFor="ref-filter-category">Category Code</label>
                <input
                  id="ref-filter-category"
                  className="qms-input"
                  value={refCategoryFilter}
                  onChange={(e) => {
                    setRefCategoryFilter(e.target.value);
                    setRefPage(1);
                  }}
                  placeholder="e.g. LICENSE_TYPE, DEFECT_CATEGORY"
                />
              </div>

              <div className="qms-field" style={{ minWidth: 170, flex: "1 1 170px" }}>
                <label htmlFor="ref-filter-active">Active Status</label>
                <select
                  id="ref-filter-active"
                  className="qms-select"
                  value={refActiveOnly ? "true" : "false"}
                  onChange={(e) => {
                    setRefActiveOnly(e.target.value === "true");
                    setRefPage(1);
                  }}
                >
                  <option value="true">Active Only</option>
                  <option value="false">All (Include Inactive)</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="qms-btn"
                  onClick={() => {
                    setRefCategoryFilter("");
                    setRefActiveOnly(true);
                    setRefPage(1);
                  }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="qms-btn qms-btn-secondary"
                  onClick={loadReferenceValues}
                >
                  ↻ Refresh
                </button>
              </div>
            </div>

            <DataTable
              columns={refColumns}
              data={refItems}
              total={refTotal}
              page={refPage}
              pageSize={refPageSize}
              onPageChange={setRefPage}
              loading={refLoading}
              emptyTitle="No reference values found"
              emptyDescription="No reference values match the selected category or status filter."
            />
          </div>
        </>
      )}

      {activeTab === "units_of_measure" && (
        <>
          <ErrorBanner error={uomError} onReload={loadUoms} onDismiss={() => setUomError(null)} />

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
              <div className="qms-field" style={{ minWidth: 220, flex: "1.3 1 220px" }}>
                <label htmlFor="uom-filter-dimension">Dimension</label>
                <input
                  id="uom-filter-dimension"
                  className="qms-input"
                  value={uomDimensionFilter}
                  onChange={(e) => {
                    setUomDimensionFilter(e.target.value);
                    setUomPage(1);
                  }}
                  placeholder="e.g. MASS, TEMPERATURE, VOLUME"
                />
              </div>

              <div className="qms-field" style={{ minWidth: 170, flex: "1 1 170px" }}>
                <label htmlFor="uom-filter-active">Active Status</label>
                <select
                  id="uom-filter-active"
                  className="qms-select"
                  value={uomActiveOnly ? "true" : "false"}
                  onChange={(e) => {
                    setUomActiveOnly(e.target.value === "true");
                    setUomPage(1);
                  }}
                >
                  <option value="true">Active Only</option>
                  <option value="false">All (Include Inactive)</option>
                </select>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="qms-btn"
                  onClick={() => {
                    setUomDimensionFilter("");
                    setUomActiveOnly(true);
                    setUomPage(1);
                  }}
                >
                  Reset
                </button>
                <button type="button" className="qms-btn qms-btn-secondary" onClick={loadUoms}>
                  ↻ Refresh
                </button>
              </div>
            </div>

            <DataTable
              columns={uomColumns}
              data={uomItems}
              total={uomTotal}
              page={uomPage}
              pageSize={uomPageSize}
              onPageChange={setUomPage}
              loading={uomLoading}
              emptyTitle="No units of measure found"
              emptyDescription="No units of measure match the selected dimension or status filter."
            />
          </div>
        </>
      )}

      {/* Add Reference Value Modal */}
      {refModalOpen && canAddRefValue && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingRef) setRefModalOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-ref-title"
            onSubmit={handleCreateRefSubmit}
            style={{ width: "min(560px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="add-ref-title" style={{ margin: 0 }}>
                Add Reference Value
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setRefModalOpen(false)}
                disabled={creatingRef}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={refCreateError} onDismiss={() => setRefCreateError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="ref-create-cat">Category Code *</label>
                <input
                  id="ref-create-cat"
                  className="qms-input"
                  value={refForm.category_code}
                  onChange={(e) =>
                    setRefForm((f) => ({ ...f, category_code: e.target.value }))
                  }
                  placeholder="e.g. DEFECT_CATEGORY"
                  required
                  minLength={2}
                  maxLength={60}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="ref-create-code">Code *</label>
                <input
                  id="ref-create-code"
                  className="qms-input"
                  value={refForm.code}
                  onChange={(e) => setRefForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="e.g. SEAL_DEFECT"
                  required
                  maxLength={60}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="ref-create-name">Display Name *</label>
              <input
                id="ref-create-name"
                className="qms-input"
                value={refForm.display_name}
                onChange={(e) => setRefForm((f) => ({ ...f, display_name: e.target.value }))}
                placeholder="Human-readable label"
                required
                maxLength={150}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="ref-create-desc">Description</label>
              <textarea
                id="ref-create-desc"
                className="qms-textarea"
                rows={2}
                value={refForm.description}
                onChange={(e) => setRefForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Optional description..."
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="ref-create-order">Sort Order</label>
                <input
                  id="ref-create-order"
                  type="number"
                  min={0}
                  className="qms-input"
                  value={refForm.sort_order}
                  onChange={(e) => setRefForm((f) => ({ ...f, sort_order: e.target.value }))}
                />
              </div>

              <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={refForm.is_active}
                    onChange={(e) =>
                      setRefForm((f) => ({ ...f, is_active: e.target.checked }))
                    }
                  />
                  Active
                </label>

                {isSuperAdmin && auth.activeOrgId && (
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={refForm.is_global}
                      onChange={(e) =>
                        setRefForm((f) => ({ ...f, is_global: e.target.checked }))
                      }
                    />
                    Global (platform-wide)
                  </label>
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setRefModalOpen(false)}
                disabled={creatingRef}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creatingRef}>
                {creatingRef ? "Saving..." : "Create Reference Value"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Unit of Measure Modal */}
      {uomModalOpen && canAddUom && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingUom) setUomModalOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-uom-title"
            onSubmit={handleCreateUomSubmit}
            style={{ width: "min(560px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="add-uom-title" style={{ margin: 0 }}>
                Add Global Unit of Measure
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setUomModalOpen(false)}
                disabled={creatingUom}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={uomCreateError} onDismiss={() => setUomCreateError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="uom-create-code">Unit Code *</label>
                <input
                  id="uom-create-code"
                  className="qms-input"
                  value={uomForm.unit_code}
                  onChange={(e) => setUomForm((f) => ({ ...f, unit_code: e.target.value }))}
                  placeholder="e.g. MG, DEG_C, ML"
                  required
                  maxLength={30}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="uom-create-symbol">Symbol *</label>
                <input
                  id="uom-create-symbol"
                  className="qms-input"
                  value={uomForm.symbol}
                  onChange={(e) => setUomForm((f) => ({ ...f, symbol: e.target.value }))}
                  placeholder="e.g. mg, °C, mL"
                  required
                  maxLength={20}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="uom-create-name">Unit Name *</label>
                <input
                  id="uom-create-name"
                  className="qms-input"
                  value={uomForm.unit_name}
                  onChange={(e) => setUomForm((f) => ({ ...f, unit_name: e.target.value }))}
                  placeholder="e.g. Milligram"
                  required
                  maxLength={100}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="uom-create-dimension">Dimension *</label>
                <input
                  id="uom-create-dimension"
                  className="qms-input"
                  value={uomForm.dimension}
                  onChange={(e) => setUomForm((f) => ({ ...f, dimension: e.target.value }))}
                  placeholder="e.g. MASS, TEMPERATURE"
                  required
                  minLength={2}
                  maxLength={40}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="uom-create-base">Base Unit Code (optional)</label>
                <input
                  id="uom-create-base"
                  className="qms-input"
                  value={uomForm.base_unit_code}
                  onChange={(e) => setUomForm((f) => ({ ...f, base_unit_code: e.target.value }))}
                  placeholder="e.g. KG"
                  maxLength={30}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="uom-create-factor">Conversion Factor *</label>
                <input
                  id="uom-create-factor"
                  type="number"
                  step="any"
                  min="0.000001"
                  className="qms-input"
                  value={uomForm.conversion_factor}
                  onChange={(e) =>
                    setUomForm((f) => ({ ...f, conversion_factor: e.target.value }))
                  }
                  required
                />
              </div>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={uomForm.is_active}
                onChange={(e) => setUomForm((f) => ({ ...f, is_active: e.target.checked }))}
              />
              Active
            </label>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setUomModalOpen(false)}
                disabled={creatingUom}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creatingUom}>
                {creatingUom ? "Saving..." : "Create Unit of Measure"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
