import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import {
  addProductAuthorization,
  addProductMaterial,
  changeProductStatus,
  getProduct,
  listDocuments,
  listMaterials,
  listProductAuthorizations,
  listProductMaterials,
  listSites,
  updateProduct,
} from "../../api/catalogBatches";
import { formatEnumLabel, REGULATORY_AUTH_STATUS } from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import ReasonDialog from "../../components/common/ReasonDialog";
import Spinner from "../../components/common/Spinner";
import StatusBadge from "../../components/common/StatusBadge";
import {
  PermissionGate,
  useAnyPermission,
  usePermission,
} from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const PRODUCT_STATUS_TRANSITIONS = {
  DRAFT: ["ACTIVE", "BLOCKED"],
  ACTIVE: ["BLOCKED", "DISCONTINUED"],
  BLOCKED: ["ACTIVE", "DISCONTINUED"],
  DISCONTINUED: [],
};

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function ProductDetailPage() {
  const { productId } = useParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const orgId = auth.activeOrgId;
  const canReadSites = usePermission("site.read");
  const canReadDocs = usePermission("document.read");
  const canReadMaterials = usePermission("material.read");
  const canReadBatches = usePermission("batch.read");
  const canManageProduct = usePermission("product.manage");
  const canManageBom = useAnyPermission(["product.manage", "mbr.manage"]);

  const [product, setProduct] = useState(null);
  const [authorizations, setAuthorizations] = useState([]);
  const [bomItems, setBomItems] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");

  const [sites, setSites] = useState([]);
  const [docs, setDocs] = useState([]);
  const [materials, setMaterials] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit Product modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null);

  // Status transition dialog
  const [statusOpen, setStatusOpen] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);

  // Add Authorization modal
  const [authOpen, setAuthOpen] = useState(false);
  const [authForm, setAuthForm] = useState({
    country_code: "",
    authorization_number: "",
    authorization_holder: "",
    issuing_authority: "",
    approved_on: "",
    valid_to: "",
    regulatory_status: "PENDING",
    evidence_document_id: "",
  });
  const [addingAuth, setAddingAuth] = useState(false);
  const [authError, setAuthError] = useState(null);

  // Add Material BOM modal
  const [bomOpen, setBomOpen] = useState(false);
  const [bomForm, setBomForm] = useState({
    material_id: "",
    quantity_per_unit: "",
    unit_code: "",
    function_role: "",
    is_critical_material: false,
    notes: "",
  });
  const [addingBom, setAddingBom] = useState(false);
  const [bomError, setBomError] = useState(null);

  const loadAll = useCallback(async () => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const [prod, auths, bom] = await Promise.all([
        getProduct(productId),
        listProductAuthorizations(productId),
        listProductMaterials(productId),
      ]);
      setProduct(prod);
      setAuthorizations(auths || []);
      setBomItems(bom || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!canReadSites || !orgId) return;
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
    if (!canReadDocs) return;
    let cancelled = false;
    listDocuments({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setDocs(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadDocs]);

  useEffect(() => {
    if (!canReadMaterials) return;
    let cancelled = false;
    listMaterials({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setMaterials(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadMaterials]);

  const siteMap = useMemo(() => {
    const map = {};
    sites.forEach((s) => {
      map[s.id] = `${s.site_code} · ${s.site_name}`;
    });
    return map;
  }, [sites]);

  const docMap = useMemo(() => {
    const map = {};
    docs.forEach((d) => {
      map[d.id] = `${d.document_code ? `${d.document_code} · ` : ""}${d.title}`;
    });
    return map;
  }, [docs]);

  const materialMap = useMemo(() => {
    const map = {};
    materials.forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [materials]);

  const statusDecisions = useMemo(() => {
    const allowed = PRODUCT_STATUS_TRANSITIONS[product?.product_status] || [];
    return allowed.map((s) => ({ value: s, label: formatEnumLabel(s) }));
  }, [product?.product_status]);

  const openEditModal = () => {
    if (!product) return;
    setEditForm({
      site_id: product.site_id || "",
      brand_name: product.brand_name || "",
      generic_name: product.generic_name || "",
      product_category: product.product_category || "",
      dosage_form: product.dosage_form || "",
      strength_value: product.strength_value != null ? String(product.strength_value) : "",
      strength_unit: product.strength_unit || "",
      route_of_administration: product.route_of_administration || "",
      manufacturer_name: product.manufacturer_name || "",
      pack_description: product.pack_description || "",
      therapeutic_class: product.therapeutic_class || "",
      shelf_life_months:
        product.shelf_life_months != null ? String(product.shelf_life_months) : "",
      storage_conditions: product.storage_conditions || "",
      specification_document_id: product.specification_document_id || "",
      reason: "",
    });
    setEditError(null);
    setEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!product) return;
    setEditError(null);

    if (editForm.generic_name.trim().length < 2) {
      setEditError("Generic name must be at least 2 characters.");
      return;
    }
    if (editForm.dosage_form.trim().length < 2) {
      setEditError("Dosage form must be at least 2 characters.");
      return;
    }
    if (editForm.strength_value !== "" && Number(editForm.strength_value) <= 0) {
      setEditError("Strength value must be greater than 0.");
      return;
    }
    if (editForm.shelf_life_months !== "" && Number(editForm.shelf_life_months) < 1) {
      setEditError("Shelf life must be at least 1 month.");
      return;
    }
    if (editForm.reason.trim().length < 3) {
      setEditError("Change rationale must be at least 3 characters.");
      return;
    }

    setSavingEdit(true);
    try {
      const payload = {
        row_version: product.row_version,
        site_id: editForm.site_id.trim() || null,
        brand_name: editForm.brand_name.trim() || null,
        generic_name: editForm.generic_name.trim(),
        product_category: editForm.product_category.trim() || null,
        dosage_form: editForm.dosage_form.trim().toUpperCase(),
        strength_value: editForm.strength_value !== "" ? Number(editForm.strength_value) : null,
        strength_unit: editForm.strength_unit.trim()
          ? editForm.strength_unit.trim().toUpperCase()
          : null,
        route_of_administration: editForm.route_of_administration.trim() || null,
        manufacturer_name: editForm.manufacturer_name.trim() || null,
        pack_description: editForm.pack_description.trim() || null,
        therapeutic_class: editForm.therapeutic_class.trim() || null,
        shelf_life_months:
          editForm.shelf_life_months !== "" ? parseInt(editForm.shelf_life_months, 10) : null,
        storage_conditions: editForm.storage_conditions.trim() || null,
        specification_document_id: editForm.specification_document_id.trim() || null,
        reason: editForm.reason.trim(),
      };
      const updated = await updateProduct(product.id, payload);
      setProduct(updated);
      toast.success(
        `Product ${updated.product_code} updated (v${updated.version_number}, row v${updated.row_version}).`
      );
      setEditOpen(false);
    } catch (err) {
      setEditError(err);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleStatusSubmit = async ({ reason, decision }) => {
    if (!product || !decision) return;
    setChangingStatus(true);
    setError(null);
    try {
      const updated = await changeProductStatus(product.id, {
        row_version: product.row_version,
        target_status: decision,
        reason,
      });
      setProduct(updated);
      toast.success(
        `Product ${updated.product_code} status changed to ${formatEnumLabel(
          updated.product_status
        )}.`
      );
      setStatusOpen(false);
    } catch (err) {
      setError(err);
      setStatusOpen(false);
    } finally {
      setChangingStatus(false);
    }
  };

  const openAuthModal = () => {
    setAuthForm({
      country_code: "",
      authorization_number: "",
      authorization_holder: "",
      issuing_authority: "",
      approved_on: "",
      valid_to: "",
      regulatory_status: "PENDING",
      evidence_document_id: "",
    });
    setAuthError(null);
    setAuthOpen(true);
  };

  const handleAddAuthorization = async (e) => {
    e.preventDefault();
    if (!product) return;
    setAuthError(null);

    const country = authForm.country_code.trim().toUpperCase();
    if (country.length !== 2) {
      setAuthError("Country code must be exactly 2 letters (ISO alpha-2, e.g. IN, US).");
      return;
    }
    if (authForm.authorization_number.trim().length < 2) {
      setAuthError("Authorization number must be at least 2 characters.");
      return;
    }
    if (
      authForm.approved_on &&
      authForm.valid_to &&
      authForm.valid_to < authForm.approved_on
    ) {
      setAuthError("Valid-to date cannot precede approved-on date.");
      return;
    }

    setAddingAuth(true);
    try {
      await addProductAuthorization(product.id, {
        country_code: country,
        authorization_number: authForm.authorization_number.trim(),
        authorization_holder: authForm.authorization_holder.trim() || null,
        issuing_authority: authForm.issuing_authority.trim() || null,
        approved_on: authForm.approved_on || null,
        valid_to: authForm.valid_to || null,
        regulatory_status: authForm.regulatory_status,
        evidence_document_id: authForm.evidence_document_id.trim() || null,
      });
      toast.success(`Authorization (${country}) added.`);
      setAuthOpen(false);
      await loadAll();
    } catch (err) {
      setAuthError(err);
    } finally {
      setAddingAuth(false);
    }
  };

  const openBomModal = () => {
    setBomForm({
      material_id: "",
      quantity_per_unit: "",
      unit_code: "",
      function_role: "",
      is_critical_material: false,
      notes: "",
    });
    setBomError(null);
    setBomOpen(true);
  };

  const handleSelectBomMaterial = (materialId) => {
    const selected = materialMap[materialId];
    setBomForm((prev) => ({
      ...prev,
      material_id: materialId,
      unit_code: selected?.default_unit_code || prev.unit_code,
    }));
  };

  const handleAddBomMaterial = async (e) => {
    e.preventDefault();
    if (!product) return;
    setBomError(null);

    if (!bomForm.material_id.trim()) {
      setBomError("Please select or enter a material.");
      return;
    }
    if (!(Number(bomForm.quantity_per_unit) > 0)) {
      setBomError("Quantity per unit must be greater than 0.");
      return;
    }
    if (!bomForm.unit_code.trim()) {
      setBomError("Unit code is required.");
      return;
    }

    setAddingBom(true);
    try {
      await addProductMaterial(product.id, {
        material_id: bomForm.material_id.trim(),
        quantity_per_unit: Number(bomForm.quantity_per_unit),
        unit_code: bomForm.unit_code.trim().toUpperCase(),
        function_role: bomForm.function_role.trim() || null,
        is_critical_material: Boolean(bomForm.is_critical_material),
        notes: bomForm.notes.trim() || null,
      });
      toast.success("Material linked to product BOM.");
      setBomOpen(false);
      await loadAll();
    } catch (err) {
      setBomError(err);
    } finally {
      setAddingBom(false);
    }
  };

  if (loading && !product) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading product details..." />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error} onReload={loadAll} />
        <Link to="/products" className="qms-btn qms-btn-secondary" style={{ alignSelf: "flex-start" }}>
          ← Back to Products
        </Link>
      </div>
    );
  }

  const authColumns = [
    {
      key: "country_code",
      label: "Country",
      render: (row) => <strong style={{ color: "var(--c-d0bdff)" }}>{row.country_code}</strong>,
    },
    { key: "authorization_number", label: "Authorization #" },
    { key: "authorization_holder", label: "Holder" },
    { key: "issuing_authority", label: "Issuing Authority" },
    { key: "approved_on", label: "Approved On" },
    { key: "valid_to", label: "Valid To" },
    {
      key: "regulatory_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.regulatory_status} />,
    },
  ];

  const bomColumns = [
    {
      key: "material_id",
      label: "Material",
      render: (row) => {
        const mat = materialMap[row.material_id];
        if (mat) {
          return (
            <div>
              <strong>{mat.material_code}</strong>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>
                {mat.material_name} ({formatEnumLabel(mat.material_type)})
              </div>
            </div>
          );
        }
        return <span className="qms-muted">{row.material_id}</span>;
      },
    },
    {
      key: "quantity_per_unit",
      label: "Qty / Unit",
      render: (row) => (
        <span>
          {row.quantity_per_unit} {row.unit_code}
        </span>
      ),
    },
    { key: "function_role", label: "Function Role" },
    {
      key: "is_critical_material",
      label: "Criticality",
      render: (row) =>
        row.is_critical_material ? (
          <StatusBadge status="CRITICAL" label="Critical" />
        ) : (
          <span className="qms-muted">Standard</span>
        ),
    },
    { key: "notes", label: "Notes" },
  ];

  return (
    <div className="qms-page-wrap">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Link to="/products" className="qms-btn qms-btn-sm qms-btn-secondary">
          ← Products
        </Link>
        <span className="qms-muted">/</span>
        <span className="qms-muted">{product.product_code}</span>
      </div>

      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">Product Master Record</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0 }}>{product.product_code}</h1>
            <StatusBadge status={product.product_status} />
            <span className="qms-badge qms-badge-info">Spec v{product.version_number}</span>
            <span className="qms-badge qms-badge-neutral">Row v{product.row_version}</span>
          </div>
          <p>
            {product.generic_name}
            {product.brand_name ? ` · Brand: ${product.brand_name}` : ""}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canReadBatches && (
            <Link to={`/batches?product_id=${product.id}`} className="qms-btn qms-btn-secondary">
              View Batches
            </Link>
          )}
          <PermissionGate permission="product.manage">
            <button type="button" className="qms-btn qms-btn-secondary" onClick={openEditModal}>
              Edit Product
            </button>
            {statusDecisions.length > 0 && (
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={() => setStatusOpen(true)}
              >
                Change Status
              </button>
            )}
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadAll} onDismiss={() => setError(null)} />

      <div className="qms-tabs">
        <button
          type="button"
          className={`qms-tab ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          Overview
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "authorizations" ? "active" : ""}`}
          onClick={() => setActiveTab("authorizations")}
        >
          Authorizations ({authorizations.length})
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "bom" ? "active" : ""}`}
          onClick={() => setActiveTab("bom")}
        >
          Material BOM ({bomItems.length})
        </button>
      </div>

      {activeTab === "overview" && (
        <div className="qms-card">
          <h3 style={{ marginBottom: 14 }}>Product Specification Details</h3>
          <div className="qms-grid-3">
            <div>
              <div className="qms-muted">Generic Name</div>
              <strong>{product.generic_name}</strong>
            </div>
            <div>
              <div className="qms-muted">Brand Name</div>
              <strong>{product.brand_name || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Dosage Form & Strength</div>
              <strong>
                {product.dosage_form}
                {product.strength_value
                  ? ` · ${product.strength_value} ${product.strength_unit || ""}`
                  : ""}
              </strong>
            </div>
            <div>
              <div className="qms-muted">Route of Administration</div>
              <strong>{product.route_of_administration || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Product Category</div>
              <strong>{product.product_category || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Therapeutic Class</div>
              <strong>{product.therapeutic_class || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Manufacturer Name</div>
              <strong>{product.manufacturer_name || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Pack Description</div>
              <strong>{product.pack_description || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Shelf Life</div>
              <strong>
                {product.shelf_life_months ? `${product.shelf_life_months} months` : "—"}
              </strong>
            </div>
            <div>
              <div className="qms-muted">Storage Conditions</div>
              <strong>{product.storage_conditions || "—"}</strong>
            </div>
            <div>
              <div className="qms-muted">Site Scope</div>
              <strong>
                {product.site_id
                  ? siteMap[product.site_id] || product.site_id
                  : "Organization-Wide"}
              </strong>
            </div>
            <div>
              <div className="qms-muted">Specification Document</div>
              <strong>
                {product.specification_document_id ? (
                  canReadDocs ? (
                    <Link
                      to={`/documents/${product.specification_document_id}`}
                      style={{ color: "var(--c-d0bdff)" }}
                    >
                      {docMap[product.specification_document_id] || product.specification_document_id}
                    </Link>
                  ) : (
                    product.specification_document_id
                  )
                ) : (
                  "—"
                )}
              </strong>
            </div>
            <div>
              <div className="qms-muted">Created At</div>
              <span>{formatDateTime(product.created_at)}</span>
            </div>
            <div>
              <div className="qms-muted">Updated At</div>
              <span>{formatDateTime(product.updated_at)}</span>
            </div>
          </div>

          {(product.composition_json || product.specifications_json) && (
            <div className="qms-grid-2" style={{ marginTop: 18 }}>
              {product.composition_json && (
                <div>
                  <div className="qms-muted" style={{ marginBottom: 6 }}>
                    Composition JSON
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 12,
                      borderRadius: 8,
                      background: "var(--c-0d1726)",
                      border: "1px solid var(--c-30415a)",
                      fontSize: 12,
                      overflowX: "auto",
                    }}
                  >
                    {JSON.stringify(product.composition_json, null, 2)}
                  </pre>
                </div>
              )}
              {product.specifications_json && (
                <div>
                  <div className="qms-muted" style={{ marginBottom: 6 }}>
                    Specifications JSON
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 12,
                      borderRadius: 8,
                      background: "var(--c-0d1726)",
                      border: "1px solid var(--c-30415a)",
                      fontSize: 12,
                      overflowX: "auto",
                    }}
                  >
                    {JSON.stringify(product.specifications_json, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === "authorizations" && (
        <div className="qms-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 14,
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3 style={{ margin: 0 }}>Regulatory Authorizations</h3>
              <span className="qms-muted">
                Market approvals and country-level registration records for {product.product_code}.
              </span>
            </div>
            {canManageProduct && (
              <button type="button" className="qms-btn qms-btn-primary" onClick={openAuthModal}>
                + Add Authorization
              </button>
            )}
          </div>
          <DataTable
            columns={authColumns}
            data={authorizations}
            emptyTitle="No authorizations recorded"
            emptyDescription="Add country regulatory authorizations for this product."
          />
        </div>
      )}

      {activeTab === "bom" && (
        <div className="qms-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 14,
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <h3 style={{ margin: 0 }}>Bill of Materials (BOM)</h3>
              <span className="qms-muted">
                Formulation materials, quantities per unit, and critical material designations.
              </span>
            </div>
            {canManageBom && (
              <button type="button" className="qms-btn qms-btn-primary" onClick={openBomModal}>
                + Add BOM Material
              </button>
            )}
          </div>
          <DataTable
            columns={bomColumns}
            data={bomItems}
            emptyTitle="No BOM materials linked"
            emptyDescription="Link raw materials or packaging components to this product BOM."
          />
        </div>
      )}

      {/* Edit Product Modal */}
      {editOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(680px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleEditSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Edit Product ({product.product_code})</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={savingEdit}
                onClick={() => setEditOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={editError}
              onReload={async () => {
                setEditOpen(false);
                await loadAll();
              }}
              onDismiss={() => setEditError(null)}
            />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Generic Name *</label>
                <input
                  className="qms-input"
                  value={editForm.generic_name}
                  onChange={(e) => setEditForm({ ...editForm, generic_name: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label>Brand Name</label>
                <input
                  className="qms-input"
                  value={editForm.brand_name}
                  onChange={(e) => setEditForm({ ...editForm, brand_name: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Dosage Form *</label>
                <input
                  className="qms-input"
                  value={editForm.dosage_form}
                  onChange={(e) => setEditForm({ ...editForm, dosage_form: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label>Strength Value</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={editForm.strength_value}
                  onChange={(e) => setEditForm({ ...editForm, strength_value: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Strength Unit</label>
                <input
                  className="qms-input"
                  value={editForm.strength_unit}
                  onChange={(e) => setEditForm({ ...editForm, strength_unit: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Route of Admin</label>
                <input
                  className="qms-input"
                  value={editForm.route_of_administration}
                  onChange={(e) =>
                    setEditForm({ ...editForm, route_of_administration: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>Category</label>
                <input
                  className="qms-input"
                  value={editForm.product_category}
                  onChange={(e) => setEditForm({ ...editForm, product_category: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Shelf Life (Months)</label>
                <input
                  type="number"
                  min="1"
                  className="qms-input"
                  value={editForm.shelf_life_months}
                  onChange={(e) => setEditForm({ ...editForm, shelf_life_months: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Therapeutic Class</label>
                <input
                  className="qms-input"
                  value={editForm.therapeutic_class}
                  onChange={(e) => setEditForm({ ...editForm, therapeutic_class: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Manufacturer Name</label>
                <input
                  className="qms-input"
                  value={editForm.manufacturer_name}
                  onChange={(e) => setEditForm({ ...editForm, manufacturer_name: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Pack Description</label>
                <input
                  className="qms-input"
                  value={editForm.pack_description}
                  onChange={(e) => setEditForm({ ...editForm, pack_description: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Storage Conditions</label>
                <input
                  className="qms-input"
                  value={editForm.storage_conditions}
                  onChange={(e) => setEditForm({ ...editForm, storage_conditions: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Site</label>
                {canReadSites ? (
                  <select
                    className="qms-select"
                    value={editForm.site_id}
                    onChange={(e) => setEditForm({ ...editForm, site_id: e.target.value })}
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
                    value={editForm.site_id}
                    onChange={(e) => setEditForm({ ...editForm, site_id: e.target.value })}
                    placeholder="Site UUID"
                  />
                )}
              </div>
              <div className="qms-field">
                <label>Specification Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={editForm.specification_document_id}
                    onChange={(e) =>
                      setEditForm({ ...editForm, specification_document_id: e.target.value })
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
                    value={editForm.specification_document_id}
                    onChange={(e) =>
                      setEditForm({ ...editForm, specification_document_id: e.target.value })
                    }
                    placeholder="Document UUID"
                  />
                )}
              </div>
            </div>

            <div className="qms-field">
              <label>Audit Reason for Change * (min 3 chars)</label>
              <textarea
                className="qms-textarea"
                rows={2}
                value={editForm.reason}
                onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                placeholder="Describe why this product record is being updated..."
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={savingEdit}
                onClick={() => setEditOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingEdit}>
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Status Transition Dialog */}
      <ReasonDialog
        open={statusOpen}
        title={`Change Product Status (${product.product_code})`}
        description={`Current status: ${formatEnumLabel(product.product_status)}. Select target status and provide audit rationale.`}
        decisions={statusDecisions}
        defaultDecision={statusDecisions[0]?.value || ""}
        confirmLabel="Update Status"
        loading={changingStatus}
        onSubmit={handleStatusSubmit}
        onCancel={() => setStatusOpen(false)}
      />

      {/* Add Regulatory Authorization Modal */}
      {authOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !addingAuth) setAuthOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(580px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleAddAuthorization}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Add Regulatory Authorization</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={addingAuth}
                onClick={() => setAuthOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={authError} onDismiss={() => setAuthError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Country Code (ISO 2-letter) *</label>
                <input
                  className="qms-input"
                  maxLength={2}
                  value={authForm.country_code}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, country_code: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. IN, US"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Regulatory Status *</label>
                <select
                  className="qms-select"
                  value={authForm.regulatory_status}
                  onChange={(e) => setAuthForm({ ...authForm, regulatory_status: e.target.value })}
                >
                  {REGULATORY_AUTH_STATUS.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label>Authorization Number *</label>
              <input
                className="qms-input"
                value={authForm.authorization_number}
                onChange={(e) =>
                  setAuthForm({ ...authForm, authorization_number: e.target.value })
                }
                placeholder="e.g. CDSCO-MFG-2026-104"
                required
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Authorization Holder</label>
                <input
                  className="qms-input"
                  value={authForm.authorization_holder}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, authorization_holder: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>Issuing Authority</label>
                <input
                  className="qms-input"
                  value={authForm.issuing_authority}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, issuing_authority: e.target.value })
                  }
                  placeholder="e.g. CDSCO, FDA, EMA"
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Approved On</label>
                <input
                  type="date"
                  className="qms-input"
                  value={authForm.approved_on}
                  onChange={(e) => setAuthForm({ ...authForm, approved_on: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Valid To</label>
                <input
                  type="date"
                  className="qms-input"
                  value={authForm.valid_to}
                  onChange={(e) => setAuthForm({ ...authForm, valid_to: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Evidence Document</label>
              {canReadDocs ? (
                <select
                  className="qms-select"
                  value={authForm.evidence_document_id}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, evidence_document_id: e.target.value })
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
                  value={authForm.evidence_document_id}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, evidence_document_id: e.target.value })
                  }
                  placeholder="Optional Document UUID"
                />
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={addingAuth}
                onClick={() => setAuthOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={addingAuth}>
                {addingAuth ? "Adding..." : "Add Authorization"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add BOM Material Modal */}
      {bomOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !addingBom) setBomOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(560px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleAddBomMaterial}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Add Material to Product BOM</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={addingBom}
                onClick={() => setBomOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={bomError} onDismiss={() => setBomError(null)} />

            <div className="qms-field">
              <label>Material *</label>
              {canReadMaterials ? (
                <select
                  className="qms-select"
                  value={bomForm.material_id}
                  onChange={(e) => handleSelectBomMaterial(e.target.value)}
                  required
                >
                  <option value="">Select material...</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.material_code} · {m.material_name} ({m.default_unit_code})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="qms-input"
                  value={bomForm.material_id}
                  onChange={(e) => setBomForm({ ...bomForm, material_id: e.target.value })}
                  placeholder="Material UUID"
                  required
                />
              )}
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Quantity Per Unit *</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={bomForm.quantity_per_unit}
                  onChange={(e) => setBomForm({ ...bomForm, quantity_per_unit: e.target.value })}
                  placeholder="e.g. 500"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Unit Code *</label>
                <input
                  className="qms-input"
                  value={bomForm.unit_code}
                  onChange={(e) => setBomForm({ ...bomForm, unit_code: e.target.value })}
                  placeholder="e.g. MG, KG"
                  required
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Function Role</label>
              <input
                className="qms-input"
                value={bomForm.function_role}
                onChange={(e) => setBomForm({ ...bomForm, function_role: e.target.value })}
                placeholder="e.g. ACTIVE_INGREDIENT, BINDER, COATING"
              />
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={bomForm.is_critical_material}
                onChange={(e) =>
                  setBomForm({ ...bomForm, is_critical_material: e.target.checked })
                }
              />
              Critical Material Attribute (CMA)
            </label>

            <div className="qms-field">
              <label>Notes</label>
              <textarea
                className="qms-textarea"
                rows={2}
                value={bomForm.notes}
                onChange={(e) => setBomForm({ ...bomForm, notes: e.target.value })}
                placeholder="Optional formulation notes..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={addingBom}
                onClick={() => setBomOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={addingBom}>
                {addingBom ? "Adding..." : "Add to BOM"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
