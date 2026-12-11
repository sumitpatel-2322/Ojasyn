import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { apiClient, parseApiError } from "../../api/client";
import { fetchMe, switchOrganization } from "../auth/authSlice";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";
import EmptyState from "../../components/common/EmptyState";
import ReasonDialog from "../../components/common/ReasonDialog";
import { LICENSE_TYPES, ORGANIZATION_TYPE, SITE_TYPE } from "../../constants/enums";

const WIZARD_TABS = [
  { id: "org", label: "1. Organization Details" },
  { id: "addresses", label: "2. Addresses" },
  { id: "licenses", label: "3. Org Licenses" },
  { id: "sites", label: "4. Sites & Licenses" },
  { id: "departments", label: "5. Departments" },
  { id: "submit", label: "6. Submit & Status" },
];

const LIFECYCLE_STEPS = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "ACTIVE"];

function trimOrNull(v) {
  const s = String(v || "").trim();
  return s ? s : null;
}

export default function OnboardingWizardPage() {
  const dispatch = useDispatch();
  const toast = useToast();
  const auth = useSelector((state) => state.auth);
  const activeOrgId = auth.activeOrgId;

  const [createMode, setCreateMode] = useState(!activeOrgId);
  const [tab, setTab] = useState("org");

  const [org, setOrg] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [orgLicenses, setOrgLicenses] = useState([]);
  const [sites, setSites] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Create new org form
  const [newOrg, setNewOrg] = useState({
    legal_name: "",
    trade_name: "",
    organization_type: "MANUFACTURER",
    registration_number: "",
    cin: "",
    pan: "",
    gstin: "",
    country_of_registration: "IN",
    incorporation_date: "",
    website_url: "",
    business_email: "",
    business_phone: "",
    timezone: "Asia/Kolkata",
    line_1: "",
    line_2: "",
    locality: "",
    city: "",
    state_region: "",
    postal_code: "",
    addr_country_code: "IN",
  });

  // Update existing org form
  const [editOrg, setEditOrg] = useState({
    legal_name: "",
    trade_name: "",
    registration_number: "",
    cin: "",
    pan: "",
    gstin: "",
    website_url: "",
    business_phone: "",
    timezone: "Asia/Kolkata",
    reason: "",
  });

  // New address form
  const [newAddr, setNewAddr] = useState({
    address_type: "MANUFACTURING",
    line_1: "",
    line_2: "",
    locality: "",
    city: "",
    state_region: "",
    postal_code: "",
    country_code: "IN",
    is_primary: false,
    valid_from: "",
    valid_to: "",
  });

  // New org license form
  const [newOrgLic, setNewOrgLic] = useState({
    license_type: "WHO_GMP",
    license_number: "",
    issuing_authority: "",
    scope_description: "",
    valid_from: "",
    valid_to: "",
  });

  // New site form
  const [newSite, setNewSite] = useState({
    site_code: "",
    site_name: "",
    site_type: "MANUFACTURING",
    address_id: "",
    timezone: "Asia/Kolkata",
    is_primary_site: false,
    effective_from: "",
    effective_to: "",
  });

  // Edit site / site license / submit site modals
  const [editingSite, setEditingSite] = useState(null);
  const [siteEditForm, setSiteEditForm] = useState({
    site_name: "",
    site_type: "MANUFACTURING",
    timezone: "Asia/Kolkata",
    reason: "",
  });
  const [licenseSite, setLicenseSite] = useState(null);
  const [siteLicForm, setSiteLicForm] = useState({
    license_type: "WHO_GMP",
    license_number: "",
    issuing_authority: "",
    scope_description: "",
    valid_from: "",
    valid_to: "",
  });
  const [submitSiteTarget, setSubmitSiteTarget] = useState(null);
  const [submitOrgOpen, setSubmitOrgOpen] = useState(false);

  // New department form
  const [newDept, setNewDept] = useState({
    department_code: "",
    department_name: "",
    site_id: "",
  });

  const syncOrgForms = useCallback((orgData) => {
    setEditOrg({
      legal_name: orgData.legal_name || "",
      trade_name: orgData.trade_name || "",
      registration_number: orgData.registration_number || "",
      cin: orgData.cin || "",
      pan: orgData.pan || "",
      gstin: orgData.gstin || "",
      website_url: orgData.website_url || "",
      business_phone: orgData.business_phone || "",
      timezone: orgData.timezone || "Asia/Kolkata",
      reason: "",
    });
  }, []);

  const loadOrganizationData = useCallback(
    async (orgId) => {
      if (!orgId) return;
      setLoading(true);
      setError(null);
      try {
        const cfg = { headers: { "X-Organization-Id": orgId } };
        const [orgRes, addrRes, licRes, sitesRes, deptRes] = await Promise.all([
          apiClient.get(`/onboarding/organizations/${orgId}`, cfg),
          apiClient.get(`/organizations/${orgId}/addresses`, cfg),
          apiClient.get(`/organizations/${orgId}/licenses`, cfg),
          apiClient.get(`/organizations/${orgId}/sites?page=1&page_size=100`, cfg),
          apiClient.get(`/organizations/${orgId}/departments?page=1&page_size=100`, cfg),
        ]);
        setOrg(orgRes.data);
        syncOrgForms(orgRes.data);
        const addrList = addrRes.data || [];
        setAddresses(addrList);
        setOrgLicenses(licRes.data || []);
        setSites(sitesRes.data?.items || []);
        setDepartments(deptRes.data?.items || []);
        if (addrList.length > 0) {
          setNewSite((prev) => ({ ...prev, address_id: prev.address_id || addrList[0].id }));
        }
      } catch (err) {
        setError(parseApiError(err));
      } finally {
        setLoading(false);
      }
    },
    [syncOrgForms]
  );

  useEffect(() => {
    if (activeOrgId && !createMode) {
      loadOrganizationData(activeOrgId);
    } else if (!activeOrgId) {
      setCreateMode(true);
    }
  }, [activeOrgId, createMode, loadOrganizationData]);

  const addressById = useMemo(() => {
    const map = {};
    for (const a of addresses) map[a.id] = a;
    return map;
  }, [addresses]);

  const siteById = useMemo(() => {
    const map = {};
    for (const s of sites) map[s.id] = s;
    return map;
  }, [sites]);

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const payload = {
        legal_name: newOrg.legal_name.trim(),
        trade_name: trimOrNull(newOrg.trade_name),
        organization_type: newOrg.organization_type,
        registration_number: trimOrNull(newOrg.registration_number),
        cin: trimOrNull(newOrg.cin),
        pan: trimOrNull(newOrg.pan),
        gstin: trimOrNull(newOrg.gstin),
        country_of_registration: (newOrg.country_of_registration || "IN").trim().toUpperCase(),
        incorporation_date: trimOrNull(newOrg.incorporation_date),
        website_url: trimOrNull(newOrg.website_url),
        business_email: newOrg.business_email.trim().toLowerCase(),
        business_phone: trimOrNull(newOrg.business_phone),
        timezone: newOrg.timezone.trim() || "Asia/Kolkata",
        registered_address: {
          address_type: "REGISTERED",
          line_1: newOrg.line_1.trim(),
          line_2: trimOrNull(newOrg.line_2),
          locality: trimOrNull(newOrg.locality),
          city: newOrg.city.trim(),
          state_region: trimOrNull(newOrg.state_region),
          postal_code: newOrg.postal_code.trim(),
          country_code: (newOrg.addr_country_code || "IN").trim().toUpperCase(),
          is_primary: true,
        },
      };

      const res = await apiClient.post("/onboarding/organizations", payload, { skipOrgHeader: true });
      const createdOrg = res.data;
      toast.success(`Organization "${createdOrg.legal_name}" created in DRAFT status.`);
      await dispatch(fetchMe());
      await dispatch(switchOrganization(createdOrg.id));
      setCreateMode(false);
      setTab("org");
      await loadOrganizationData(createdOrg.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateOrg = async (e) => {
    e.preventDefault();
    if (!org) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        row_version: org.row_version,
        legal_name: trimOrNull(editOrg.legal_name),
        trade_name: trimOrNull(editOrg.trade_name),
        registration_number: trimOrNull(editOrg.registration_number),
        cin: trimOrNull(editOrg.cin),
        pan: trimOrNull(editOrg.pan),
        gstin: trimOrNull(editOrg.gstin),
        website_url: trimOrNull(editOrg.website_url),
        business_phone: trimOrNull(editOrg.business_phone),
        timezone: trimOrNull(editOrg.timezone),
        reason: trimOrNull(editOrg.reason),
      };
      await apiClient.patch(`/organizations/${org.id}`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success("Organization profile updated.");
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!org) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        address_type: newAddr.address_type,
        line_1: newAddr.line_1.trim(),
        line_2: trimOrNull(newAddr.line_2),
        locality: trimOrNull(newAddr.locality),
        city: newAddr.city.trim(),
        state_region: trimOrNull(newAddr.state_region),
        postal_code: newAddr.postal_code.trim(),
        country_code: (newAddr.country_code || "IN").trim().toUpperCase(),
        is_primary: Boolean(newAddr.is_primary),
        valid_from: trimOrNull(newAddr.valid_from),
        valid_to: trimOrNull(newAddr.valid_to),
      };
      await apiClient.post(`/organizations/${org.id}/addresses`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success("Address added.");
      setNewAddr({
        address_type: "MANUFACTURING",
        line_1: "",
        line_2: "",
        locality: "",
        city: "",
        state_region: "",
        postal_code: "",
        country_code: "IN",
        is_primary: false,
        valid_from: "",
        valid_to: "",
      });
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddOrgLicense = async (e) => {
    e.preventDefault();
    if (!org) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        license_type: newOrgLic.license_type.trim(),
        license_number: newOrgLic.license_number.trim(),
        issuing_authority: newOrgLic.issuing_authority.trim(),
        scope_description: trimOrNull(newOrgLic.scope_description),
        valid_from: trimOrNull(newOrgLic.valid_from),
        valid_to: trimOrNull(newOrgLic.valid_to),
      };
      await apiClient.post(`/organizations/${org.id}/licenses`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success("Organization license added.");
      setNewOrgLic({
        license_type: "WHO_GMP",
        license_number: "",
        issuing_authority: "",
        scope_description: "",
        valid_from: "",
        valid_to: "",
      });
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSite = async (e) => {
    e.preventDefault();
    if (!org) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        site_code: newSite.site_code.trim().toUpperCase(),
        site_name: newSite.site_name.trim(),
        site_type: newSite.site_type,
        address_id: newSite.address_id,
        timezone: newSite.timezone.trim() || "Asia/Kolkata",
        is_primary_site: Boolean(newSite.is_primary_site),
        effective_from: trimOrNull(newSite.effective_from),
        effective_to: trimOrNull(newSite.effective_to),
      };
      await apiClient.post(`/organizations/${org.id}/sites`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success("Site created in DRAFT status.");
      setNewSite((prev) => ({
        ...prev,
        site_code: "",
        site_name: "",
        is_primary_site: false,
        effective_from: "",
        effective_to: "",
      }));
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSite = async (e) => {
    e.preventDefault();
    if (!org || !editingSite) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        row_version: editingSite.row_version,
        site_name: trimOrNull(siteEditForm.site_name),
        site_type: trimOrNull(siteEditForm.site_type),
        timezone: trimOrNull(siteEditForm.timezone),
        reason: trimOrNull(siteEditForm.reason),
      };
      await apiClient.patch(`/organizations/${org.id}/sites/${editingSite.id}`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success("Site updated.");
      setEditingSite(null);
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddSiteLicense = async (e) => {
    e.preventDefault();
    if (!org || !licenseSite) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        license_type: siteLicForm.license_type.trim(),
        license_number: siteLicForm.license_number.trim(),
        issuing_authority: siteLicForm.issuing_authority.trim(),
        scope_description: trimOrNull(siteLicForm.scope_description),
        valid_from: trimOrNull(siteLicForm.valid_from),
        valid_to: trimOrNull(siteLicForm.valid_to),
      };
      await apiClient.post(`/sites/${licenseSite.id}/licenses`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success(`License added to site ${licenseSite.site_code}.`);
      setLicenseSite(null);
      setSiteLicForm({
        license_type: "WHO_GMP",
        license_number: "",
        issuing_authority: "",
        scope_description: "",
        valid_from: "",
        valid_to: "",
      });
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitSite = async ({ reason }) => {
    if (!org || !submitSiteTarget) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.post(
        `/sites/${submitSiteTarget.id}/submit`,
        { row_version: submitSiteTarget.row_version, reason },
        { headers: { "X-Organization-Id": org.id } }
      );
      toast.success(`Site ${submitSiteTarget.site_code} submitted for platform review.`);
      setSubmitSiteTarget(null);
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    if (!org) return;
    setError(null);
    setBusy(true);
    try {
      const payload = {
        department_code: newDept.department_code.trim().toUpperCase(),
        department_name: newDept.department_name.trim(),
        site_id: trimOrNull(newDept.site_id),
      };
      await apiClient.post(`/organizations/${org.id}/departments`, payload, {
        headers: { "X-Organization-Id": org.id },
      });
      toast.success("Department created.");
      setNewDept({ department_code: "", department_name: "", site_id: "" });
      await loadOrganizationData(org.id);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitOrganization = async ({ reason }) => {
    if (!org) return;
    setError(null);
    setBusy(true);
    try {
      await apiClient.post(
        `/organizations/${org.id}/submit`,
        { row_version: org.row_version, reason },
        { headers: { "X-Organization-Id": org.id } }
      );
      toast.success("Organization submitted for platform verification.");
      setSubmitOrgOpen(false);
      await loadOrganizationData(org.id);
      await dispatch(fetchMe());
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const canEditOrg =
    org && ["DRAFT", "NEEDS_INFORMATION", "ACTIVE"].includes(org.status);
  const canSubmitOrg =
    org && ["DRAFT", "NEEDS_INFORMATION"].includes(org.status);

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">ORGANIZATION &amp; ONBOARDING</div>
          <h1>
            {createMode
              ? "Register New Organization"
              : org?.legal_name || "Organization Onboarding"}
          </h1>
          <p>
            Configure legal identity, addresses, regulatory licenses, manufacturing sites, and departments.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          {org && !createMode && <StatusBadge status={org.status} />}
          {activeOrgId && (
            <button
              type="button"
              className="qms-btn qms-btn-secondary"
              onClick={() => {
                setError(null);
                setCreateMode((m) => !m);
              }}
            >
              {createMode ? "← Back to Active Organization" : "+ New Organization"}
            </button>
          )}
          {!createMode && activeOrgId && (
            <button
              type="button"
              className="qms-btn"
              onClick={() => loadOrganizationData(activeOrgId)}
              disabled={loading}
            >
              Reload
            </button>
          )}
        </div>
      </div>

      {error && (
        <ErrorBanner
          error={error}
          onReload={!createMode && activeOrgId ? () => loadOrganizationData(activeOrgId) : undefined}
          onDismiss={() => setError(null)}
        />
      )}

      {createMode ? (
        <form onSubmit={handleCreateOrg} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <h2 style={{ margin: 0 }}>Step 1: Organization &amp; Registered Address</h2>
          <p className="qms-muted" style={{ margin: 0 }}>
            Submitting creates your organization in <strong>DRAFT</strong> status and grants you{" "}
            <strong>ORG_OWNER</strong> access.
          </p>

          <div className="qms-grid-3">
            <div className="qms-field">
              <label htmlFor="new-org-legal">Legal name *</label>
              <input
                id="new-org-legal"
                type="text"
                className="qms-input"
                minLength={2}
                maxLength={200}
                value={newOrg.legal_name}
                onChange={(e) => setNewOrg({ ...newOrg, legal_name: e.target.value })}
                required
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-trade">Trade name</label>
              <input
                id="new-org-trade"
                type="text"
                className="qms-input"
                maxLength={200}
                value={newOrg.trade_name}
                onChange={(e) => setNewOrg({ ...newOrg, trade_name: e.target.value })}
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-type">Organization type *</label>
              <select
                id="new-org-type"
                className="qms-select"
                value={newOrg.organization_type}
                onChange={(e) => setNewOrg({ ...newOrg, organization_type: e.target.value })}
              >
                {ORGANIZATION_TYPE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="qms-grid-4">
            <div className="qms-field">
              <label htmlFor="new-org-regno">Registration number</label>
              <input
                id="new-org-regno"
                type="text"
                className="qms-input"
                value={newOrg.registration_number}
                onChange={(e) => setNewOrg({ ...newOrg, registration_number: e.target.value })}
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-cin">CIN</label>
              <input
                id="new-org-cin"
                type="text"
                className="qms-input"
                value={newOrg.cin}
                onChange={(e) => setNewOrg({ ...newOrg, cin: e.target.value })}
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-pan">PAN</label>
              <input
                id="new-org-pan"
                type="text"
                className="qms-input"
                value={newOrg.pan}
                onChange={(e) => setNewOrg({ ...newOrg, pan: e.target.value })}
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-gstin">GSTIN</label>
              <input
                id="new-org-gstin"
                type="text"
                className="qms-input"
                value={newOrg.gstin}
                onChange={(e) => setNewOrg({ ...newOrg, gstin: e.target.value })}
              />
            </div>
          </div>

          <div className="qms-grid-4">
            <div className="qms-field">
              <label htmlFor="new-org-email">Business email *</label>
              <input
                id="new-org-email"
                type="email"
                className="qms-input"
                value={newOrg.business_email}
                onChange={(e) => setNewOrg({ ...newOrg, business_email: e.target.value })}
                required
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-phone">Business phone</label>
              <input
                id="new-org-phone"
                type="tel"
                className="qms-input"
                value={newOrg.business_phone}
                onChange={(e) => setNewOrg({ ...newOrg, business_phone: e.target.value })}
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-country">Country (ISO-2) *</label>
              <input
                id="new-org-country"
                type="text"
                className="qms-input"
                minLength={2}
                maxLength={2}
                value={newOrg.country_of_registration}
                onChange={(e) => setNewOrg({ ...newOrg, country_of_registration: e.target.value })}
                required
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-tz">Timezone *</label>
              <input
                id="new-org-tz"
                type="text"
                className="qms-input"
                value={newOrg.timezone}
                onChange={(e) => setNewOrg({ ...newOrg, timezone: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="qms-grid-2">
            <div className="qms-field">
              <label htmlFor="new-org-incorp">Incorporation date</label>
              <input
                id="new-org-incorp"
                type="date"
                className="qms-input"
                value={newOrg.incorporation_date}
                onChange={(e) => setNewOrg({ ...newOrg, incorporation_date: e.target.value })}
              />
            </div>
            <div className="qms-field">
              <label htmlFor="new-org-web">Website URL</label>
              <input
                id="new-org-web"
                type="text"
                className="qms-input"
                placeholder="https://company.com"
                value={newOrg.website_url}
                onChange={(e) => setNewOrg({ ...newOrg, website_url: e.target.value })}
              />
            </div>
          </div>

          <div className="chemist-fields">
            <p className="chemist-fields-title">Registered Office Address</p>
            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="reg-addr-1">Address line 1 *</label>
                <input
                  id="reg-addr-1"
                  type="text"
                  className="qms-input"
                  minLength={3}
                  value={newOrg.line_1}
                  onChange={(e) => setNewOrg({ ...newOrg, line_1: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label htmlFor="reg-addr-2">Address line 2</label>
                <input
                  id="reg-addr-2"
                  type="text"
                  className="qms-input"
                  value={newOrg.line_2}
                  onChange={(e) => setNewOrg({ ...newOrg, line_2: e.target.value })}
                />
              </div>
            </div>
            <div className="qms-grid-4">
              <div className="qms-field">
                <label htmlFor="reg-addr-city">City *</label>
                <input
                  id="reg-addr-city"
                  type="text"
                  className="qms-input"
                  minLength={2}
                  value={newOrg.city}
                  onChange={(e) => setNewOrg({ ...newOrg, city: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label htmlFor="reg-addr-state">State / Region</label>
                <input
                  id="reg-addr-state"
                  type="text"
                  className="qms-input"
                  value={newOrg.state_region}
                  onChange={(e) => setNewOrg({ ...newOrg, state_region: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label htmlFor="reg-addr-postal">Postal code *</label>
                <input
                  id="reg-addr-postal"
                  type="text"
                  className="qms-input"
                  minLength={3}
                  value={newOrg.postal_code}
                  onChange={(e) => setNewOrg({ ...newOrg, postal_code: e.target.value })}
                  required
                />
              </div>
              <div className="qms-field">
                <label htmlFor="reg-addr-country">Country (ISO-2) *</label>
                <input
                  id="reg-addr-country"
                  type="text"
                  className="qms-input"
                  minLength={2}
                  maxLength={2}
                  value={newOrg.addr_country_code}
                  onChange={(e) => setNewOrg({ ...newOrg, addr_country_code: e.target.value })}
                  required
                />
              </div>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
              {busy ? "Creating Organization..." : "Create Draft Organization →"}
            </button>
          </div>
        </form>
      ) : loading && !org ? (
        <Spinner label="Loading organization onboarding workspace..." />
      ) : !org ? (
        <div className="qms-card">
          <EmptyState
            title="No Organization Loaded"
            description="Select an organization from the top bar or create a new draft organization."
            action={
              <button type="button" className="qms-btn qms-btn-primary" onClick={() => setCreateMode(true)}>
                Create New Organization
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className="qms-tabs" role="tablist">
            {WIZARD_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`qms-tab ${tab === t.id ? "active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tab === "org" && (
            <form onSubmit={handleUpdateOrg} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Organization Profile</h2>
                  <span className="qms-muted">
                    ID: <code>{org.id}</code> · Row Version: <strong>v{org.row_version}</strong> · Type:{" "}
                    <strong>{org.organization_type}</strong>
                  </span>
                </div>
                <StatusBadge status={org.status} />
              </div>

              <div className="qms-grid-3">
                <div className="qms-field">
                  <label htmlFor="edit-org-legal">Legal name</label>
                  <input
                    id="edit-org-legal"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    value={editOrg.legal_name}
                    onChange={(e) => setEditOrg({ ...editOrg, legal_name: e.target.value })}
                    disabled={!canEditOrg}
                    required
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="edit-org-trade">Trade name</label>
                  <input
                    id="edit-org-trade"
                    type="text"
                    className="qms-input"
                    value={editOrg.trade_name}
                    onChange={(e) => setEditOrg({ ...editOrg, trade_name: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
                <div className="qms-field">
                  <label>Business email</label>
                  <input type="text" className="qms-input" value={org.business_email || ""} disabled />
                </div>
              </div>

              <div className="qms-grid-4">
                <div className="qms-field">
                  <label htmlFor="edit-org-regno">Registration number</label>
                  <input
                    id="edit-org-regno"
                    type="text"
                    className="qms-input"
                    value={editOrg.registration_number}
                    onChange={(e) => setEditOrg({ ...editOrg, registration_number: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="edit-org-cin">CIN</label>
                  <input
                    id="edit-org-cin"
                    type="text"
                    className="qms-input"
                    value={editOrg.cin}
                    onChange={(e) => setEditOrg({ ...editOrg, cin: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="edit-org-pan">PAN</label>
                  <input
                    id="edit-org-pan"
                    type="text"
                    className="qms-input"
                    value={editOrg.pan}
                    onChange={(e) => setEditOrg({ ...editOrg, pan: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="edit-org-gstin">GSTIN</label>
                  <input
                    id="edit-org-gstin"
                    type="text"
                    className="qms-input"
                    value={editOrg.gstin}
                    onChange={(e) => setEditOrg({ ...editOrg, gstin: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
              </div>

              <div className="qms-grid-3">
                <div className="qms-field">
                  <label htmlFor="edit-org-phone">Business phone</label>
                  <input
                    id="edit-org-phone"
                    type="text"
                    className="qms-input"
                    value={editOrg.business_phone}
                    onChange={(e) => setEditOrg({ ...editOrg, business_phone: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="edit-org-web">Website URL</label>
                  <input
                    id="edit-org-web"
                    type="text"
                    className="qms-input"
                    value={editOrg.website_url}
                    onChange={(e) => setEditOrg({ ...editOrg, website_url: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="edit-org-tz">Timezone</label>
                  <input
                    id="edit-org-tz"
                    type="text"
                    className="qms-input"
                    value={editOrg.timezone}
                    onChange={(e) => setEditOrg({ ...editOrg, timezone: e.target.value })}
                    disabled={!canEditOrg}
                  />
                </div>
              </div>

              {canEditOrg && (
                <>
                  <div className="qms-field">
                    <label htmlFor="edit-org-reason">Update rationale (optional)</label>
                    <input
                      id="edit-org-reason"
                      type="text"
                      className="qms-input"
                      placeholder="Audit note for organization update"
                      value={editOrg.reason}
                      onChange={(e) => setEditOrg({ ...editOrg, reason: e.target.value })}
                    />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                      {busy ? "Saving..." : "Save Organization Details"}
                    </button>
                    <button type="button" className="qms-btn" onClick={() => setTab("addresses")}>
                      Next: Addresses →
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {tab === "addresses" && (
            <div className="qms-grid-2">
              <section className="qms-card">
                <h2 style={{ marginTop: 0 }}>Registered &amp; Site Addresses ({addresses.length})</h2>
                {addresses.length === 0 ? (
                  <EmptyState title="No addresses yet" description="Add an address to attach to sites." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {addresses.map((a) => (
                      <div
                        key={a.id}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: "1px solid var(--c-30415a)",
                          background: "var(--c-0d1726)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{a.address_type}</strong>
                          {a.is_primary && <StatusBadge status="ACTIVE" label="Primary" />}
                        </div>
                        <div className="qms-muted" style={{ marginTop: 4 }}>
                          {a.line_1}
                          {a.line_2 ? `, ${a.line_2}` : ""}
                          {a.locality ? `, ${a.locality}` : ""}
                          <br />
                          {a.city}
                          {a.state_region ? `, ${a.state_region}` : ""} {a.postal_code} ({a.country_code})
                        </div>
                        <div className="qms-muted" style={{ fontSize: 11, marginTop: 4 }}>
                          ID: <code>{a.id}</code>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <form onSubmit={handleAddAddress} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <h2 style={{ marginTop: 0 }}>Add Organization Address</h2>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="addr-type">Address type</label>
                    <select
                      id="addr-type"
                      className="qms-select"
                      value={newAddr.address_type}
                      onChange={(e) => setNewAddr({ ...newAddr, address_type: e.target.value })}
                    >
                      <option value="REGISTERED">REGISTERED</option>
                      <option value="MANUFACTURING">MANUFACTURING</option>
                      <option value="CORPORATE">CORPORATE</option>
                      <option value="WAREHOUSE">WAREHOUSE</option>
                      <option value="BILLING">BILLING</option>
                    </select>
                  </div>
                  <div className="qms-field">
                    <label htmlFor="addr-country">Country (ISO-2) *</label>
                    <input
                      id="addr-country"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      maxLength={2}
                      value={newAddr.country_code}
                      onChange={(e) => setNewAddr({ ...newAddr, country_code: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="qms-field">
                  <label htmlFor="addr-l1">Line 1 *</label>
                  <input
                    id="addr-l1"
                    type="text"
                    className="qms-input"
                    minLength={3}
                    value={newAddr.line_1}
                    onChange={(e) => setNewAddr({ ...newAddr, line_1: e.target.value })}
                    required
                  />
                </div>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="addr-l2">Line 2</label>
                    <input
                      id="addr-l2"
                      type="text"
                      className="qms-input"
                      value={newAddr.line_2}
                      onChange={(e) => setNewAddr({ ...newAddr, line_2: e.target.value })}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="addr-loc">Locality</label>
                    <input
                      id="addr-loc"
                      type="text"
                      className="qms-input"
                      value={newAddr.locality}
                      onChange={(e) => setNewAddr({ ...newAddr, locality: e.target.value })}
                    />
                  </div>
                </div>
                <div className="qms-grid-3">
                  <div className="qms-field">
                    <label htmlFor="addr-city">City *</label>
                    <input
                      id="addr-city"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      value={newAddr.city}
                      onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                      required
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="addr-state">State / Region</label>
                    <input
                      id="addr-state"
                      type="text"
                      className="qms-input"
                      value={newAddr.state_region}
                      onChange={(e) => setNewAddr({ ...newAddr, state_region: e.target.value })}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="addr-pin">Postal code *</label>
                    <input
                      id="addr-pin"
                      type="text"
                      className="qms-input"
                      minLength={3}
                      value={newAddr.postal_code}
                      onChange={(e) => setNewAddr({ ...newAddr, postal_code: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={newAddr.is_primary}
                    onChange={(e) => setNewAddr({ ...newAddr, is_primary: e.target.checked })}
                  />
                  Mark as primary address
                </label>
                <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                  {busy ? "Adding..." : "Add Address"}
                </button>
              </form>
            </div>
          )}

          {tab === "licenses" && (
            <div className="qms-grid-2">
              <section className="qms-card">
                <h2 style={{ marginTop: 0 }}>Organization Licenses ({orgLicenses.length})</h2>
                {orgLicenses.length === 0 ? (
                  <EmptyState title="No organization licenses" description="Add GMP, FDA, or CDSCO registrations." />
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {orgLicenses.map((lic) => (
                      <div
                        key={lic.id}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: "1px solid var(--c-30415a)",
                          background: "var(--c-0d1726)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <strong>
                            {lic.license_type} · {lic.license_number}
                          </strong>
                          <StatusBadge status={lic.status} />
                        </div>
                        <div className="qms-muted" style={{ marginTop: 4 }}>
                          Authority: {lic.issuing_authority}
                          {lic.valid_from || lic.valid_to
                            ? ` · Valid: ${lic.valid_from || "—"} to ${lic.valid_to || "—"}`
                            : ""}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <form onSubmit={handleAddOrgLicense} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <h2 style={{ marginTop: 0 }}>Add Organization License</h2>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="olic-type">License type *</label>
                    <input
                      id="olic-type"
                      list="org-license-types"
                      className="qms-input"
                      value={newOrgLic.license_type}
                      onChange={(e) => setNewOrgLic({ ...newOrgLic, license_type: e.target.value })}
                      required
                    />
                    <datalist id="org-license-types">
                      {LICENSE_TYPES.map((lt) => (
                        <option key={lt} value={lt} />
                      ))}
                    </datalist>
                  </div>
                  <div className="qms-field">
                    <label htmlFor="olic-num">License number *</label>
                    <input
                      id="olic-num"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      value={newOrgLic.license_number}
                      onChange={(e) => setNewOrgLic({ ...newOrgLic, license_number: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="qms-field">
                  <label htmlFor="olic-auth">Issuing authority *</label>
                  <input
                    id="olic-auth"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    placeholder="e.g. CDSCO / State FDA"
                    value={newOrgLic.issuing_authority}
                    onChange={(e) => setNewOrgLic({ ...newOrgLic, issuing_authority: e.target.value })}
                    required
                  />
                </div>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="olic-from">Valid from</label>
                    <input
                      id="olic-from"
                      type="date"
                      className="qms-input"
                      value={newOrgLic.valid_from}
                      onChange={(e) => setNewOrgLic({ ...newOrgLic, valid_from: e.target.value })}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="olic-to">Valid to</label>
                    <input
                      id="olic-to"
                      type="date"
                      className="qms-input"
                      value={newOrgLic.valid_to}
                      onChange={(e) => setNewOrgLic({ ...newOrgLic, valid_to: e.target.value })}
                    />
                  </div>
                </div>
                <div className="qms-field">
                  <label htmlFor="olic-scope">Scope description</label>
                  <textarea
                    id="olic-scope"
                    className="qms-textarea"
                    rows={2}
                    value={newOrgLic.scope_description}
                    onChange={(e) => setNewOrgLic({ ...newOrgLic, scope_description: e.target.value })}
                  />
                </div>
                <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                  {busy ? "Adding..." : "Add Organization License"}
                </button>
              </form>
            </div>
          )}

          {tab === "sites" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <section className="qms-card">
                <h2 style={{ marginTop: 0 }}>Sites ({sites.length})</h2>
                {sites.length === 0 ? (
                  <EmptyState title="No sites created yet" description="Create your first manufacturing or QC site below." />
                ) : (
                  <div className="qms-table-wrap">
                    <table className="qms-table">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Site Name</th>
                          <th>Type</th>
                          <th>Address</th>
                          <th>Status</th>
                          <th>Ver</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sites.map((s) => {
                          const addr = addressById[s.address_id];
                          return (
                            <tr key={s.id}>
                              <td>
                                <strong>{s.site_code}</strong>
                                {s.is_primary_site && (
                                  <span className="qms-muted" style={{ display: "block", fontSize: 10.5 }}>
                                    Primary
                                  </span>
                                )}
                              </td>
                              <td>{s.site_name}</td>
                              <td>{s.site_type}</td>
                              <td>{addr ? `${addr.city}, ${addr.postal_code}` : s.address_id}</td>
                              <td>
                                <StatusBadge status={s.status} />
                              </td>
                              <td>v{s.row_version}</td>
                              <td>
                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                  <button
                                    type="button"
                                    className="qms-btn qms-btn-sm"
                                    onClick={() => {
                                      setEditingSite(s);
                                      setSiteEditForm({
                                        site_name: s.site_name || "",
                                        site_type: s.site_type || "MANUFACTURING",
                                        timezone: s.timezone || "Asia/Kolkata",
                                        reason: "",
                                      });
                                    }}
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    className="qms-btn qms-btn-sm"
                                    onClick={() => setLicenseSite(s)}
                                  >
                                    + License
                                  </button>
                                  {(s.status === "DRAFT" || s.status === "NEEDS_INFORMATION") && (
                                    <button
                                      type="button"
                                      className="qms-btn qms-btn-sm qms-btn-primary"
                                      onClick={() => setSubmitSiteTarget(s)}
                                    >
                                      Submit Site
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <form onSubmit={handleCreateSite} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <h2 style={{ marginTop: 0 }}>Create New Site</h2>
                <div className="qms-grid-3">
                  <div className="qms-field">
                    <label htmlFor="site-code">Site code *</label>
                    <input
                      id="site-code"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      maxLength={40}
                      placeholder="e.g. PUNE-02"
                      value={newSite.site_code}
                      onChange={(e) => setNewSite({ ...newSite, site_code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="site-name">Site name *</label>
                    <input
                      id="site-name"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      placeholder="e.g. Pune Sterile Unit II"
                      value={newSite.site_name}
                      onChange={(e) => setNewSite({ ...newSite, site_name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="site-type">Site type *</label>
                    <select
                      id="site-type"
                      className="qms-select"
                      value={newSite.site_type}
                      onChange={(e) => setNewSite({ ...newSite, site_type: e.target.value })}
                    >
                      {SITE_TYPE.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="qms-grid-3">
                  <div className="qms-field">
                    <label htmlFor="site-addr">Address *</label>
                    <select
                      id="site-addr"
                      className="qms-select"
                      value={newSite.address_id}
                      onChange={(e) => setNewSite({ ...newSite, address_id: e.target.value })}
                      required
                    >
                      <option value="" disabled>
                        Select an organization address
                      </option>
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.address_type} — {a.line_1}, {a.city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="qms-field">
                    <label htmlFor="site-tz">Timezone</label>
                    <input
                      id="site-tz"
                      type="text"
                      className="qms-input"
                      value={newSite.timezone}
                      onChange={(e) => setNewSite({ ...newSite, timezone: e.target.value })}
                    />
                  </div>
                  <div className="qms-field" style={{ justifyContent: "flex-end" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <input
                        type="checkbox"
                        checked={newSite.is_primary_site}
                        onChange={(e) => setNewSite({ ...newSite, is_primary_site: e.target.checked })}
                      />
                      Primary site
                    </label>
                  </div>
                </div>

                <div>
                  <button
                    type="submit"
                    className="qms-btn qms-btn-primary"
                    disabled={busy || addresses.length === 0}
                  >
                    {busy ? "Creating..." : "Create Draft Site"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === "departments" && (
            <div className="qms-grid-2">
              <section className="qms-card">
                <h2 style={{ marginTop: 0 }}>Departments ({departments.length})</h2>
                {departments.length === 0 ? (
                  <EmptyState title="No departments yet" description="Add QA, QC, Production, or Admin departments." />
                ) : (
                  <div className="qms-table-wrap">
                    <table className="qms-table">
                      <thead>
                        <tr>
                          <th>Code</th>
                          <th>Name</th>
                          <th>Site</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {departments.map((d) => (
                          <tr key={d.id}>
                            <td>
                              <strong>{d.department_code}</strong>
                            </td>
                            <td>{d.department_name}</td>
                            <td>{d.site_id ? siteById[d.site_id]?.site_code || d.site_id : "Org-wide"}</td>
                            <td>
                              <StatusBadge status={d.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <form onSubmit={handleCreateDepartment} className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <h2 style={{ marginTop: 0 }}>Add Department</h2>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="dept-code">Department code *</label>
                    <input
                      id="dept-code"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      maxLength={40}
                      placeholder="e.g. QA"
                      value={newDept.department_code}
                      onChange={(e) => setNewDept({ ...newDept, department_code: e.target.value })}
                      required
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="dept-name">Department name *</label>
                    <input
                      id="dept-name"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      maxLength={120}
                      placeholder="e.g. Quality Assurance"
                      value={newDept.department_name}
                      onChange={(e) => setNewDept({ ...newDept, department_name: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="qms-field">
                  <label htmlFor="dept-site">Site (optional — leave blank for org-wide)</label>
                  <select
                    id="dept-site"
                    className="qms-select"
                    value={newDept.site_id}
                    onChange={(e) => setNewDept({ ...newDept, site_id: e.target.value })}
                  >
                    <option value="">Organization-wide</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.site_code} — {s.site_name}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                  {busy ? "Adding..." : "Create Department"}
                </button>
              </form>
            </div>
          )}

          {tab === "submit" && (
            <section className="qms-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0 }}>Onboarding Status Tracker</h2>
                  <span className="qms-muted">
                    Current status: <strong>{org.status}</strong> · Row version: <strong>v{org.row_version}</strong>
                  </span>
                </div>
                <StatusBadge status={org.status} />
              </div>

              <div className="qms-grid-4">
                {LIFECYCLE_STEPS.map((step, idx) => {
                  const activeIdx = LIFECYCLE_STEPS.indexOf(org.status);
                  const reached = activeIdx >= idx;
                  return (
                    <div
                      key={step}
                      style={{
                        padding: 14,
                        borderRadius: 10,
                        border: `1px solid ${reached ? "var(--c-8965ff)" : "var(--c-30415a)"}`,
                        background: reached ? "rgba(137, 101, 255, 0.14)" : "var(--c-0d1726)",
                      }}
                    >
                      <div className="qms-muted" style={{ fontSize: 11 }}>
                        Stage {idx + 1}
                      </div>
                      <strong style={{ fontSize: 13.5 }}>{step.replaceAll("_", " ")}</strong>
                    </div>
                  );
                })}
              </div>

              {(org.status === "NEEDS_INFORMATION" || org.status === "REJECTED") && (
                <div className="qms-banner">
                  <span>
                    Platform review returned status <strong>{org.status}</strong>. Update organization details,
                    licenses, or sites and resubmit when ready.
                  </span>
                </div>
              )}

              <div className="qms-grid-4">
                <div className="qms-kpi-card">
                  <div className="qms-kpi-top">Addresses</div>
                  <div className="qms-kpi-value">{addresses.length}</div>
                </div>
                <div className="qms-kpi-card">
                  <div className="qms-kpi-top">Org Licenses</div>
                  <div className="qms-kpi-value">{orgLicenses.length}</div>
                </div>
                <div className="qms-kpi-card">
                  <div className="qms-kpi-top">Sites</div>
                  <div className="qms-kpi-value">{sites.length}</div>
                </div>
                <div className="qms-kpi-card">
                  <div className="qms-kpi-top">Departments</div>
                  <div className="qms-kpi-value">{departments.length}</div>
                </div>
              </div>

              <div className="qms-muted" style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                <span>
                  Submitted at:{" "}
                  <strong>
                    {org.onboarding_submitted_at
                      ? new Date(org.onboarding_submitted_at).toLocaleString()
                      : "Not yet submitted"}
                  </strong>
                </span>
                <span>
                  Verified at:{" "}
                  <strong>
                    {org.verified_at ? new Date(org.verified_at).toLocaleString() : "Pending verification"}
                  </strong>
                </span>
              </div>

              {canSubmitOrg && (
                <div>
                  <button
                    type="button"
                    className="qms-btn qms-btn-primary"
                    onClick={() => setSubmitOrgOpen(true)}
                    disabled={busy}
                  >
                    Submit Organization for Review →
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Edit Site Modal */}
      {editingSite && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setEditingSite(null);
          }}
        >
          <form
            className="qms-modal"
            onSubmit={handleUpdateSite}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>
              Edit Site {editingSite.site_code} (v{editingSite.row_version})
            </h3>
            <div className="qms-field">
              <label>Site name</label>
              <input
                type="text"
                className="qms-input"
                minLength={2}
                value={siteEditForm.site_name}
                onChange={(e) => setSiteEditForm({ ...siteEditForm, site_name: e.target.value })}
                required
              />
            </div>
            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Site type</label>
                <select
                  className="qms-select"
                  value={siteEditForm.site_type}
                  onChange={(e) => setSiteEditForm({ ...siteEditForm, site_type: e.target.value })}
                >
                  {SITE_TYPE.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="qms-field">
                <label>Timezone</label>
                <input
                  type="text"
                  className="qms-input"
                  value={siteEditForm.timezone}
                  onChange={(e) => setSiteEditForm({ ...siteEditForm, timezone: e.target.value })}
                />
              </div>
            </div>
            <div className="qms-field">
              <label>Reason (optional)</label>
              <input
                type="text"
                className="qms-input"
                value={siteEditForm.reason}
                onChange={(e) => setSiteEditForm({ ...siteEditForm, reason: e.target.value })}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn qms-btn-secondary" onClick={() => setEditingSite(null)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Save Site"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Site License Modal */}
      {licenseSite && (
        <div
          className="qms-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setLicenseSite(null);
          }}
        >
          <form
            className="qms-modal"
            onSubmit={handleAddSiteLicense}
            style={{ display: "flex", flexDirection: "column", gap: 14 }}
          >
            <h3 style={{ margin: 0 }}>Add License to {licenseSite.site_code}</h3>
            <div className="qms-grid-2">
              <div className="qms-field">
                <label>License type *</label>
                <input
                  list="site-license-types"
                  className="qms-input"
                  value={siteLicForm.license_type}
                  onChange={(e) => setSiteLicForm({ ...siteLicForm, license_type: e.target.value })}
                  required
                />
                <datalist id="site-license-types">
                  {LICENSE_TYPES.map((lt) => (
                    <option key={lt} value={lt} />
                  ))}
                </datalist>
              </div>
              <div className="qms-field">
                <label>License number *</label>
                <input
                  type="text"
                  className="qms-input"
                  value={siteLicForm.license_number}
                  onChange={(e) => setSiteLicForm({ ...siteLicForm, license_number: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="qms-field">
              <label>Issuing authority *</label>
              <input
                type="text"
                className="qms-input"
                value={siteLicForm.issuing_authority}
                onChange={(e) => setSiteLicForm({ ...siteLicForm, issuing_authority: e.target.value })}
                required
              />
            </div>
            <div className="qms-grid-2">
              <div className="qms-field">
                <label>Valid from</label>
                <input
                  type="date"
                  className="qms-input"
                  value={siteLicForm.valid_from}
                  onChange={(e) => setSiteLicForm({ ...siteLicForm, valid_from: e.target.value })}
                />
              </div>
              <div className="qms-field">
                <label>Valid to</label>
                <input
                  type="date"
                  className="qms-input"
                  value={siteLicForm.valid_to}
                  onChange={(e) => setSiteLicForm({ ...siteLicForm, valid_to: e.target.value })}
                />
              </div>
            </div>
            <div className="qms-field">
              <label>Scope description</label>
              <textarea
                className="qms-textarea"
                rows={2}
                value={siteLicForm.scope_description}
                onChange={(e) => setSiteLicForm({ ...siteLicForm, scope_description: e.target.value })}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="qms-btn qms-btn-secondary" onClick={() => setLicenseSite(null)}>
                Cancel
              </button>
              <button type="submit" className="qms-btn qms-btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Add License"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ReasonDialog
        open={Boolean(submitSiteTarget)}
        title={`Submit Site ${submitSiteTarget?.site_code || ""} for Review`}
        description="Once submitted, the site enters platform verification review."
        reasonLabel="Submission notes"
        confirmLabel="Submit Site"
        loading={busy}
        onSubmit={handleSubmitSite}
        onCancel={() => setSubmitSiteTarget(null)}
      />

      <ReasonDialog
        open={submitOrgOpen}
        title="Submit Organization for Platform Verification"
        description={`Submit "${org?.legal_name || ""}" (v${org?.row_version || 1}) to platform super-admin review.`}
        reasonLabel="Submission notes"
        confirmLabel="Submit Organization"
        loading={busy}
        onSubmit={handleSubmitOrganization}
        onCancel={() => setSubmitOrgOpen(false)}
      />
    </div>
  );
}
