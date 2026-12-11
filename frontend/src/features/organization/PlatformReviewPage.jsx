import React, { useState } from "react";
import { apiClient, DEFAULT_ORGANIZATION_ID, parseApiError } from "../../api/client";
import StatusBadge from "../../components/common/StatusBadge";
import ReasonDialog from "../../components/common/ReasonDialog";
import Spinner from "../../components/common/Spinner";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import { REVIEW_DECISION } from "../../constants/enums";

const SEEDED_ORG_ID = DEFAULT_ORGANIZATION_ID || "eefcae88-4cd8-4c4e-9082-4cea170e74e7";

const DECISION_OPTIONS = REVIEW_DECISION.map((d) => ({
  value: d,
  label: d.replaceAll("_", " "),
}));

export default function PlatformReviewPage() {
  const toast = useToast();

  const [orgIdInput, setOrgIdInput] = useState(SEEDED_ORG_ID);
  const [org, setOrg] = useState(null);
  const [sites, setSites] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [lookupDenied, setLookupDenied] = useState(false);

  // Review dialogs for loaded org / sites
  const [orgReviewOpen, setOrgReviewOpen] = useState(false);
  const [siteReviewTarget, setSiteReviewTarget] = useState(null);

  // Direct review fallback (when GET /onboarding/organizations/{id} returns 403 for non-member platform admin)
  const [directOrgForm, setDirectOrgForm] = useState({
    organization_id: SEEDED_ORG_ID,
    row_version: 1,
    decision: "ACTIVE",
    comments: "",
  });
  const [directSiteForm, setDirectSiteForm] = useState({
    site_id: "",
    row_version: 1,
    decision: "ACTIVE",
    comments: "",
  });

  const handleLookup = async (e) => {
    if (e) e.preventDefault();
    const id = orgIdInput.trim();
    if (!id) return;

    setLoading(true);
    setError(null);
    setLookupDenied(false);
    setDirectOrgForm((prev) => ({ ...prev, organization_id: id }));

    try {
      const [orgRes, sitesRes] = await Promise.all([
        apiClient.get(`/onboarding/organizations/${id}`, { skipOrgHeader: true }),
        apiClient.get(`/organizations/${id}/sites?page=1&page_size=100`, { skipOrgHeader: true }),
      ]);
      setOrg(orgRes.data);
      setSites(sitesRes.data?.items || []);
    } catch (err) {
      const parsed = parseApiError(err);
      if (parsed.status === 403) {
        setLookupDenied(true);
        setOrg(null);
        setSites([]);
      }
      setError(parsed);
    } finally {
      setLoading(false);
    }
  };

  const submitOrgReview = async (targetOrgId, rowVersion, decision, comments) => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.post(
        `/organizations/${targetOrgId}/review`,
        {
          row_version: Number(rowVersion),
          decision,
          comments,
        },
        { skipOrgHeader: true }
      );
      setOrg(res.data);
      setDirectOrgForm((prev) => ({
        ...prev,
        organization_id: res.data.id,
        row_version: res.data.row_version,
      }));
      setOrgReviewOpen(false);
      toast.success(`Organization status updated to ${res.data.status} (v${res.data.row_version}).`);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const submitSiteReview = async (targetSiteId, rowVersion, decision, comments) => {
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.post(
        `/sites/${targetSiteId}/review`,
        {
          row_version: Number(rowVersion),
          decision,
          comments,
        },
        { skipOrgHeader: true }
      );
      const updated = res.data;
      setSites((prev) => {
        const exists = prev.some((s) => s.id === updated.id);
        return exists ? prev.map((s) => (s.id === updated.id ? updated : s)) : [updated, ...prev];
      });
      setDirectSiteForm((prev) => ({
        ...prev,
        site_id: updated.id,
        row_version: updated.row_version,
      }));
      setSiteReviewTarget(null);
      toast.success(`Site ${updated.site_code} updated to ${updated.status} (v${updated.row_version}).`);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">PLATFORM GOVERNANCE</div>
          <h1>Platform Organization &amp; Site Review</h1>
          <p>
            Look up onboarding organizations by UUID and submit platform verification decisions.
          </p>
        </div>
      </div>

      {error && (
        <ErrorBanner
          error={error}
          onReload={() => handleLookup()}
          onDismiss={() => setError(null)}
        />
      )}

      <form onSubmit={handleLookup} className="qms-card" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div className="qms-field" style={{ flex: 1, minWidth: 280 }}>
          <label htmlFor="review-org-uuid">Organization UUID</label>
          <input
            id="review-org-uuid"
            type="text"
            className="qms-input"
            placeholder="Enter organization UUID"
            value={orgIdInput}
            onChange={(e) => setOrgIdInput(e.target.value)}
            required
          />
        </div>
        <button
          type="button"
          className="qms-btn qms-btn-secondary"
          onClick={() => {
            setOrgIdInput(SEEDED_ORG_ID);
            setDirectOrgForm((prev) => ({ ...prev, organization_id: SEEDED_ORG_ID }));
          }}
        >
          Fill Seeded Org ID
        </button>
        <button type="submit" className="qms-btn qms-btn-primary" disabled={loading}>
          {loading ? "Looking up..." : "Lookup Organization"}
        </button>
      </form>

      {lookupDenied && (
        <div className="qms-banner qms-banner-info">
          <span>
            <strong>Platform Read Scope Note:</strong> Onboarding detail GET endpoints require an active
            organization membership, whereas platform review endpoints accept your{" "}
            <code>PLATFORM_SUPER_ADMIN</code> role directly. You can submit Organization or Site review
            decisions below using the target UUID and current <code>row_version</code>.
          </span>
        </div>
      )}

      {loading && <Spinner label="Fetching organization & sites..." />}

      {org && (
        <section className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2 style={{ margin: 0 }}>{org.legal_name}</h2>
              <span className="qms-muted">
                ID: <code>{org.id}</code> · Type: <strong>{org.organization_type}</strong> · Row Version:{" "}
                <strong>v{org.row_version}</strong>
              </span>
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <StatusBadge status={org.status} />
              <button
                type="button"
                className="qms-btn qms-btn-primary"
                onClick={() => setOrgReviewOpen(true)}
              >
                Review Organization
              </button>
            </div>
          </div>

          <div className="qms-grid-4">
            <div>
              <div className="qms-muted">Business Email</div>
              <strong>{org.business_email}</strong>
            </div>
            <div>
              <div className="qms-muted">Country</div>
              <strong>{org.country_of_registration}</strong>
            </div>
            <div>
              <div className="qms-muted">Submitted At</div>
              <strong>
                {org.onboarding_submitted_at
                  ? new Date(org.onboarding_submitted_at).toLocaleString()
                  : "—"}
              </strong>
            </div>
            <div>
              <div className="qms-muted">Verified At</div>
              <strong>{org.verified_at ? new Date(org.verified_at).toLocaleString() : "—"}</strong>
            </div>
          </div>
        </section>
      )}

      {sites.length > 0 && (
        <section className="qms-card">
          <h2 style={{ marginTop: 0 }}>Sites ({sites.length})</h2>
          <div className="qms-table-wrap">
            <table className="qms-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Site Name</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Version</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sites.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.site_code}</strong>
                    </td>
                    <td>{s.site_name}</td>
                    <td>{s.site_type}</td>
                    <td>
                      <StatusBadge status={s.status} />
                    </td>
                    <td>v{s.row_version}</td>
                    <td>
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm qms-btn-primary"
                        onClick={() => setSiteReviewTarget(s)}
                      >
                        Review Site
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Direct Review Forms (always available for Platform Admin when lookup is restricted or via notification UUIDs) */}
      <div className="qms-grid-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitOrgReview(
              directOrgForm.organization_id.trim(),
              directOrgForm.row_version,
              directOrgForm.decision,
              directOrgForm.comments.trim()
            );
          }}
          className="qms-card"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <h2 style={{ marginTop: 0 }}>Submit Organization Review</h2>
          <div className="qms-field">
            <label>Organization UUID *</label>
            <input
              type="text"
              className="qms-input"
              value={directOrgForm.organization_id}
              onChange={(e) => setDirectOrgForm({ ...directOrgForm, organization_id: e.target.value })}
              required
            />
          </div>
          <div className="qms-grid-2">
            <div className="qms-field">
              <label>Decision *</label>
              <select
                className="qms-select"
                value={directOrgForm.decision}
                onChange={(e) => setDirectOrgForm({ ...directOrgForm, decision: e.target.value })}
              >
                {REVIEW_DECISION.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="qms-field">
              <label>Row version *</label>
              <input
                type="number"
                min={1}
                className="qms-input"
                value={directOrgForm.row_version}
                onChange={(e) => setDirectOrgForm({ ...directOrgForm, row_version: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="qms-field">
            <label>Review comments * (min 3 chars)</label>
            <textarea
              className="qms-textarea"
              rows={2}
              minLength={3}
              placeholder="Verification rationale"
              value={directOrgForm.comments}
              onChange={(e) => setDirectOrgForm({ ...directOrgForm, comments: e.target.value })}
              required
            />
          </div>
          <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
            {busy ? "Submitting..." : "Submit Organization Decision"}
          </button>
        </form>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitSiteReview(
              directSiteForm.site_id.trim(),
              directSiteForm.row_version,
              directSiteForm.decision,
              directSiteForm.comments.trim()
            );
          }}
          className="qms-card"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          <h2 style={{ marginTop: 0 }}>Submit Site Review</h2>
          <div className="qms-field">
            <label>Site UUID *</label>
            <input
              type="text"
              className="qms-input"
              placeholder="Enter site UUID"
              value={directSiteForm.site_id}
              onChange={(e) => setDirectSiteForm({ ...directSiteForm, site_id: e.target.value })}
              required
            />
          </div>
          <div className="qms-grid-2">
            <div className="qms-field">
              <label>Decision *</label>
              <select
                className="qms-select"
                value={directSiteForm.decision}
                onChange={(e) => setDirectSiteForm({ ...directSiteForm, decision: e.target.value })}
              >
                {REVIEW_DECISION.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="qms-field">
              <label>Row version *</label>
              <input
                type="number"
                min={1}
                className="qms-input"
                value={directSiteForm.row_version}
                onChange={(e) => setDirectSiteForm({ ...directSiteForm, row_version: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="qms-field">
            <label>Review comments * (min 3 chars)</label>
            <textarea
              className="qms-textarea"
              rows={2}
              minLength={3}
              placeholder="Site verification rationale"
              value={directSiteForm.comments}
              onChange={(e) => setDirectSiteForm({ ...directSiteForm, comments: e.target.value })}
              required
            />
          </div>
          <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
            {busy ? "Submitting..." : "Submit Site Decision"}
          </button>
        </form>
      </div>

      <ReasonDialog
        open={orgReviewOpen}
        title={`Review Organization: ${org?.legal_name || ""}`}
        description={`Current status: ${org?.status || ""} · Row version: v${org?.row_version || 1}`}
        decisions={DECISION_OPTIONS}
        defaultDecision="ACTIVE"
        reasonLabel="Review comments"
        confirmLabel="Submit Decision"
        loading={busy}
        onSubmit={({ decision, reason }) =>
          submitOrgReview(org.id, org.row_version, decision, reason)
        }
        onCancel={() => setOrgReviewOpen(false)}
      />

      <ReasonDialog
        open={Boolean(siteReviewTarget)}
        title={`Review Site: ${siteReviewTarget?.site_code || ""}`}
        description={`Current status: ${siteReviewTarget?.status || ""} · Row version: v${siteReviewTarget?.row_version || 1}`}
        decisions={DECISION_OPTIONS}
        defaultDecision="ACTIVE"
        reasonLabel="Review comments"
        confirmLabel="Submit Decision"
        loading={busy}
        onSubmit={({ decision, reason }) =>
          submitSiteReview(siteReviewTarget.id, siteReviewTarget.row_version, decision, reason)
        }
        onCancel={() => setSiteReviewTarget(null)}
      />
    </div>
  );
}
