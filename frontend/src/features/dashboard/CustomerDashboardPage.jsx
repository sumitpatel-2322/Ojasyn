import React from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { ErrorBanner } from "../../components/common/Toast";
import TrackedComplaintsPanel from "./TrackedComplaintsPanel";
import { useTrackedComplaints } from "./useTrackedComplaints";
import "./dashboard.css";

const TRACKING_STEPS = [
  {
    step: "01",
    title: "Submitted",
    desc: "Complaint recorded with a unique complaint number and tracking token.",
  },
  {
    step: "02",
    title: "Triage & Review",
    desc: "Quality team reviews product, batch, and severity details.",
  },
  {
    step: "03",
    title: "Investigation",
    desc: "Assigned QA team investigates root cause and corrective actions.",
  },
  {
    step: "04",
    title: "Resolution",
    desc: "Final outcome and closure updates are shared to your tracking view.",
  },
];

export default function CustomerDashboardPage() {
  const user = useSelector((state) => state.auth.user);
  const { items, loading, error, setError, reload, stats } = useTrackedComplaints(
    user?.email
  );
  const firstName = user?.full_name ? user.full_name.split(/\s+/)[0] : "";

  return (
    <div className="qms-page-wrap">
      <div className="qms-page-header">
        <div>
          <div className="qms-eyebrow">CUSTOMER QUALITY PORTAL</div>
          <h1>{firstName ? `Welcome back, ${firstName}` : "Customer Dashboard"}</h1>
          <p>Submit product complaints and track live progress updates from quality teams.</p>
        </div>
        <div className="dash-header-actions">
          <Link to="/track" className="qms-btn qms-btn-secondary">
            ⌕ Track by ID
          </Link>
          <Link to="/complaints/new" className="qms-btn qms-btn-secondary">
            ＋ Manual Complaint
          </Link>
          <Link to="/complaints/copilot" className="qms-btn qms-btn-primary">
            ✦ Report Complaint with AI Copilot
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} onReload={reload} onDismiss={() => setError(null)} />

      <TrackedComplaintsPanel
        title="My Complaints"
        subtitle="Live status hydrated from Ojasyn QMS using your stored tracking tokens"
        emptyTitle="No tracked complaints on this device"
        emptyDescription="Submit a complaint using AI Copilot or Manual Intake, or open Track Complaint with an existing Complaint ID and Tracking Token."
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
              <h2>How Complaint Tracking Works</h2>
              <p>Lifecycle stages from submission through QA resolution</p>
            </div>
          </div>
          <div className="dash-steps">
            {TRACKING_STEPS.map((item) => (
              <div className="dash-step" key={item.step}>
                <div className="dash-step-num">{item.step}</div>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.desc}</small>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="qms-card">
          <div className="dash-panel-head">
            <div>
              <h2>Quick Actions</h2>
              <p>Report a new concern or look up an existing case</p>
            </div>
          </div>
          <div className="dash-action-list">
            <Link to="/complaints/copilot" className="dash-action-link">
              <div>
                <strong>✦ Report Complaint with AI Copilot</strong>
                <small>Guided conversational intake that captures product and batch details</small>
              </div>
              <span>→</span>
            </Link>
            <Link to="/complaints/new" className="dash-action-link">
              <div>
                <strong>＋ Submit Manual Complaint Form</strong>
                <small>Direct structured complaint submission</small>
              </div>
              <span>→</span>
            </Link>
            <Link to="/track" className="dash-action-link">
              <div>
                <strong>⌕ Track Any Complaint by Token</strong>
                <small>Check live status and upload supporting evidence</small>
              </div>
              <span>→</span>
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
