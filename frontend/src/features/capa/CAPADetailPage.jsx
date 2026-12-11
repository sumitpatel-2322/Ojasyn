import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import {
  addCapaAction,
  closeCapa,
  completeCapaAction,
  createEffectivenessCheck,
  getCapa,
  listActiveMemberships,
  openCapa,
  recordEffectivenessCheck,
  submitCapaEffectiveness,
  updateCapa,
  updateCapaAction,
} from "../../api/qmsActions";
import {
  CAPA_ACTION_STATUS,
  CAPA_ACTION_TYPE,
  CAPA_TYPE,
  EFFECTIVENESS_CHECK_STATUS,
  SEVERITY,
  formatEnumLabel,
} from "../../constants/enums";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import ReasonDialog from "../../components/common/ReasonDialog";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const RECORDABLE_CHECK_RESULTS = EFFECTIVENESS_CHECK_STATUS.filter((s) => s !== "PENDING");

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

function todayDateInput() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatMemberLabel(m) {
  const roles = (m.role_assignments || [])
    .map((r) => r.role_code)
    .filter(Boolean)
    .join(", ");
  const title = m.user?.full_name || m.designation || m.member_type || "Member";
  return `${title}${m.employee_code ? ` (${m.employee_code})` : ""}${roles ? ` · ${roles}` : ""} [${m.id.slice(0, 8)}]`;
}

export default function CAPADetailPage() {
  const { capaId } = useParams();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canReadMemberships = usePermission("membership.read");
  const orgId = auth.activeOrgId;
  const myUserId = auth.user?.id;
  const myMembershipId = auth.permissions?.membership_id;

  const [capa, setCapa] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit CAPA modal
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState(null);

  // Lifecycle ReasonDialogs
  const [openDialog, setOpenDialog] = useState(false);
  const [openingCapa, setOpeningCapa] = useState(false);

  const [submitEffDialog, setSubmitEffDialog] = useState(false);
  const [submittingEff, setSubmittingEff] = useState(false);

  const [closeDialog, setCloseDialog] = useState(false);
  const [closingCapa, setClosingCapa] = useState(false);

  // Add Action modal
  const [addActionOpen, setAddActionOpen] = useState(false);
  const [actionForm, setActionForm] = useState({
    action_type: "CORRECTIVE",
    title: "",
    description: "",
    owner_membership_id: "",
    due_at: "",
  });
  const [addingAction, setAddingAction] = useState(false);
  const [addActionError, setAddActionError] = useState(null);

  // Edit Action modal
  const [editActionTarget, setEditActionTarget] = useState(null);
  const [editActionForm, setEditActionForm] = useState({});
  const [savingAction, setSavingAction] = useState(false);
  const [editActionError, setEditActionError] = useState(null);

  // Complete Action modal
  const [completeTarget, setCompleteTarget] = useState(null);
  const [implNotes, setImplNotes] = useState("");
  const [completingAction, setCompletingAction] = useState(false);
  const [completeError, setCompleteError] = useState(null);

  // Plan Effectiveness Check modal
  const [planCheckOpen, setPlanCheckOpen] = useState(false);
  const [checkForm, setCheckForm] = useState({
    criteria_description: "",
    evaluation_method: "",
    planned_check_date: todayDateInput(),
  });
  const [creatingCheck, setCreatingCheck] = useState(false);
  const [planCheckError, setPlanCheckError] = useState(null);

  // Record Effectiveness Check modal
  const [recordTarget, setRecordTarget] = useState(null);
  const [recordResultStatus, setRecordResultStatus] = useState("EFFECTIVE");
  const [findingsSummary, setFindingsSummary] = useState("");
  const [recordingCheck, setRecordingCheck] = useState(false);
  const [recordError, setRecordError] = useState(null);

  const loadCapa = useCallback(async () => {
    if (!capaId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getCapa(capaId);
      setCapa(data);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [capaId]);

  useEffect(() => {
    loadCapa();
  }, [loadCapa]);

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

  // --- CAPA Lifecycle Handlers ---

  const openEditCapaModal = () => {
    if (!capa) return;
    setEditForm({
      title: capa.title || "",
      description: capa.description || "",
      capa_type: capa.capa_type || "CORRECTIVE",
      severity: capa.severity || "MEDIUM",
      is_mandatory_for_complaint_closure: Boolean(capa.is_mandatory_for_complaint_closure),
      owner_membership_id: capa.owner_membership_id || "",
      due_at: toDatetimeLocalValue(capa.due_at),
      root_cause_summary: capa.root_cause_summary || "",
      reason: "",
    });
    setEditError(null);
    setEditOpen(true);
  };

  const handleEditCapaSubmit = async (e) => {
    e.preventDefault();
    if (!capa) return;
    setEditError(null);
    if (editForm.title.trim().length < 3) {
      setEditError("Title must be at least 3 characters.");
      return;
    }
    setSavingEdit(true);
    try {
      await updateCapa(capa.id, {
        row_version: capa.row_version,
        title: editForm.title.trim(),
        description: editForm.description.trim() || null,
        capa_type: editForm.capa_type,
        severity: editForm.severity,
        is_mandatory_for_complaint_closure: Boolean(editForm.is_mandatory_for_complaint_closure),
        owner_membership_id: editForm.owner_membership_id.trim() || null,
        due_at: editForm.due_at ? new Date(editForm.due_at).toISOString() : null,
        root_cause_summary: editForm.root_cause_summary.trim() || null,
        reason: editForm.reason.trim() || null,
      });
      toast.success(`CAPA ${capa.capa_number} updated.`);
      setEditOpen(false);
      await loadCapa();
    } catch (err) {
      setEditError(err);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenCapa = async ({ reason }) => {
    if (!capa) return;
    setOpeningCapa(true);
    setError(null);
    try {
      await openCapa(capa.id, { row_version: capa.row_version, comments: reason });
      toast.success(`CAPA ${capa.capa_number} approved and opened.`);
      setOpenDialog(false);
      await loadCapa();
    } catch (err) {
      setError(err);
      setOpenDialog(false);
    } finally {
      setOpeningCapa(false);
    }
  };

  const handleSubmitEffectiveness = async ({ reason }) => {
    if (!capa) return;
    setSubmittingEff(true);
    setError(null);
    try {
      await submitCapaEffectiveness(capa.id, {
        row_version: capa.row_version,
        comments: reason,
      });
      toast.success(`CAPA ${capa.capa_number} submitted for Effectiveness Review.`);
      setSubmitEffDialog(false);
      await loadCapa();
    } catch (err) {
      setError(err);
      setSubmitEffDialog(false);
    } finally {
      setSubmittingEff(false);
    }
  };

  const handleCloseCapa = async ({ reason }) => {
    if (!capa) return;
    setClosingCapa(true);
    setError(null);
    try {
      await closeCapa(capa.id, {
        row_version: capa.row_version,
        closure_reason: reason,
      });
      toast.success(`CAPA ${capa.capa_number} closed.`);
      setCloseDialog(false);
      await loadCapa();
    } catch (err) {
      setError(err);
      setCloseDialog(false);
    } finally {
      setClosingCapa(false);
    }
  };

  // --- Action Handlers ---

  const openAddActionModal = () => {
    setActionForm({
      action_type: "CORRECTIVE",
      title: "",
      description: "",
      owner_membership_id: capa?.owner_membership_id || myMembershipId || "",
      due_at: "",
    });
    setAddActionError(null);
    setAddActionOpen(true);
  };

  const handleAddActionSubmit = async (e) => {
    e.preventDefault();
    if (!capa) return;
    setAddActionError(null);
    if (actionForm.title.trim().length < 3) {
      setAddActionError("Action title must be at least 3 characters.");
      return;
    }
    setAddingAction(true);
    try {
      await addCapaAction(capa.id, {
        action_type: actionForm.action_type,
        title: actionForm.title.trim(),
        description: actionForm.description.trim() || null,
        owner_membership_id: actionForm.owner_membership_id.trim() || null,
        due_at: actionForm.due_at ? new Date(actionForm.due_at).toISOString() : null,
      });
      toast.success("CAPA action added.");
      setAddActionOpen(false);
      await loadCapa();
    } catch (err) {
      setAddActionError(err);
    } finally {
      setAddingAction(false);
    }
  };

  const openEditActionModal = (action) => {
    setEditActionTarget(action);
    setEditActionForm({
      action_type: action.action_type || "CORRECTIVE",
      title: action.title || "",
      description: action.description || "",
      owner_membership_id: action.owner_membership_id || "",
      status: action.status || "PENDING",
      due_at: toDatetimeLocalValue(action.due_at),
      reason: "",
    });
    setEditActionError(null);
  };

  const handleEditActionSubmit = async (e) => {
    e.preventDefault();
    if (!capa || !editActionTarget) return;
    setEditActionError(null);
    if (editActionForm.title.trim().length < 3) {
      setEditActionError("Action title must be at least 3 characters.");
      return;
    }
    setSavingAction(true);
    try {
      await updateCapaAction(capa.id, editActionTarget.id, {
        row_version: editActionTarget.row_version,
        action_type: editActionForm.action_type,
        title: editActionForm.title.trim(),
        description: editActionForm.description.trim() || null,
        owner_membership_id: editActionForm.owner_membership_id.trim() || null,
        status: editActionForm.status,
        due_at: editActionForm.due_at ? new Date(editActionForm.due_at).toISOString() : null,
        reason: editActionForm.reason.trim() || null,
      });
      toast.success(`Action #${editActionTarget.action_seq} updated.`);
      setEditActionTarget(null);
      await loadCapa();
    } catch (err) {
      setEditActionError(err);
    } finally {
      setSavingAction(false);
    }
  };

  const openCompleteActionModal = (action) => {
    setCompleteTarget(action);
    setImplNotes(action.implementation_notes || "");
    setCompleteError(null);
  };

  const handleCompleteActionSubmit = async (e) => {
    e.preventDefault();
    if (!capa || !completeTarget) return;
    setCompleteError(null);
    if (implNotes.trim().length < 3) {
      setCompleteError("Implementation notes must be at least 3 characters.");
      return;
    }
    setCompletingAction(true);
    try {
      await completeCapaAction(capa.id, completeTarget.id, {
        row_version: completeTarget.row_version,
        implementation_notes: implNotes.trim(),
      });
      toast.success(`Action #${completeTarget.action_seq} completed.`);
      setCompleteTarget(null);
      await loadCapa();
    } catch (err) {
      setCompleteError(err);
    } finally {
      setCompletingAction(false);
    }
  };

  // --- Effectiveness Check Handlers ---

  const openPlanCheckModal = () => {
    setCheckForm({
      criteria_description: "",
      evaluation_method: "",
      planned_check_date: todayDateInput(),
    });
    setPlanCheckError(null);
    setPlanCheckOpen(true);
  };

  const handlePlanCheckSubmit = async (e) => {
    e.preventDefault();
    if (!capa) return;
    setPlanCheckError(null);
    if (checkForm.criteria_description.trim().length < 3) {
      setPlanCheckError("Criteria description must be at least 3 characters.");
      return;
    }
    if (!checkForm.planned_check_date) {
      setPlanCheckError("Planned check date is required.");
      return;
    }
    setCreatingCheck(true);
    try {
      await createEffectivenessCheck(capa.id, {
        criteria_description: checkForm.criteria_description.trim(),
        evaluation_method: checkForm.evaluation_method.trim() || null,
        planned_check_date: checkForm.planned_check_date,
      });
      toast.success("Effectiveness check planned.");
      setPlanCheckOpen(false);
      await loadCapa();
    } catch (err) {
      setPlanCheckError(err);
    } finally {
      setCreatingCheck(false);
    }
  };

  const openRecordCheckModal = (chk) => {
    setRecordTarget(chk);
    setRecordResultStatus("EFFECTIVE");
    setFindingsSummary("");
    setRecordError(null);
  };

  const handleRecordCheckSubmit = async (e) => {
    e.preventDefault();
    if (!capa || !recordTarget) return;
    setRecordError(null);
    if (findingsSummary.trim().length < 3) {
      setRecordError("Findings summary must be at least 3 characters.");
      return;
    }
    setRecordingCheck(true);
    try {
      await recordEffectivenessCheck(capa.id, recordTarget.id, {
        row_version: recordTarget.row_version,
        status: recordResultStatus,
        findings_summary: findingsSummary.trim(),
      });
      toast.success(`Effectiveness check #${recordTarget.check_seq} recorded as ${recordResultStatus}.`);
      setRecordTarget(null);
      await loadCapa();
    } catch (err) {
      setRecordError(err);
    } finally {
      setRecordingCheck(false);
    }
  };

  if (loading && !capa) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading CAPA details..." />
      </div>
    );
  }

  if (!capa) {
    return (
      <div className="qms-page-wrap">
        <ErrorBanner error={error || "CAPA not found."} onReload={loadCapa} />
        <div>
          <Link to="/capas" className="qms-btn">
            ← Back to CAPAs
          </Link>
        </div>
      </div>
    );
  }

  const actions = capa.actions || [];
  const checks = capa.effectiveness_checks || [];
  const isClosed = capa.status === "CLOSED";
  const isDraft = capa.status === "DRAFT";
  const isEffReview = capa.status === "EFFECTIVENESS_REVIEW";
  const canEditCapa = !isClosed && !isEffReview;
  const canSubmitForEff = capa.status === "OPEN" || capa.status === "ACTIONS_IN_PROGRESS";
  const canMutateActions = !isClosed && !isEffReview;
  const canCompleteActions = capa.status === "OPEN" || capa.status === "ACTIONS_IN_PROGRESS";

  const isOwnerOrCreator =
    (myUserId && capa.created_by_user_id === myUserId) ||
    (myMembershipId && capa.owner_membership_id === myMembershipId);
  const isOwnerOnly = myMembershipId && capa.owner_membership_id === myMembershipId;

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
            <Link to="/capas" className="qms-btn qms-btn-sm">
              ← CAPAs
            </Link>
            <span className="qms-eyebrow" style={{ marginBottom: 0 }}>
              {capa.capa_number}
            </span>
            <StatusBadge status={capa.status} />
            <StatusBadge status={capa.capa_type} />
            <StatusBadge status={capa.severity} />
            <span
              className={`qms-badge ${
                capa.is_mandatory_for_complaint_closure
                  ? "qms-badge-warning"
                  : "qms-badge-neutral"
              }`}
            >
              {capa.is_mandatory_for_complaint_closure
                ? "Mandatory for Complaint Closure"
                : "Non-mandatory"}
            </span>
            <span className="qms-muted" style={{ fontSize: 11.5 }}>
              v{capa.row_version}
            </span>
          </div>
          <h1>{capa.title}</h1>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 6 }}>
            {capa.complaint_id && (
              <Link
                to={`/complaints/${capa.complaint_id}`}
                style={{ color: "var(--c-d0bdff)", fontSize: 12.5, fontWeight: 600 }}
              >
                View Linked Complaint →
              </Link>
            )}
            {capa.investigation_id && (
              <Link
                to={`/investigations/${capa.investigation_id}`}
                style={{ color: "var(--c-d0bdff)", fontSize: 12.5, fontWeight: 600 }}
              >
                View Linked Investigation →
              </Link>
            )}
            {capa.deviation_id && (
              <Link
                to={`/deviations/${capa.deviation_id}`}
                style={{ color: "var(--c-d0bdff)", fontSize: 12.5, fontWeight: 600 }}
              >
                View Linked Deviation →
              </Link>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <PermissionGate permission="capa.manage">
            {!isClosed && (
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={!canEditCapa}
                title={
                  isEffReview
                    ? "CAPA cannot be edited directly while in Effectiveness Review."
                    : "Edit CAPA details"
                }
                onClick={openEditCapaModal}
              >
                Edit CAPA
              </button>
            )}
          </PermissionGate>

          <PermissionGate permission="capa.approve">
            {isDraft && (
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={() => setOpenDialog(true)}
              >
                Open CAPA
              </button>
            )}
          </PermissionGate>

          <PermissionGate permission="capa.manage">
            {canSubmitForEff && (
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={() => setSubmitEffDialog(true)}
              >
                Submit for Effectiveness
              </button>
            )}
          </PermissionGate>

          <PermissionGate permission="capa.close">
            {isEffReview && (
              <button
                type="button"
                className="qms-btn qms-btn-danger"
                onClick={() => setCloseDialog(true)}
              >
                Close CAPA
              </button>
            )}
          </PermissionGate>
        </div>
      </div>

      <ErrorBanner error={error} onReload={loadCapa} onDismiss={() => setError(null)} />

      {/* Overview & Metadata */}
      <div className="qms-grid-2">
        <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 style={{ margin: 0 }}>CAPA Scope &amp; Root Cause</h3>

          <div>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
              Description
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
              {capa.description || "—"}
            </div>
          </div>

          <div>
            <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
              Root Cause Summary
            </div>
            <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.5 }}>
              {capa.root_cause_summary || "—"}
            </div>
          </div>

          {capa.closure_reason && (
            <div style={{ paddingTop: 10, borderTop: "1px solid var(--c-202a42)" }}>
              <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
                Closure Reason
              </div>
              <div style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>{capa.closure_reason}</div>
            </div>
          )}
        </div>

        <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h3 style={{ margin: 0 }}>Lifecycle &amp; Ownership</h3>
          <div className="qms-grid-2" style={{ gap: 12 }}>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Source Type</div>
              <div style={{ fontWeight: 600 }}>{formatEnumLabel(capa.source_type)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Due At</div>
              <div>{formatDate(capa.due_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Owner Membership ID</div>
              <div style={{ fontSize: 12, fontFamily: "monospace" }}>
                {capa.owner_membership_id || "—"}
              </div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Approved At</div>
              <div>{formatDate(capa.approved_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Overdue Notified At</div>
              <div>{formatDate(capa.overdue_notified_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Closed At</div>
              <div>{formatDate(capa.closed_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Created At</div>
              <div>{formatDate(capa.created_at)}</div>
            </div>
            <div>
              <div className="qms-muted" style={{ fontSize: 11.5 }}>Updated At</div>
              <div>{formatDate(capa.updated_at)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* CAPA Actions Board */}
      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>CAPA Actions Board ({actions.length})</h3>
            <span className="qms-muted">
              Define containment, corrective, and preventive tasks. All actions must be resolved before effectiveness review.
            </span>
          </div>
          <PermissionGate permission="capa.manage">
            {canMutateActions && (
              <button
                type="button"
                className="qms-btn qms-btn-primary qms-btn-sm"
                onClick={openAddActionModal}
              >
                + Add Action
              </button>
            )}
          </PermissionGate>
        </div>

        {actions.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>
            No actions added yet. Add at least one action item to execute this CAPA.
          </p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Type</th>
                  <th>Title &amp; Notes</th>
                  <th>Status</th>
                  <th>Due At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {actions.map((a) => {
                  const canComplete =
                    a.status === "PENDING" || a.status === "IN_PROGRESS";
                  const canEditThisAction =
                    canMutateActions &&
                    a.status !== "VERIFIED" &&
                    a.status !== "CANCELLED";
                  return (
                    <tr key={a.id}>
                      <td>
                        <strong>#{a.action_seq}</strong>
                      </td>
                      <td>
                        <StatusBadge status={a.action_type} />
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{a.title}</div>
                        {a.description && (
                          <div className="qms-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                            {a.description}
                          </div>
                        )}
                        {a.implementation_notes && (
                          <div style={{ fontSize: 12, marginTop: 4, color: "var(--c-55d6ac)" }}>
                            Implementation: {a.implementation_notes}
                          </div>
                        )}
                      </td>
                      <td>
                        <StatusBadge status={a.status} />
                      </td>
                      <td>
                        <span className="qms-muted">{formatDate(a.due_at)}</span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <PermissionGate permission="capa.manage">
                            {canEditThisAction && (
                              <button
                                type="button"
                                className="qms-btn qms-btn-sm"
                                onClick={() => openEditActionModal(a)}
                              >
                                Edit
                              </button>
                            )}
                            {canComplete && (
                              <button
                                type="button"
                                className="qms-btn qms-btn-sm qms-btn-primary"
                                disabled={!canCompleteActions}
                                title={
                                  isDraft
                                    ? "Open CAPA before completing actions."
                                    : "Complete this CAPA action"
                                }
                                onClick={() => openCompleteActionModal(a)}
                              >
                                Complete Action
                              </button>
                            )}
                          </PermissionGate>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Effectiveness Checks Panel */}
      <div className="qms-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h3 style={{ margin: 0 }}>Effectiveness Checks ({checks.length})</h3>
            <span className="qms-muted">
              Plan verification criteria and record independent effectiveness outcomes during Effectiveness Review.
            </span>
          </div>
          <PermissionGate permission="capa.manage">
            {!isClosed && (
              <button
                type="button"
                className="qms-btn qms-btn-secondary qms-btn-sm"
                onClick={openPlanCheckModal}
              >
                + Plan Check
              </button>
            )}
          </PermissionGate>
        </div>

        {checks.length === 0 ? (
          <p className="qms-muted" style={{ margin: 0 }}>
            No effectiveness checks planned yet. Plan at least one check before closing the CAPA.
          </p>
        ) : (
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Criteria &amp; Method</th>
                  <th>Planned Date</th>
                  <th>Status</th>
                  <th>Findings Summary</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((chk) => {
                  const isPending = chk.status === "PENDING";
                  return (
                    <tr key={chk.id}>
                      <td>
                        <strong>#{chk.check_seq}</strong>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{chk.criteria_description}</div>
                        {chk.evaluation_method && (
                          <div className="qms-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                            Method: {chk.evaluation_method}
                          </div>
                        )}
                      </td>
                      <td>{chk.planned_check_date || "—"}</td>
                      <td>
                        <StatusBadge status={chk.status} />
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5 }}>
                          {chk.findings_summary || <span className="qms-muted">—</span>}
                        </div>
                        {chk.reviewed_at && (
                          <div className="qms-muted" style={{ fontSize: 11 }}>
                            Reviewed {formatDate(chk.reviewed_at)}
                          </div>
                        )}
                      </td>
                      <td>
                        <PermissionGate permission="capa.effectiveness_review">
                          {isPending && (
                            <button
                              type="button"
                              className="qms-btn qms-btn-sm qms-btn-primary"
                              disabled={!isEffReview}
                              title={
                                isEffReview
                                  ? "Record effectiveness check result"
                                  : "Submit CAPA for Effectiveness Review before recording results."
                              }
                              onClick={() => openRecordCheckModal(chk)}
                            >
                              Record Result
                            </button>
                          )}
                        </PermissionGate>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit CAPA Modal */}
      {editOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-capa-title"
            onSubmit={handleEditCapaSubmit}
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="edit-capa-title" style={{ margin: 0 }}>
                Edit {capa.capa_number}
              </h3>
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
              onReload={() => {
                setEditOpen(false);
                loadCapa();
              }}
              onDismiss={() => setEditError(null)}
            />

            <div className="qms-field">
              <label htmlFor="capa-edit-title">Title *</label>
              <input
                id="capa-edit-title"
                className="qms-input"
                value={editForm.title}
                onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                required
                minLength={3}
                maxLength={255}
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="capa-edit-type">CAPA Type</label>
                <select
                  id="capa-edit-type"
                  className="qms-select"
                  value={editForm.capa_type}
                  onChange={(e) => setEditForm((f) => ({ ...f, capa_type: e.target.value }))}
                >
                  {CAPA_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="capa-edit-severity">Severity</label>
                <select
                  id="capa-edit-severity"
                  className="qms-select"
                  value={editForm.severity}
                  onChange={(e) => setEditForm((f) => ({ ...f, severity: e.target.value }))}
                >
                  {SEVERITY.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="capa-edit-desc">Description</label>
              <textarea
                id="capa-edit-desc"
                className="qms-textarea"
                rows={3}
                value={editForm.description}
                onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="capa-edit-rca">Root Cause Summary</label>
              <textarea
                id="capa-edit-rca"
                className="qms-textarea"
                rows={2}
                value={editForm.root_cause_summary}
                onChange={(e) =>
                  setEditForm((f) => ({ ...f, root_cause_summary: e.target.value }))
                }
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="capa-edit-owner">Owner Membership ID</label>
                {canReadMemberships && members.length > 0 ? (
                  <select
                    id="capa-edit-owner"
                    className="qms-select"
                    value={editForm.owner_membership_id}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                  >
                    <option value="">-- Select member --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatMemberLabel(m)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="capa-edit-owner"
                    className="qms-input"
                    value={editForm.owner_membership_id}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                    placeholder="Membership UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="capa-edit-due">Due At</label>
                <input
                  id="capa-edit-due"
                  type="datetime-local"
                  className="qms-input"
                  value={editForm.due_at}
                  onChange={(e) => setEditForm((f) => ({ ...f, due_at: e.target.value }))}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="capa-edit-reason">Audit Reason (optional)</label>
              <input
                id="capa-edit-reason"
                className="qms-input"
                value={editForm.reason}
                onChange={(e) => setEditForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Reason for CAPA update..."
              />
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 13,
                color: "var(--c-f2f5fa)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={Boolean(editForm.is_mandatory_for_complaint_closure)}
                onChange={(e) =>
                  setEditForm((f) => ({
                    ...f,
                    is_mandatory_for_complaint_closure: e.target.checked,
                  }))
                }
              />
              Mandatory for linked complaint closure
            </label>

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

      {/* Open CAPA ReasonDialog */}
      <ReasonDialog
        open={openDialog}
        title="Approve & Open CAPA"
        description={
          isOwnerOrCreator
            ? `Maker-checker policy: you created or own ${capa.capa_number}. Another approver must open it (otherwise MAKER_CHECKER_VIOLATION is returned).`
            : `Approve and open ${capa.capa_number} (v${capa.row_version}) for action execution.`
        }
        reasonLabel="Approval Comments"
        placeholder="Enter CAPA approval rationale..."
        confirmLabel="Open CAPA"
        loading={openingCapa}
        onSubmit={handleOpenCapa}
        onCancel={() => setOpenDialog(false)}
      />

      {/* Submit for Effectiveness ReasonDialog */}
      <ReasonDialog
        open={submitEffDialog}
        title="Submit CAPA for Effectiveness Review"
        description={`Transition ${capa.capa_number} (v${capa.row_version}) to Effectiveness Review. All actions must be completed/cancelled first.`}
        reasonLabel="Submission Comments"
        placeholder="Summarize completed actions and readiness for effectiveness review..."
        confirmLabel="Submit for Effectiveness"
        loading={submittingEff}
        onSubmit={handleSubmitEffectiveness}
        onCancel={() => setSubmitEffDialog(false)}
      />

      {/* Close CAPA ReasonDialog */}
      <ReasonDialog
        open={closeDialog}
        title="Close CAPA"
        description={
          isOwnerOrCreator
            ? `Maker-checker policy: you created or own ${capa.capa_number}. Another QA/QMS closer must close it.`
            : `Close ${capa.capa_number} (v${capa.row_version}). Requires at least one EFFECTIVE latest effectiveness check and no PENDING checks.`
        }
        reasonLabel="Closure Reason"
        placeholder="Enter final CAPA closure rationale (minimum 3 characters)..."
        confirmLabel="Close CAPA"
        loading={closingCapa}
        onSubmit={handleCloseCapa}
        onCancel={() => setCloseDialog(false)}
      />

      {/* Add Action Modal */}
      {addActionOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !addingAction) setAddActionOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-action-title"
            onSubmit={handleAddActionSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="add-action-title" style={{ margin: 0 }}>
                Add CAPA Action
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={addingAction}
                onClick={() => setAddActionOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={addActionError} onDismiss={() => setAddActionError(null)} />

            <div className="qms-field">
              <label htmlFor="action-add-type">Action Type *</label>
              <select
                id="action-add-type"
                className="qms-select"
                value={actionForm.action_type}
                onChange={(e) => setActionForm((f) => ({ ...f, action_type: e.target.value }))}
              >
                {CAPA_ACTION_TYPE.map((t) => (
                  <option key={t} value={t}>
                    {formatEnumLabel(t)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label htmlFor="action-add-title">Title *</label>
              <input
                id="action-add-title"
                className="qms-input"
                value={actionForm.title}
                onChange={(e) => setActionForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Action item title (min 3 characters)"
                required
                minLength={3}
                maxLength={255}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="action-add-desc">Description</label>
              <textarea
                id="action-add-desc"
                className="qms-textarea"
                rows={3}
                value={actionForm.description}
                onChange={(e) => setActionForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Detailed steps for this action..."
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="action-add-owner">Owner Membership ID</label>
                {canReadMemberships && members.length > 0 ? (
                  <select
                    id="action-add-owner"
                    className="qms-select"
                    value={actionForm.owner_membership_id}
                    onChange={(e) =>
                      setActionForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                  >
                    <option value="">-- Default to CAPA owner --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatMemberLabel(m)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="action-add-owner"
                    className="qms-input"
                    value={actionForm.owner_membership_id}
                    onChange={(e) =>
                      setActionForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                    placeholder="Optional Membership UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="action-add-due">Due At</label>
                <input
                  id="action-add-due"
                  type="datetime-local"
                  className="qms-input"
                  value={actionForm.due_at}
                  onChange={(e) => setActionForm((f) => ({ ...f, due_at: e.target.value }))}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={addingAction}
                onClick={() => setAddActionOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={addingAction}>
                {addingAction ? "Adding..." : "Add Action"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Action Modal */}
      {editActionTarget && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !savingAction) setEditActionTarget(null);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-action-title"
            onSubmit={handleEditActionSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="edit-action-title" style={{ margin: 0 }}>
                Edit Action #{editActionTarget.action_seq}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={savingAction}
                onClick={() => setEditActionTarget(null)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={editActionError} onDismiss={() => setEditActionError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="action-edit-type">Action Type</label>
                <select
                  id="action-edit-type"
                  className="qms-select"
                  value={editActionForm.action_type}
                  onChange={(e) =>
                    setEditActionForm((f) => ({ ...f, action_type: e.target.value }))
                  }
                >
                  {CAPA_ACTION_TYPE.map((t) => (
                    <option key={t} value={t}>
                      {formatEnumLabel(t)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field">
                <label htmlFor="action-edit-status">Status</label>
                <select
                  id="action-edit-status"
                  className="qms-select"
                  value={editActionForm.status}
                  onChange={(e) => setEditActionForm((f) => ({ ...f, status: e.target.value }))}
                >
                  {CAPA_ACTION_STATUS.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="action-edit-title">Title *</label>
              <input
                id="action-edit-title"
                className="qms-input"
                value={editActionForm.title}
                onChange={(e) => setEditActionForm((f) => ({ ...f, title: e.target.value }))}
                required
                minLength={3}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="action-edit-desc">Description</label>
              <textarea
                id="action-edit-desc"
                className="qms-textarea"
                rows={3}
                value={editActionForm.description}
                onChange={(e) =>
                  setEditActionForm((f) => ({ ...f, description: e.target.value }))
                }
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="action-edit-owner">Owner Membership ID</label>
                {canReadMemberships && members.length > 0 ? (
                  <select
                    id="action-edit-owner"
                    className="qms-select"
                    value={editActionForm.owner_membership_id}
                    onChange={(e) =>
                      setEditActionForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                  >
                    <option value="">-- Select member --</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {formatMemberLabel(m)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="action-edit-owner"
                    className="qms-input"
                    value={editActionForm.owner_membership_id}
                    onChange={(e) =>
                      setEditActionForm((f) => ({ ...f, owner_membership_id: e.target.value }))
                    }
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="action-edit-due">Due At</label>
                <input
                  id="action-edit-due"
                  type="datetime-local"
                  className="qms-input"
                  value={editActionForm.due_at}
                  onChange={(e) => setEditActionForm((f) => ({ ...f, due_at: e.target.value }))}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="action-edit-reason">Audit Reason (optional)</label>
              <input
                id="action-edit-reason"
                className="qms-input"
                value={editActionForm.reason}
                onChange={(e) => setEditActionForm((f) => ({ ...f, reason: e.target.value }))}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={savingAction}
                onClick={() => setEditActionTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={savingAction}>
                {savingAction ? "Saving..." : "Save Action"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Complete Action Modal */}
      {completeTarget && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !completingAction) setCompleteTarget(null);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="complete-action-title"
            onSubmit={handleCompleteActionSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="complete-action-title" style={{ margin: 0 }}>
                Complete Action #{completeTarget.action_seq}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={completingAction}
                onClick={() => setCompleteTarget(null)}
              >
                ×
              </button>
            </div>

            <div className="qms-muted">{completeTarget.title}</div>

            <ErrorBanner error={completeError} onDismiss={() => setCompleteError(null)} />

            <div className="qms-field">
              <label htmlFor="action-complete-notes">Implementation Notes *</label>
              <textarea
                id="action-complete-notes"
                className="qms-textarea"
                rows={4}
                value={implNotes}
                onChange={(e) => setImplNotes(e.target.value)}
                placeholder="Describe implementation evidence and verification details (minimum 3 characters)..."
                required
                minLength={3}
                maxLength={5000}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={completingAction}
                onClick={() => setCompleteTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={completingAction}>
                {completingAction ? "Completing..." : "Mark Completed"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Plan Effectiveness Check Modal */}
      {planCheckOpen && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingCheck) setPlanCheckOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-check-title"
            onSubmit={handlePlanCheckSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="plan-check-title" style={{ margin: 0 }}>
                Plan Effectiveness Check
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={creatingCheck}
                onClick={() => setPlanCheckOpen(false)}
              >
                ×
              </button>
            </div>

            <ErrorBanner error={planCheckError} onDismiss={() => setPlanCheckError(null)} />

            <div className="qms-field">
              <label htmlFor="eff-plan-criteria">Criteria Description *</label>
              <textarea
                id="eff-plan-criteria"
                className="qms-textarea"
                rows={3}
                value={checkForm.criteria_description}
                onChange={(e) =>
                  setCheckForm((f) => ({ ...f, criteria_description: e.target.value }))
                }
                placeholder="Success criteria to verify CAPA effectiveness (minimum 3 characters)..."
                required
                minLength={3}
                maxLength={5000}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="eff-plan-method">Evaluation Method</label>
              <textarea
                id="eff-plan-method"
                className="qms-textarea"
                rows={2}
                value={checkForm.evaluation_method}
                onChange={(e) =>
                  setCheckForm((f) => ({ ...f, evaluation_method: e.target.value }))
                }
                placeholder="Audit, batch trend review, training verification, or QC sampling..."
                maxLength={5000}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="eff-plan-date">Planned Check Date *</label>
              <input
                id="eff-plan-date"
                type="date"
                className="qms-input"
                value={checkForm.planned_check_date}
                onChange={(e) =>
                  setCheckForm((f) => ({ ...f, planned_check_date: e.target.value }))
                }
                required
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={creatingCheck}
                onClick={() => setPlanCheckOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creatingCheck}>
                {creatingCheck ? "Planning..." : "Plan Check"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Effectiveness Check Modal */}
      {recordTarget && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !recordingCheck) setRecordTarget(null);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-check-title"
            onSubmit={handleRecordCheckSubmit}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="record-check-title" style={{ margin: 0 }}>
                Record Effectiveness Check #{recordTarget.check_seq}
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                disabled={recordingCheck}
                onClick={() => setRecordTarget(null)}
              >
                ×
              </button>
            </div>

            <div className="qms-muted">{recordTarget.criteria_description}</div>

            {isOwnerOnly && (
              <div className="qms-banner" role="note">
                <div>
                  <strong>Maker-Checker Policy Notice:</strong> You are the owner of this CAPA.
                  Effectiveness review must be performed by an independent reviewer (otherwise{" "}
                  <code>MAKER_CHECKER_VIOLATION</code> is returned).
                </div>
              </div>
            )}

            <ErrorBanner error={recordError} onDismiss={() => setRecordError(null)} />

            <div className="qms-field">
              <label htmlFor="eff-record-status">Effectiveness Outcome *</label>
              <select
                id="eff-record-status"
                className="qms-select"
                value={recordResultStatus}
                onChange={(e) => setRecordResultStatus(e.target.value)}
              >
                {RECORDABLE_CHECK_RESULTS.map((s) => (
                  <option key={s} value={s}>
                    {formatEnumLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qms-field">
              <label htmlFor="eff-record-findings">Findings Summary *</label>
              <textarea
                id="eff-record-findings"
                className="qms-textarea"
                rows={4}
                value={findingsSummary}
                onChange={(e) => setFindingsSummary(e.target.value)}
                placeholder="Document objective evidence and findings (minimum 3 characters)..."
                required
                minLength={3}
                maxLength={5000}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                disabled={recordingCheck}
                onClick={() => setRecordTarget(null)}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={recordingCheck}>
                {recordingCheck ? "Recording..." : "Record Result"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
