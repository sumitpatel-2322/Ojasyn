import React from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import LandingPage from "../pages/LandingPage";
import AppShell from "../components/layout/AppShell";
import ProtectedRoute from "../components/common/ProtectedRoute";
import EmptyState from "../components/common/EmptyState";
import { getDefaultHomeRoute } from "../features/auth/authSlice";

// Auth & Organization pages
import LoginPage from "../features/auth/LoginPage";
import RegisterPage from "../features/auth/RegisterPage";
import VerifyEmailPage from "../features/auth/VerifyEmailPage";
import InvitationAcceptPage from "../features/auth/InvitationAcceptPage";
import ProfileMfaPage from "../features/auth/ProfileMfaPage";
import OnboardingWizardPage from "../features/organization/OnboardingWizardPage";
import MembersPage from "../features/organization/MembersPage";
import PlatformReviewPage from "../features/organization/PlatformReviewPage";

// Complaints pages
import CopilotIntakePage from "../features/complaints/CopilotIntakePage";
import ManualComplaintPage from "../features/complaints/ManualComplaintPage";
import ComplaintsListPage from "../features/complaints/ComplaintsListPage";
import ComplaintWorkspacePage from "../features/complaints/ComplaintWorkspacePage";
import PublicTrackerPage from "../features/complaints/PublicTrackerPage";
import EmailIntakePage from "../features/complaints/EmailIntakePage";
import UnroutedComplaintsPage from "../features/complaints/UnroutedComplaintsPage";

// Dashboard pages
import QADashboardPage from "../features/dashboard/QADashboardPage";
import OrgAdminDashboardPage from "../features/dashboard/OrgAdminDashboardPage";
import ProductionDashboardPage from "../features/dashboard/ProductionDashboardPage";
import QCDashboardPage from "../features/dashboard/QCDashboardPage";
import CustomerDashboardPage from "../features/dashboard/CustomerDashboardPage";
import ChemistDashboardPage from "../features/dashboard/ChemistDashboardPage";

// Investigations, Deviations & CAPA pages (Phase 3 Wave 1)
import InvestigationsListPage from "../features/investigations/InvestigationsListPage";
import InvestigationWorkspacePage from "../features/investigations/InvestigationWorkspacePage";
import DeviationsListPage from "../features/deviations/DeviationsListPage";
import DeviationDetailPage from "../features/deviations/DeviationDetailPage";
import CAPAListPage from "../features/capa/CAPAListPage";
import CAPADetailPage from "../features/capa/CAPADetailPage";

// Catalog, Batches, Documents, SOPs, Master Data & Governance (Phase 3 Wave 2A)
import ProductsListPage from "../features/products/ProductsListPage";
import ProductDetailPage from "../features/products/ProductDetailPage";
import MaterialsLotsPage from "../features/materials/MaterialsLotsPage";
import BatchesListPage from "../features/batches/BatchesListPage";
import BatchDetailPage from "../features/batches/BatchDetailPage";
import DocumentsListPage from "../features/documents/DocumentsListPage";
import DocumentDetailPage from "../features/documents/DocumentDetailPage";
import SOPListPage from "../features/sops/SOPListPage";
import SOPDetailPage from "../features/sops/SOPDetailPage";
import MasterDataPage from "../features/masterData/MasterDataPage";
import NotificationsPage from "../features/governance/NotificationsPage";
import AuditLogPage from "../features/governance/AuditLogPage";

function DashboardRedirect() {
  const auth = useSelector((state) => state.auth);
  return <Navigate to={getDefaultHomeRoute(auth)} replace />;
}

function LandingRoute({ theme, setTheme }) {
  const navigate = useNavigate();
  const auth = useSelector((state) => state.auth);

  const handleSetAuthModal = (mode) => {
    if (!mode) return;
    if (String(mode).includes("register")) {
      navigate("/register");
    } else {
      navigate("/login");
    }
  };

  if (auth.user && auth.accessToken) {
    // Allow landing page view, or let user click Sign in -> goes to dashboard
  }

  return (
    <LandingPage
      theme={theme}
      setTheme={setTheme}
      authModal={null}
      setAuthModal={handleSetAuthModal}
      onAuthSuccess={() => navigate(getDefaultHomeRoute(auth))}
    />
  );
}

export default function AppRoutes({ theme, setTheme }) {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<LandingRoute theme={theme} setTheme={setTheme} />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/invite/:token" element={<InvitationAcceptPage />} />
      <Route path="/public/copilot" element={<CopilotIntakePage isPublic />} />
      <Route path="/public/track" element={<PublicTrackerPage isPublic />} />
      <Route path="/public/track/:complaintId" element={<PublicTrackerPage isPublic />} />

      {/* Authenticated AppShell Routes */}
      <Route
        element={
          <ProtectedRoute>
            <AppShell theme={theme} setTheme={setTheme} />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route
          path="/dashboard/qa"
          element={
            <ProtectedRoute permission="complaint.read">
              <QADashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/org"
          element={
            <ProtectedRoute anyPermissions={["org.manage", "membership.read"]}>
              <OrgAdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/production"
          element={
            <ProtectedRoute anyPermissions={["batch.read", "product.read", "execution.read"]}>
              <ProductionDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard/qc"
          element={
            <ProtectedRoute anyPermissions={["qc_result.read", "qc_def.manage"]}>
              <QCDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="/dashboard/customer" element={<CustomerDashboardPage />} />
        <Route path="/dashboard/chemist" element={<ChemistDashboardPage />} />

        {/* Complaints */}
        <Route path="/complaints/copilot" element={<CopilotIntakePage />} />
        <Route path="/complaints/new" element={<ManualComplaintPage />} />
        <Route
          path="/complaints"
          element={
            <ProtectedRoute permission="complaint.read">
              <ComplaintsListPage />
            </ProtectedRoute>
          }
        />
        <Route path="/complaints/:complaintId" element={<ComplaintWorkspacePage />} />
        <Route
          path="/email-intake"
          element={
            <ProtectedRoute anyPermissions={["email_intake.triage", "email_intake.admin"]}>
              <EmailIntakePage />
            </ProtectedRoute>
          }
        />
        <Route path="/track" element={<PublicTrackerPage />} />
        <Route path="/track/:complaintId" element={<PublicTrackerPage />} />

        {/* Investigations, Deviations & CAPA */}
        <Route
          path="/investigations"
          element={
            <ProtectedRoute permission="investigation.read">
              <InvestigationsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/investigations/:investigationId"
          element={
            <ProtectedRoute permission="investigation.read">
              <InvestigationWorkspacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/deviations"
          element={
            <ProtectedRoute permission="deviation.read">
              <DeviationsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/deviations/:deviationId"
          element={
            <ProtectedRoute permission="deviation.read">
              <DeviationDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/capas"
          element={
            <ProtectedRoute permission="capa.read">
              <CAPAListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/capas/:capaId"
          element={
            <ProtectedRoute permission="capa.read">
              <CAPADetailPage />
            </ProtectedRoute>
          }
        />

        {/* Products, Materials & Batches */}
        <Route
          path="/products"
          element={
            <ProtectedRoute permission="product.read">
              <ProductsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/products/:productId"
          element={
            <ProtectedRoute permission="product.read">
              <ProductDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/materials"
          element={
            <ProtectedRoute permission="material.read">
              <MaterialsLotsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/batches"
          element={
            <ProtectedRoute permission="batch.read">
              <BatchesListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/batches/:batchId"
          element={
            <ProtectedRoute permission="batch.read">
              <BatchDetailPage />
            </ProtectedRoute>
          }
        />

        {/* Documents, SOPs & Master Data */}
        <Route
          path="/documents"
          element={
            <ProtectedRoute permission="document.read">
              <DocumentsListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/documents/:documentId"
          element={
            <ProtectedRoute permission="document.read">
              <DocumentDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/sops"
          element={
            <ProtectedRoute permission="sop.read">
              <SOPListPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/sops/:sopId"
          element={
            <ProtectedRoute permission="sop.read">
              <SOPDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/master-data"
          element={
            <ProtectedRoute
              anyPermissions={[
                "master_data.read",
                "master_data.manage_tenant",
                "master_data.manage_global",
              ]}
              allowSuperAdmin
            >
              <MasterDataPage />
            </ProtectedRoute>
          }
        />

        {/* Governance & Notifications */}
        <Route
          path="/notifications"
          element={
            <ProtectedRoute permission="notification.read">
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/audit-log"
          element={
            <ProtectedRoute permission="audit.read">
              <AuditLogPage />
            </ProtectedRoute>
          }
        />

        {/* Organization & People */}
        <Route path="/onboarding" element={<OnboardingWizardPage />} />
        <Route
          path="/organization/members"
          element={
            <ProtectedRoute permission="membership.read">
              <MembersPage />
            </ProtectedRoute>
          }
        />

        {/* Platform Super Admin */}
        <Route
          path="/admin/unrouted"
          element={
            <ProtectedRoute platformRole="PLATFORM_SUPER_ADMIN">
              <UnroutedComplaintsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/org-review"
          element={
            <ProtectedRoute platformRole="PLATFORM_SUPER_ADMIN">
              <PlatformReviewPage />
            </ProtectedRoute>
          }
        />

        {/* Account */}
        <Route path="/profile" element={<ProfileMfaPage />} />
      </Route>

      {/* Legacy route redirects */}
      <Route path="/qa-dashboard" element={<Navigate to="/dashboard/qa" replace />} />
      <Route path="/organization-dashboard" element={<Navigate to="/dashboard/org" replace />} />
      <Route path="/manufacturer-dashboard" element={<Navigate to="/dashboard/production" replace />} />
      <Route path="/customer-dashboard" element={<Navigate to="/dashboard/customer" replace />} />
      <Route path="/chemist-dashboard" element={<Navigate to="/dashboard/chemist" replace />} />

      {/* 404 */}
      <Route
        path="*"
        element={
          <div className="qms-auth-shell">
            <div className="qms-card">
              <EmptyState
                icon="⌕"
                title="Page Not Found"
                description="The requested route does not exist in Ojasyn QMS."
                action={
                  <a href="/" className="qms-btn qms-btn-primary">
                    Return Home
                  </a>
                }
              />
            </div>
          </div>
        }
      />
    </Routes>
  );
}
