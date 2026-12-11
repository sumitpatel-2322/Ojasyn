import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { apiClient, parseApiError } from "../../api/client";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const TABS = [
  { id: "CUSTOMER", label: "Customer", profileType: "CUSTOMER" },
  { id: "CHEMIST", label: "Chemist / Pharmacy", profileType: "CHEMIST" },
  { id: "ORG_OWNER", label: "Organization Owner", profileType: null },
];

function trimOrNull(val) {
  const s = String(val || "").trim();
  return s ? s : null;
}

export default function RegisterPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [tab, setTab] = useState("CUSTOMER");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [registered, setRegistered] = useState(null);

  // Base user fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [mobileE164, setMobileE164] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Customer profile fields
  const [custAddressLine, setCustAddressLine] = useState("");
  const [custCity, setCustCity] = useState("");
  const [custState, setCustState] = useState("");
  const [custPincode, setCustPincode] = useState("");
  const [custCountryCode, setCustCountryCode] = useState("IN");
  const [custLang, setCustLang] = useState("en");

  // Chemist profile fields
  const [pharmacyName, setPharmacyName] = useState("");
  const [drugLicenseNumber, setDrugLicenseNumber] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [pharmacyAddress, setPharmacyAddress] = useState("");
  const [chemCity, setChemCity] = useState("");
  const [chemState, setChemState] = useState("");
  const [chemPincode, setChemPincode] = useState("");
  const [pharmacistRegNo, setPharmacistRegNo] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError({ friendlyMessage: "Passwords do not match. Please verify and try again." });
      return;
    }

    const activeTab = TABS.find((t) => t.id === tab);
    const payload = {
      email: email.trim().toLowerCase(),
      password,
      full_name: fullName.trim(),
      mobile_e164: trimOrNull(mobileE164),
      profile_type: activeTab?.profileType ?? null,
    };

    if (tab === "CUSTOMER") {
      payload.customer_profile = {
        full_name: fullName.trim(),
        phone_e164: trimOrNull(mobileE164),
        address_line: trimOrNull(custAddressLine),
        city: trimOrNull(custCity),
        state: trimOrNull(custState),
        pincode: trimOrNull(custPincode),
        country_code: (custCountryCode || "IN").trim().toUpperCase(),
        preferred_language: (custLang || "en").trim().toLowerCase(),
      };
    } else if (tab === "CHEMIST") {
      payload.chemist_profile = {
        pharmacy_name: pharmacyName.trim(),
        drug_license_number: trimOrNull(drugLicenseNumber),
        gst_number: trimOrNull(gstNumber),
        pharmacy_address: pharmacyAddress.trim(),
        city: chemCity.trim(),
        state: chemState.trim(),
        pincode: chemPincode.trim(),
        pharmacist_registration_number: trimOrNull(pharmacistRegNo),
      };
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post("/auth/register", payload, {
        skipAuth: true,
        skipOrgHeader: true,
      });
      setRegistered(res.data);
      toast.success("Account registered. Complete email verification to sign in.");
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (registered) {
    const verifyUrl = registered.verification_token
      ? `/verify-email?token=${encodeURIComponent(registered.verification_token)}`
      : "/verify-email";

    return (
      <div className="qms-auth-shell">
        <div className="qms-auth-card">
          <div className="qms-eyebrow">Registration Complete</div>
          <h1 style={{ margin: "0 0 8px", fontSize: 22 }}>Verify your email address</h1>
          <p className="qms-muted" style={{ marginTop: 0 }}>
            Account created for <strong>{registered.email}</strong> (Status:{" "}
            <strong>{registered.account_status}</strong>).
          </p>

          {registered.verification_token ? (
            <div
              className="qms-banner qms-banner-success"
              style={{ flexDirection: "column", gap: 10, marginTop: 14, marginBottom: 18 }}
            >
              <strong>Dev Verification Token Issued</strong>
              <code
                style={{
                  display: "block",
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: 6,
                  background: "var(--c-0d1726)",
                  wordBreak: "break-all",
                  fontSize: 12,
                }}
              >
                {registered.verification_token}
              </code>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="qms-btn qms-btn-primary"
                  onClick={() => navigate(verifyUrl, { state: location.state })}
                >
                  Verify Email Now →
                </button>
                <button
                  type="button"
                  className="qms-btn qms-btn-secondary"
                  onClick={() => {
                    navigator.clipboard?.writeText(registered.verification_token);
                    toast.info("Verification token copied.");
                  }}
                >
                  Copy Token
                </button>
              </div>
            </div>
          ) : (
            <div className="qms-banner qms-banner-info" style={{ marginTop: 14, marginBottom: 18 }}>
              Check your email inbox for the verification token, then proceed to email verification.
            </div>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link to={verifyUrl} className="qms-btn qms-btn-secondary">
              Go to Verification Page
            </Link>
            <Link to="/login" state={location.state} className="qms-btn">
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="qms-auth-shell">
      <div className="qms-auth-card" style={{ width: "min(640px, 100%)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <div>
            <div className="qms-eyebrow">OJASYN QMS · REGISTRATION</div>
            <h1 style={{ margin: 0, fontSize: 22 }}>Create your account</h1>
          </div>
          <Link to="/login" state={location.state} className="qms-btn qms-btn-sm">
            Sign In
          </Link>
        </div>

        <div className="qms-tabs" role="tablist" aria-label="Account type" style={{ marginBottom: 16 }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`qms-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => {
                setTab(t.id);
                setError(null);
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "ORG_OWNER" && (
          <div className="qms-banner qms-banner-info" style={{ marginBottom: 16 }}>
            <span>
              <strong>Organization Owner flow:</strong> Register your user account here, verify your email,
              sign in, and complete company &amp; site setup in the Organization Onboarding Wizard.
              Employees join an organization via administrator invitation links.
            </span>
          </div>
        )}

        {error && (
          <div style={{ marginBottom: 16 }}>
            <ErrorBanner error={error} onDismiss={() => setError(null)} />
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="qms-grid-2">
            <div className="qms-field">
              <label htmlFor="reg-fullname">Full name *</label>
              <input
                id="reg-fullname"
                type="text"
                className="qms-input"
                minLength={2}
                maxLength={150}
                placeholder="e.g. Priya Deshpande"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="qms-field">
              <label htmlFor="reg-email">Email address *</label>
              <input
                id="reg-email"
                type="email"
                className="qms-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="qms-grid-2">
            <div className="qms-field">
              <label htmlFor="reg-mobile">Mobile (E.164 optional)</label>
              <input
                id="reg-mobile"
                type="tel"
                className="qms-input"
                maxLength={20}
                placeholder="+919876543210"
                value={mobileE164}
                onChange={(e) => setMobileE164(e.target.value)}
              />
            </div>
            <div />
          </div>

          <div className="qms-grid-2">
            <div className="qms-field">
              <label htmlFor="reg-password">Password * (min 8 chars)</label>
              <div className="password-input-wrap">
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  className="qms-input"
                  minLength={8}
                  maxLength={128}
                  placeholder="Create a strong password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <div className="qms-field">
              <label htmlFor="reg-confirm">Confirm password *</label>
              <input
                id="reg-confirm"
                type={showPassword ? "text" : "password"}
                className="qms-input"
                minLength={8}
                maxLength={128}
                placeholder="Re-enter password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>

          {tab === "CUSTOMER" && (
            <div className="chemist-fields" style={{ marginTop: 4 }}>
              <p className="chemist-fields-title">Customer Profile (Optional Address Details)</p>
              <div className="qms-field">
                <label htmlFor="cust-address">Address line</label>
                <input
                  id="cust-address"
                  type="text"
                  className="qms-input"
                  maxLength={255}
                  placeholder="Street / Apartment"
                  value={custAddressLine}
                  onChange={(e) => setCustAddressLine(e.target.value)}
                />
              </div>
              <div className="qms-grid-3">
                <div className="qms-field">
                  <label htmlFor="cust-city">City</label>
                  <input
                    id="cust-city"
                    type="text"
                    className="qms-input"
                    maxLength={100}
                    value={custCity}
                    onChange={(e) => setCustCity(e.target.value)}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="cust-state">State</label>
                  <input
                    id="cust-state"
                    type="text"
                    className="qms-input"
                    maxLength={100}
                    value={custState}
                    onChange={(e) => setCustState(e.target.value)}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="cust-pincode">Pincode</label>
                  <input
                    id="cust-pincode"
                    type="text"
                    className="qms-input"
                    maxLength={20}
                    value={custPincode}
                    onChange={(e) => setCustPincode(e.target.value)}
                  />
                </div>
              </div>
              <div className="qms-grid-2">
                <div className="qms-field">
                  <label htmlFor="cust-country">Country code (ISO-2)</label>
                  <input
                    id="cust-country"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    maxLength={2}
                    value={custCountryCode}
                    onChange={(e) => setCustCountryCode(e.target.value)}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="cust-lang">Preferred language</label>
                  <input
                    id="cust-lang"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    maxLength={10}
                    value={custLang}
                    onChange={(e) => setCustLang(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {tab === "CHEMIST" && (
            <div className="chemist-fields" style={{ marginTop: 4 }}>
              <p className="chemist-fields-title">Chemist / Pharmacy Profile</p>
              <div className="qms-grid-2">
                <div className="qms-field">
                  <label htmlFor="chem-pharmacy">Pharmacy name *</label>
                  <input
                    id="chem-pharmacy"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    maxLength={200}
                    placeholder="e.g. HealthPlus Pharmacy"
                    value={pharmacyName}
                    onChange={(e) => setPharmacyName(e.target.value)}
                    required
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="chem-license">Drug license number</label>
                  <input
                    id="chem-license"
                    type="text"
                    className="qms-input"
                    maxLength={80}
                    value={drugLicenseNumber}
                    onChange={(e) => setDrugLicenseNumber(e.target.value)}
                  />
                </div>
              </div>
              <div className="qms-grid-2">
                <div className="qms-field">
                  <label htmlFor="chem-gst">GST number</label>
                  <input
                    id="chem-gst"
                    type="text"
                    className="qms-input"
                    maxLength={20}
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="chem-regno">Pharmacist registration no.</label>
                  <input
                    id="chem-regno"
                    type="text"
                    className="qms-input"
                    maxLength={80}
                    value={pharmacistRegNo}
                    onChange={(e) => setPharmacistRegNo(e.target.value)}
                  />
                </div>
              </div>
              <div className="qms-field">
                <label htmlFor="chem-address">Pharmacy address *</label>
                <textarea
                  id="chem-address"
                  className="qms-textarea"
                  rows={2}
                  minLength={3}
                  maxLength={255}
                  placeholder="Complete pharmacy street address"
                  value={pharmacyAddress}
                  onChange={(e) => setPharmacyAddress(e.target.value)}
                  required
                />
              </div>
              <div className="qms-grid-3">
                <div className="qms-field">
                  <label htmlFor="chem-city">City *</label>
                  <input
                    id="chem-city"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    maxLength={100}
                    value={chemCity}
                    onChange={(e) => setChemCity(e.target.value)}
                    required
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="chem-state">State *</label>
                  <input
                    id="chem-state"
                    type="text"
                    className="qms-input"
                    minLength={2}
                    maxLength={100}
                    value={chemState}
                    onChange={(e) => setChemState(e.target.value)}
                    required
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="chem-pincode">Pincode *</label>
                  <input
                    id="chem-pincode"
                    type="text"
                    className="qms-input"
                    minLength={3}
                    maxLength={20}
                    value={chemPincode}
                    onChange={(e) => setChemPincode(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          <button type="submit" className="qms-btn qms-btn-primary" disabled={submitting} style={{ padding: "12px 16px" }}>
            {submitting ? "Creating account..." : "Create Account →"}
          </button>
        </form>

        <div
          style={{
            marginTop: 16,
            paddingTop: 14,
            borderTop: "1px solid var(--c-30415a)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 12.5,
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <span>
            Already verified?{" "}
            <Link to="/login" state={location.state} style={{ color: "var(--c-a78bfa)", fontWeight: 700 }}>
              Sign in
            </Link>
          </span>
          <Link to="/verify-email" style={{ color: "var(--c-57d2e8)", fontWeight: 600 }}>
            Have a verification token?
          </Link>
        </div>
      </div>
    </div>
  );
}
