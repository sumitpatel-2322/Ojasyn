import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { apiClient, parseApiError } from "../../api/client";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";

// Deduplicates auto-verify in React 18 StrictMode so single-use tokens aren't double-submitted
const autoVerifyPromises = new Map();

function verifyWithTokenOnce(token) {
  if (!autoVerifyPromises.has(token)) {
    const p = apiClient
      .post("/auth/verify-email", { token }, { skipAuth: true, skipOrgHeader: true })
      .then((res) => res.data);
    autoVerifyPromises.set(token, p);
  }
  return autoVerifyPromises.get(token);
}

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const toast = useToast();

  const initialToken = searchParams.get("token") || "";
  const [token, setToken] = useState(initialToken);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const submitVerification = useCallback(
    async (rawToken, isAuto = false) => {
      const cleaned = String(rawToken || "").trim();
      if (cleaned.length < 10) {
        setError({ friendlyMessage: "Verification token must be at least 10 characters." });
        return;
      }
      setError(null);
      setSubmitting(true);
      try {
        const data = isAuto
          ? await verifyWithTokenOnce(cleaned)
          : (
              await apiClient.post(
                "/auth/verify-email",
                { token: cleaned },
                { skipAuth: true, skipOrgHeader: true }
              )
            ).data;
        setResult(data);
        toast.success("Email verified successfully.");
      } catch (err) {
        autoVerifyPromises.delete(cleaned);
        setError(parseApiError(err));
      } finally {
        setSubmitting(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (initialToken && initialToken.trim().length >= 10) {
      submitVerification(initialToken, true);
    }
  }, [initialToken, submitVerification]);

  const handleSubmit = (e) => {
    e.preventDefault();
    submitVerification(token, false);
  };

  return (
    <div className="qms-auth-shell">
      <div className="qms-auth-card">
        <div className="qms-eyebrow">OJASYN QMS · EMAIL VERIFICATION</div>
        <h1 style={{ margin: "0 0 8px", fontSize: 22 }}>Verify your email</h1>
        <p className="qms-muted" style={{ marginTop: 0, marginBottom: 18 }}>
          Confirm your email verification token to activate your account for sign-in.
        </p>

        {error && (
          <div style={{ marginBottom: 16 }}>
            <ErrorBanner error={error} onDismiss={() => setError(null)} />
          </div>
        )}

        {submitting && !result ? (
          <Spinner label="Verifying email token..." />
        ) : result ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="qms-banner qms-banner-success" style={{ flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <strong>Email Verified</strong>
                <StatusBadge status={result.account_status} />
              </div>
              <span className="qms-muted">
                Verified at: {new Date(result.email_verified_at).toLocaleString()}
              </span>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link to="/login" state={location.state} className="qms-btn qms-btn-primary">
                Proceed to Sign In →
              </Link>
              <Link to="/" className="qms-btn">
                Return Home
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="qms-field">
              <label htmlFor="verify-token">Verification token *</label>
              <input
                id="verify-token"
                type="text"
                className="qms-input"
                minLength={10}
                placeholder="Paste your verification token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="qms-btn qms-btn-primary" disabled={submitting}>
              {submitting ? "Verifying..." : "Verify Email →"}
            </button>
          </form>
        )}

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: "1px solid var(--c-30415a)",
            display: "flex",
            justifyContent: "space-between",
            fontSize: 12.5,
          }}
        >
          <Link to="/login" state={location.state} style={{ color: "var(--c-a78bfa)", fontWeight: 700 }}>
            ← Back to Sign In
          </Link>
          <Link to="/register" style={{ color: "var(--c-57d2e8)", fontWeight: 600 }}>
            Register new account
          </Link>
        </div>
      </div>
    </div>
  );
}
