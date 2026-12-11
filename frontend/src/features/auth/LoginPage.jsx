import React, { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useStore } from "react-redux";
import { apiClient, parseApiError } from "../../api/client";
import { fetchMe, getDefaultHomeRoute, setSession } from "./authSlice";
import { ErrorBanner, useToast } from "../../components/common/Toast";

const DEMO_ACCOUNTS = [
  { role: "PLATFORM_SUPER_ADMIN", label: "Platform Super Admin", email: "superadmin@ojasyn.demo" },
  { role: "ORG_OWNER", label: "Org Owner", email: "owner@ojasyn.demo" },
  { role: "QMS_HEAD", label: "QMS Head", email: "qms.head@ojasyn.demo" },
  { role: "QA_HEAD", label: "QA Head", email: "qa.head@ojasyn.demo" },
  { role: "ORG_ADMIN", label: "Org Admin", email: "org.admin@ojasyn.demo" },
  { role: "PRODUCTION_HEAD", label: "Production Head", email: "prod.head@ojasyn.demo" },
  { role: "QC_HEAD", label: "QC Head", email: "qc.head@ojasyn.demo" },
  { role: "CUSTOMER", label: "Customer", email: "customer@ojasyn.demo" },
  { role: "CHEMIST", label: "Chemist", email: "chemist@ojasyn.demo" },
];

export default function LoginPage() {
  const dispatch = useDispatch();
  const store = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [demoOpen, setDemoOpen] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = {
        email: email.trim().toLowerCase(),
        password,
      };
      if (mfaRequired && totpCode.trim()) {
        payload.totp_code = totpCode.trim();
      }

      const res = await apiClient.post("/auth/login", payload, {
        skipAuth: true,
        skipOrgHeader: true,
      });

      dispatch(setSession(res.data));
      await dispatch(fetchMe());
      const updatedAuthState = store.getState().auth;
      const rawFrom = location.state?.from;
      const safeFrom =
        rawFrom &&
        rawFrom !== "/" &&
        rawFrom !== "/login" &&
        !String(rawFrom).startsWith("/dashboard") &&
        !String(rawFrom).startsWith("/admin")
          ? rawFrom
          : null;
      const target = safeFrom || getDefaultHomeRoute(updatedAuthState);
      toast.success("Signed in successfully.");
      navigate(target, { replace: true });
    } catch (err) {
      const parsed = parseApiError(err);
      const msg = String(parsed.message || "");
      if (
        parsed.status === 401 &&
        (msg.includes("MFA") || msg.includes("Valid MFA code is required."))
      ) {
        if (!mfaRequired) {
          setMfaRequired(true);
          setError({
            ...parsed,
            friendlyMessage: "Two-factor authentication required. Enter your 6-digit authenticator code.",
          });
        } else {
          setError(parsed);
        }
      } else {
        setError(parsed);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoAccount = (demoEmail) => {
    setEmail(demoEmail);
    setPassword("DemoPass!123");
    setMfaRequired(false);
    setTotpCode("");
    setError(null);
  };

  return (
    <div className="qms-auth-shell">
      <div className="qms-auth-card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="auth-mark" style={{ marginBottom: 0 }}>▣</div>
            <div>
              <div className="qms-eyebrow" style={{ marginBottom: 2 }}>OJASYN QMS</div>
              <h1 style={{ margin: 0, fontSize: 22 }}>Sign in to your account</h1>
            </div>
          </div>
          <Link to="/" className="qms-btn qms-btn-sm">
            ← Home
          </Link>
        </div>

        <p className="qms-muted" style={{ marginTop: 0, marginBottom: 18 }}>
          Access pharmaceutical quality workflows, complaint triage, eBMR, and compliance portals.
        </p>

        {error && (
          <div style={{ marginBottom: 16 }}>
            <ErrorBanner error={error} onDismiss={() => setError(null)} />
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="qms-field">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              className="qms-input"
              placeholder="you@company.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={mfaRequired}
              required
            />
          </div>

          <div className="qms-field">
            <label htmlFor="login-password">Password</label>
            <div className="password-input-wrap">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                className="qms-input"
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={mfaRequired}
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

          {mfaRequired && (
            <div
              className="qms-card"
              style={{
                padding: 14,
                background: "rgba(137, 101, 255, 0.08)",
                borderColor: "rgba(167, 139, 250, 0.35)",
              }}
            >
              <div className="qms-field">
                <label htmlFor="login-totp">6-digit Authenticator (TOTP) Code</label>
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  className="qms-input"
                  placeholder="123456"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  autoFocus
                  required
                />
                <span className="qms-muted" style={{ fontSize: 11.5 }}>
                  Enter the 6-digit verification code from your authenticator app.
                </span>
              </div>
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="qms-btn qms-btn-sm"
                  onClick={() => {
                    setMfaRequired(false);
                    setTotpCode("");
                    setError(null);
                  }}
                >
                  ← Change email or password
                </button>
              </div>
            </div>
          )}

          <button type="submit" className="qms-btn qms-btn-primary" disabled={submitting} style={{ padding: "12px 16px" }}>
            {submitting ? "Signing in..." : mfaRequired ? "Verify Code & Sign In →" : "Sign In →"}
          </button>
        </form>

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: "1px solid var(--c-30415a)",
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 12.5,
          }}
        >
          <span>
            New to Ojasyn?{" "}
            <Link to="/register" style={{ color: "var(--c-a78bfa)", fontWeight: 700 }}>
              Create an account
            </Link>
          </span>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link to="/public/copilot" style={{ color: "var(--c-57d2e8)", fontWeight: 600 }}>
              Public Complaint Copilot
            </Link>
            <Link to="/public/track" style={{ color: "var(--c-55d6ac)", fontWeight: 600 }}>
              Track Complaint
            </Link>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            className="qms-btn qms-btn-sm qms-btn-secondary"
            style={{ width: "100%", justifyContent: "space-between" }}
            onClick={() => setDemoOpen((o) => !o)}
            aria-expanded={demoOpen}
          >
            <span>Demo Accounts (1-click fill · Password: DemoPass!123)</span>
            <span>{demoOpen ? "▲" : "▼"}</span>
          </button>

          {demoOpen && (
            <div
              style={{
                marginTop: 10,
                padding: 12,
                borderRadius: 10,
                border: "1px solid var(--c-30415a)",
                background: "var(--c-0d1726)",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                gap: 8,
              }}
            >
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="qms-btn qms-btn-sm"
                  style={{
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 2,
                    padding: "8px 10px",
                    textAlign: "left",
                  }}
                  onClick={() => fillDemoAccount(acc.email)}
                  title={`Fill ${acc.email}`}
                >
                  <span style={{ fontSize: 11.5, fontWeight: 700 }}>{acc.label}</span>
                  <span className="qms-muted" style={{ fontSize: 10.5, wordBreak: "break-all" }}>
                    {acc.email}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
