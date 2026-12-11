import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import {
  consumeBatchMaterial,
  decideBatchDisposition,
  getBatchDetail,
  getProduct,
  linkBatchDocument,
  linkBatchRelationship,
  listActiveMemberships,
  listBatches,
  listDocuments,
  listMaterials,
  listSites,
  listSupplierLots,
  transitionBatchStatus,
  updateBatch,
  verifyBatchMaterial,
} from "../../api/catalogBatches";
import {
  BATCH_DISPOSITION_DECISION,
  BATCH_DOCUMENT_ROLE,
  BATCH_RELATION_TYPE,
  formatEnumLabel,
} from "../../constants/enums";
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
import { BatchGenealogyTab, BatchTraceabilityTab } from "./BatchTraceabilityTab";

const OPERATIONAL_BATCH_TRANSITIONS = {
  PLANNED: ["IN_PROCESS", "QUARANTINED"],
  IN_PROCESS: ["QUARANTINED", "UNDER_QUALITY_REVIEW"],
  QUARANTINED: ["UNDER_QUALITY_REVIEW"],
  UNDER_QUALITY_REVIEW: ["QUARANTINED"],
};

const DISPOSITION_ALLOWED_FROM = {
  RELEASED: ["IN_PROCESS", "QUARANTINED", "UNDER_QUALITY_REVIEW"],
  REWORKED: ["IN_PROCESS", "QUARANTINED", "UNDER_QUALITY_REVIEW"],
  QUARANTINED: ["IN_PROCESS", "QUARANTINED", "UNDER_QUALITY_REVIEW", "RELEASED"],
  REJECTED: ["IN_PROCESS", "QUARANTINED", "UNDER_QUALITY_REVIEW", "RELEASED"],
};

const IMMUTABLE_BATCH_STATUSES = new Set(["RELEASED", "REJECTED", "RECALLED", "EXPIRED"]);

function formatDateTime(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function formatMemberLabel(m) {
  const roles = (m.role_assignments || [])
    .map((r) => r.role_code)
    .filter(Boolean)
    .join(", ");
  const title = m.user?.full_name || m.designation || m.member_type || "Member";
  return `${title}${m.employee_code ? ` (${m.employee_code})` : ""}${roles ? ` · ${roles}` : ""} [${m.id.slice(0, 8)}]`;
}

export default function BatchDetailPage() {
  const { batchId } = useParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const orgId = auth.activeOrgId;
  const myMembershipId = auth.permissions?.membership_id || "";

  const canReadSites = usePermission("site.read");
  const canReadProduct = usePermission("product.read");
  const canReadMaterials = usePermission("material.read");
  const canReadDocs = usePermission("document.read");
  const canReadMemberships = usePermission("membership.read");
  const canReadTraceability = usePermission("traceability.read");
  const canReadGenealogy = usePermission("batch.genealogy.read");

  const canManageBatch = usePermission("batch.create");
  const canReleaseBatch = usePermission("batch.release");
  const canVerifyMaterial = useAnyPermission(["batch.create", "batch.release"]);

  const [batch, setBatch] = useState(null);
  const [product, setProduct] = useState(null);
  const [sites, setSites] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [docs, setDocs] = useState([]);
  const [members, setMembers] = useState([]);
  const [otherBatches, setOtherBatches] = useState([]);

  const [activeTab, setActiveTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null);

  // Operational Status dialog
  const [statusOpen, setStatusOpen] = useState(false);
  const [changingStatus, setChangingStatus] = useState(false);

  // Disposition modal
  const [dispOpen, setDispOpen] = useState(false);
  const [dispForm, setDispForm] = useState({
    disposition_decision: "RELEASED",
    proposed_by_membership_id: myMembershipId,
    bmr_reviewed: true,
    qc_passed: true,
    open_critical_deviations: false,
    packaging_verified: "true",
    checklist_notes: "",
    hold_or_rejection_reason: "",
    certificate_document_id: "",
    comments: "",
  });
  const [submittingDisp, setSubmittingDisp] = useState(false);
  const [dispError, setDispError] = useState(null);

  // Consume Material modal
  const [consumeOpen, setConsumeOpen] = useState(false);
  const [consumeForm, setConsumeForm] = useState({
    material_id: "",
    supplier_lot_id: "",
    quantity_consumed: "",
    unit_code: "",
    stage_name: "",
    evidence_document_id: "",
  });
  const [eligibleLots, setEligibleLots] = useState([]);
  const [lotsLoading, setLotsLoading] = useState(false);
  const [consuming, setConsuming] = useState(false);
  const [consumeError, setConsumeError] = useState(null);

  // Verify Material modal
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyNotes, setVerifyNotes] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState(null);

  // Link Relationship modal
  const [relOpen, setRelOpen] = useState(false);
  const [relForm, setRelForm] = useState({
    related_batch_id: "",
    direction: "CHILD",
    relation_type: "SPLIT",
    quantity: "",
    unit_code: "",
    notes: "",
  });
  const [linkingRel, setLinkingRel] = useState(false);
  const [relError, setRelError] = useState(null);

  // Link Document modal
  const [docOpen, setDocOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    document_id: "",
    document_role: "BMR",
  });
  const [linkingDoc, setLinkingDoc] = useState(false);
  const [docError, setDocError] = useState(null);

  const loadBatch = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getBatchDetail(batchId);
      setBatch(detail);
      if (canReadProduct && detail?.product_id) {
        getProduct(detail.product_id)
          .then((p) => setProduct(p))
          .catch(() => setProduct(null));
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [batchId, canReadProduct]);

  useEffect(() => {
    loadBatch();
  }, [loadBatch]);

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
    if (!canReadMemberships || !orgId) return;
    let cancelled = false;
    listActiveMemberships(orgId)
      .then((res) => {
        if (!cancelled) setMembers(res.items || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [canReadMemberships, orgId]);

  useEffect(() => {
    if (!relOpen) return;
    let cancelled = false;
    listBatches({ page: 1, page_size: 100 })
      .then((res) => {
        if (!cancelled) setOtherBatches((res.items || []).filter((b) => b.id !== batchId));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [relOpen, batchId]);

  const siteMap = useMemo(() => {
    const map = {};
    sites.forEach((s) => {
      map[s.id] = `${s.site_code} · ${s.site_name}`;
    });
    return map;
  }, [sites]);

  const materialMap = useMemo(() => {
    const map = {};
    materials.forEach((m) => {
      map[m.id] = m;
    });
    return map;
  }, [materials]);

  const docMap = useMemo(() => {
    const map = {};
    docs.forEach((d) => {
      map[d.id] = `${d.document_code ? `${d.document_code} · ` : ""}${d.title}`;
    });
    return map;
  }, [docs]);

  const memberMap = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.id] = formatMemberLabel(m);
    });
    return map;
  }, [members]);

  const isImmutable = batch ? IMMUTABLE_BATCH_STATUSES.has(batch.batch_status) : false;

  const statusDecisions = useMemo(() => {
    const allowed = OPERATIONAL_BATCH_TRANSITIONS[batch?.batch_status] || [];
    return allowed.map((s) => ({ value: s, label: formatEnumLabel(s) }));
  }, [batch?.batch_status]);

  const validDispositionDecisions = useMemo(() => {
    if (!batch) return [];
    return BATCH_DISPOSITION_DECISION.filter((dec) =>
      (DISPOSITION_ALLOWED_FROM[dec] || []).includes(batch.batch_status)
    );
  }, [batch]);

  // Edit Batch
  const openEditModal = () => {
    if (!batch) return;
    setEditForm({
      manufacturing_order_no: batch.manufacturing_order_no || "",
      expiry_date: batch.expiry_date || "",
      batch_size_value: batch.batch_size_value != null ? String(batch.batch_size_value) : "",
      batch_size_unit: batch.batch_size_unit || "",
      actual_yield_value:
        batch.actual_yield_value != null ? String(batch.actual_yield_value) : "",
      packaging_configuration: batch.packaging_configuration || "",
      primary_document_id: batch.primary_document_id || "",
      reason: "",
    });
    setEditError(null);
    setEditOpen(true);
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!batch) return;
    setEditError(null);

    if (editForm.expiry_date && editForm.expiry_date <= batch.manufacturing_date) {
      setEditError("Expiry date must be strictly after manufacturing date.");
      return;
    }
    if (editForm.batch_size_value !== "" && !(Number(editForm.batch_size_value) > 0)) {
      setEditError("Batch size value must be greater than 0.");
      return;
    }
    if (editForm.actual_yield_value !== "" && Number(editForm.actual_yield_value) < 0) {
      setEditError("Actual yield cannot be negative.");
      return;
    }

    setSavingEdit(true);
    try {
      await updateBatch(batch.id, {
        row_version: batch.row_version,
        manufacturing_order_no: editForm.manufacturing_order_no.trim() || null,
        expiry_date: editForm.expiry_date || null,
        batch_size_value:
          editForm.batch_size_value !== "" ? Number(editForm.batch_size_value) : null,
        batch_size_unit: editForm.batch_size_unit.trim() || null,
        actual_yield_value:
          editForm.actual_yield_value !== "" ? Number(editForm.actual_yield_value) : null,
        packaging_configuration: editForm.packaging_configuration.trim() || null,
        primary_document_id: editForm.primary_document_id.trim() || null,
        reason: editForm.reason.trim() || null,
      });
      toast.success(`Batch ${batch.batch_number} updated.`);
      setEditOpen(false);
      await loadBatch();
    } catch (err) {
      setEditError(err);
    } finally {
      setSavingEdit(false);
    }
  };

  // Transition Operational Status
  const handleStatusSubmit = async ({ reason, decision }) => {
    if (!batch || !decision) return;
    setChangingStatus(true);
    setError(null);
    try {
      await transitionBatchStatus(batch.id, {
        row_version: batch.row_version,
        to_status: decision,
        reason,
      });
      toast.success(`Batch ${batch.batch_number} transitioned to ${formatEnumLabel(decision)}.`);
      setStatusOpen(false);
      await loadBatch();
    } catch (err) {
      setError(err);
      setStatusOpen(false);
    } finally {
      setChangingStatus(false);
    }
  };

  // QA Disposition
  const openDispositionModal = () => {
    const defaultDec = validDispositionDecisions[0] || "RELEASED";
    setDispForm({
      disposition_decision: defaultDec,
      proposed_by_membership_id: myMembershipId,
      bmr_reviewed: true,
      qc_passed: true,
      open_critical_deviations: false,
      packaging_verified: "true",
      checklist_notes: "",
      hold_or_rejection_reason: "",
      certificate_document_id: "",
      comments: "",
    });
    setDispError(null);
    setDispOpen(true);
  };

  const handleDispositionSubmit = async (e) => {
    e.preventDefault();
    if (!batch) return;
    setDispError(null);

    if (!dispForm.proposed_by_membership_id.trim()) {
      setDispError("Proposer membership ID is required.");
      return;
    }
    if (
      (dispForm.disposition_decision === "REJECTED" ||
        dispForm.disposition_decision === "QUARANTINED") &&
      !dispForm.hold_or_rejection_reason.trim()
    ) {
      setDispError("Hold or rejection reason is required for QUARANTINED / REJECTED disposition.");
      return;
    }

    const packagingVal =
      dispForm.packaging_verified === "null"
        ? null
        : dispForm.packaging_verified === "true";

    setSubmittingDisp(true);
    try {
      await decideBatchDisposition(batch.id, {
        row_version: batch.row_version,
        disposition_decision: dispForm.disposition_decision,
        proposed_by_membership_id: dispForm.proposed_by_membership_id.trim(),
        checklist: {
          bmr_reviewed: Boolean(dispForm.bmr_reviewed),
          qc_passed: Boolean(dispForm.qc_passed),
          open_critical_deviations: Boolean(dispForm.open_critical_deviations),
          packaging_verified: packagingVal,
          notes: dispForm.checklist_notes.trim() || null,
        },
        hold_or_rejection_reason: dispForm.hold_or_rejection_reason.trim() || null,
        certificate_document_id: dispForm.certificate_document_id.trim() || null,
        comments: dispForm.comments.trim() || null,
      });
      toast.success(
        `Batch disposition decided: ${formatEnumLabel(dispForm.disposition_decision)}.`
      );
      setDispOpen(false);
      await loadBatch();
    } catch (err) {
      setDispError(err);
    } finally {
      setSubmittingDisp(false);
    }
  };

  // Consume Material
  const openConsumeModal = () => {
    setConsumeForm({
      material_id: "",
      supplier_lot_id: "",
      quantity_consumed: "",
      unit_code: "",
      stage_name: "",
      evidence_document_id: "",
    });
    setEligibleLots([]);
    setConsumeError(null);
    setConsumeOpen(true);
  };

  const handleConsumeMaterialChange = async (materialId) => {
    const mat = materialMap[materialId];
    setConsumeForm((prev) => ({
      ...prev,
      material_id: materialId,
      supplier_lot_id: "",
      unit_code: mat?.default_unit_code || prev.unit_code,
    }));
    if (!canReadMaterials || !materialId) {
      setEligibleLots([]);
      return;
    }
    setLotsLoading(true);
    try {
      const res = await listSupplierLots({
        material_id: materialId,
        lot_status: "RELEASED",
        page: 1,
        page_size: 100,
      });
      const items = (res.items || []).filter(
        (lot) =>
          Number(lot.remaining_quantity) > 0 &&
          (!lot.site_id || lot.site_id === batch?.site_id)
      );
      setEligibleLots(items);
    } catch {
      setEligibleLots([]);
    } finally {
      setLotsLoading(false);
    }
  };

  const handleConsumeLotChange = (lotId) => {
    const lot = eligibleLots.find((l) => l.id === lotId);
    setConsumeForm((prev) => ({
      ...prev,
      supplier_lot_id: lotId,
      unit_code: lot?.unit_code || prev.unit_code,
    }));
  };

  const handleConsumeSubmit = async (e) => {
    e.preventDefault();
    if (!batch) return;
    setConsumeError(null);

    if (!consumeForm.material_id.trim() || !consumeForm.supplier_lot_id.trim()) {
      setConsumeError("Material and Supplier Lot are required.");
      return;
    }
    if (!(Number(consumeForm.quantity_consumed) > 0)) {
      setConsumeError("Quantity consumed must be greater than 0.");
      return;
    }
    if (!consumeForm.unit_code.trim()) {
      setConsumeError("Unit code is required.");
      return;
    }

    setConsuming(true);
    try {
      await consumeBatchMaterial(batch.id, {
        material_id: consumeForm.material_id.trim(),
        supplier_lot_id: consumeForm.supplier_lot_id.trim(),
        quantity_consumed: Number(consumeForm.quantity_consumed),
        unit_code: consumeForm.unit_code.trim(),
        stage_name: consumeForm.stage_name.trim() || null,
        evidence_document_id: consumeForm.evidence_document_id.trim() || null,
      });
      toast.success("Material consumption recorded.");
      setConsumeOpen(false);
      await loadBatch();
    } catch (err) {
      setConsumeError(err);
    } finally {
      setConsuming(false);
    }
  };

  // Verify Consumption
  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!batch || !verifyTarget) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      await verifyBatchMaterial(batch.id, verifyTarget.id, {
        row_version: verifyTarget.row_version,
        notes: verifyNotes.trim() || null,
      });
      toast.success("Material consumption verified.");
      setVerifyTarget(null);
      setVerifyNotes("");
      await loadBatch();
    } catch (err) {
      setVerifyError(err);
    } finally {
      setVerifying(false);
    }
  };

  // Link Relationship
  const handleLinkRelSubmit = async (e) => {
    e.preventDefault();
    if (!batch) return;
    setRelError(null);
    if (!relForm.related_batch_id.trim()) {
      setRelError("Related batch is required.");
      return;
    }
    if (relForm.quantity !== "" && !(Number(relForm.quantity) > 0)) {
      setRelError("Quantity must be greater than 0.");
      return;
    }
    setLinkingRel(true);
    try {
      await linkBatchRelationship(batch.id, {
        related_batch_id: relForm.related_batch_id.trim(),
        direction: relForm.direction,
        relation_type: relForm.relation_type,
        quantity: relForm.quantity !== "" ? Number(relForm.quantity) : null,
        unit_code: relForm.unit_code.trim() || null,
        notes: relForm.notes.trim() || null,
      });
      toast.success("Batch genealogy relationship linked.");
      setRelOpen(false);
      await loadBatch();
    } catch (err) {
      setRelError(err);
    } finally {
      setLinkingRel(false);
    }
  };

  // Link Document
  const handleLinkDocSubmit = async (e) => {
    e.preventDefault();
    if (!batch) return;
    setDocError(null);
    if (!docForm.document_id.trim()) {
      setDocError("Document is required.");
      return;
    }
    setLinkingDoc(true);
    try {
      await linkBatchDocument(batch.id, {
        document_id: docForm.document_id.trim(),
        document_role: docForm.document_role,
      });
      toast.success("Document linked to batch.");
      setDocOpen(false);
      await loadBatch();
    } catch (err) {
      setDocError(err);
    } finally {
      setLinkingDoc(false);
    }
  };

  if (loading && !batch) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading batch details..." />
      </div>
    );
  }

  if (!batch) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error} onReload={loadBatch} />
        <Link to="/batches" className="qms-btn qms-btn-secondary" style={{ alignSelf: "flex-start" }}>
          ← Back to Batches
        </Link>
      </div>
    );
  }

  const consumptionColumns = [
    {
      key: "material_id",
      label: "Material",
      render: (row) => {
        const m = materialMap[row.material_id];
        return m ? `${m.material_code} · ${m.material_name}` : row.material_id;
      },
    },
    {
      key: "supplier_lot_id",
      label: "Supplier Lot ID",
      render: (row) => <span className="qms-muted">{row.supplier_lot_id}</span>,
    },
    {
      key: "quantity_consumed",
      label: "Quantity",
      render: (row) => (
        <strong>
          {row.quantity_consumed} {row.unit_code}
        </strong>
      ),
    },
    { key: "stage_name", label: "Stage" },
    {
      key: "issued_at",
      label: "Issued At",
      render: (row) => <span className="qms-muted">{formatDateTime(row.issued_at)}</span>,
    },
    {
      key: "verified_by_membership_id",
      label: "Verification",
      render: (row) =>
        row.verified_by_membership_id ? (
          <StatusBadge status="VERIFIED" />
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <StatusBadge status="PENDING" label="Unverified" />
            {canVerifyMaterial && (
              <button
                type="button"
                className="qms-btn qms-btn-sm qms-btn-secondary"
                onClick={() => {
                  setVerifyTarget(row);
                  setVerifyNotes("");
                  setVerifyError(null);
                }}
              >
                Verify
              </button>
            )}
          </div>
        ),
    },
  ];

  const statusHistoryColumns = [
    {
      key: "from_status",
      label: "From",
      render: (row) => (row.from_status ? <StatusBadge status={row.from_status} /> : "—"),
    },
    {
      key: "to_status",
      label: "To",
      render: (row) => <StatusBadge status={row.to_status} />,
    },
    { key: "reason", label: "Reason" },
    {
      key: "occurred_at",
      label: "Occurred At",
      render: (row) => <span className="qms-muted">{formatDateTime(row.occurred_at)}</span>,
    },
  ];

  const dispositionColumns = [
    {
      key: "disposition_decision",
      label: "Decision",
      render: (row) => <StatusBadge status={row.disposition_decision} />,
    },
    {
      key: "from_status",
      label: "From Status",
      render: (row) => <StatusBadge status={row.from_status} />,
    },
    {
      key: "quality_review_status",
      label: "QA Review",
      render: (row) => <StatusBadge status={row.quality_review_status} />,
    },
    {
      key: "checklist_json",
      label: "Checklist",
      render: (row) => {
        const c = row.checklist_json || {};
        return (
          <span className="qms-muted" style={{ fontSize: 11.5 }}>
            BMR: {c.bmr_reviewed ? "Yes" : "No"} · QC: {c.qc_passed ? "Pass" : "Fail"} · Open
            Crit Dev: {c.open_critical_deviations ? "Yes" : "No"}
          </span>
        );
      },
    },
    {
      key: "comments",
      label: "Comments / Reason",
      render: (row) => row.hold_or_rejection_reason || row.comments || "—",
    },
    {
      key: "decided_at",
      label: "Decided At",
      render: (row) => <span className="qms-muted">{formatDateTime(row.decided_at)}</span>,
    },
  ];

  const relColumns = (isParentList) => [
    {
      key: isParentList ? "parent_batch_id" : "child_batch_id",
      label: isParentList ? "Parent Batch" : "Child Batch",
      render: (row) => {
        const id = isParentList ? row.parent_batch_id : row.child_batch_id;
        return (
          <Link to={`/batches/${id}`} style={{ color: "var(--c-d0bdff)" }}>
            {id}
          </Link>
        );
      },
    },
    {
      key: "relation_type",
      label: "Type",
      render: (row) => <StatusBadge status={row.relation_type} />,
    },
    {
      key: "quantity",
      label: "Quantity",
      render: (row) =>
        row.quantity != null ? `${row.quantity} ${row.unit_code || ""}` : "—",
    },
    { key: "notes", label: "Notes" },
    {
      key: "event_at",
      label: "Linked At",
      render: (row) => <span className="qms-muted">{formatDateTime(row.event_at)}</span>,
    },
  ];

  const docLinkColumns = [
    {
      key: "document_id",
      label: "Document",
      render: (row) =>
        canReadDocs ? (
          <Link to={`/documents/${row.document_id}`} style={{ color: "var(--c-d0bdff)" }}>
            {docMap[row.document_id] || row.document_id}
          </Link>
        ) : (
          row.document_id
        ),
    },
    {
      key: "document_role",
      label: "Role",
      render: (row) => <StatusBadge status="GENERATED" label={formatEnumLabel(row.document_role)} />,
    },
    {
      key: "linked_at",
      label: "Linked At",
      render: (row) => <span className="qms-muted">{formatDateTime(row.linked_at)}</span>,
    },
  ];

  return (
    <div className="qms-page-wrap">
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Link to="/batches" className="qms-btn qms-btn-sm qms-btn-secondary">
          ← Batches
        </Link>
        <span className="qms-muted">/</span>
        <span className="qms-muted">{batch.batch_number}</span>
      </div>

      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">Manufacturing Batch Record</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 style={{ margin: 0 }}>{batch.batch_number}</h1>
            <StatusBadge status={batch.batch_status} />
            <StatusBadge status={batch.quality_review_status} />
            <span className="qms-badge qms-badge-neutral">Row v{batch.row_version}</span>
          </div>
          <p>
            Product:{" "}
            {product ? (
              <Link to={`/products/${product.id}`} style={{ color: "var(--c-d0bdff)" }}>
                {product.product_code} · {product.generic_name}
              </Link>
            ) : (
              batch.product_id
            )}{" "}
            · Site: {siteMap[batch.site_id] || batch.site_id}
          </p>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <PermissionGate permission="batch.create">
            {!isImmutable && (
              <button type="button" className="qms-btn qms-btn-secondary" onClick={openEditModal}>
                Edit Batch
              </button>
            )}
            {statusDecisions.length > 0 && (
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setStatusOpen(true)}
              >
                Transition Status
              </button>
            )}
          </PermissionGate>

          <PermissionGate permission="batch.release">
            {validDispositionDecisions.length > 0 && (
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={openDispositionModal}
              >
                QA Disposition
              </button>
            )}
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadBatch} onDismiss={() => setError(null)} />

      {batch.hold_or_rejection_reason && (
        <div className="qms-banner">
          <div>
            <strong>Hold / Rejection Reason:</strong> {batch.hold_or_rejection_reason}
          </div>
        </div>
      )}

      <div className="qms-tabs">
        <button
          type="button"
          className={`qms-tab ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          Overview & History
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "materials" ? "active" : ""}`}
          onClick={() => setActiveTab("materials")}
        >
          Material Consumption ({(batch.material_consumptions || []).length})
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "relations" ? "active" : ""}`}
          onClick={() => setActiveTab("relations")}
        >
          Relationships & Docs (
          {(batch.parent_relationships || []).length +
            (batch.child_relationships || []).length +
            (batch.document_links || []).length}
          )
        </button>
        {canReadGenealogy && (
          <button
            type="button"
            className={`qms-tab ${activeTab === "genealogy" ? "active" : ""}`}
            onClick={() => setActiveTab("genealogy")}
          >
            Genealogy
          </button>
        )}
        {canReadTraceability && (
          <button
            type="button"
            className={`qms-tab ${activeTab === "traceability" ? "active" : ""}`}
            onClick={() => setActiveTab("traceability")}
          >
            Traceability & Movements
          </button>
        )}
      </div>

      {activeTab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="qms-card">
            <h3 style={{ marginBottom: 14 }}>Batch Specifications & Yield</h3>
            <div className="qms-grid-4">
              <div>
                <div className="qms-muted">Manufacturing Date</div>
                <strong>{batch.manufacturing_date}</strong>
              </div>
              <div>
                <div className="qms-muted">Expiry Date</div>
                <strong>{batch.expiry_date}</strong>
              </div>
              <div>
                <div className="qms-muted">Batch Size</div>
                <strong>
                  {batch.batch_size_value} {batch.batch_size_unit}
                </strong>
              </div>
              <div>
                <div className="qms-muted">Actual Yield</div>
                <strong>
                  {batch.actual_yield_value != null
                    ? `${batch.actual_yield_value} ${batch.batch_size_unit}`
                    : "—"}
                </strong>
              </div>
              <div>
                <div className="qms-muted">Distributed Quantity</div>
                <strong>
                  {batch.distributed_quantity} {batch.batch_size_unit}
                </strong>
              </div>
              <div>
                <div className="qms-muted">Manufacturing Order #</div>
                <span>{batch.manufacturing_order_no || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Packaging Configuration</div>
                <span>{batch.packaging_configuration || "—"}</span>
              </div>
              <div>
                <div className="qms-muted">Released At</div>
                <span>{formatDateTime(batch.released_at)}</span>
              </div>
              <div>
                <div className="qms-muted">Released By</div>
                <span>
                  {batch.released_by_membership_id
                    ? memberMap[batch.released_by_membership_id] || batch.released_by_membership_id
                    : "—"}
                </span>
              </div>
              <div>
                <div className="qms-muted">Primary BMR Document</div>
                <span>
                  {batch.primary_document_id ? (
                    canReadDocs ? (
                      <Link
                        to={`/documents/${batch.primary_document_id}`}
                        style={{ color: "var(--c-d0bdff)" }}
                      >
                        {docMap[batch.primary_document_id] || batch.primary_document_id}
                      </Link>
                    ) : (
                      batch.primary_document_id
                    )
                  ) : (
                    "—"
                  )}
                </span>
              </div>
              <div>
                <div className="qms-muted">Created At</div>
                <span>{formatDateTime(batch.created_at)}</span>
              </div>
              <div>
                <div className="qms-muted">Updated At</div>
                <span>{formatDateTime(batch.updated_at)}</span>
              </div>
            </div>
          </div>

          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>
              QA Dispositions ({(batch.dispositions || []).length})
            </h3>
            <DataTable
              columns={dispositionColumns}
              data={batch.dispositions || []}
              emptyTitle="No QA dispositions recorded"
              emptyDescription="QA disposition records appear here once decided."
            />
          </div>

          <div className="qms-card">
            <h3 style={{ marginBottom: 12 }}>
              Status History ({(batch.status_history || []).length})
            </h3>
            <DataTable
              columns={statusHistoryColumns}
              data={batch.status_history || []}
              emptyTitle="No status transitions"
              emptyDescription="Batch lifecycle status changes are recorded here."
            />
          </div>
        </div>
      )}

      {activeTab === "materials" && (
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
              <h3 style={{ margin: 0 }}>Material Consumption & Dispensing</h3>
              <span className="qms-muted">
                Only RELEASED, non-expired supplier lots from this site (or org-wide) can be
                consumed. Verifications enforce maker-checker separation.
              </span>
            </div>
            {canManageBatch && !isImmutable && (
              <button type="button" className="qms-btn qms-btn-primary" onClick={openConsumeModal}>
                + Consume Material
              </button>
            )}
          </div>
          <DataTable
            columns={consumptionColumns}
            data={batch.material_consumptions || []}
            emptyTitle="No material consumptions"
            emptyDescription="Record raw material or packaging lot consumptions for this batch."
          />
        </div>
      )}

      {activeTab === "relations" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
                <h3 style={{ margin: 0 }}>Batch Genealogy Relationships</h3>
                <span className="qms-muted">
                  Parent and child batch links (split, merge, rework, repack, conversion).
                </span>
              </div>
              {canManageBatch && (
                <button
                  type="button"
                  className="qms-btn qms-btn-primary"
                  onClick={() => {
                    setRelForm({
                      related_batch_id: "",
                      direction: "CHILD",
                      relation_type: "SPLIT",
                      quantity: "",
                      unit_code: batch.batch_size_unit || "",
                      notes: "",
                    });
                    setRelError(null);
                    setRelOpen(true);
                  }}
                >
                  + Link Relationship
                </button>
              )}
            </div>

            <div className="qms-grid-2">
              <div>
                <h4 style={{ margin: "0 0 8px" }}>
                  Parent Batches ({(batch.parent_relationships || []).length})
                </h4>
                <DataTable
                  columns={relColumns(true)}
                  data={batch.parent_relationships || []}
                  emptyTitle="No parent relationships"
                  emptyDescription="No upstream parent batches linked."
                />
              </div>
              <div>
                <h4 style={{ margin: "0 0 8px" }}>
                  Child Batches ({(batch.child_relationships || []).length})
                </h4>
                <DataTable
                  columns={relColumns(false)}
                  data={batch.child_relationships || []}
                  emptyTitle="No child relationships"
                  emptyDescription="No downstream child batches linked."
                />
              </div>
            </div>
          </div>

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
                <h3 style={{ margin: 0 }}>Linked Batch Documents</h3>
                <span className="qms-muted">
                  Controlled BMR, BPR, COA, QC raw data, and packaging records.
                </span>
              </div>
              {canManageBatch && (
                <button
                  type="button"
                  className="qms-btn qms-btn-primary"
                  onClick={() => {
                    setDocForm({ document_id: "", document_role: "BMR" });
                    setDocError(null);
                    setDocOpen(true);
                  }}
                >
                  + Link Document
                </button>
              )}
            </div>
            <DataTable
              columns={docLinkColumns}
              data={batch.document_links || []}
              emptyTitle="No linked documents"
              emptyDescription="Link controlled documents to this batch."
            />
          </div>
        </div>
      )}

      {activeTab === "genealogy" && canReadGenealogy && (
        <BatchGenealogyTab batchId={batch.id} />
      )}

      {activeTab === "traceability" && canReadTraceability && (
        <BatchTraceabilityTab batchId={batch.id} />
      )}

      {/* Edit Batch Modal */}
      {editOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(640px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleEditSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Edit Batch ({batch.batch_number})</h3>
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
                await loadBatch();
              }}
              onDismiss={() => setEditError(null)}
            />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Manufacturing Order #</label>
                <input
                  className="qms-input"
                  value={editForm.manufacturing_order_no}
                  onChange={(e) =>
                    setEditForm({ ...editForm, manufacturing_order_no: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>Expiry Date (after {batch.manufacturing_date})</label>
                <input
                  type="date"
                  className="qms-input"
                  value={editForm.expiry_date}
                  onChange={(e) => setEditForm({ ...editForm, expiry_date: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Batch Size Value</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={editForm.batch_size_value}
                  onChange={(e) => setEditForm({ ...editForm, batch_size_value: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Batch Size Unit</label>
                <input
                  className="qms-input"
                  value={editForm.batch_size_unit}
                  onChange={(e) => setEditForm({ ...editForm, batch_size_unit: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Actual Yield Value</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="qms-input"
                  value={editForm.actual_yield_value}
                  onChange={(e) =>
                    setEditForm({ ...editForm, actual_yield_value: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Packaging Configuration</label>
                <input
                  className="qms-input"
                  value={editForm.packaging_configuration}
                  onChange={(e) =>
                    setEditForm({ ...editForm, packaging_configuration: e.target.value })
                  }
                />
              </div>
              <div className="qms-field">
                <label>Primary BMR Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={editForm.primary_document_id}
                    onChange={(e) =>
                      setEditForm({ ...editForm, primary_document_id: e.target.value })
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
                    value={editForm.primary_document_id}
                    onChange={(e) =>
                      setEditForm({ ...editForm, primary_document_id: e.target.value })
                    }
                    placeholder="Document UUID"
                  />
                )}
              </div>
            </div>

            <div className="qms-field">
              <label>Update Rationale</label>
              <textarea
                className="qms-textarea"
                rows={2}
                value={editForm.reason}
                onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                placeholder="Optional audit reason for batch update..."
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

      {/* Operational Status Transition Dialog */}
      <ReasonDialog
        open={statusOpen}
        title={`Transition Batch Status (${batch.batch_number})`}
        description={`Current status: ${formatEnumLabel(
          batch.batch_status
        )}. Release, rejection, and rework decisions require QA Disposition.`}
        decisions={statusDecisions}
        defaultDecision={statusDecisions[0]?.value || ""}
        confirmLabel="Transition Status"
        loading={changingStatus}
        onSubmit={handleStatusSubmit}
        onCancel={() => setStatusOpen(false)}
      />

      {/* QA Disposition Modal */}
      {dispOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submittingDisp) setDispOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(640px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleDispositionSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>QA Batch Disposition ({batch.batch_number})</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={submittingDisp}
                onClick={() => setDispOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={dispError}
              onReload={async () => {
                setDispOpen(false);
                await loadBatch();
              }}
              onDismiss={() => setDispError(null)}
            />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Disposition Decision *</label>
                <select
                  className="qms-select"
                  value={dispForm.disposition_decision}
                  onChange={(e) =>
                    setDispForm({ ...dispForm, disposition_decision: e.target.value })
                  }
                >
                  {validDispositionDecisions.map((d) => (
                    <option key={d} value={d}>
                      {formatEnumLabel(d)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label>Proposed By Membership *</label>
                {canReadMemberships && members.length > 0 ? (
                  <select
                    className="qms-select"
                    value={dispForm.proposed_by_membership_id}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, proposed_by_membership_id: e.target.value })
                    }
                    required
                  >
                    <option value="">Select proposer...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatMemberLabel(m)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="qms-input"
                    value={dispForm.proposed_by_membership_id}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, proposed_by_membership_id: e.target.value })
                    }
                    placeholder="Proposer Membership UUID"
                    required
                  />
                )}
                {dispForm.proposed_by_membership_id &&
                  dispForm.proposed_by_membership_id === myMembershipId && (
                    <span className="qms-muted" style={{ fontSize: 11.5, color: "var(--c-e9bd75)" }}>
                      Maker-checker policy requires proposer to be a different user than the
                      approver.
                    </span>
                  )}
              </div>
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: "var(--c-0d1726)",
                border: "1px solid var(--c-30415a)",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <strong style={{ fontSize: 12.5 }}>QA Release Checklist</strong>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={dispForm.bmr_reviewed}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, bmr_reviewed: e.target.checked })
                    }
                  />
                  BMR Reviewed
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={dispForm.qc_passed}
                    onChange={(e) => setDispForm({ ...dispForm, qc_passed: e.target.checked })}
                  />
                  QC Passed
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={dispForm.open_critical_deviations}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, open_critical_deviations: e.target.checked })
                    }
                  />
                  Open Critical Deviations
                </label>
              </div>
              <div className="qms-grid-2">
                <div className="qms-field">
                  <label>Packaging Verified</label>
                  <select
                    className="qms-select"
                    value={dispForm.packaging_verified}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, packaging_verified: e.target.value })
                    }
                  >
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                    <option value="null">Not Applicable</option>
                  </select>
                </div>
                <div className="qms-field">
                  <label>Checklist Notes</label>
                  <input
                    className="qms-input"
                    value={dispForm.checklist_notes}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, checklist_notes: e.target.value })
                    }
                    placeholder="Optional checklist remarks"
                  />
                </div>
              </div>
            </div>

            {(dispForm.disposition_decision === "REJECTED" ||
              dispForm.disposition_decision === "QUARANTINED") && (
              <div className="qms-field">
                <label>Hold / Rejection Reason *</label>
                <textarea
                  className="qms-textarea"
                  rows={2}
                  value={dispForm.hold_or_rejection_reason}
                  onChange={(e) =>
                    setDispForm({ ...dispForm, hold_or_rejection_reason: e.target.value })
                  }
                  placeholder="Required reason for quarantine hold or rejection..."
                  required
                />
              </div>
            )}

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Disposition Certificate Document</label>
                {canReadDocs ? (
                  <select
                    className="qms-select"
                    value={dispForm.certificate_document_id}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, certificate_document_id: e.target.value })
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
                    value={dispForm.certificate_document_id}
                    onChange={(e) =>
                      setDispForm({ ...dispForm, certificate_document_id: e.target.value })
                    }
                    placeholder="Optional Certificate Document UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label>Disposition Comments</label>
                <input
                  className="qms-input"
                  value={dispForm.comments}
                  onChange={(e) => setDispForm({ ...dispForm, comments: e.target.value })}
                  placeholder="Optional QA disposition comments"
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={submittingDisp}
                onClick={() => setDispOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={submittingDisp}>
                {submittingDisp ? "Recording..." : "Submit Disposition"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Consume Material Modal */}
      {consumeOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !consuming) setConsumeOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(600px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleConsumeSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Consume Material ({batch.batch_number})</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={consuming}
                onClick={() => setConsumeOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={consumeError} onDismiss={() => setConsumeError(null)} />

            <div className="qms-field">
              <label>Material *</label>
              {canReadMaterials ? (
                <select
                  className="qms-select"
                  value={consumeForm.material_id}
                  onChange={(e) => handleConsumeMaterialChange(e.target.value)}
                  required
                >
                  <option value="">Select material...</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id} disabled={m.material_status === "BLOCKED"}>
                      {m.material_code} · {m.material_name} ({m.material_status})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="qms-input"
                  value={consumeForm.material_id}
                  onChange={(e) =>
                    setConsumeForm({ ...consumeForm, material_id: e.target.value })
                  }
                  placeholder="Material UUID"
                  required
                />
              )}
            </div>

            <div className="qms-field">
              <label>Released Supplier Lot *</label>
              {canReadMaterials ? (
                <>
                  <select
                    className="qms-select"
                    value={consumeForm.supplier_lot_id}
                    onChange={(e) => handleConsumeLotChange(e.target.value)}
                    disabled={lotsLoading || !consumeForm.material_id}
                    required
                  >
                    <option value="">
                      {lotsLoading
                        ? "Loading released lots..."
                        : consumeForm.material_id
                        ? eligibleLots.length > 0
                          ? "Select released supplier lot..."
                          : "No RELEASED lots with remaining quantity"
                        : "Select a material first"}
                    </option>
                    {eligibleLots.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.internal_lot_number} (Vendor: {l.supplier_lot_number}) · Rem:{" "}
                        {l.remaining_quantity} {l.unit_code}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <input
                  className="qms-input"
                  value={consumeForm.supplier_lot_id}
                  onChange={(e) =>
                    setConsumeForm({ ...consumeForm, supplier_lot_id: e.target.value })
                  }
                  placeholder="Released Supplier Lot UUID"
                  required
                />
              )}
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label>Quantity Consumed *</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={consumeForm.quantity_consumed}
                  onChange={(e) =>
                    setConsumeForm({ ...consumeForm, quantity_consumed: e.target.value })
                  }
                  required
                />
              </div>
              <div className="qms-field">
                <label>Unit Code *</label>
                <input
                  className="qms-input"
                  value={consumeForm.unit_code}
                  onChange={(e) => setConsumeForm({ ...consumeForm, unit_code: e.target.value })}
                  placeholder="Must match lot unit"
                  required
                />
              </div>
              <div className="qms-field">
                <label>Stage Name</label>
                <input
                  className="qms-input"
                  value={consumeForm.stage_name}
                  onChange={(e) => setConsumeForm({ ...consumeForm, stage_name: e.target.value })}
                  placeholder="e.g. DISPENSING"
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Evidence Document (Optional)</label>
              {canReadDocs ? (
                <select
                  className="qms-select"
                  value={consumeForm.evidence_document_id}
                  onChange={(e) =>
                    setConsumeForm({ ...consumeForm, evidence_document_id: e.target.value })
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
                  value={consumeForm.evidence_document_id}
                  onChange={(e) =>
                    setConsumeForm({ ...consumeForm, evidence_document_id: e.target.value })
                  }
                  placeholder="Optional Document UUID"
                />
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={consuming}
                onClick={() => setConsumeOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={consuming}>
                {consuming ? "Recording..." : "Record Consumption"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Verify Consumption Modal */}
      {verifyTarget && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !verifying) setVerifyTarget(null);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(480px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleVerifySubmit}
          >
            <h3 style={{ margin: 0 }}>Verify Material Consumption</h3>
            <p className="qms-muted" style={{ margin: 0 }}>
              Verify {verifyTarget.quantity_consumed} {verifyTarget.unit_code}
              {verifyTarget.stage_name ? ` (${verifyTarget.stage_name})` : ""}. Maker-checker
              policy prevents the issuer from verifying their own dispensing.
            </p>
            <ErrorBanner error={verifyError} onDismiss={() => setVerifyError(null)} />
            <div className="qms-field">
              <label>Verification Notes (Optional)</label>
              <textarea
                className="qms-textarea"
                rows={3}
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Optional dual-check verification notes..."
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={verifying}
                onClick={() => setVerifyTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={verifying}>
                {verifying ? "Verifying..." : "Confirm Verification"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Link Relationship Modal */}
      {relOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !linkingRel) setRelOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(560px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleLinkRelSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Link Batch Relationship</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={linkingRel}
                onClick={() => setRelOpen(false)}
              >
                ×
              </button>
            </div>
            <ErrorBanner error={relError} onDismiss={() => setRelError(null)} />

            <div className="qms-field">
              <label>Related Batch *</label>
              {otherBatches.length > 0 ? (
                <select
                  className="qms-select"
                  value={relForm.related_batch_id}
                  onChange={(e) => setRelForm({ ...relForm, related_batch_id: e.target.value })}
                  required
                >
                  <option value="">Select batch...</option>
                  {otherBatches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number} ({b.batch_status})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className="qms-input"
                  value={relForm.related_batch_id}
                  onChange={(e) => setRelForm({ ...relForm, related_batch_id: e.target.value })}
                  placeholder="Related Batch UUID"
                  required
                />
              )}
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Direction *</label>
                <select
                  className="qms-select"
                  value={relForm.direction}
                  onChange={(e) => setRelForm({ ...relForm, direction: e.target.value })}
                >
                  <option value="CHILD">Related batch is CHILD of this batch</option>
                  <option value="PARENT">Related batch is PARENT of this batch</option>
                </select>
              </div>
              <div className="qms-field">
                <label>Relation Type *</label>
                <select
                  className="qms-select"
                  value={relForm.relation_type}
                  onChange={(e) => setRelForm({ ...relForm, relation_type: e.target.value })}
                >
                  {BATCH_RELATION_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Quantity (Optional)</label>
                <input
                  type="number"
                  step="any"
                  min="0.0001"
                  className="qms-input"
                  value={relForm.quantity}
                  onChange={(e) => setRelForm({ ...relForm, quantity: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Unit Code</label>
                <input
                  className="qms-input"
                  value={relForm.unit_code}
                  onChange={(e) => setRelForm({ ...relForm, unit_code: e.target.value })}
                />
              </div>
            </div>

            <div className="qms-field">
              <label>Notes</label>
              <textarea
                className="qms-textarea"
                rows={2}
                value={relForm.notes}
                onChange={(e) => setRelForm({ ...relForm, notes: e.target.value })}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={linkingRel}
                onClick={() => setRelOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={linkingRel}>
                {linkingRel ? "Linking..." : "Link Relationship"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Link Document Modal */}
      {docOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !linkingDoc) setDocOpen(false);
          }}
        >
          <form
            className="qms-modal"
            style={{ width: "min(500px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
            onSubmit={handleLinkDocSubmit}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Link Document to Batch</h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={linkingDoc}
                onClick={() => setDocOpen(false)}
              >
                ×
              </button>
            </div>
            <ErrorBanner error={docError} onDismiss={() => setDocError(null)} />

            <div className="qms-field">
              <label>Document *</label>
              {canReadDocs ? (
                <select
                  className="qms-select"
                  value={docForm.document_id}
                  onChange={(e) => setDocForm({ ...docForm, document_id: e.target.value })}
                  required
                >
                  <option value="">Select document...</option>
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
                  value={docForm.document_id}
                  onChange={(e) => setDocForm({ ...docForm, document_id: e.target.value })}
                  placeholder="Document UUID"
                  required
                />
              )}
            </div>

            <div className="qms-field">
              <label>Document Role *</label>
              <select
                className="qms-select"
                value={docForm.document_role}
                onChange={(e) => setDocForm({ ...docForm, document_role: e.target.value })}
              >
                {BATCH_DOCUMENT_ROLE.map((r) => (
                  <option key={r} value={r}>
                    {formatEnumLabel(r)}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={linkingDoc}
                onClick={() => setDocOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={linkingDoc}>
                {linkingDoc ? "Linking..." : "Link Document"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
