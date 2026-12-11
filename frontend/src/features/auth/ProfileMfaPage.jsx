import React, { useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { apiClient, parseApiError } from "../../api/client";
import { fetchMe } from "./authSlice";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";

function trimOrNull(val) {
  const s = String(val || "").trim();
  return s ? s : null;
}

export default function ProfileMfaPage() {
  const dispatch = useDispatch();
  const toast = useToast();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Editable user fields
  const [fullName, setFullName] = useState("");
  const [mobileE164, setMobileE164] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Customer profile fields
  const [custPhone, setCustPhone] = useState("");
  const [custAddress, setCustAddress] = useState("");
  const [custCity, setCustCity] = useState("");
  const [custState, setCustState] = useState("");
  const [custPincode, setCustPincode] = useState("");
  const [custCountry, setCustCountry] = useState("IN");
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

  // MFA enrollment state
  const [mfaEnrollment, setMfaEnrollment] = useState(null);
  const [mfaCode, setMfaCode] = useState("");
  const [mfaVerifyCode, setMfaVerifyCode] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get("/users/me", { skipOrgHeader: true });
      const data = res.data;
      setProfile(data);
      setFullName(data.user?.full_name || "");
      setMobileE164(data.user?.mobile_e164 || "");

      if (data.customer_profile) {
        const cp = data.customer_profile;
        setCustPhone(cp.phone_e164 || "");
        setCustAddress(cp.address_line || "");
        setCustCity(cp.city || "");
        setCustState(cp.state || "");
        setCustPincode(cp.pincode || "");
        setCustCountry(cp.country_code || "IN");
        setCustLang(cp.preferred_language || "en");
      }

      if (data.chemist_profile) {
        const ch = data.chemist_profile;
        setPharmacyName(ch.pharmacy_name || "");
        setDrugLicenseNumber(ch.drug_license_number || "");
        setGstNumber(ch.gst_number || "");
        setPharmacyAddress(ch.pharmacy_address || "");
        setChemCity(ch.city || "");
        setChemState(ch.state || "");
        setChemPincode(ch.pincode || "");
        setPharmacistRegNo(ch.pharmacist_registration_number || "");
      }
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError(null);
    setSavingProfile(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        mobile_e164: trimOrNull(mobileE164),
      };

      if (profile?.customer_profile) {
        payload.customer_profile = {
          full_name: fullName.trim(),
          phone_e164: trimOrNull(custPhone) || trimOrNull(mobileE164),
          address_line: trimOrNull(custAddress),
          city: trimOrNull(custCity),
          state: trimOrNull(custState),
          pincode: trimOrNull(custPincode),
          country_code: (custCountry || "IN").trim().toUpperCase(),
          preferred_language: (custLang || "en").trim().toLowerCase(),
        };
      }

      if (profile?.chemist_profile) {
        payload.chemist_profile = {
          pharmacy_name: trimOrNull(pharmacyName),
          drug_license_number: trimOrNull(drugLicenseNumber),
          gst_number: trimOrNull(gstNumber),
          pharmacy_address: trimOrNull(pharmacyAddress),
          city: trimOrNull(chemCity),
          state: trimOrNull(chemState),
          pincode: trimOrNull(chemPincode),
          pharmacist_registration_number: trimOrNull(pharmacistRegNo),
        };
      }

      const res = await apiClient.patch("/users/me/profile", payload, { skipOrgHeader: true });
      setProfile(res.data);
      await dispatch(fetchMe());
      toast.success("Profile updated.");
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleStartEnroll = async () => {
    setMfaError(null);
    setMfaBusy(true);
    try {
      const res = await apiClient.post(
        "/auth/mfa/challenge",
        { action: "enroll" },
        { skipOrgHeader: true }
      );
      setMfaEnrollment(res.data);
      setMfaCode("");
      toast.info("MFA secret generated. Confirm with a 6-digit code from your authenticator app.");
    } catch (err) {
      setMfaError(parseApiError(err));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmEnroll = async (e) => {
    e.preventDefault();
    setMfaError(null);
    setMfaBusy(true);
    try {
      const res = await apiClient.post(
        "/auth/mfa/challenge",
        { action: "enroll_confirm", code: mfaCode.trim() },
        { skipOrgHeader: true }
      );
      if (res.data?.verified) {
        setMfaEnrollment(null);
        setMfaCode("");
        await loadProfile();
        await dispatch(fetchMe());
        toast.success("Two-factor authentication is now enabled.");
      }
    } catch (err) {
      setMfaError(parseApiError(err));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyExisting = async (e) => {
    e.preventDefault();
    setMfaError(null);
    setMfaBusy(true);
    try {
      const res = await apiClient.post(
        "/auth/mfa/challenge",
        { action: "verify", code: mfaVerifyCode.trim() },
        { skipOrgHeader: true }
      );
      if (res.data?.verified) {
        setMfaVerifyCode("");
        toast.success("MFA code verified successfully.");
      }
    } catch (err) {
      setMfaError(parseApiError(err));
    } finally {
      setMfaBusy(false);
    }
  };

  if (loading && !profile) {
    return (
      <div className="qms-page-wrap">
        <Spinner label="Loading profile..." />
      </div>
    );
  }

  const user = profile?.user;

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">ACCOUNT &amp; SECURITY</div>
          <h1>Profile &amp; Multi-Factor Authentication</h1>
          <p>Manage your identity details, profile attributes, and TOTP authenticator enrollment.</p>
        </div>
        <button type="button" className="qms-btn qms-btn-secondary" onClick={loadProfile} disabled={loading}>
          Refresh Profile
        </button>
      </div>

      {error && <ErrorBanner error={error} onDismiss={() => setError(null)} />}

      <div className="qms-grid-2">
        <section className="qms-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <h2 style={{ margin: 0 }}>Account Details</h2>
            {user && <StatusBadge status={user.account_status} />}
          </div>

          <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="qms-field">
              <label>Email</label>
              <input type="text" className="qms-input" value={user?.email || ""} disabled />
            </div>

            <div className="qms-grid-2">
              <div className="qms-field">
                <label htmlFor="prof-fullname">Full name *</label>
                <input
                  id="prof-fullname"
                  type="text"
                  className="qms-input"
                  minLength={2}
                  maxLength={150}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="qms-field">
                <label htmlFor="prof-mobile">Mobile (E.164)</label>
                <input
                  id="prof-mobile"
                  type="tel"
                  className="qms-input"
                  maxLength={20}
                  placeholder="+919876543210"
                  value={mobileE164}
                  onChange={(e) => setMobileE164(e.target.value)}
                />
              </div>
            </div>

            {profile?.customer_profile && (
              <div className="chemist-fields">
                <p className="chemist-fields-title">Customer Profile</p>
                <div className="qms-field">
                  <label htmlFor="prof-cust-phone">Contact phone</label>
                  <input
                    id="prof-cust-phone"
                    type="tel"
                    className="qms-input"
                    maxLength={20}
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                  />
                </div>
                <div className="qms-field">
                  <label htmlFor="prof-cust-addr">Address line</label>
                  <input
                    id="prof-cust-addr"
                    type="text"
                    className="qms-input"
                    maxLength={255}
                    value={custAddress}
                    onChange={(e) => setCustAddress(e.target.value)}
                  />
                </div>
                <div className="qms-grid-3">
                  <div className="qms-field">
                    <label htmlFor="prof-cust-city">City</label>
                    <input
                      id="prof-cust-city"
                      type="text"
                      className="qms-input"
                      value={custCity}
                      onChange={(e) => setCustCity(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-cust-state">State</label>
                    <input
                      id="prof-cust-state"
                      type="text"
                      className="qms-input"
                      value={custState}
                      onChange={(e) => setCustState(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-cust-pin">Pincode</label>
                    <input
                      id="prof-cust-pin"
                      type="text"
                      className="qms-input"
                      value={custPincode}
                      onChange={(e) => setCustPincode(e.target.value)}
                    />
                  </div>
                </div>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="prof-cust-country">Country code</label>
                    <input
                      id="prof-cust-country"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      maxLength={2}
                      value={custCountry}
                      onChange={(e) => setCustCountry(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-cust-lang">Preferred language</label>
                    <input
                      id="prof-cust-lang"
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

            {profile?.chemist_profile && (
              <div className="chemist-fields">
                <p className="chemist-fields-title">Chemist / Pharmacy Profile</p>
                <div className="qms-grid-2">
                  <div className="qms-field">
                    <label htmlFor="prof-chem-name">Pharmacy name</label>
                    <input
                      id="prof-chem-name"
                      type="text"
                      className="qms-input"
                      minLength={2}
                      maxLength={200}
                      value={pharmacyName}
                      onChange={(e) => setPharmacyName(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-chem-dl">Drug license number</label>
                    <input
                      id="prof-chem-dl"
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
                    <label htmlFor="prof-chem-gst">GST number</label>
                    <input
                      id="prof-chem-gst"
                      type="text"
                      className="qms-input"
                      maxLength={20}
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-chem-reg">Pharmacist registration no.</label>
                    <input
                      id="prof-chem-reg"
                      type="text"
                      className="qms-input"
                      maxLength={80}
                      value={pharmacistRegNo}
                      onChange={(e) => setPharmacistRegNo(e.target.value)}
                    />
                  </div>
                </div>
                <div className="qms-field">
                  <label htmlFor="prof-chem-addr">Pharmacy address</label>
                  <textarea
                    id="prof-chem-addr"
                    className="qms-textarea"
                    rows={2}
                    value={pharmacyAddress}
                    onChange={(e) => setPharmacyAddress(e.target.value)}
                  />
                </div>
                <div className="qms-grid-3">
                  <div className="qms-field">
                    <label htmlFor="prof-chem-city">City</label>
                    <input
                      id="prof-chem-city"
                      type="text"
                      className="qms-input"
                      value={chemCity}
                      onChange={(e) => setChemCity(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-chem-state">State</label>
                    <input
                      id="prof-chem-state"
                      type="text"
                      className="qms-input"
                      value={chemState}
                      onChange={(e) => setChemState(e.target.value)}
                    />
                  </div>
                  <div className="qms-field">
                    <label htmlFor="prof-chem-pin">Pincode</label>
                    <input
                      id="prof-chem-pin"
                      type="text"
                      className="qms-input"
                      value={chemPincode}
                      onChange={(e) => setChemPincode(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            <button type="submit" className="qms-btn qms-btn-primary" disabled={savingProfile}>
              {savingProfile ? "Saving changes..." : "Save Profile"}
            </button>
          </form>
        </section>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="qms-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>Two-Factor Authentication (TOTP)</h2>
              {user && <StatusBadge status={user.mfa_state} />}
            </div>

            <p className="qms-muted" style={{ marginTop: 0 }}>
              Protect your account with a 6-digit time-based one-time password (TOTP) authenticator app.
            </p>

            {mfaError && (
              <div style={{ marginBottom: 12 }}>
                <ErrorBanner error={mfaError} onDismiss={() => setMfaError(null)} />
              </div>
            )}

            {!mfaEnrollment ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div>
                  <button
                    type="button"
                    className="qms-btn qms-btn-primary"
                    onClick={handleStartEnroll}
                    disabled={mfaBusy}
                  >
                    {mfaBusy
                      ? "Generating secret..."
                      : user?.mfa_state === "ENROLLED"
                      ? "Re-enroll MFA Secret"
                      : "Enroll MFA Authenticator"}
                  </button>
                </div>

                {user?.mfa_state === "ENROLLED" && (
                  <form
                    onSubmit={handleVerifyExisting}
                    style={{
                      paddingTop: 14,
                      borderTop: "1px solid var(--c-30415a)",
                      display: "flex",
                      gap: 10,
                      alignItems: "flex-end",
                      flexWrap: "wrap",
                    }}
                  >
                    <div className="qms-field" style={{ flex: 1, minWidth: 160 }}>
                      <label htmlFor="mfa-verify-code">Test current MFA code</label>
                      <input
                        id="mfa-verify-code"
                        type="text"
                        inputMode="numeric"
                        minLength={6}
                        maxLength={12}
                        className="qms-input"
                        placeholder="6-digit code"
                        value={mfaVerifyCode}
                        onChange={(e) => setMfaVerifyCode(e.target.value)}
                        required
                      />
                    </div>
                    <button type="submit" className="qms-btn qms-btn-secondary" disabled={mfaBusy}>
                      Verify Code
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="qms-banner qms-banner-info" style={{ flexDirection: "column", gap: 8 }}>
                  <strong>Step 1: Add secret to your authenticator app</strong>
                  <div style={{ width: "100%" }}>
                    <div className="qms-muted" style={{ fontSize: 11, marginBottom: 4 }}>
                      Manual Secret Key (Base32)
                    </div>
                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <code
                        style={{
                          flex: 1,
                          padding: "7px 10px",
                          borderRadius: 6,
                          background: "var(--c-0d1726)",
                          wordBreak: "break-all",
                          fontSize: 12.5,
                        }}
                      >
                        {mfaEnrollment.secret}
                      </code>
                      <button
                        type="button"
                        className="qms-btn qms-btn-sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(mfaEnrollment.secret || "");
                          toast.info("MFA secret copied.");
                        }}
                      >
                        Copy
                      </button>
                    </div>
                  </div>

                  {mfaEnrollment.provisioning_uri && (
                    <div style={{ width: "100%" }}>
                      <div className="qms-muted" style={{ fontSize: 11, marginBottom: 4 }}>
                        Provisioning URI (otpauth://)
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <code
                          style={{
                            flex: 1,
                            padding: "7px 10px",
                            borderRadius: 6,
                            background: "var(--c-0d1726)",
                            wordBreak: "break-all",
                            fontSize: 11.5,
                          }}
                        >
                          {mfaEnrollment.provisioning_uri}
                        </code>
                        <button
                          type="button"
                          className="qms-btn qms-btn-sm"
                          onClick={() => {
                            navigator.clipboard?.writeText(mfaEnrollment.provisioning_uri || "");
                            toast.info("Provisioning URI copied.");
                          }}
                        >
                          Copy URI
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <form onSubmit={handleConfirmEnroll} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div className="qms-field">
                    <label htmlFor="mfa-confirm-code">Step 2: Enter 6-digit code to confirm enrollment *</label>
                    <input
                      id="mfa-confirm-code"
                      type="text"
                      inputMode="numeric"
                      minLength={6}
                      maxLength={12}
                      className="qms-input"
                      placeholder="123456"
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      required
                    />
                  </div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button type="submit" className="qms-btn qms-btn-primary" disabled={mfaBusy}>
                      {mfaBusy ? "Confirming..." : "Confirm & Enable MFA"}
                    </button>
                    <button
                      type="button"
                      className="qms-btn qms-btn-secondary"
                      disabled={mfaBusy}
                      onClick={() => setMfaEnrollment(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>

          <section className="qms-card">
            <h2 style={{ marginTop: 0 }}>Memberships &amp; Metadata</h2>
            <div className="qms-muted" style={{ display: "grid", gap: 6, marginBottom: 14 }}>
              <span>
                User ID: <code>{user?.id}</code>
              </span>
              {user?.platform_role && (
                <span>
                  Platform Role: <strong>{user.platform_role}</strong>
                </span>
              )}
              <span>
                Email Verified:{" "}
                <strong>
                  {user?.email_verified_at ? new Date(user.email_verified_at).toLocaleString() : "Not verified"}
                </strong>
              </span>
              <span>
                Last Login:{" "}
                <strong>{user?.last_login_at ? new Date(user.last_login_at).toLocaleString() : "—"}</strong>
              </span>
            </div>

            {(profile?.memberships || []).length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {profile.memberships.map((m) => (
                  <div
                    key={m.membership_id}
                    style={{
                      padding: 12,
                      borderRadius: 9,
                      border: "1px solid var(--c-30415a)",
                      background: "var(--c-0d1726)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 13 }}>{m.organization_name}</strong>
                      <div className="qms-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                        Roles: {m.role_codes?.length ? m.role_codes.join(", ") : "Pending assignment"}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <StatusBadge status={m.membership_status} />
                      <StatusBadge status={m.organization_status} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="qms-muted">No organization memberships linked to this user.</div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
