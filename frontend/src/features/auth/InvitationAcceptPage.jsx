import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { apiClient, parseApiError } from "../../api/client";
import { fetchMe, logoutUser } from "./authSlice";
import { ErrorBanner, useToast } from "../../components/common/Toast";
import StatusBadge from "../../components/common/StatusBadge";
import Spinner from "../../components/common/Spinner";

export default function InvitationAcceptPage() {
  const { token } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const auth = useSelector((state) => state.auth);

  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [employeeCode, setEmployeeCode] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [accepting, setAccepting] = useState(false);

  const loadPreview = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get(`/invitations/${encodeURIComponent(token)}`, {
        skipAuth: true,
        skipOrgHeader: true,
      });
      setPreview(res.data);
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const isLoggedIn = Boolean(auth.accessToken && auth.user);
  const invitePath = `/invite/${token}`;

  const handleAccept = async (e) => {
    e.preventDefault();
    setError(null);
    setAccepting(true);
    try {
      const payload = {};
      if (employeeCode.trim()) payload.employee_code = employeeCode.trim();
      if (jobTitle.trim()) payload.job_title = jobTitle.trim();

      await apiClient.post(`/invitations/${encodeURIComponent(token)}/accept`, payload, {
        skipOrgHeader: true,
      });
      await dispatch(fetchMe());
      toast.success("Invitation accepted. Membership is pending administrator approval.");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(parseApiError(err));
    } finally {
      setAccepting(false);
    }
  };

  const handleSwitchAccount = async () => {
    await dispatch(logoutUser());
    navigate("/login", { state: { from: invitePath } });
  };

  return (
    <div className="qms-auth-shell">
      <div className="qms-auth-card">
        <div className="qms-eyebrow">OJASYN QMS · TEAM INVITATION</div>
        <h1 style={{ margin: "0 0 8px", fontSize: 22 }}>Organization Invitation</h1>

        {loading ? (
          <Spinner label="Loading invitation details..." />
        ) : (
          <>
            {error && (
              <div style={{ marginBottom: 16 }}>
                <ErrorBanner error={error} onDismiss={() => setError(null)} />
              </div>
            )}

            {preview && (
              <div
                className="qms-card"
                style={{
                  background: "var(--c-0d1726)",
                  padding: 16,
                  marginBottom: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                  <strong style={{ fontSize: 16 }}>{preview.organization_legal_name}</strong>
                  <StatusBadge status={preview.status} />
                </div>
                <div className="qms-muted" style={{ display: "grid", gap: 4 }}>
                  <span>
                    Invited email: <strong style={{ color: "var(--c-f2f5fa)" }}>{preview.masked_email}</strong>
                  </span>
                  <span>
                    Expires at: <strong style={{ color: "var(--c-f2f5fa)" }}>{new Date(preview.expires_at).toLocaleString()}</strong>
                  </span>
                </div>
              </div>
            )}

            {preview && preview.status !== "PENDING" && (
              <div className="qms-banner" style={{ marginBottom: 16 }}>
                <span>
                  This invitation has status <strong>{preview.status}</strong> and cannot be accepted.
                </span>
              </div>
            )}

            {preview && preview.status === "PENDING" && !isLoggedIn && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="qms-banner qms-banner-info">
                  <span>
                    Sign in with the invited email address (<strong>{preview.masked_email}</strong>) or create
                    a verified user account first to accept this invitation.
                  </span>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <Link
                    to="/login"
                    state={{ from: invitePath }}
                    className="qms-btn qms-btn-primary"
                  >
                    Sign In to Accept →
                  </Link>
                  <Link
                    to="/register"
                    state={{ from: invitePath }}
                    className="qms-btn qms-btn-secondary"
                  >
                    Create Account
                  </Link>
                </div>
              </div>
            )}

            {preview && preview.status === "PENDING" && isLoggedIn && (
              <form onSubmit={handleAccept} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div className="qms-banner qms-banner-info" style={{ alignItems: "center" }}>
                  <span>
                    Signed in as <strong>{auth.user.email}</strong>
                  </span>
                  <button type="button" className="qms-btn qms-btn-sm" onClick={handleSwitchAccount}>
                    Switch Account
                  </button>
                </div>

                <div className="qms-field">
                  <label htmlFor="invite-emp-code">Employee code (optional)</label>
                  <input
                    id="invite-emp-code"
                    type="text"
                    className="qms-input"
                    maxLength={50}
                    placeholder="Leave blank to use assigned or auto-generated code"
                    value={employeeCode}
                    onChange={(e) => setEmployeeCode(e.target.value)}
                  />
                </div>

                <div className="qms-field">
                  <label htmlFor="invite-job-title">Job title (optional)</label>
                  <input
                    id="invite-job-title"
                    type="text"
                    className="qms-input"
                    maxLength={120}
                    placeholder="e.g. Senior QA Executive"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                  />
                </div>

                <button type="submit" className="qms-btn qms-btn-primary" disabled={accepting}>
                  {accepting ? "Accepting invitation..." : "Accept Invitation →"}
                </button>
              </form>
            )}
          </>
        )}

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--c-30415a)", fontSize: 12.5 }}>
          <Link to="/" style={{ color: "var(--c-9eacc0)" }}>
            ← Return to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
