import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import {
  createSop,
  getSop,
  listDocuments,
  listOrgDepartments,
  listOrgSites,
  listSops,
  resolveHistoricalSop,
} from "../../api/docsSops";
import { loadCachedSops, upsertCachedSop } from "./sopCache";
import { SOP_STATUS, formatEnumLabel } from "../../constants/enums";
import DataTable from "../../components/common/DataTable";
import StatusBadge from "../../components/common/StatusBadge";
import EmptyState from "../../components/common/EmptyState";
import { PermissionGate, usePermission } from "../../components/common/PermissionGate";
import { ErrorBanner, useToast } from "../../components/common/Toast";

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function nowDatetimeLocalValue() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function SOPListPage() {
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);
  const toast = useToast();

  const canManageSop = usePermission("sop.manage");
  const canReadSites = usePermission("site.read");
  const canReadDepts = usePermission("org.read");
  const canReadDocs = usePermission("document.read");
  const orgId = auth.activeOrgId;

  const [activeTab, setActiveTab] = useState("registry");

  // Lookups (permission-safe)
  const [sites, setSites] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [documents, setDocuments] = useState([]);

  // SOP List state
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [statusFilter, setStatusFilter] = useState("");
  const [siteIdFilter, setSiteIdFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [searchFilter, setSearchFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [listBackendUnavailable, setListBackendUnavailable] = useState(false);

  // Lookup by SOP code / ID helper state
  const [lookupInput, setLookupInput] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState(null);

  // Create SOP Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [createForm, setCreateForm] = useState({
    sop_code: "",
    title: "",
    description: "",
    category: "",
    site_id: "",
    department_id: "",
    document_id: "",
  });

  // Historical SOP Resolver state
  const [resolveCode, setResolveCode] = useState("");
  const [resolveAt, setResolveAt] = useState(() => nowDatetimeLocalValue());
  const [resolveSiteId, setResolveSiteId] = useState("");
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState(null);
  const [resolveResult, setResolveResult] = useState(null);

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

  const siteMap = useMemo(() => {
    const map = {};
    sites.forEach((s) => {
      map[s.id] = `${s.site_name} (${s.site_code})`;
    });
    return map;
  }, [sites]);

  const deptMap = useMemo(() => {
    const map = {};
    departments.forEach((d) => {
      map[d.id] = `${d.department_name} (${d.department_code})`;
    });
    return map;
  }, [departments]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setListBackendUnavailable(false);
    try {
      const res = await listSops({
        status: statusFilter || undefined,
        site_id: siteIdFilter.trim() || undefined,
        category: categoryFilter.trim() || undefined,
        search: searchFilter.trim() || undefined,
        page,
        page_size: pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
    } catch (err) {
      if (
        err?.status === 500 ||
        err?.status === 0 ||
        err?.error_code === "NETWORK_ERROR"
      ) {
        setListBackendUnavailable(true);
        const cached = loadCachedSops(orgId).filter((s) => {
          if (statusFilter && s.sop_status !== statusFilter) return false;
          if (siteIdFilter && s.site_id && s.site_id !== siteIdFilter) return false;
          if (
            categoryFilter.trim() &&
            (s.category || "").toLowerCase() !== categoryFilter.trim().toLowerCase()
          ) {
            return false;
          }
          if (searchFilter.trim()) {
            const q = searchFilter.trim().toLowerCase();
            if (
              !(s.sop_code || "").toLowerCase().includes(q) &&
              !(s.title || "").toLowerCase().includes(q)
            ) {
              return false;
            }
          }
          return true;
        });
        setItems(cached);
        setTotal(cached.length);
      } else {
        setError(err);
      }
    } finally {
      setLoading(false);
    }
  }, [orgId, statusFilter, siteIdFilter, categoryFilter, searchFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleResetFilters = () => {
    setStatusFilter("");
    setSiteIdFilter("");
    setCategoryFilter("");
    setSearchFilter("");
    setPage(1);
  };

  const openCreateModal = () => {
    const defaultSiteId =
      !auth.permissions?.is_org_wide && sites.length > 0 ? sites[0].id : "";
    setCreateForm({
      sop_code: "",
      title: "",
      description: "",
      category: "",
      site_id: defaultSiteId,
      department_id: "",
      document_id: "",
    });
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError(null);
    if (createForm.sop_code.trim().length < 2) {
      setCreateError("SOP code must be at least 2 characters.");
      return;
    }
    if (createForm.title.trim().length < 2) {
      setCreateError("SOP title must be at least 2 characters.");
      return;
    }

    setCreating(true);
    try {
      const payload = {
        sop_code: createForm.sop_code.trim(),
        title: createForm.title.trim(),
        description: createForm.description.trim() || null,
        category: createForm.category.trim() || null,
        site_id: createForm.site_id.trim() || null,
        department_id: createForm.department_id.trim() || null,
        document_id: createForm.document_id.trim() || null,
      };
      const created = await createSop(payload);
      upsertCachedSop(orgId, created);
      toast.success(`SOP ${created.sop_code} created.`);
      setCreateOpen(false);
      navigate(`/sops/${created.id}`);
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
    }
  };

  const handleLookupSop = async (e) => {
    e.preventDefault();
    const raw = lookupInput.trim();
    if (!raw) return;
    setLookupError(null);
    setLookingUp(true);
    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw);
      let targetSop = null;
      if (isUuid) {
        targetSop = await getSop(raw);
      } else {
        const res = await resolveHistoricalSop({
          sop_code: raw,
          at: new Date().toISOString(),
        });
        if (!res?.sop_id) {
          setLookupError(`No SOP found matching code "${raw}".`);
          return;
        }
        targetSop = await getSop(res.sop_id);
      }
      if (targetSop?.id) {
        upsertCachedSop(orgId, targetSop);
        navigate(`/sops/${targetSop.id}`);
      }
    } catch (err) {
      setLookupError(err);
    } finally {
      setLookingUp(false);
    }
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    setResolveError(null);
    if (!resolveCode.trim()) {
      setResolveError("Please enter an SOP code.");
      return;
    }
    if (!resolveAt) {
      setResolveError("Please select a timestamp to evaluate.");
      return;
    }

    setResolving(true);
    try {
      const atIso = new Date(resolveAt).toISOString();
      const res = await resolveHistoricalSop({
        sop_code: resolveCode.trim(),
        at: atIso,
        site_id: resolveSiteId.trim() || undefined,
      });
      setResolveResult(res);
    } catch (err) {
      setResolveError(err);
      setResolveResult(null);
    } finally {
      setResolving(false);
    }
  };

  const columns = [
    {
      key: "sop_code",
      label: "SOP Code",
      render: (row) => (
        <span style={{ fontWeight: 700, color: "var(--c-d0bdff)", fontFamily: "monospace" }}>
          {row.sop_code}
        </span>
      ),
    },
    {
      key: "title",
      label: "Title",
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.title}</div>
          {row.category && (
            <div className="qms-muted" style={{ fontSize: 11.5 }}>
              Category: {row.category}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "sop_status",
      label: "Status",
      render: (row) => <StatusBadge status={row.sop_status} />,
    },
    {
      key: "site_id",
      label: "Site",
      render: (row) => (
        <span className="qms-muted">
          {row.site_id ? siteMap[row.site_id] || row.site_id.slice(0, 8) : "Organization-wide"}
        </span>
      ),
    },
    {
      key: "department_id",
      label: "Department",
      render: (row) => (
        <span className="qms-muted">
          {row.department_id
            ? deptMap[row.department_id] || row.department_id.slice(0, 8)
            : "—"}
        </span>
      ),
    },
    {
      key: "updated_at",
      label: "Updated",
      render: (row) => <span className="qms-muted">{formatDate(row.updated_at)}</span>,
    },
  ];

  const sortedResolvedSteps = useMemo(() => {
    const steps = [...(resolveResult?.steps || [])];
    steps.sort((a, b) => (a.step_sequence || 0) - (b.step_sequence || 0));
    return steps;
  }, [resolveResult]);

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">STANDARD OPERATING PROCEDURES</div>
          <h1>SOP Management</h1>
          <p>
            Author controlled SOPs, manage revision approvals and effective date windows, and resolve historical SOP revisions.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <PermissionGate permission="sop.manage">
            <button type="button" className="qms-btn qms-btn-primary" onClick={openCreateModal}>
              + Create SOP
            </button>
          </PermissionGate>
        </div>
      </div>

      <div className="qms-tabs">
        <button
          type="button"
          className={`qms-tab ${activeTab === "registry" ? "active" : ""}`}
          onClick={() => setActiveTab("registry")}
        >
          SOP Registry ({total})
        </button>
        <button
          type="button"
          className={`qms-tab ${activeTab === "resolver" ? "active" : ""}`}
          onClick={() => setActiveTab("resolver")}
        >
          Historical SOP Resolver
        </button>
      </div>

      {activeTab === "registry" && (
        <>
          <ErrorBanner error={error} onReload={load} onDismiss={() => setError(null)} />

          {listBackendUnavailable && (
            <div className="qms-banner qms-banner-warning" style={{ marginBottom: 14 }}>
              <div>
                <strong>SOP Registry List Unavailable (HTTP 500 on Frozen Backend):</strong>{" "}
                <code>GET /api/v1/sops</code> currently fails on the server due to a backend query
                filter issue. Showing recently created or opened SOPs for this organization. You can
                create new SOPs, open an SOP below, or look up any SOP directly by code or ID.
              </div>
            </div>
          )}

          <div className="qms-card">
            <form
              onSubmit={handleLookupSop}
              style={{
                display: "flex",
                gap: 10,
                flexWrap: "wrap",
                alignItems: "flex-end",
                marginBottom: 14,
                paddingBottom: 14,
                borderBottom: "1px solid var(--c-30415a)",
              }}
            >
              <div className="qms-field" style={{ minWidth: 240, flex: "1.5 1 240px" }}>
                <label htmlFor="sop-direct-lookup">Quick Open SOP (Code or UUID)</label>
                <input
                  id="sop-direct-lookup"
                  className="qms-input"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Enter SOP code (e.g. SOP-MFG-001) or SOP UUID..."
                />
              </div>
              <button type="submit" className="qms-btn qms-btn-secondary" disabled={lookingUp}>
                {lookingUp ? "Opening..." : "Open SOP →"}
              </button>
              {lookupError && (
                <div style={{ width: "100%" }}>
                  <ErrorBanner error={lookupError} onDismiss={() => setLookupError(null)} />
                </div>
              )}
            </form>
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                alignItems: "flex-end",
                marginBottom: 16,
              }}
            >
              <div className="qms-field" style={{ minWidth: 200, flex: "1.4 1 200px" }}>
                <label htmlFor="sop-filter-search">Search</label>
                <input
                  id="sop-filter-search"
                  className="qms-input"
                  value={searchFilter}
                  onChange={(e) => {
                    setSearchFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="SOP code or title..."
                />
              </div>

              <div className="qms-field" style={{ minWidth: 150, flex: "1 1 150px" }}>
                <label htmlFor="sop-filter-status">Status</label>
                <select
                  id="sop-filter-status"
                  className="qms-select"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Statuses</option>
                  {SOP_STATUS.map((s) => (
                    <option key={s} value={s}>
                      {formatEnumLabel(s)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qms-field" style={{ minWidth: 155, flex: "1 1 155px" }}>
                <label htmlFor="sop-filter-category">Category</label>
                <input
                  id="sop-filter-category"
                  className="qms-input"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  placeholder="e.g. MANUFACTURING"
                />
              </div>

              {canReadSites && sites.length > 0 && (
                <div className="qms-field" style={{ minWidth: 180, flex: "1 1 180px" }}>
                  <label htmlFor="sop-filter-site">Site</label>
                  <select
                    id="sop-filter-site"
                    className="qms-select"
                    value={siteIdFilter}
                    onChange={(e) => {
                      setSiteIdFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="">All Sites</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_name} ({s.site_code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="qms-btn" onClick={handleResetFilters}>
                  Reset
                </button>
                <button type="button" className="qms-btn qms-btn-secondary" onClick={load}>
                  ↻ Refresh
                </button>
              </div>
            </div>

            <DataTable
              columns={columns}
              data={items}
              total={total}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              loading={loading}
              emptyTitle="No SOPs found"
              emptyDescription={
                canManageSop
                  ? "No SOPs match the selected filters. Create a new SOP to begin authoring revisions."
                  : "No SOPs match the selected filters."
              }
              onRowClick={(row) => navigate(`/sops/${row.id}`)}
            />
          </div>
        </>
      )}

      {activeTab === "resolver" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="qms-card">
            <h3 style={{ marginTop: 0 }}>Historical SOP Effective-Date Resolver</h3>
            <p className="qms-muted" style={{ marginTop: 0, marginBottom: 16 }}>
              Deterministically resolve which SOP revision and parameter limits were effective at a specific historical execution timestamp.
            </p>

            <ErrorBanner error={resolveError} onDismiss={() => setResolveError(null)} />

            <form
              onSubmit={handleResolveSubmit}
              style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}
            >
              <div className="qms-field" style={{ minWidth: 200, flex: "1.2 1 200px" }}>
                <label htmlFor="resolve-sop-code">SOP Code *</label>
                <input
                  id="resolve-sop-code"
                  list="sop-codes-datalist"
                  className="qms-input"
                  value={resolveCode}
                  onChange={(e) => setResolveCode(e.target.value)}
                  placeholder="e.g. SOP-MFG-001"
                  required
                />
                <datalist id="sop-codes-datalist">
                  {items.map((s) => (
                    <option key={s.id} value={s.sop_code}>
                      {s.title}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="qms-field" style={{ minWidth: 220, flex: "1.2 1 220px" }}>
                <label htmlFor="resolve-at">Evaluate At (Local Time) *</label>
                <input
                  id="resolve-at"
                  type="datetime-local"
                  className="qms-input"
                  value={resolveAt}
                  onChange={(e) => setResolveAt(e.target.value)}
                  required
                />
              </div>

              <div className="qms-field" style={{ minWidth: 190, flex: "1 1 190px" }}>
                <label htmlFor="resolve-site">Site (optional)</label>
                {canReadSites && sites.length > 0 ? (
                  <select
                    id="resolve-site"
                    className="qms-select"
                    value={resolveSiteId}
                    onChange={(e) => setResolveSiteId(e.target.value)}
                  >
                    <option value="">Any / Org-wide</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_name} ({s.site_code})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    id="resolve-site"
                    className="qms-input"
                    value={resolveSiteId}
                    onChange={(e) => setResolveSiteId(e.target.value)}
                    placeholder="Optional Site UUID"
                  />
                )}
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="qms-btn qms-btn-secondary"
                  onClick={() => setResolveAt(nowDatetimeLocalValue())}
                >
                  Now
                </button>
                <button type="submit" className="qms-btn qms-btn-primary" disabled={resolving}>
                  {resolving ? "Resolving..." : "Resolve Revision"}
                </button>
              </div>
            </form>
          </div>

          {resolveResult && (
            <div className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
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
                  <h3 style={{ margin: 0 }}>Resolution Result</h3>
                  <StatusBadge status={resolveResult.outcome} />
                  <span style={{ fontFamily: "monospace", fontWeight: 700, color: "var(--c-d0bdff)" }}>
                    {resolveResult.sop_code}
                  </span>
                </div>

                {resolveResult.sop_id && (
                  <Link to={`/sops/${resolveResult.sop_id}`} className="qms-btn qms-btn-sm">
                    Open SOP Detail →
                  </Link>
                )}
              </div>

              <div
                className={`qms-banner ${
                  resolveResult.outcome === "RESOLVED" ? "qms-banner-success" : "qms-banner-info"
                }`}
              >
                <div>
                  <strong>{formatEnumLabel(resolveResult.outcome)}:</strong> {resolveResult.explanation}
                </div>
              </div>

              <div className="qms-grid-4" style={{ gap: 12 }}>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Evaluated At</div>
                  <div>{formatDate(resolveResult.evaluated_at)}</div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Matched Revision</div>
                  <div style={{ fontWeight: 700 }}>
                    {resolveResult.revision_number || "—"}
                  </div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Effective From</div>
                  <div>{formatDate(resolveResult.effective_from)}</div>
                </div>
                <div>
                  <div className="qms-muted" style={{ fontSize: 11.5 }}>Effective To</div>
                  <div>{resolveResult.effective_to ? formatDate(resolveResult.effective_to) : "Open-ended"}</div>
                </div>
              </div>

              {Array.isArray(resolveResult.candidate_revision_ids) &&
                resolveResult.candidate_revision_ids.length > 0 && (
                  <div>
                    <div className="qms-muted" style={{ fontSize: 11.5, marginBottom: 4 }}>
                      Candidate Revision IDs
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {resolveResult.candidate_revision_ids.map((cid) => (
                        <span
                          key={cid}
                          className="qms-badge qms-badge-neutral"
                          style={{ fontFamily: "monospace" }}
                        >
                          {cid}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

              <div>
                <h4 style={{ margin: "4px 0 10px" }}>
                  Resolved Procedure Steps ({sortedResolvedSteps.length})
                </h4>
                {sortedResolvedSteps.length === 0 ? (
                  <EmptyState
                    title="No steps on resolved revision"
                    description="Either no revision matched or the matched revision has no defined steps."
                  />
                ) : (
                  <div className="qms-table-wrap">
                    <table className="qms-table">
                      <thead>
                        <tr>
                          <th>Seq</th>
                          <th>Step Code</th>
                          <th>Title & Instruction</th>
                          <th>Parameter / Limits</th>
                          <th>Sign-Offs</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sortedResolvedSteps.map((st) => (
                          <tr key={st.id}>
                            <td>
                              <strong>#{st.step_sequence}</strong>
                            </td>
                            <td style={{ fontFamily: "monospace" }}>{st.step_code}</td>
                            <td>
                              <div style={{ fontWeight: 600 }}>
                                {st.title}{" "}
                                {st.is_mandatory && (
                                  <span className="qms-badge qms-badge-warning">Mandatory</span>
                                )}
                              </div>
                              {st.process_stage && (
                                <div className="qms-muted" style={{ fontSize: 11.5 }}>
                                  Stage: {st.process_stage}
                                </div>
                              )}
                              <div style={{ fontSize: 12, marginTop: 4, whiteSpace: "pre-wrap" }}>
                                {st.instruction}
                              </div>
                            </td>
                            <td>
                              {st.parameter_name || st.expected_data_type !== "NONE" ? (
                                <div style={{ fontSize: 12 }}>
                                  <div>
                                    <strong>{st.parameter_name || "Parameter"}</strong> (
                                    {st.expected_data_type})
                                  </div>
                                  {(st.min_value != null || st.max_value != null || st.target_value != null) && (
                                    <div className="qms-muted">
                                      Min: {st.min_value ?? "—"} · Target: {st.target_value ?? "—"} · Max:{" "}
                                      {st.max_value ?? "—"} {st.unit_code || ""}
                                    </div>
                                  )}
                                  {st.expected_text_value && (
                                    <div className="qms-muted">Expected: {st.expected_text_value}</div>
                                  )}
                                </div>
                              ) : (
                                <span className="qms-muted">None</span>
                              )}
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                                {st.requires_operator_signoff && (
                                  <span className="qms-badge qms-badge-info">Operator</span>
                                )}
                                {st.requires_checker_signoff && (
                                  <span className="qms-badge qms-badge-purple">Checker</span>
                                )}
                                {st.requires_qa_signoff && (
                                  <span className="qms-badge qms-badge-warning">QA</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create SOP Modal */}
      {createOpen && canManageSop && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creating) setCreateOpen(false);
          }}
        >
          <form
            className="qms-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-sop-title"
            onSubmit={handleCreateSubmit}
            style={{ width: "min(620px, 100%)", display: "flex", flexDirection: "column", gap: 14 }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 id="create-sop-title" style={{ margin: 0 }}>
                Create Standard Operating Procedure
              </h3>
              <button
                type="button"
                className="qms-btn qms-btn-sm"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <ErrorBanner error={createError} onDismiss={() => setCreateError(null)} />

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="sop-create-code">SOP Code *</label>
                <input
                  id="sop-create-code"
                  className="qms-input"
                  value={createForm.sop_code}
                  onChange={(e) => setCreateForm((f) => ({ ...f, sop_code: e.target.value }))}
                  placeholder="e.g. SOP-MFG-001"
                  required
                  minLength={2}
                  maxLength={80}
                />
              </div>

              <div className="qms-field">
                <label htmlFor="sop-create-category">Category</label>
                <input
                  id="sop-create-category"
                  className="qms-input"
                  value={createForm.category}
                  onChange={(e) => setCreateForm((f) => ({ ...f, category: e.target.value }))}
                  placeholder="e.g. MANUFACTURING, QC, CLEANING"
                  maxLength={80}
                />
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="sop-create-title">Title *</label>
              <input
                id="sop-create-title"
                className="qms-input"
                value={createForm.title}
                onChange={(e) => setCreateForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="SOP title"
                required
                minLength={2}
                maxLength={255}
              />
            </div>

            <div className="qms-field">
              <label htmlFor="sop-create-desc">Description</label>
              <textarea
                id="sop-create-desc"
                className="qms-textarea"
                rows={3}
                value={createForm.description}
                onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Purpose and scope of this SOP..."
              />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="sop-create-site">Site (optional)</label>
                {canReadSites && sites.length > 0 ? (
                  <select
                    id="sop-create-site"
                    className="qms-select"
                    value={createForm.site_id}
                    onChange={(e) => setCreateForm((f) => ({ ...f, site_id: e.target.value }))}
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
                    id="sop-create-site"
                    className="qms-input"
                    value={createForm.site_id}
                    onChange={(e) => setCreateForm((f) => ({ ...f, site_id: e.target.value }))}
                    placeholder="Optional Site UUID"
                  />
                )}
              </div>

              <div className="qms-field">
                <label htmlFor="sop-create-dept">Department (optional)</label>
                {canReadDepts && departments.length > 0 ? (
                  <select
                    id="sop-create-dept"
                    className="qms-select"
                    value={createForm.department_id}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, department_id: e.target.value }))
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
                    id="sop-create-dept"
                    className="qms-input"
                    value={createForm.department_id}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, department_id: e.target.value }))
                    }
                    placeholder="Optional Department UUID"
                  />
                )}
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="sop-create-doc">Linked Vault Document (optional)</label>
              {canReadDocs && documents.length > 0 ? (
                <select
                  id="sop-create-doc"
                  className="qms-select"
                  value={createForm.document_id}
                  onChange={(e) => setCreateForm((f) => ({ ...f, document_id: e.target.value }))}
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
                  id="sop-create-doc"
                  className="qms-input"
                  value={createForm.document_id}
                  onChange={(e) => setCreateForm((f) => ({ ...f, document_id: e.target.value }))}
                  placeholder="Optional Document UUID"
                />
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="qms-btn qms-btn-secondary"
                onClick={() => setCreateOpen(false)}
                disabled={creating}
              >
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={creating}>
                {creating ? "Creating..." : "Create SOP"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
