import React from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import EmptyState from "../../components/common/EmptyState";
import { ErrorBanner } from "../../components/common/Toast";
import TrackedComplaintsPanel from "./TrackedComplaintsPanel";
import { useTrackedComplaints } from "./useTrackedComplaints";
import "./dashboard.css";

export default function ChemistDashboardPage() {
  const { user, chemistProfile } = useSelector((state) => state.auth);
  const { items, loading, error, setError, reload, stats } = useTrackedComplaints(
    user?.email
  );
  const firstName = user?.full_name ? user.full_name.split(/\s+/)[0] : "";

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">CHEMIST WORKSPACE</div>
          <h1>{firstName ? `Good day, ${firstName}` : "Chemist Dashboard"}</h1>
          <p>
            Report pharmacy product quality concerns, manage pharmacy credentials, and track live
            case updates.
          </p>
        </div>
        <div className="dash-header-actions">
          <Link to="/profile" className="qms-btn qms-btn-secondary">
            ⚙ Pharmacy Profile
          </Link>
          <Link to="/track" className="qms-btn qms-btn-secondary">
            ⌕ Track Complaint
          </Link>
          <Link to="/complaints/copilot" className="qms-btn qms-btn-primary">
            ✦ Report a Product Issue
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onReload={reload} onDismiss={() => setError(null)} />

      <TrackedComplaintsPanel
        title="My Complaints"
        subtitle="Live status hydrated from Ojasyn QMS using your stored tracking tokens"
        emptyTitle="No reported complaints tracked on this device"
        emptyDescription="Use Report a Product Issue to submit a complaint and start tracking it here."
        userEmail={user?.email}
        items={items}
        loading={loading}
        stats={stats}
        onReload={reload}
      />

      <section className="qms-grid-2">
        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Pharmacy Profile</h2>
              <p>Registered pharmacy licensing and location details</p>
            </div>
            <Link to="/profile" className="qms-btn qms-btn-sm">
              Edit Profile →
            </Link>
          </div>

          {chemistProfile ? (
            <div className="dash-kv-grid">
              <div className="dash-kv-item">
                <span>Pharmacy Name</span>
                <strong>{chemistProfile.pharmacy_name || "—"}</strong>
              </div>
              <div className="dash-kv-item">
                <span>Drug License Number</span>
                <strong>{chemistProfile.drug_license_number || "Not provided"}</strong>
              </div>
              <div className="dash-kv-item">
                <span>GST Number</span>
                <strong>{chemistProfile.gst_number || "Not provided"}</strong>
              </div>
              <div className="dash-kv-item">
                <span>City / State</span>
                <strong>
                  {[chemistProfile.city, chemistProfile.state].filter(Boolean).join(", ") || "—"}
                </strong>
              </div>
              {chemistProfile.pharmacy_address && (
                <div className="dash-kv-item" style={{ gridColumn: "1 / -1" }}>
                  <span>Address</span>
                  <strong>
                    {chemistProfile.pharmacy_address}
                    {chemistProfile.pincode ? ` - ${chemistProfile.pincode}` : ""}
                  </strong>
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon="◉"
              title="Pharmacy Profile Incomplete"
              description="Add your pharmacy name, drug license number, and GST details in Profile & MFA."
              action={
                <Link to="/profile" className="qms-btn qms-btn-primary">
                  Complete Pharmacy Profile →
                </Link>
              }
            />
          )}
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Quick Actions</h2>
              <p>Fast shortcuts for reporting batch or packaging issues</p>
            </div>
          </div>

          <div className="dash-action-list">
            <Link to="/complaints/copilot" className="dash-action-link">
              <div>
                <strong>✦ Report a Product Issue (AI Copilot)</strong>
                <small>Guided intake capturing product, batch number, and defect details</small>
              </div>
              <span>→</span>
            </Link>
            <Link to="/complaints/new" className="dash-action-link">
              <div>
                <strong>＋ Submit Manual Complaint</strong>
                <small>Enter product, batch, and pharmacy details directly</small>
              </div>
              <span>→</span>
            </Link>
            <Link to="/track" className="dash-action-link">
              <div>
                <strong>⌕ Track Existing Complaint</strong>
                <small>Look up live QA progress using Complaint ID & Tracking Token</small>
              </div>
              <span>→</span>
            </Link>
            <Link to="/profile" className="dash-action-link">
              <div>
                <strong>⚙ Update Pharmacy Credentials</strong>
                <small>Review drug license, GST number, and MFA security settings</small>
              </div>
              <span>→</span>
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
