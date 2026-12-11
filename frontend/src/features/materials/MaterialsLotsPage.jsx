import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import {
  changeMaterialStatus,
  changeSupplierLotStatus,
  createMaterial,
  createSupplierLot,
  getMaterial,
  getSupplierLot,
  listDocuments,
  listMaterials,
  listPartners,
  listSites,
  listSupplierLots,
  updateMaterial,
} from "../../api/catalogBatches";
import {
  formatEnumLabel,
  MATERIAL_STATUS,
  MATERIAL_TYPE,
  SUPPLIER_LOT_STATUS,
} from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import ReasonDialog from "../../components/common/ReasonDialog";
import StatusBadge from "../../components/common/StatusBadge";
import {
  PermissionGate,
  useAnyPermission,
  usePermission,
} from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const MATERIAL_STATUS_TRANSITIONS = {
  DRAFT: ["ACTIVE", "BLOCKED"],
  ACTIVE: ["BLOCKED", "DISCONTINUED"],
  BLOCKED: ["ACTIVE", "DISCONTINUED"],
  DISCONTINUED: [],
};

const MATERIAL_QUALIFICATION_TRANSITIONS = {
  DRAFT: ["UNDER_QUALIFICATION", "APPROVED"],
  UNDER_QUALIFICATION: ["APPROVED", "DISQUALIFIED"],
  APPROVED: ["DISQUALIFIED", "OBSOLETE"],
  DISQUALIFIED: ["UNDER_QUALIFICATION", "OBSOLETE"],
  OBSOLETE: [],
};

const SUPPLIER_LOT_STATUS_TRANSITIONS = {
  QUARANTINED: ["RELEASED", "REJECTED", "BLOCKED"],
  RELEASED: ["QUARANTINED", "BLOCKED", "EXHAUSTED", "REJECTED"],
  BLOCKED: ["QUARANTINED", "RELEASED", "REJECTED"],
  REJECTED: [],
  EXHAUSTED: [],
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export default function MaterialsLotsPage() {
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const orgId = auth.activeOrgId;
  const canReadSites = usePermission("site.read");
  const canReadPartners = usePermission("partner.read");
  const canReadDocs = usePermission("document.read");
  const canManageMaterial = usePermission("material.manage");
  const canChangeLotStatus = useAnyPermission(["material.manage", "qc_result.approve"]);

  const [activeTab, setActiveTab] = useState("materials");

  // Lookups
  const [sites, setSites] = useState([]);
  const [partners, setPartners] = useState([]);
  const [docs, setDocs] = useState([]);
  const [allMaterialsLookup, setAllMaterialsLookup] = useState([]);

  // Materials state
  const [materials, setMaterials] = useState([]);
  const [matTotal, setMatTotal] = useState(0);
  const [matPage, setMatPage] = useState(1);
  const [matSearch, setMatSearch] = useState("");
  const [matTypeFilter, setMatTypeFilter] = useState("");
  const [matStatusFilter, setMatStatusFilter] = useState("");
  const [matLoading, setMatLoading] = useState(true);
  const [matError, setMatError] = useState(null);

  // Supplier lots state
  const [lots, setLots] = useState([]);
  const [lotTotal, setLotTotal] = useState(0);
  const [lotPage, setLotPage] = useState(1);
  const [lotMaterialFilter, setLotMaterialFilter] = useState("");
  const [lotStatusFilter, setLotStatusFilter] = useState("");
  const [lotSiteFilter, setLotSiteFilter] = useState("");
  const [lotLoading, setLotLoading] = useState(false);
  const [lotError, setLotError] = useState(null);

  // Create Material Modal
  const [createMatOpen, setCreateMatOpen] = useState(false);
  const [creatingMat, setCreatingMat] = useState(false);
  const [createMatError, setCreateMatError] = useState(null);
  const [matForm, setMatForm] = useState({
    material_code: "",
    material_name: "",
    material_type: "API",
    material_category: "",
    cas_number: "",
    pharmacopoeia_grade: "",
    default_unit_code: "KG",
    manufacturer_name: "",
    storage_conditions: "",
    retest_period_days: "",
    default_supplier_partner_id: "",
    specification_document_id: "",
  });

  // Material Detail / Edit / Status Modals
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [editMatOpen, setEditMatOpen] = useState(false);
  const [editMatForm, setEditMatForm] = useState({});
  const [savingMat, setSavingMat] = useState(false);
  const [editMatError, setEditMatError] = useState(null);

  const [matStatusOpen, setMatStatusOpen] = useState(false);
  const [matStatusForm, setMatStatusForm] = useState({
    material_status: "",
    qualification_status: "",
    reason: "",
  });
  const [changingMatStatus, setChangingMatStatus] = useState(false);
  const [matStatusError, setMatStatusError] = useState(null);

  // Receive Supplier Lot Modal
  const [createLotOpen, setCreateLotOpen] = useState(false);
  const [creatingLot, setCreatingLot] = useState(false);
  const [createLotError, setCreateLotError] = useState(null);
  const [lotForm, setLotForm] = useState({
    site_id: "",
    material_id: "",
    supplier_partner_id: "",
    internal_lot_number: "",
    supplier_lot_number: "",
    manufacturer_name: "",
    received_quantity: "",
    unit_code: "",
    received_date: todayISO(),
    manufacturing_date: "",
    expiry_or_retest_date: "",
    coa_document_id: "",
  });

  // Supplier Lot Detail & Status Dialog
  const [selectedLot, setSelectedLot] = useState(null);
  const [lotStatusOpen, setLotStatusOpen] = useState(false);
  const [changingLotStatus, setChangingLotStatus] = useState(false);

  const pageSize = 20;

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
    if (!canReadPartners) {
      setPartners([]);
      return;
    }
    let cancelled = false;
    listPartners({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setPartners(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadPartners]);

  useEffect(() => {
    if (!canReadDocs) {
      setDocs([]);
      return;
    }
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

  const loadMaterialsLookup = useCallback(async () => {
    try {
      const res = await listMaterials({ page: 1, page_size: 100 });
      setAllMaterialsLookup(res.items || []);
    } catch {
      // ignore lookup error; main table handles errors
    }
  }, []);

  const loadMaterials = useCallback(async () => {
    setMatLoading(true);
    setMatError(null);
    try {
      const res = await listMaterials({
        material_type: matTypeFilter || undefined,
        status: matStatusFilter || undefined,
        search: matSearch.trim() || undefined,
        page: matPage,
        page_size: pageSize,
      });
      setMaterials(res.items || []);
      setMatTotal(res.total || 0);
    } catch (err) {
      setMatError(err);
    } finally {
      setMatLoading(false);
    }
  }, [matTypeFilter, matStatusFilter, matSearch, matPage]);

  const loadLots = useCallback(async () => {
    setLotLoading(true);
    setLotError(null);
    try {
      const res = await listSupplierLots({
        material_id: lotMaterialFilter || undefined,
        lot_status: lotStatusFilter || undefined,
        site_id: lotSiteFilter || undefined,
        page: lotPage,
        page_size: pageSize,
      });
      setLots(res.items || []);
      setLotTotal(res.total || 0);
    } catch (err) {
      setLotError(err);
    } finally {
      setLotLoading(false);
    }
  }, [lotMaterialFilter, lotStatusFilter, lotSiteFilter, lotPage]);

  useEffect(() => {
    loadMaterials();
    loadMaterialsLookup();
  }, [loadMaterials, loadMaterialsLookup]);

  useEffect(() => {
    if (activeTab === "lots") {
      loadLots();
    }
  }, [activeTab, loadLots]);

  const siteMap = useMemo(() => {
    const map = {};
    sites.forEach((s) => {
      map[s.id] = `${s.site_code} · ${s.site_name}`;
    });
    return map;
  }, [sites]);

  const supplierPartners = useMemo(
    () => partners.filter((p) => p.partner_type === "SUPPLIER"),
    [partners]
  );

  const partnerMap = useMemo(() => {
    const map = {};
    partners.forEach((p) => {
      map[p.id] = `${p.partner_code} · ${p.legal_name}`;
    });
    return map;
  }, [partners]);

  const docMap = useMemo(() => {
    const map = {};
    docs.forEach((d) => {
      map[d.id] = `${d.document_code ? `${d.document_code} · ` : ""}${d.title}`;
    });
    return map;
  }, [docs]);

  const materialMap = useMemo(() => {
    const map = {};
    allMaterialsLookup.forEach((m) => {
      map[m.id] = m;
    });
    materials.forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [allMaterialsLookup, materials]);

  // Material Handlers
  const openCreateMaterial = () => {
    setMatForm({
      material_code: "",
      material_name: "",
      material_type: "API",
      material_category: "",
      cas_number: "",
      pharmacopoeia_grade: "",
      default_unit_code: "KG",
      manufacturer_name: "",
      storage_conditions: "",
      retest_period_days: "",
      default_supplier_partner_id: "",
      specification_document_id: "",
    });
    setCreateMatError(null);
    setCreateMatOpen(true);
  };

  const handleCreateMaterialSubmit = async (e) => {
    e.preventDefault();
    setCreateMatError(null);
    if (matForm.material_code.trim().length < 2) {
      setCreateMatError("Material code must be at least 2 characters.");
      return;
    }
    if (matForm.material_name.trim().length < 2) {
      setCreateMatError("Material name must be at least 2 characters.");
      return;
    }
    if (!matForm.default_unit_code.trim()) {
      setCreateMatError("Default unit code is required.");
      return;
    }
    if (matForm.retest_period_days !== "" && Number(matForm.retest_period_days) < 1) {
      setCreateMatError("Retest period days must be at least 1.");
      return;
    }

    setCreatingMat(true);
    try {
      const created = await createMaterial({
        material_code: matForm.material_code.trim().toUpperCase(),
        material_name: matForm.material_name.trim(),
        material_type: matForm.material_type,
        material_category: matForm.material_category.trim() || null,
        cas_number: matForm.cas_number.trim() || null,
        pharmacopoeia_grade: matForm.pharmacopoeia_grade.trim() || null,
        default_unit_code: matForm.default_unit_code.trim().toUpperCase(),
        manufacturer_name: matForm.manufacturer_name.trim() || null,
        storage_conditions: matForm.storage_conditions.trim() || null,
        retest_period_days:
          matForm.retest_period_days !== "" ? parseInt(matForm.retest_period_days, 10) : null,
        default_supplier_partner_id: matForm.default_supplier_partner_id.trim() || null,
        specification_document_id: matForm.specification_document_id.trim() || null,
      });
      toast.success(`Material ${created.material_code} created.`);
      setCreateMatOpen(false);
      await Promise.all([loadMaterials(), loadMaterialsLookup()]);
    } catch (err) {
      setCreateMatError(err);
    } finally {
      setCreatingMat(false);
    }
  };

  const openMaterialDetail = async (row) => {
    setSelectedMaterial(row);
    try {
      const fresh = await getMaterial(row.id);
      setSelectedMaterial(fresh);
    } catch {
      // keep row fallback
    }
  };

  const openEditMaterial = () => {
    if (!selectedMaterial) return;
    setEditMatForm({
      material_name: selectedMaterial.material_name || "",
      material_category: selectedMaterial.material_category || "",
      cas_number: selectedMaterial.cas_number || "",
      pharmacopoeia_grade: selectedMaterial.pharmacopoeia_grade || "",
      default_unit_code: selectedMaterial.default_unit_code || "",
      manufacturer_name: selectedMaterial.manufacturer_name || "",
      storage_conditions: selectedMaterial.storage_conditions || "",
      retest_period_days:
        selectedMaterial.retest_period_days != null
          ? String(selectedMaterial.retest_period_days)
          : "",
      default_supplier_partner_id: selectedMaterial.default_supplier_partner_id || "",
      specification_document_id: selectedMaterial.specification_document_id || "",
      reason: "",
    });
    setEditMatError(null);
    setEditMatOpen(true);
  };

  const handleEditMaterialSubmit = async (e) => {
    e.preventDefault();
    if (!selectedMaterial) return;
    setEditMatError(null);
    if (editMatForm.material_name.trim().length < 2) {
      setEditMatError("Material name must be at least 2 characters.");
      return;
    }
    if (!editMatForm.default_unit_code.trim()) {
      setEditMatError("Default unit code is required.");
      return;
    }
    if (editMatForm.reason.trim().length < 3) {
      setEditMatError("Change rationale must be at least 3 characters.");
      return;
    }

    setSavingMat(true);
    try {
      const updated = await updateMaterial(selectedMaterial.id, {
        row_version: selectedMaterial.row_version,
        material_name: editMatForm.material_name.trim(),
        material_category: editMatForm.material_category.trim() || null,
        cas_number: editMatForm.cas_number.trim() || null,
        pharmacopoeia_grade: editMatForm.pharmacopoeia_grade.trim() || null,
        default_unit_code: editMatForm.default_unit_code.trim().toUpperCase(),
        manufacturer_name: editMatForm.manufacturer_name.trim() || null,
        storage_conditions: editMatForm.storage_conditions.trim() || null,
        retest_period_days:
          editMatForm.retest_period_days !== ""
            ? parseInt(editMatForm.retest_period_days, 10)
            : null,
        default_supplier_partner_id: editMatForm.default_supplier_partner_id.trim() || null,
        specification_document_id: editMatForm.specification_document_id.trim() || null,
        reason: editMatForm.reason.trim(),
      });
      setSelectedMaterial(updated);
      toast.success(`Material ${updated.material_code} updated (row v${updated.row_version}).`);
      setEditMatOpen(false);
      await Promise.all([loadMaterials(), loadMaterialsLookup()]);
    } catch (err) {
      setEditMatError(err);
    } finally {
      setSavingMat(false);
    }
  };

  const openMaterialStatusModal = () => {
    if (!selectedMaterial) return;
    setMatStatusForm({
      material_status: "",
      qualification_status: "",
      reason: "",
    });
    setMatStatusError(null);
    setMatStatusOpen(true);
  };

  const handleMaterialStatusSubmit = async (e) => {
    e.preventDefault();
    if (!selectedMaterial) return;
    setMatStatusError(null);
    if (!matStatusForm.material_status && !matStatusForm.qualification_status) {
      setMatStatusError("Select at least one status transition.");
      return;
    }
    if (matStatusForm.reason.trim().length < 3) {
      setMatStatusError("Rationale must be at least 3 characters.");
      return;
    }

    setChangingMatStatus(true);
    try {
      const updated = await changeMaterialStatus(selectedMaterial.id, {
        row_version: selectedMaterial.row_version,
        material_status: matStatusForm.material_status || null,
        qualification_status: matStatusForm.qualification_status || null,
        reason: matStatusForm.reason.trim(),
      });
      setSelectedMaterial(updated);
      toast.success(`Material ${updated.material_code} status updated.`);
      setMatStatusOpen(false);
      await Promise.all([loadMaterials(), loadMaterialsLookup()]);
    } catch (err) {
      setMatStatusError(err);
    } finally {
      setChangingMatStatus(false);
    }
  };

  // Supplier Lot Handlers
  const openCreateLot = () => {
    setLotForm({
      site_id: "",
      material_id: lotMaterialFilter || "",
      supplier_partner_id: "",
      internal_lot_number: "",
      supplier_lot_number: "",
      manufacturer_name: "",
      received_quantity: "",
      unit_code: lotMaterialFilter ? materialMap[lotMaterialFilter]?.default_unit_code || "" : "",
      received_date: todayISO(),
      manufacturing_date: "",
      expiry_or_retest_date: "",
      coa_document_id: "",
    });
    setCreateLotError(null);
    setCreateLotOpen(true);
  };

  const handleSelectLotMaterial = (materialId) => {
    const mat = materialMap[materialId];
    setLotForm((prev) => ({
      ...prev,
      material_id: materialId,
      unit_code: mat?.default_unit_code || prev.unit_code,
      supplier_partner_id:
        prev.supplier_partner_id || mat?.default_supplier_partner_id || "",
    }));
  };

  const handleCreateLotSubmit = async (e) => {
    e.preventDefault();
    setCreateLotError(null);

    if (!lotForm.material_id.trim()) {
      setCreateLotError("Material is required.");
      return;
    }
    if (!lotForm.supplier_partner_id.trim()) {
      setCreateLotError("Supplier partner is required.");
      return;
    }
    if (!lotForm.supplier_lot_number.trim()) {
      setCreateLotError("Supplier lot number is required.");
      return;
    }
    if (!(Number(lotForm.received_quantity) > 0)) {
      setCreateLotError("Received quantity must be greater than 0.");
      return;
    }
    if (!lotForm.unit_code.trim()) {
      setCreateLotError("Unit code is required.");
      return;
    }
    if (!lotForm.received_date) {
      setCreateLotError("Received date is required.");
      return;
    }
    if (
      lotForm.manufacturing_date &&
      lotForm.expiry_or_retest_date &&
      lotForm.expiry_or_retest_date < lotForm.manufacturing_date
    ) {
      setCreateLotError("Expiry / retest date cannot precede manufacturing date.");
      return;
    }

    setCreatingLot(true);
    try {
      const created = await createSupplierLot({
        site_id: lotForm.site_id.trim() || null,
        material_id: lotForm.material_id.trim(),
        supplier_partner_id: lotForm.supplier_partner_id.trim(),
        internal_lot_number: lotForm.internal_lot_number.trim() || null,
        supplier_lot_number: lotForm.supplier_lot_number.trim(),
        manufacturer_name: lotForm.manufacturer_name.trim() || null,
        received_quantity: Number(lotForm.received_quantity),
        unit_code: lotForm.unit_code.trim().toUpperCase(),
        received_date: lotForm.received_date,
        manufacturing_date: lotForm.manufacturing_date || null,
        expiry_or_retest_date: lotForm.expiry_or_retest_date || null,
        coa_document_id: lotForm.coa_document_id.trim() || null,
      });
      toast.success(`Supplier lot ${created.internal_lot_number} received (QUARANTINED).`);
      setCreateLotOpen(false);
      await loadLots();
    } catch (err) {
      setCreateLotError(err);
    } finally {
      setCreatingLot(false);
    }
  };

  const openLotDetail = async (row) => {
    setSelectedLot(row);
    try {
      const fresh = await getSupplierLot(row.id);
      setSelectedLot(fresh);
    } catch {
      // fallback to row
    }
  };

  const lotStatusDecisions = useMemo(() => {
    const allowed = SUPPLIER_LOT_STATUS_TRANSITIONS[selectedLot?.lot_status] || [];
    return allowed.map((s) => ({ value: s, label: formatEnumLabel(s) }));
  }, [selectedLot?.lot_status]);

  const handleLotStatusSubmit = async ({ reason, decision }) => {
    if (!selectedLot || !decision) return;
    setChangingLotStatus(true);
    setLotError(null);
    try {
      const updated = await changeSupplierLotStatus(selectedLot.id, {
        row_version: selectedLot.row_version,
        target_status: decision,
        reason,
      });
      setSelectedLot(updated);
      toast.success(
        `Lot ${updated.internal_lot_number} transitioned to ${formatEnumLabel(
          updated.lot_status
        )}.`
      );
      setLotStatusOpen(false);
      await loadLots();
    } catch (err) {
      setLotError(err);
      setLotStatusOpen(false);
    } finally {
      setChangingLotStatus(false);
    }
  };

  const materialColumns = [
    {
      key: "material_code",
      label: "Material Code",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>{row.material_code}</span>
      ),
    },
    {
      key: "material_name",
      label: "Material Name",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.material_name}</div>
          {row.pharmacopoeia_grade && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              Grade: {row.pharmacopoeia_grade}
              {row.cas_number ? ` · CAS: ${row.cas_number}` : ""}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "material_type",
      label: "Type",
      render: (row) => <span>{formatEnumLabel(row.material_type)}</span>,
    },
    {
      key: "default_unit_code",
      label: "Unit",
    },
    {
      key: "qualification_status",
      label: "Qualification",
      render: (row) => <StatusBadge status={row.qualification_status} />,
    },
    {
      key: "material_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.material_status} />,
    },
    {
      key: "actions",
      label: "Lots",
      render: (row) => (
        <button
          type="button"
          className="qms-btn qms-btn-sm qms-btn-secondary"
          onClick={(e) => {
            e.stopPropagation();
            setLotMaterialFilter(row.id);
            setLotPage(1);
            setActiveTab("lots");
          }}
        >
          View Lots
        </button>
      ),
    },
  ];

  const lotColumns = [
    {
      key: "internal_lot_number",
      label: "Internal Lot #",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)" }}>
          {row.internal_lot_number}
        </span>
      ),
    },
    {
      key: "supplier_lot_number",
      label: "Supplier Lot #",
    },
    {
      key: "material_id",
      label: "Material",
      render: (row) => {
        const m = materialMap[row.material_id];
        return m ? `${m.material_code} · ${m.material_name}` : `${row.material_id.slice(0, 8)}…`;
      },
    },
    {
      key: "supplier_partner_id",
      label: "Supplier",
      render: (row) =>
        partnerMap[row.supplier_partner_id] || `${row.supplier_partner_id.slice(0, 8)}…`,
    },
    {
      key: "remaining_quantity",
      label: "Remaining / Received",
      render: (row) => (
        <span>
          <strong>{row.remaining_quantity}</strong> / {row.received_quantity} {row.unit_code}
        </span>
      ),
    },
    {
      key: "expiry_or_retest_date",
      label: "Expiry / Retest",
      render: (row) => <span>{row.expiry_or_retest_date || "—"}</span>,
    },
    {
      key: "lot_status",
      label: "Lot Status",
      render: (row) => <StatusBadge status={row.lot_status} />,
    },
  ];

  const availableMatTransitions =
    MATERIAL_STATUS_TRANSITIONS[selectedMaterial?.material_status] || [];
  const availableQualTransitions =
    MATERIAL_QUALIFICATION_TRANSITIONS[selectedMaterial?.qualification_status] || [];

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">Supply & Inventory Control</div>
          <h1>Materials & Supplier Lots</h1>
          <p>
            Manage approved raw materials, supplier qualification, incoming lot receipts, and QC
            lot release status.
          </p>
        </div>
        <PermissionGate permission="material.manage">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={openCreateMaterial}
            >
              + Create Material
            </button>
            <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateLot}>
              + Receive Supplier Lot
            </button>
          </div>
        </PermissionGate>
      </div>

      <div className="qms-tabs">
        <button
          type="button"
          className={`qms-tab ${activeTab === "materials" ? "active" : ""}`}
          onClick={() => setActiveTab("materials")}
        >
          Materials ({matTotal})
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "lots" ? "active" : ""}`}
          onClick={() => setActiveTab("lots")}
        >
          Supplier Lots
        </button>
      </div>

      {activeTab === "materials" && (
        <>
          <ErrorBanner error={matError} onReload={loadMaterials} onDismiss={() => setMatError(null)} />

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
                <label htmlFor="mat-search">Search</label>
                <input
                  id="mat-search"
                  className="qms-input"
                  value={matSearch}
                  onChange={(e) => {
                    setMatSearch(e.target.value);
                    setMatPage(1);
                  }}
                  placeholder="Material code, name or CAS..."
                />
              </div>

              <div className="qms-field">
                <label htmlFor="mat-type">Material Type</label>
                <select
                  id="mat-type"
                  className="qms-select"
                  value={matTypeFilter}
                  onChange={(e) => {
                    setMatTypeFilter(e.target.value);
                    setMatPage(1);
                  }}
                >
                  <option value="">All Types</option>
                  {MATERIAL_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="mat-status">Material Status</label>
                <select
                  id="mat-status"
                  className="qms-select"
                  value={matStatusFilter}
                  onChange={(e) => {
                    setMatStatusFilter(e.target.value);
                    setMatPage(1);
                  }}
                >
                  <option value="">All Statuses</option>
                  {MATERIAL_STATUS.map((s) => (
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
                  onClick={() => {
                    setMatSearch("");
                    setMatTypeFilter("");
                    setMatStatusFilter("");
                    setMatPage(1);
                  }}
                >
                  Reset Filters
                </button>
              </div>
            </div>
          </div>

          <div className="qms-card">
            <DataTable
              columns={materialColumns}
              data={materials}
              total={matTotal}
              page={matPage}
              pageSize={pageSize}
              onPageChange={setMatPage}
              loading={matLoading}
              emptyTitle="No materials found"
              emptyDescription="Adjust filters or create a new material specification."
              onRowClick={openMaterialDetail}
            />
          </div>
        </>
      )}

      {activeTab === "lots" && (
        <>
          <ErrorBanner error={lotError} onReload={loadLots} onDismiss={() => setLotError(null)} />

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
                <label htmlFor="lot-mat-filter">Material</label>
                <select
                  id="lot-mat-filter"
                  className="qms-select"
                  value={lotMaterialFilter}
                  onChange={(e) => {
                    setLotMaterialFilter(e.target.value);
                    setLotPage(1);
                  }}
                >
                  <option value="">All Materials</option>
                  {allMaterialsLookup.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.material_code} · {m.material_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="lot-status-filter">Lot Status</label>
                <select
                  id="lot-status-filter"
                  className="qms-select"
                  value={lotStatusFilter}
                  onChange={(e) => {
                    setLotStatusFilter(e.target.value);
                    setLotPage(1);
                  }}
                >
                  <option value="">All Lot Statuses</option>
                  {SUPPLIER_LOT_STATUS.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>

              {canReadSites && (
                <div className="qms-field">
                  <label htmlFor="lot-site-filter">Site</label>
                  <select
                    id="lot-site-filter"
                    className="qms-select"
                    value={lotSiteFilter}
                    onChange={(e) => {
                      setLotSiteFilter(e.target.value);
                      setLotPage(1);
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
                <button
                  type="button"
                  className="qms-btn qms-btn-secondary"
                  onClick={() => {
                    setLotMaterialFilter("");
                    setLotStatusFilter("");
                    setLotSiteFilter("");
                    setLotPage(1);
                  }}
                >
                  Reset Filters
                </button>
              </div>
            </div>
          </div>

          <div className="qms-card">
            <DataTable
              columns={lotColumns}
              data={lots}
              total={lotTotal}
              page={lotPage}
              pageSize={pageSize}
              onPageChange={setLotPage}
              loading={lotLoading}
              emptyTitle="No supplier lots found"
              emptyDescription="Receive a new supplier lot or adjust your filters."
              onRowClick={openLotDetail}
            />
          </div>
        </>
      )}

      {/* Create Material Modal */}
      {createMatOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingMat) setCreateMatOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(660px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleCreateMaterialSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Create Material</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={creatingMat}
                onClick={() => setCreateMatOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={createMatError} onDismiss={() => setCreateMatError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Material Code *</label>
                <input
                  className="qms-input"
                  value={matForm.material_code}
                  onChange={(e) => setMatForm({ ...matForm, material_code: e.target.value })}
                  placeholder="e.g. MAT-API-PCM"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Material Type *</label>
                <select
                  className="qms-select"
                  value={matForm.material_type}
                  onChange={(e) => setMatForm({ ...matForm, material_type: e.target.value })}
                >
                  {MATERIAL_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Material Name *</label>
                <input
                  className="qms-input"
                  value={matForm.material_name}
                  onChange={(e) => setMatForm({ ...matForm, material_name: e.target.value })}
                  placeholder="e.g. Paracetamol IP/BP API"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Default Unit Code *</label>
                <input
                  className="qms-input"
                  value={matForm.default_unit_code}
                  onChange={(e) => setMatForm({ ...matForm, default_unit_code: e.target.value })}
                  placeholder="e.g. KG, L, PCS"
                  required
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Pharmacopoeia Grade</label>
                <input
                  className="qms-input"
                  value={matForm.pharmacopoeia_grade}
                  onChange={(e) => setMatForm({ ...matForm, pharmacopoeia_grade: e.target.value })}
                  placeholder="e.g. IP / BP / USP"
                />
              </div>
              <div className="qms-field">
                <label>CAS Number</label>
                <input
                  className="qms-input"
                  value={matForm.cas_number}
                  onChange={(e) => setMatForm({ ...matForm, cas_number: e.target.value })}
                  placeholder="e.g. 103-90-2"
                />
              </div>
              <div className="qms-field">
                <label>Retest Period (Days)</label>
                <input
                  type="number"
                  min="1"
                  className="qms-input"
                  value={matForm.retest_period_days}
                  onChange={(e) => setMatForm({ ...matForm, retest_period_days: e.target.value })}
                  placeholder="e.g. 365"
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Category</label>
                <input
                  className="qms-input"
                  value={matForm.material_category}
                  onChange={(e) => setMatForm({ ...matForm, material_category: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Manufacturer Name</label>
                <input
                  className="qms-input"
                  value={matForm.manufacturer_name}
                  onChange={(e) => setMatForm({ ...matForm, manufacturer_name: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Storage Conditions</label>
              <input
                className="qms-input"
                value={matForm.storage_conditions}
                onChange={(e) => setMatForm({ ...matForm, storage_conditions: e.target.value })}
                placeholder="e.g. Cool, dry place protected from light"
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Default Supplier Partner</label>
                {canReadPartners ? (
                  <select
                    className="qms-select"
                    value={matForm.default_supplier_partner_id}
                    onChange={(e) =>
                      setMatForm({ ...matForm, default_supplier_partner_id: e.target.value })
                    }
                  >
                    <option value="">None</option>
                    {supplierPartners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.partner_code} · {p.legal_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={matForm.default_supplier_partner_id}
                    onChange={(e) =>
                      setMatForm({ ...matForm, default_supplier_partner_id: e.target.value })
                    }
                    placeholder="Optional Supplier Partner UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Specification Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={matForm.specification_document_id}
                    onChange={(e) =>
                      setMatForm({ ...matForm, specification_document_id: e.target.value })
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
                    value={matForm.specification_document_id}
                    onChange={(e) =>
                      setMatForm({ ...matForm, specification_document_id: e.target.value })
                    }
                    placeholder="Optional Document UUID"
                  />
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={creatingMat}
                onClick={() => setCreateMatOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creatingMat}>
                {creatingMat ? "Creating..." : "Create Material"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Material Detail Modal */}
      {selectedMaterial && !editMatOpen && !matStatusOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedMaterial(null);
          }}
        >
          <div
            className="qms-modal"
            style={{ width: "min(640px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0 }}>{selectedMaterial.material_code}</h3>
                <StatusBadge status={selectedMaterial.material_status} />
                <StatusBadge status={selectedMaterial.qualification_status} />
                <span className="qms-badge qms-badge-neutral">
                  Row v{selectedMaterial.row_version}
                </span>
              </div>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setSelectedMaterial(null)}
              >
                ×
              </button>
            </div>

            <div className="qms-grid-2">
              <div>
                <div className="qms-muted">Material Name</div>
                <strong>{selectedMaterial.material_name}</strong>
              </div>
              <div>
                <div className="qms-muted">Type & Unit</div>
                <strong>
                  {formatEnumLabel(selectedMaterial.material_type)} ·{" "}
                  {selectedMaterial.default_unit_code}
                </strong>
              </div>
              <div>
                <div className="qms-muted">Pharmacopoeia Grade</div>
                <span>{selectedMaterial.pharmacopoeia_grade || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">CAS Number</div>
                <span>{selectedMaterial.cas_number || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Category</div>
                <span>{selectedMaterial.material_category || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Retest Period</div>
                <span>
                  {selectedMaterial.retest_period_days
                    ? `${selectedMaterial.retest_period_days} days`
                    : "—"}
                </span>
              </div>
              <div>
                <div className="qms-muted">Manufacturer</div>
                <span>{selectedMaterial.manufacturer_name || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Default Supplier</div>
                <span>
                  {selectedMaterial.default_supplier_partner_id
                    ? partnerMap[selectedMaterial.default_supplier_partner_id] ||
                      selectedMaterial.default_supplier_partner_id
                    : "—"}
                </span>
              </div>
              <div>
                <div className="qms-muted">Storage Conditions</div>
                <span>{selectedMaterial.storage_conditions || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Specification Document</div>
                <span>
                  {selectedMaterial.specification_document_id ? (
                    canReadDocs ? (
                      <Link
                        to={`/documents/${selectedMaterial.specification_document_id}`}
                        style={{ color: "var(--c-d0bdff)" }}
                      >
                        {docMap[selectedMaterial.specification_document_id] ||
                          selectedMaterial.specification_document_id}
                      </Link>
                    ) : (
                      selectedMaterial.specification_document_id
                    )
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => {
                  setLotMaterialFilter(selectedMaterial.id);
                  setLotPage(1);
                  setSelectedMaterial(null);
                  setActiveTab("lots");
                }}
              >
                View Supplier Lots
              </button>
              <div style={{ display: "flex", gap: 8 }}>
                {canManageMaterial && (
                  <>
                    <button
                      type="button"
                      className="qms-btn qms-btn-secondary"
                      onClick={openEditMaterial}
                    >
                      Edit Material
                    </button>
                    {(availableMatTransitions.length > 0 ||
                      availableQualTransitions.length > 0) && (
                      <button
                        type="button"
                        className="qms-btn qms-btn-primary"
                        onClick={openMaterialStatusModal}
                      >
                        Change Status
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Material Modal */}
      {editMatOpen && selectedMaterial && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingMat) setEditMatOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(640px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleEditMaterialSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Edit Material ({selectedMaterial.material_code})</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={savingMat}
                onClick={() => setEditMatOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={editMatError}
              onReload={async () => {
                setEditMatOpen(false);
                const fresh = await getMaterial(selectedMaterial.id);
                setSelectedMaterial(fresh);
                await loadMaterials();
              }}
              onDismiss={() => setEditMatError(null)}
            />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Material Name *</label>
                <input
                  className="qms-input"
                  value={editMatForm.material_name}
                  onChange={(e) =>
                    setEditMatForm({ ...editMatForm, material_name: e.target.value })
                  }
                  required
                />
              </div>
              <div className="qms-field">
                <label>Default Unit Code *</label>
                <input
                  className="qms-input"
                  value={editMatForm.default_unit_code}
                  onChange={(e) =>
                    setEditMatForm({ ...editMatForm, default_unit_code: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Pharmacopoeia Grade</label>
                <input
                  className="qms-input"
                  value={editMatForm.pharmacopoeia_grade}
                  onChange={(e) =>
                    setEditMatForm({ ...editMatForm, pharmacopoeia_grade: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>CAS Number</label>
                <input
                  className="qms-input"
                  value={editMatForm.cas_number}
                  onChange={(e) => setEditMatForm({ ...editMatForm, cas_number: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Retest Period (Days)</label>
                <input
                  type="number"
                  min="1"
                  className="qms-input"
                  value={editMatForm.retest_period_days}
                  onChange={(e) =>
                    setEditMatForm({ ...editMatForm, retest_period_days: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Category</label>
                <input
                  className="qms-input"
                  value={editMatForm.material_category}
                  onChange={(e) =>
                    setEditMatForm({ ...editMatForm, material_category: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>Manufacturer Name</label>
                <input
                  className="qms-input"
                  value={editMatForm.manufacturer_name}
                  onChange={(e) =>
                    setEditMatForm({ ...editMatForm, manufacturer_name: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Storage Conditions</label>
              <input
                className="qms-input"
                value={editMatForm.storage_conditions}
                onChange={(e) =>
                  setEditMatForm({ ...editMatForm, storage_conditions: e.target.value })
                }
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Default Supplier Partner</label>
                {canReadPartners ? (
                  <select
                    className="qms-select"
                    value={editMatForm.default_supplier_partner_id}
                    onChange={(e) =>
                      setEditMatForm({
                        ...editMatForm,
                        default_supplier_partner_id: e.target.value,
                      })
                    }
                  >
                    <option value="">None</option>
                    {supplierPartners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.partner_code} · {p.legal_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={editMatForm.default_supplier_partner_id}
                    onChange={(e) =>
                      setEditMatForm({
                        ...editMatForm,
                        default_supplier_partner_id: e.target.value,
                      })
                    }
                    placeholder="Supplier Partner UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Specification Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={editMatForm.specification_document_id}
                    onChange={(e) =>
                      setEditMatForm({
                        ...editMatForm,
                        specification_document_id: e.target.value,
                      })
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
                    value={editMatForm.specification_document_id}
                    onChange={(e) =>
                      setEditMatForm({
                        ...editMatForm,
                        specification_document_id: e.target.value,
                      })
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
                value={editMatForm.reason}
                onChange={(e) => setEditMatForm({ ...editMatForm, reason: e.target.value })}
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={savingMat}
                onClick={() => setEditMatOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingMat}>
                {savingMat ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Material Status / Qualification Transition Modal */}
      {matStatusOpen && selectedMaterial && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !changingMatStatus) setMatStatusOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(520px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleMaterialStatusSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>
                Update Material Status ({selectedMaterial.material_code})
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={changingMatStatus}
                onClick={() => setMatStatusOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={matStatusError} onDismiss={() => setMatStatusError(null)} />

            <div className="qms-field">
              <label>
                Material Status (current: {formatEnumLabel(selectedMaterial.material_status)})
              </label>
              <select
                className="qms-select"
                value={matStatusForm.material_status}
                onChange={(e) =>
                  setMatStatusForm({ ...matStatusForm, material_status: e.target.value })
                }
              >
                <option value="">No change</option>
                {availableMatTransitions.map((s) => (
                  <option key={s} value={s}>
                    {formatEnumLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label>
                Qualification Status (current:{" "}
                {formatEnumLabel(selectedMaterial.qualification_status)})
              </label>
              <select
                className="qms-select"
                value={matStatusForm.qualification_status}
                onChange={(e) =>
                  setMatStatusForm({ ...matStatusForm, qualification_status: e.target.value })
                }
              >
                <option value="">No change</option>
                {availableQualTransitions.map((s) => (
                  <option key={s} value={s}>
                    {formatEnumLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label>Audit Rationale * (min 3 chars)</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={matStatusForm.reason}
                onChange={(e) => setMatStatusForm({ ...matStatusForm, reason: e.target.value })}
                placeholder="Reason for status / qualification transition..."
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={changingMatStatus}
                onClick={() => setMatStatusOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="qms-btn qms-btn-primary"
                disabled={changingMatStatus}
              >
                {changingMatStatus ? "Updating..." : "Update Status"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Supplier Lot Modal */}
      {createLotOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingLot) setCreateLotOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(660px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleCreateLotSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Receive Supplier Lot</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={creatingLot}
                onClick={() => setCreateLotOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={createLotError} onDismiss={() => setCreateLotError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Material *</label>
                <select
                  className="qms-select"
                  value={lotForm.material_id}
                  onChange={(e) => handleSelectLotMaterial(e.target.value)}
                  required
                >
                  <option value="">Select material...</option>
                  {allMaterialsLookup.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.material_code} · {m.material_name} ({m.default_unit_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label>Supplier Partner *</label>
                {canReadPartners ? (
                  <select
                    className="qms-select"
                    value={lotForm.supplier_partner_id}
                    onChange={(e) =>
                      setLotForm({ ...lotForm, supplier_partner_id: e.target.value })
                    }
                    required
                  >
                    <option value="">Select supplier...</option>
                    {supplierPartners.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.partner_code} · {p.legal_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={lotForm.supplier_partner_id}
                    onChange={(e) =>
                      setLotForm({ ...lotForm, supplier_partner_id: e.target.value })
                    }
                    placeholder="Supplier Partner UUID"
                    required
                  />
                )}
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Supplier Lot Number *</label>
                <input
                  className="qms-input"
                  value={lotForm.supplier_lot_number}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, supplier_lot_number: e.target.value })
                  }
                  placeholder="Vendor lot/batch #"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Internal Lot Number (Optional)</label>
                <input
                  className="qms-input"
                  value={lotForm.internal_lot_number}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, internal_lot_number: e.target.value })
                  }
                  placeholder="Auto-generated if blank"
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Received Quantity *</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={lotForm.received_quantity}
                  onChange={(e) => setLotForm({ ...lotForm, received_quantity: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label>Unit Code *</label>
                <input
                  className="qms-input"
                  value={lotForm.unit_code}
                  onChange={(e) => setLotForm({ ...lotForm, unit_code: e.target.value })}
                  placeholder="e.g. KG"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Received Date *</label>
                <input
                  type="date"
                  className="qms-input"
                  value={lotForm.received_date}
                  onChange={(e) => setLotForm({ ...lotForm, received_date: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Manufacturing Date</label>
                <input
                  type="date"
                  className="qms-input"
                  value={lotForm.manufacturing_date}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, manufacturing_date: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>Expiry / Retest Date</label>
                <input
                  type="date"
                  className="qms-input"
                  value={lotForm.expiry_or_retest_date}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, expiry_or_retest_date: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Site (Optional)</label>
                {canReadSites ? (
                  <select
                    className="qms-select"
                    value={lotForm.site_id}
                    onChange={(e) => setLotForm({ ...lotForm, site_id: e.target.value })}
                  >
                    <option value="">Org-Wide</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_code} · {s.site_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={lotForm.site_id}
                    onChange={(e) => setLotForm({ ...lotForm, site_id: e.target.value })}
                    placeholder="Site UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Manufacturer Name</label>
                <input
                  className="qms-input"
                  value={lotForm.manufacturer_name}
                  onChange={(e) =>
                    setLotForm({ ...lotForm, manufacturer_name: e.target.value })
                  }
                />
              </div>

              <div className="qms-field">
                <label>COA Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={lotForm.coa_document_id}
                    onChange={(e) => setLotForm({ ...lotForm, coa_document_id: e.target.value })}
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
                    value={lotForm.coa_document_id}
                    onChange={(e) => setLotForm({ ...lotForm, coa_document_id: e.target.value })}
                    placeholder="COA Document UUID"
                  />
                )}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={creatingLot}
                onClick={() => setCreateLotOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creatingLot}>
                {creatingLot ? "Receiving..." : "Receive Lot"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Supplier Lot Detail Modal */}
      {selectedLot && !lotStatusOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedLot(null);
          }}
        >
          <div
            className="qms-modal"
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h3 style={{ margin: 0 }}>{selectedLot.internal_lot_number}</h3>
                <StatusBadge status={selectedLot.lot_status} />
                <span className="qms-badge qms-badge-neutral">Row v{selectedLot.row_version}</span>
              </div>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setSelectedLot(null)}
              >
                ×
              </button>
            </div>

            <div className="qms-grid-2">
              <div>
                <div className="qms-muted">Supplier Lot #</div>
                <strong>{selectedLot.supplier_lot_number}</strong>
              </div>
              <div>
                <div className="qms-muted">Material</div>
                <strong>
                  {materialMap[selectedLot.material_id]
                    ? `${materialMap[selectedLot.material_id].material_code} · ${
                        materialMap[selectedLot.material_id].material_name
                      }`
                    : selectedLot.material_id}
                </strong>
              </div>
              <div>
                <div className="qms-muted">Supplier Partner</div>
                <span>
                  {partnerMap[selectedLot.supplier_partner_id] ||
                    selectedLot.supplier_partner_id}
                </span>
              </div>
              <div>
                <div className="qms-muted">Site</div>
                <span>
                  {selectedLot.site_id
                    ? siteMap[selectedLot.site_id] || selectedLot.site_id
                    : "Org-Wide"}
                </span>
              </div>
              <div>
                <div className="qms-muted">Remaining / Received</div>
                <strong>
                  {selectedLot.remaining_quantity} / {selectedLot.received_quantity}{" "}
                  {selectedLot.unit_code}
                </strong>
              </div>
              <div>
                <div className="qms-muted">Manufacturer</div>
                <span>{selectedLot.manufacturer_name || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Received Date</div>
                <span>{selectedLot.received_date}</span>
              </div>
              <div>
                <div className="qms-muted">Manufacturing Date</div>
                <span>{selectedLot.manufacturing_date || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Expiry / Retest Date</div>
                <span>{selectedLot.expiry_or_retest_date || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">COA Document</div>
                <span>
                  {selectedLot.coa_document_id ? (
                    canReadDocs ? (
                      <Link
                        to={`/documents/${selectedLot.coa_document_id}`}
                        style={{ color: "var(--c-d0bdff)" }}
                      >
                        {docMap[selectedLot.coa_document_id] || selectedLot.coa_document_id}
                      </Link>
                    ) : (
                      selectedLot.coa_document_id
                    )
                  ) : (
                    "—"
                  )}
                </span>
              </div>
              <div>
                <div className="qms-muted">Approved At</div>
                <span>{formatDateTime(selectedLot.approved_at)}</span>
              </div>
              <div>
                <div className="qms-muted">Updated At</div>
                <span>{formatDateTime(selectedLot.updated_at)}</span>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setSelectedLot(null)}
              >
                Close
              </button>
              {canChangeLotStatus && lotStatusDecisions.length > 0 && (
                <button
                  type="button"
                  className="qms-btn qms-btn-primary"
                  onClick={() => setLotStatusOpen(true)}
                >
                  Change Lot Status
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Supplier Lot Status Transition Dialog */}
      <ReasonDialog
        open={lotStatusOpen}
        title={`Change Lot Status (${selectedLot?.internal_lot_number || ""})`}
        description={`Current status: ${formatEnumLabel(
          selectedLot?.lot_status
        )}. Note: maker-checker blocks releasing or rejecting a lot you received yourself.`}
        decisions={lotStatusDecisions}
        defaultDecision={lotStatusDecisions[0]?.value || ""}
        confirmLabel="Update Lot Status"
        loading={changingLotStatus}
        onSubmit={handleLotStatusSubmit}
        onCancel={() => setLotStatusOpen(false)}
      />
    </div>
  );
}
