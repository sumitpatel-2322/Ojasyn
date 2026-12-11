import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import {
  activateSopRevision,
  addSopStep,
  approveSopRevision,
  createSopRevision,
  getSop,
  listDocuments,
  listOrgDepartments,
  listOrgSites,
  listSopRevisions,
  submitSopRevisionReview,
  updateSop,
  updateSopStep,
} from "../../api/docsSops";
import {
  SOP_PARAMETER_DATA_TYPE,
  SOP_STATUS,
  formatEnumLabel,
} from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import EmptyState from "../../components/common/EmptyState";
import ReasonDialog from "../../components/common/ReasonDialog";
import {
  PermissionGate,
  useAnyPermission,
  usePermission,
} from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import { upsertCachedSop } from "./sopCache";

const SOP_STATUS_TRANSITIONS = {
  DRAFT: ["DRAFT", "ACTIVE", "OBSOLETE", "ARCHIVED"],
  ACTIVE: ["ACTIVE", "SUPERSEDED", "OBSOLETE", "ARCHIVED"],
  SUPERSEDED: ["SUPERSEDED", "OBSOLETE", "ARCHIVED"],
  OBSOLETE: ["OBSOLETE", "ARCHIVED"],
  ARCHIVED: ["ARCHIVED"],
};

const EMPTY_STEP_FORM = {
  step_code: "",
  step_sequence: 1,
  process_stage: "",
  title: "",
  instruction: "",
  is_mandatory: true,
  parameter_name: "",
  parameter_code: "",
  expected_data_type: "NONE",
  unit_code: "",
  min_value: "",
  max_value: "",
  target_value: "",
  expected_text_value: "",
  acceptance_criteria: "",
  requires_operator_signoff: true,
  requires_checker_signoff: false,
  requires_qa_signoff: false,
  required_equipment_category: "",
  required_equipment_code: "",
};

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function toDatetimeLocalValue(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function nowDatetimeLocalValue() {
  return toDatetimeLocalValue(new Date().toISOString());
}

export default function SOPDetailPage() {
  const { sopId } = useParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canManageSop = usePermission("sop.manage");
  const canApproveSop = usePermission("sop.approve");
  const canActivateSop = useAnyPermission(["sop.approve", "sop.manage"]);
  const canReadSites = usePermission("site.read");
  const canReadDepts = usePermission("org.read");
  const canReadDocs = usePermission("document.read");
  const orgId = auth.activeOrgId;

  const [sop, setSop] = useState(null);
  const [revisions, setRevisions] = useState([]);
  const [selectedRevId, setSelectedRevId] = useState(null);

  const [sites, setSites] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [documents, setDocuments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit SOP Modal
  const [editSopOpen, setEditSopOpen] = useState(false);
  const [editSopForm, setEditSopForm] = useState({});
  const [savingSop, setSavingSop] = useState(false);
  const [editSopError, setEditSopError] = useState(null);

  // Create Revision Modal
  const [createRevOpen, setCreateRevOpen] = useState(false);
  const [createRevForm, setCreateRevForm] = useState({});
  const [creatingRev, setCreatingRev] = useState(false);
  const [createRevError, setCreateRevError] = useState(null);

  // Lifecycle modals (Submit Review, Approve/Reject, Activate)
  const [submitReviewOpen, setSubmitReviewOpen] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);

  const [approveOpen, setApproveOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  const [activateOpen, setActivateOpen] = useState(false);
  const [activateForm, setActivateForm] = useState({
    effective_from: "",
    effective_to: "",
    comments: "",
  });
  const [activating, setActivating] = useState(false);
  const [activateError, setActivateError] = useState(null);

  // Step Add / Edit Modal
  const [stepModalOpen, setStepModalOpen] = useState(false);
  const [editingStep, setEditingStep] = useState(null);
  const [stepForm, setStepForm] = useState(EMPTY_STEP_FORM);
  const [savingStep, setSavingStep] = useState(false);
  const [stepError, setStepError] = useState(null);

  const loadData = useCallback(
    async (preferredRevId = null) => {
      if (!sopId) return;
      setLoading(true);
      setError(null);
      try {
        const [sopData, revList] = await Promise.all([
          getSop(sopId),
          listSopRevisions(sopId),
        ]);
        setSop(sopData);
        if (orgId && sopData?.id) {
          upsertCachedSop(orgId, sopData);
        }
        const revs = Array.isArray(revList) ? revList : [];
        setRevisions(revs);
        setSelectedRevId((prev) => {
          const targetId = preferredRevId || prev;
          if (targetId && revs.some((r) => r.id === targetId)) return targetId;
          if (sopData.current_revision_id && revs.some((r) => r.id === sopData.current_revision_id)) {
            return sopData.current_revision_id;
          }
          return revs[0]?.id || null;
        });
      } catch (err) {
        setError(err);
      } finally {
        setLoading(false);
      }
    },
    [sopId, orgId]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    if (canReadSites) {
      listOrgSites(orgId, { page: 1, page_size: 50 })
        .then((res) => {
          if (!cancelled) setSites(res.items || []);
        })
        .catch(() => {
          if (!cancelled) setSites([]);
        });
    } else {
      setSites([]);
    }

    if (canReadDepts) {
      listOrgDepartments(orgId, { page: 1, page_size: 50 })
        .then((res) => {
          if (!cancelled) setDepartments(res.items || []);
        })
        .catch(() => {
          if (!cancelled) setDepartments([]);
        });
    } else {
      setDepartments([]);
    }

    if (canReadDocs) {
      listDocuments({ page: 1, page_size: 50 })
        .then((res) => {
          if (!cancelled) setDocuments(res.items || []);
        })
        .catch(() => {
          if (!cancelled) setDocuments([]);
        });
    } else {
      setDocuments([]);
    }

    return () => {
      cancelled = true;
    };
  }, [orgId, canReadSites, canReadDepts, canReadDocs]);

  const sortedRevisions = useMemo(() => {
    const list = [...revisions];
    list.sort((a, b) => (b.revision_sequence || 0) - (a.revision_sequence || 0));
    return list;
  }, [revisions]);

  const selectedRevision = useMemo(
    () => sortedRevisions.find((r) => r.id === selectedRevId) || sortedRevisions[0] || null,
    [sortedRevisions, selectedRevId]
  );

  const sortedSteps = useMemo(() => {
    const list = [...(selectedRevision?.steps || [])];
    list.sort((a, b) => (a.step_sequence || 0) - (b.step_sequence || 0));
    return list;
  }, [selectedRevision]);

  const siteLabel = useCallback(
    (id) => {
      if (!id) return "Organization-wide";
      const found = sites.find((s) => s.id === id);
      return found ? `${found.site_name} (${found.site_code})` : id;
    },
    [sites]
  );

  const deptLabel = useCallback(
    (id) => {
      if (!id) return "—";
      const found = departments.find((d) => d.id === id);
      return found ? `${found.department_name} (${found.department_code})` : id;
    },
    [departments]
  );

  // --- Edit SOP ---
  const openEditSopModal = () => {
    if (!sop) return;
    setEditSopForm({
      title: sop.title || "",
      description: sop.description || "",
      category: sop.category || "",
      sop_status: sop.sop_status || "DRAFT",
      site_id: sop.site_id || "",
      department_id: sop.department_id || "",
      document_id: sop.document_id || "",
    });
    setEditSopError(null);
    setEditSopOpen(true);
  };

  const handleEditSopSubmit = async (e) => {
    e.preventDefault();
    if (!sop) return;
    setEditSopError(null);
    if (editSopForm.title.trim().length < 2) {
      setEditSopError("Title must be at least 2 characters.");
      return;
    }
    setSavingSop(true);
    try {
      await updateSop(sop.id, {
        row_version: sop.row_version,
        title: editSopForm.title.trim(),
        description: editSopForm.description.trim() || null,
        category: editSopForm.category.trim() || null,
        sop_status: editSopForm.sop_status,
        site_id: editSopForm.site_id.trim() || null,
        department_id: editSopForm.department_id.trim() || null,
        document_id: editSopForm.document_id.trim() || null,
      });
      toast.success(`SOP ${sop.sop_code} updated.`);
      setEditSopOpen(false);
      await loadData();
    } catch (err) {
      setEditSopError(err);
    } finally {
      setSavingSop(false);
    }
  };

  // --- Create Revision ---
  const openCreateRevModal = () => {
    const nextSeq =
      sortedRevisions.reduce((max, r) => Math.max(max, r.revision_sequence || 0), 0) + 1;
    setCreateRevForm({
      revision_number: `Rev ${nextSeq}.0`,
      revision_description: "",
      change_reason: "",
      effective_from: "",
      effective_to: "",
      site_id: sop?.site_id || "",
      document_id: sop?.document_id || "",
      supersedes_revision_id: sop?.current_revision_id || "",
    });
    setCreateRevError(null);
    setCreateRevOpen(true);
  };

  const handleCreateRevSubmit = async (e) => {
    e.preventDefault();
    if (!sop) return;
    setCreateRevError(null);

    if (!createRevForm.revision_number.trim()) {
      setCreateRevError("Revision number is required.");
      return;
    }
    if (createRevForm.effective_to) {
      if (!createRevForm.effective_from) {
        setCreateRevError("effective_from is required when effective_to is provided.");
        return;
      }
      if (new Date(createRevForm.effective_to) <= new Date(createRevForm.effective_from)) {
        setCreateRevError("effective_to must be strictly after effective_from.");
        return;
      }
    }

    setCreatingRev(true);
    try {
      const created = await createSopRevision(sop.id, {
        revision_number: createRevForm.revision_number.trim(),
        revision_description: createRevForm.revision_description.trim() || null,
        change_reason: createRevForm.change_reason.trim() || null,
        effective_from: createRevForm.effective_from
          ? new Date(createRevForm.effective_from).toISOString()
          : null,
        effective_to: createRevForm.effective_to
          ? new Date(createRevForm.effective_to).toISOString()
          : null,
        site_id: createRevForm.site_id.trim() || null,
        document_id: createRevForm.document_id.trim() || null,
        supersedes_revision_id: createRevForm.supersedes_revision_id.trim() || null,
      });
      toast.success(`Revision ${created.revision_number} created.`);
      setCreateRevOpen(false);
      await loadData(created.id);
    } catch (err) {
      setCreateRevError(err);
    } finally {
      setCreatingRev(false);
    }
  };

  // --- Lifecycle Transitions ---
  const handleSubmitReview = async ({ reason }) => {
    if (!sop || !selectedRevision) return;
    setSubmittingReview(true);
    setError(null);
    try {
      await submitSopRevisionReview(sop.id, selectedRevision.id, {
        row_version: selectedRevision.row_version,
        comments: reason,
      });
      toast.success(`Revision ${selectedRevision.revision_number} submitted for review.`);
      setSubmitReviewOpen(false);
      await loadData(selectedRevision.id);
    } catch (err) {
      setError(err);
      setSubmitReviewOpen(false);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleApproveReject = async ({ reason, decision }) => {
    if (!sop || !selectedRevision) return;
    setApproving(true);
    setError(null);
    try {
      await approveSopRevision(sop.id, selectedRevision.id, {
        row_version: selectedRevision.row_version,
        decision: decision || "APPROVED",
        comments: reason,
      });
      toast.success(
        `Revision ${selectedRevision.revision_number} ${
          decision === "REJECTED" ? "rejected" : "approved"
        }.`
      );
      setApproveOpen(false);
      await loadData(selectedRevision.id);
    } catch (err) {
      setError(err);
      setApproveOpen(false);
    } finally {
      setApproving(false);
    }
  };

  const openActivateModal = () => {
    if (!selectedRevision) return;
    setActivateForm({
      effective_from: selectedRevision.effective_from
        ? toDatetimeLocalValue(selectedRevision.effective_from)
        : nowDatetimeLocalValue(),
      effective_to: selectedRevision.effective_to
        ? toDatetimeLocalValue(selectedRevision.effective_to)
        : "",
      comments: "",
    });
    setActivateError(null);
    setActivateOpen(true);
  };

  const handleActivateSubmit = async (e) => {
    e.preventDefault();
    if (!sop || !selectedRevision) return;
    setActivateError(null);

    if (activateForm.effective_to) {
      if (!activateForm.effective_from) {
        setActivateError("Effective From is required when Effective To is set.");
        return;
      }
      if (new Date(activateForm.effective_to) <= new Date(activateForm.effective_from)) {
        setActivateError("Effective To must be strictly after Effective From.");
        return;
      }
    }

    setActivating(true);
    try {
      await activateSopRevision(sop.id, selectedRevision.id, {
        row_version: selectedRevision.row_version,
        effective_from: activateForm.effective_from
          ? new Date(activateForm.effective_from).toISOString()
          : null,
        effective_to: activateForm.effective_to
          ? new Date(activateForm.effective_to).toISOString()
          : null,
        comments: activateForm.comments.trim() || null,
      });
      toast.success(`Revision ${selectedRevision.revision_number} activated.`);
      setActivateOpen(false);
      await loadData(selectedRevision.id);
    } catch (err) {
      setActivateError(err);
    } finally {
      setActivating(false);
    }
  };

  // --- Steps Editor ---
  const openAddStepModal = () => {
    const nextSeq =
      sortedSteps.reduce((max, s) => Math.max(max, s.step_sequence || 0), 0) + 1;
    setEditingStep(null);
    setStepForm({
      ...EMPTY_STEP_FORM,
      step_sequence: nextSeq,
      step_code: `STEP-${String(nextSeq).padStart(2, "0")}`,
    });
    setStepError(null);
    setStepModalOpen(true);
  };

  const openEditStepModal = (step) => {
    setEditingStep(step);
    setStepForm({
      step_code: step.step_code || "",
      step_sequence: step.step_sequence ?? 1,
      process_stage: step.process_stage || "",
      title: step.title || "",
      instruction: step.instruction || "",
      is_mandatory: Boolean(step.is_mandatory),
      parameter_name: step.parameter_name || "",
      parameter_code: step.parameter_code || "",
      expected_data_type: step.expected_data_type || "NONE",
      unit_code: step.unit_code || "",
      min_value: step.min_value ?? "",
      max_value: step.max_value ?? "",
      target_value: step.target_value ?? "",
      expected_text_value: step.expected_text_value || "",
      acceptance_criteria: step.acceptance_criteria || "",
      requires_operator_signoff: Boolean(step.requires_operator_signoff),
      requires_checker_signoff: Boolean(step.requires_checker_signoff),
      requires_qa_signoff: Boolean(step.requires_qa_signoff),
      required_equipment_category: step.required_equipment_category || "",
      required_equipment_code: step.required_equipment_code || "",
    });
    setStepError(null);
    setStepModalOpen(true);
  };

  const handleStepSubmit = async (e) => {
    e.preventDefault();
    if (!sop || !selectedRevision) return;
    setStepError(null);

    if (!stepForm.step_code.trim()) {
      setStepError("Step code is required.");
      return;
    }
    if (!stepForm.title.trim()) {
      setStepError("Step title is required.");
      return;
    }
    if (!stepForm.instruction.trim()) {
      setStepError("Step instruction is required.");
      return;
    }

    const seqNum = Number(stepForm.step_sequence);
    if (!Number.isInteger(seqNum) || seqNum < 1) {
      setStepError("Step sequence must be a positive integer.");
      return;
    }

    const minVal = stepForm.min_value !== "" ? Number(stepForm.min_value) : null;
    const maxVal = stepForm.max_value !== "" ? Number(stepForm.max_value) : null;
    const targetVal = stepForm.target_value !== "" ? Number(stepForm.target_value) : null;
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      setStepError("Min value must be less than or equal to Max value.");
      return;
    }

    const basePayload = {
      step_code: stepForm.step_code.trim(),
      step_sequence: seqNum,
      process_stage: stepForm.process_stage.trim() || null,
      title: stepForm.title.trim(),
      instruction: stepForm.instruction.trim(),
      is_mandatory: Boolean(stepForm.is_mandatory),
      parameter_name: stepForm.parameter_name.trim() || null,
      parameter_code: stepForm.parameter_code.trim() || null,
      expected_data_type: stepForm.expected_data_type || "NONE",
      unit_code: stepForm.unit_code.trim() || null,
      min_value: minVal,
      max_value: maxVal,
      target_value: targetVal,
      expected_text_value: stepForm.expected_text_value.trim() || null,
      acceptance_criteria: stepForm.acceptance_criteria.trim() || null,
      requires_operator_signoff: Boolean(stepForm.requires_operator_signoff),
      requires_checker_signoff: Boolean(stepForm.requires_checker_signoff),
      requires_qa_signoff: Boolean(stepForm.requires_qa_signoff),
      required_equipment_category: stepForm.required_equipment_category.trim() || null,
      required_equipment_code: stepForm.required_equipment_code.trim() || null,
    };

    setSavingStep(true);
    try {
      if (editingStep) {
        await updateSopStep(sop.id, selectedRevision.id, editingStep.id, {
          row_version: editingStep.row_version,
          ...basePayload,
        });
        toast.success(`Step ${basePayload.step_code} updated.`);
      } else {
        await addSopStep(sop.id, selectedRevision.id, basePayload);
        toast.success(`Step ${basePayload.step_code} added.`);
      }
      setStepModalOpen(false);
      await loadData(selectedRevision.id);
    } catch (err) {
      setStepError(err);
    } finally {
      setSavingStep(false);
    }
  };

  if (loading && !sop) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading SOP details..." />
      </div>
    );
  }

  if (!sop) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error || "SOP not found."} onReload={() => loadData()} />
        <div>
          <Link to="/sops" className="qms-btn">
            ← Back to SOP Registry
          </Link>
        </div>
      </div>
    );
  }

  const isDraftRevision = selectedRevision?.revision_status === "DRAFT";
  const isReviewRevision = selectedRevision?.revision_status === "REVIEW";
  const isApprovedRevision = selectedRevision?.revision_status === "APPROVED";

  const myUserId = auth.user?.id;
  const myMembershipId = auth.permissions?.membership_id;
  const isSelfMakerChecker =
    selectedRevision &&
    ((myUserId && selectedRevision.created_by_user_id === myUserId) ||
      (myMembershipId && selectedRevision.submitted_by_membership_id === myMembershipId));

  const allowedSopStatuses = SOP_STATUS_TRANSITIONS[sop.sop_status] || SOP_STATUS;

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
            <Link to="/sops" className="qms-btn qms-btn-sm">
              ← SOP Registry
            </Link>
            <span className="qms-eyebrow" style={{ marginBottom: 0 }}>
              {sop.sop_code}
            </span>
            <StatusBadge status={sop.sop_status} />
            {sop.category && (
              <span className="qms-badge qms-badge-info">{sop.category}</span>
            )}
            <span className="qms-muted" style={{ fontSize: 11.5 }}>
              v{sop.row_version}
            </span>
          </div>
          <h1>{sop.title}</h1>
          {sop.document_id && (
            <div style={{ marginTop: 6 }}>
              <Link
                to={`/documents/${sop.document_id}`}
                style={{ color: "var(--c-d0bdff)", fontSize: 12.5, fontWeight: 600 }}
              >
                View Linked Vault Document →
              </Link>
            </div>
          )}
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="qms-btn qms-btn-secondary"
            onClick={() => loadData(selectedRevision?.id)}
          >
            ↻ Refresh
          </button>
          <PermissionGate permission="sop.manage">
            <button type="button" className="qms-btn qms-btn-secondary" onClick={openEditSopModal}>
              Edit SOP
            </button>
            <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateRevModal}>
              + New Revision
            </button>
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner
        error={error}
        onReload={() => loadData(selectedRevision?.id)}
        onDismiss={() => setError(null)}
      />

      {/* SOP Master Metadata */}
      <div className="qms-card">
        <h3 style={{ marginTop: 0 }}>SOP Overview</h3>
        {sop.description && (
          <p style={{ marginTop: 0, whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
            {sop.description}
          </p>
        )}
        <div className="qms-grid-4" style={{ gap: 14 }}>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Site Scope</div>
            <div>{siteLabel(sop.site_id)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Department</div>
            <div>{deptLabel(sop.department_id)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Created At</div>
            <div>{formatDate(sop.created_at)}</div>
          </div>
          <div>
            <div className="qms-muted" style={{ fontSize: 11.5 }}>Updated At</div>
            <div>{formatDate(sop.updated_at)}</div>
          </div>
        </div>
      </div>

      {/* Revisions Switcher & Selected Revision Details */}
      <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <h3 style={{ margin: 0 }}>Revisions ({sortedRevisions.length})</h3>
          {sortedRevisions.length > 0 && (
            <div className="qms-tabs" style={{ borderBottom: 0, paddingBottom: 0 }}>
              {sortedRevisions.map((rev) => {
                const isSelected = selectedRevision?.id === rev.id;
                const isCurrent = sop.current_revision_id === rev.id;
                return (
                  <button
                    key={rev.id}
                    type="button"
                    className={`qms-tab ${isSelected ? "active" : ""}`}
                    onClick={() => setSelectedRevId(rev.id)}
                  >
                    {rev.revision_number} ({formatEnumLabel(rev.revision_status)})
                    {isCurrent ? " ★" : ""}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!selectedRevision ? (
          <EmptyState
            title="No revisions yet"
            description={
              canManageSop
                ? "Create a draft revision to author SOP steps and submit for QA approval."
                : "No revisions have been authored for this SOP yet."
            }
          />
        ) : (
          <>
            <div
              style={{
                padding: 16,
                borderRadius: 10,
                background: "var(--c-0d1726)",
                border: "1px solid var(--c-30415a)",
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 16, color: "var(--c-d0bdff)" }}>
                    {selectedRevision.revision_number}
                  </strong>
                  <StatusBadge status={selectedRevision.revision_status} />
                  {sop.current_revision_id === selectedRevision.id && (
                    <span className="qms-badge qms-badge-success">Current Revision</span>
                  )}
                  <span className="qms-muted" style={{ fontSize: 11.5 }}>
                    Seq #{selectedRevision.revision_sequence} · v{selectedRevision.row_version}
                  </span>
                </div>

                {/* Lifecycle Buttons */}
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {isDraftRevision && canManageSop && (
                    <button
                      type="button"
                      className="qms-btn qms-btn-primary"
                      onClick={() => setSubmitReviewOpen(true)}
                    >
                      Submit for Review
                    </button>
                  )}

                  {isReviewRevision && canApproveSop && (
                    <button
                      type="button"
                      className="qms-btn qms-btn-primary"
                      onClick={() => setApproveOpen(true)}
                      title={
                        isSelfMakerChecker
                          ? "Maker-checker policy blocks approving your own authored/submitted revision."
                          : "Approve or reject this SOP revision"
                      }
                    >
                      Approve / Reject
                    </button>
                  )}

                  {isApprovedRevision && canActivateSop && (
                    <button
                      type="button"
                      className="qms-btn qms-btn-primary"
                      onClick={openActivateModal}
                    >
                      Activate
                    </button>
                  )}
                </div>
              </div>

              {isReviewRevision && canApproveSop && isSelfMakerChecker && (
                <div className="qms-banner qms-banner-info">
                  <span>
                    <strong>Maker-Checker Notice:</strong> You authored or submitted this revision; an independent approver must perform the approval decision.
                  </span>
                </div>
              )}

              <div className="qms-grid-4" style={{ gap: 12 }}>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Effective From</div>
                  <div>{formatDate(selectedRevision.effective_from)}</div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Effective To</div>
                  <div>
                    {selectedRevision.effective_to
                      ? formatDate(selectedRevision.effective_to)
                      : "Open-ended"}
                  </div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Submitted At</div>
                  <div>{formatDate(selectedRevision.submitted_at)}</div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Approved / Activated</div>
                  <div>
                    {selectedRevision.activated_at
                      ? `Activated ${formatDate(selectedRevision.activated_at)}`
                      : selectedRevision.approved_at
                      ? `Approved ${formatDate(selectedRevision.approved_at)}`
                      : "—"}
                  </div>
                </div>
              </div>

              {(selectedRevision.revision_description || selectedRevision.change_reason) && (
                <div className="qms-grid-2" style={{ gap: 12 }}>
                  <div>
                    <div className="qms-muted" style={{ fontSize: 11.5 }}>Revision Description</div>
                    <div style={{ fontSize: 12.5, whiteSpace: "pre-wrap" }}>
                      {selectedRevision.revision_description || "—"}
                    </div>
                  </div>
                  <div>
                    <div className="qms-muted" style={{ fontSize: 11.5 }}>Change Reason</div>
                    <div style={{ fontSize: 12.5, whiteSpace: "pre-wrap" }}>
                      {selectedRevision.change_reason || "—"}
                    </div>
                  </div>
                </div>
              )}

              {selectedRevision.document_id && (
                <div>
                  <Link
                    to={`/documents/${selectedRevision.document_id}`}
                    style={{ color: "var(--c-d0bdff)", fontSize: 12, fontWeight: 600 }}
                  >
                    View Revision Document →
                  </Link>
                </div>
              )}
            </div>

            {/* Steps Editor */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                <div>
                  <h4 style={{ margin: 0 }}>Procedure Steps ({sortedSteps.length})</h4>
                  <span className="qms-muted">
                    {isDraftRevision
                      ? "Steps can be added or edited while revision status is Draft."
                      : "Steps are locked because this revision is no longer in Draft."}
                  </span>
                </div>
                {canManageSop && isDraftRevision && (
                  <button
                    type="button"
                    className="qms-btn qms-btn-primary"
                    onClick={openAddStepModal}
                  >
                    + Add Step
                  </button>
                )}
              </div>

              {sortedSteps.length === 0 ? (
                <EmptyState
                  title="No steps defined"
                  description={
                    isDraftRevision && canManageSop
                      ? "Add procedure steps with parameters, acceptance criteria, and sign-off controls."
                      : "No steps recorded on this revision."
                  }
                />
              ) : (
                <div className="qms-table-wrap">
                  <table className="qms-table">
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Code</th>
                        <th>Step & Instruction</th>
                        <th>Parameter & Acceptance</th>
                        <th>Sign-Offs & Equipment</th>
                        {canManageSop && isDraftRevision && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedSteps.map((step) => (
                        <tr key={step.id}>
                          <td>
                            <strong>#{step.step_sequence}</strong>
                          </td>
                          <td>
                            <span style={{ fontFamily: "monospace", color: "var(--c-d0bdff)" }}>
                              {step.step_code}
                            </span>
                            <div className="qms-muted" style={{ fontSize: 11 }}>
                              v{step.row_version}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {step.title}{" "}
                              {step.is_mandatory && (
                                <span className="qms-badge qms-badge-warning">Mandatory</span>
                              )}
                            </div>
                            {step.process_stage && (
                              <div className="qms-muted" style={{ fontSize: 11.5 }}>
                                Stage: {step.process_stage}
                              </div>
                            )}
                            <div style={{ fontSize: 12, marginTop: 4, whiteSpace: "pre-wrap" }}>
                              {step.instruction}
                            </div>
                          </td>
                          <td>
                            {step.parameter_name ||
                            step.parameter_code ||
                            step.expected_data_type !== "NONE" ? (
                              <div style={{ fontSize: 12 }}>
                                <div>
                                  <strong>{step.parameter_name || step.parameter_code || "Param"}</strong>{" "}
                                  ({step.expected_data_type})
                                </div>
                                {(step.min_value != null ||
                                  step.target_value != null ||
                                  step.max_value != null) && (
                                  <div className="qms-muted">
                                    Min: {step.min_value ?? "—"} · Target:{" "}
                                    {step.target_value ?? "—"} · Max: {step.max_value ?? "—"}{" "}
                                    {step.unit_code || ""}
                                  </div>
                                )}
                                {step.expected_text_value && (
                                  <div className="qms-muted">
                                    Expected: {step.expected_text_value}
                                  </div>
                                )}
                                {step.acceptance_criteria && (
                                  <div className="qms-muted">
                                    Criteria: {step.acceptance_criteria}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="qms-muted">
                                {step.acceptance_criteria || "No parameter"}
                              </span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                              {step.requires_operator_signoff && (
                                <span className="qms-badge qms-badge-info">Operator</span>
                              )}
                              {step.requires_checker_signoff && (
                                <span className="qms-badge qms-badge-purple">Checker</span>
                              )}
                              {step.requires_qa_signoff && (
                                <span className="qms-badge qms-badge-warning">QA</span>
                              )}
                            </div>
                            {(step.required_equipment_category || step.required_equipment_code) && (
                              <div className="qms-muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                                Equip: {step.required_equipment_category || ""}{" "}
                                {step.required_equipment_code ? `(${step.required_equipment_code})` : ""}
                              </div>
                            )}
                          </td>
                          {canManageSop && isDraftRevision && (
                            <td>
                              <button
                                type="button"
                                className="qms-btn qms-btn-sm qms-btn-secondary"
                                onClick={() => openEditStepModal(step)}
                              >
                                Edit Step
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Edit SOP Modal */}
      {editSopOpen && canManageSop && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingSop) setEditSopOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-sop-title"
            onSubmit={handleEditSopSubmit}
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="edit-sop-title" style={{ margin: 0 }}>
                Edit {sop.sop_code} (v{sop.row_version})
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setEditSopOpen(false)}
                disabled={savingSop}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={editSopError}
              onReload={() => {
                setEditSopOpen(false);
                loadData();
              }}
              onDismiss={() => setEditSopError(null)}
            />

            <div className="qms-field">
              <label htmlFor="sop-edit-title">Title *</label>
              <input
                id="sop-edit-title"
                className="qms-input"
                value={editSopForm.title}
                onChange={(e) => setEditSopForm((f) => ({ ...f, title: e.target.value }))}
                required
                minLength={2}
                maxLength={255}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="sop-edit-status">SOP Status</label>
                <select
                  id="sop-edit-status"
                  className="qms-select"
                  value={editSopForm.sop_status}
                  onChange={(e) => setEditSopForm((f) => ({ ...f, sop_status: e.target.value }))}
                >
                  {allowedSopStatuses.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="sop-edit-category">Category</label>
                <input
                  id="sop-edit-category"
                  className="qms-input"
                  value={editSopForm.category}
                  onChange={(e) => setEditSopForm((f) => ({ ...f, category: e.target.value }))}
                  maxLength={80}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="sop-edit-desc">Description</label>
              <textarea
                id="sop-edit-desc"
                className="qms-textarea"
                rows={3}
                value={editSopForm.description}
                onChange={(e) => setEditSopForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="sop-edit-site">Site</label>
                {canReadSites && sites.length > 0 ? (
                  <select
                    id="sop-edit-site"
                    className="qms-select"
                    value={editSopForm.site_id}
                    onChange={(e) => setEditSopForm((f) => ({ ...f, site_id: e.target.value }))}
                  >
                    <option value="">Organization-wide</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_name} ({s.site_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="sop-edit-site"
                    className="qms-input"
                    value={editSopForm.site_id}
                    onChange={(e) => setEditSopForm((f) => ({ ...f, site_id: e.target.value }))}
                    placeholder="Optional Site UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="sop-edit-dept">Department</label>
                {canReadDepts && departments.length > 0 ? (
                  <select
                    id="sop-edit-dept"
                    className="qms-select"
                    value={editSopForm.department_id}
                    onChange={(e) =>
                      setEditSopForm((f) => ({ ...f, department_id: e.target.value }))
                    }
                  >
                    <option value="">None</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.department_name} ({d.department_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="sop-edit-dept"
                    className="qms-input"
                    value={editSopForm.department_id}
                    onChange={(e) =>
                      setEditSopForm((f) => ({ ...f, department_id: e.target.value }))
                    }
                    placeholder="Optional Department UUID"
                  />
                )}
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="sop-edit-doc">Linked Document</label>
              {canReadDocs && documents.length > 0 ? (
                <select
                  id="sop-edit-doc"
                  className="qms-select"
                  value={editSopForm.document_id}
                  onChange={(e) => setEditSopForm((f) => ({ ...f, document_id: e.target.value }))}
                >
                  <option value="">None</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.document_code ? `${doc.document_code} — ` : ""}
                      {doc.title}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="sop-edit-doc"
                  className="qms-input"
                  value={editSopForm.document_id}
                  onChange={(e) => setEditSopForm((f) => ({ ...f, document_id: e.target.value }))}
                  placeholder="Optional Document UUID"
                />
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setEditSopOpen(false)}
                disabled={savingSop}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingSop}>
                {savingSop ? "Saving..." : "Save SOP"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Revision Modal */}
      {createRevOpen && canManageSop && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingRev) setCreateRevOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-rev-title"
            onSubmit={handleCreateRevSubmit}
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="create-rev-title" style={{ margin: 0 }}>
                Create Revision for {sop.sop_code}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setCreateRevOpen(false)}
                disabled={creatingRev}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={createRevError} onDismiss={() => setCreateRevError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="rev-create-number">Revision Number *</label>
                <input
                  id="rev-create-number"
                  className="qms-input"
                  value={createRevForm.revision_number}
                  onChange={(e) =>
                    setCreateRevForm((f) => ({ ...f, revision_number: e.target.value }))
                  }
                  placeholder="e.g. Rev 1.0"
                  required
                  maxLength={40}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="rev-create-supersedes">Supersedes Revision (optional)</label>
                <select
                  id="rev-create-supersedes"
                  className="qms-select"
                  value={createRevForm.supersedes_revision_id}
                  onChange={(e) =>
                    setCreateRevForm((f) => ({ ...f, supersedes_revision_id: e.target.value }))
                  }
                >
                  <option value="">None</option>
                  {sortedRevisions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.revision_number} ({r.revision_status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="rev-create-desc">Revision Description</label>
              <textarea
                id="rev-create-desc"
                className="qms-textarea"
                rows={2}
                value={createRevForm.revision_description}
                onChange={(e) =>
                  setCreateRevForm((f) => ({ ...f, revision_description: e.target.value }))
                }
                placeholder="Summary of procedural updates..."
              />
            </div>

            <div className="qms-field">
              <label htmlFor="rev-create-reason">Change Reason</label>
              <textarea
                id="rev-create-reason"
                className="qms-textarea"
                rows={2}
                value={createRevForm.change_reason}
                onChange={(e) =>
                  setCreateRevForm((f) => ({ ...f, change_reason: e.target.value }))
                }
                placeholder="CAPA / periodic review / regulatory change rationale..."
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="rev-create-eff-from">Effective From (optional)</label>
                <input
                  id="rev-create-eff-from"
                  type="datetime-local"
                  className="qms-input"
                  value={createRevForm.effective_from}
                  onChange={(e) =>
                    setCreateRevForm((f) => ({ ...f, effective_from: e.target.value }))
                  }
                />
              </div>

              <div className="qms-field">
                <label htmlFor="rev-create-eff-to">Effective To (optional)</label>
                <input
                  id="rev-create-eff-to"
                  type="datetime-local"
                  className="qms-input"
                  value={createRevForm.effective_to}
                  onChange={(e) =>
                    setCreateRevForm((f) => ({ ...f, effective_to: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="rev-create-site">Site Scope (optional)</label>
                {canReadSites && sites.length > 0 ? (
                  <select
                    id="rev-create-site"
                    className="qms-select"
                    value={createRevForm.site_id}
                    onChange={(e) => setCreateRevForm((f) => ({ ...f, site_id: e.target.value }))}
                  >
                    <option value="">Organization-wide</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_name} ({s.site_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="rev-create-site"
                    className="qms-input"
                    value={createRevForm.site_id}
                    onChange={(e) => setCreateRevForm((f) => ({ ...f, site_id: e.target.value }))}
                    placeholder="Optional Site UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="rev-create-doc">Document (optional)</label>
                {canReadDocs && documents.length > 0 ? (
                  <select
                    id="rev-create-doc"
                    className="qms-select"
                    value={createRevForm.document_id}
                    onChange={(e) =>
                      setCreateRevForm((f) => ({ ...f, document_id: e.target.value }))
                    }
                  >
                    <option value="">None</option>
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.document_code ? `${doc.document_code} — ` : ""}
                        {doc.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="rev-create-doc"
                    className="qms-input"
                    value={createRevForm.document_id}
                    onChange={(e) =>
                      setCreateRevForm((f) => ({ ...f, document_id: e.target.value }))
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
                onClick={() => setCreateRevOpen(false)}
                disabled={creatingRev}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creatingRev}>
                {creatingRev ? "Creating..." : "Create Draft Revision"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Submit for Review Dialog */}
      <ReasonDialog
        open={submitReviewOpen}
        title="Submit SOP Revision for Review"
        description={
          selectedRevision
            ? `Submit ${sop.sop_code} (${selectedRevision.revision_number}, v${selectedRevision.row_version}) for independent QA approval.`
            : ""
        }
        reasonLabel="Submission Comments"
        placeholder="Summarize changes and readiness for QA review..."
        confirmLabel="Submit for Review"
        loading={submittingReview}
        onSubmit={handleSubmitReview}
        onCancel={() => setSubmitReviewOpen(false)}
      />

      {/* Approve / Reject Dialog */}
      <ReasonDialog
        open={approveOpen}
        title="Approve or Reject SOP Revision"
        description={
          selectedRevision
            ? `Record formal approval decision for ${sop.sop_code} (${selectedRevision.revision_number}, v${selectedRevision.row_version}).`
            : ""
        }
        decisions={[
          { value: "APPROVED", label: "Approve Revision" },
          { value: "REJECTED", label: "Reject Revision" },
        ]}
        defaultDecision="APPROVED"
        reasonLabel="Approval / Rejection Comments"
        placeholder="Enter quality review rationale..."
        confirmLabel="Submit Decision"
        loading={approving}
        onSubmit={handleApproveReject}
        onCancel={() => setApproveOpen(false)}
      />

      {/* Activate Revision Modal */}
      {activateOpen && selectedRevision && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !activating) setActivateOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="activate-rev-title"
            onSubmit={handleActivateSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="activate-rev-title" style={{ margin: 0 }}>
                Activate {selectedRevision.revision_number} (v{selectedRevision.row_version})
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setActivateOpen(false)}
                disabled={activating}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={activateError}
              onReload={() => {
                setActivateOpen(false);
                loadData(selectedRevision.id);
              }}
              onDismiss={() => setActivateError(null)}
            />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="rev-act-from">Effective From *</label>
                <input
                  id="rev-act-from"
                  type="datetime-local"
                  className="qms-input"
                  value={activateForm.effective_from}
                  onChange={(e) =>
                    setActivateForm((f) => ({ ...f, effective_from: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="qms-field">
                <label htmlFor="rev-act-to">Effective To (optional)</label>
                <input
                  id="rev-act-to"
                  type="datetime-local"
                  className="qms-input"
                  value={activateForm.effective_to}
                  onChange={(e) =>
                    setActivateForm((f) => ({ ...f, effective_to: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="rev-act-comments">Activation Comments (optional)</label>
              <textarea
                id="rev-act-comments"
                className="qms-textarea"
                rows={3}
                value={activateForm.comments}
                onChange={(e) => setActivateForm((f) => ({ ...f, comments: e.target.value }))}
                placeholder="Activation / supersession notes..."
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setActivateOpen(false)}
                disabled={activating}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={activating}>
                {activating ? "Activating..." : "Activate Revision"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Step Modal */}
      {stepModalOpen && selectedRevision && isDraftRevision && canManageSop && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingStep) setStepModalOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="step-modal-title"
            onSubmit={handleStepSubmit}
            style={{ width: "min(720px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="step-modal-title" style={{ margin: 0 }}>
                {editingStep
                  ? `Edit Step ${editingStep.step_code} (v${editingStep.row_version})`
                  : `Add Step to ${selectedRevision.revision_number}`}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setStepModalOpen(false)}
                disabled={savingStep}
              >
                ×
              </button>
            </div>

            <ErrorBanner
              error={stepError}
              onReload={() => {
                setStepModalOpen(false);
                loadData(selectedRevision.id);
              }}
              onDismiss={() => setStepError(null)}
            />

            <div className="qms-grid-3">
              <div className="qms-field">
                <label htmlFor="step-code">Step Code *</label>
                <input
                  id="step-code"
                  className="qms-input"
                  value={stepForm.step_code}
                  onChange={(e) => setStepForm((f) => ({ ...f, step_code: e.target.value }))}
                  required
                  maxLength={60}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-seq">Sequence *</label>
                <input
                  id="step-seq"
                  type="number"
                  min={1}
                  className="qms-input"
                  value={stepForm.step_sequence}
                  onChange={(e) => setStepForm((f) => ({ ...f, step_sequence: e.target.value }))}
                  required
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-stage">Process Stage</label>
                <input
                  id="step-stage"
                  className="qms-input"
                  value={stepForm.process_stage}
                  onChange={(e) => setStepForm((f) => ({ ...f, process_stage: e.target.value }))}
                  placeholder="e.g. GRANULATION"
                  maxLength={100}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="step-title">Step Title *</label>
              <input
                id="step-title"
                className="qms-input"
                value={stepForm.title}
                onChange={(e) => setStepForm((f) => ({ ...f, title: e.target.value }))}
                required
                maxLength={200}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="step-instruction">Instruction *</label>
              <textarea
                id="step-instruction"
                className="qms-textarea"
                rows={3}
                value={stepForm.instruction}
                onChange={(e) => setStepForm((f) => ({ ...f, instruction: e.target.value }))}
                required
              />
            </div>

            <div className="qms-grid-3">
              <div className="qms-field">
                <label htmlFor="step-param-name">Parameter Name</label>
                <input
                  id="step-param-name"
                  className="qms-input"
                  value={stepForm.parameter_name}
                  onChange={(e) => setStepForm((f) => ({ ...f, parameter_name: e.target.value }))}
                  placeholder="e.g. Inlet Temperature"
                  maxLength={120}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-param-code">Parameter Code</label>
                <input
                  id="step-param-code"
                  className="qms-input"
                  value={stepForm.parameter_code}
                  onChange={(e) => setStepForm((f) => ({ ...f, parameter_code: e.target.value }))}
                  placeholder="e.g. INLET_TEMP"
                  maxLength={80}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-data-type">Expected Data Type</label>
                <select
                  id="step-data-type"
                  className="qms-select"
                  value={stepForm.expected_data_type}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, expected_data_type: e.target.value }))
                  }
                >
                  {SOP_PARAMETER_DATA_TYPE.map((dt) => (
                    <option key={dt} value={dt}>
                      {formatEnumLabel(dt)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-grid-4">
              <div className="qms-field">
                <label htmlFor="step-unit">Unit Code</label>
                <input
                  id="step-unit"
                  className="qms-input"
                  value={stepForm.unit_code}
                  onChange={(e) => setStepForm((f) => ({ ...f, unit_code: e.target.value }))}
                  placeholder="e.g. DEG_C"
                  maxLength={30}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-min">Min Value</label>
                <input
                  id="step-min"
                  type="number"
                  step="any"
                  className="qms-input"
                  value={stepForm.min_value}
                  onChange={(e) => setStepForm((f) => ({ ...f, min_value: e.target.value }))}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-target">Target Value</label>
                <input
                  id="step-target"
                  type="number"
                  step="any"
                  className="qms-input"
                  value={stepForm.target_value}
                  onChange={(e) => setStepForm((f) => ({ ...f, target_value: e.target.value }))}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-max">Max Value</label>
                <input
                  id="step-max"
                  type="number"
                  step="any"
                  className="qms-input"
                  value={stepForm.max_value}
                  onChange={(e) => setStepForm((f) => ({ ...f, max_value: e.target.value }))}
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="step-expected-text">Expected Text Value</label>
                <input
                  id="step-expected-text"
                  className="qms-input"
                  value={stepForm.expected_text_value}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, expected_text_value: e.target.value }))
                  }
                  maxLength={255}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-criteria">Acceptance Criteria</label>
                <input
                  id="step-criteria"
                  className="qms-input"
                  value={stepForm.acceptance_criteria}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, acceptance_criteria: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="step-eq-cat">Required Equipment Category</label>
                <input
                  id="step-eq-cat"
                  className="qms-input"
                  value={stepForm.required_equipment_category}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, required_equipment_category: e.target.value }))
                  }
                  maxLength={80}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="step-eq-code">Required Equipment Code</label>
                <input
                  id="step-eq-code"
                  className="qms-input"
                  value={stepForm.required_equipment_code}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, required_equipment_code: e.target.value }))
                  }
                  maxLength={80}
                />
              </div>
            </div>

            <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 13 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={stepForm.is_mandatory}
                  onChange={(e) => setStepForm((f) => ({ ...f, is_mandatory: e.target.checked }))}
                />
                Mandatory Step
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={stepForm.requires_operator_signoff}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, requires_operator_signoff: e.target.checked }))
                  }
                />
                Operator Sign-off
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={stepForm.requires_checker_signoff}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, requires_checker_signoff: e.target.checked }))
                  }
                />
                Checker Sign-off
              </label>

              <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={stepForm.requires_qa_signoff}
                  onChange={(e) =>
                    setStepForm((f) => ({ ...f, requires_qa_signoff: e.target.checked }))
                  }
                />
                QA Sign-off
              </label>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setStepModalOpen(false)}
                disabled={savingStep}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingStep}>
                {savingStep ? "Saving..." : editingStep ? "Save Step" : "Add Step"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
