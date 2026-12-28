import { Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/layout/Layout';
import { RoleBasedRoute, RoleRedirect, type PortalRole } from './components/routing/RoleGuard';

import { LoginPage } from './pages/LoginPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AccessDeniedPage } from './pages/AccessDeniedPage';

import { Dashboard } from './pages/Dashboard';
import { AdminCustomerManagementPage } from './pages/admin/AdminCustomerManagementPage';
import { RegistrationPage } from './pages/RegistrationPage';
import { TripList } from './pages/TripList';
import { TripDetail } from './pages/TripDetail';
import { FlightMonitoring } from './pages/FlightMonitoring';
import { AgentActivity } from './pages/AgentActivity';
import { RiskAndProbabilityAnalytics } from './pages/RiskAndProbabilityAnalytics';
import { RecoveryPlanComparison } from './pages/RecoveryPlanComparison';
import { DecisionLedger } from './pages/DecisionLedger';
import { HumanApprovalCenter } from './pages/HumanApprovalCenter';
import { HybridWorkflowCenter } from './pages/HybridWorkflowCenter';
import { ResearchEvaluationCenter } from './pages/ResearchEvaluationCenter';
import { NotificationCenter } from './pages/NotificationCenter';
import { VerificationDashboard } from './pages/VerificationDashboard';
import { SystemHealth } from './pages/SystemHealth';
import { AccountSettingsPage } from './pages/AccountSettingsPage';

const ADMIN_ROLES: readonly PortalRole[] = ['ADMIN', 'APPROVER', 'OPERATOR', 'VIEWER'];

export function App() {
  return (
    <Routes>
      {/* Staff Authentication Routes (No Public Registration) */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/access-denied" element={<AccessDeniedPage />} />

      {/* Protected Enterprise Admin & Operations Portal (Port 5174) */}
      <Route
        element={
          <RoleBasedRoute allowedRoles={ADMIN_ROLES}>
            <AdminLayout />
          </RoleBasedRoute>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/customers" element={<AdminCustomerManagementPage defaultTab="customers" />} />
        <Route path="/travellers" element={<TripList />} />
        <Route path="/roles" element={<AdminCustomerManagementPage defaultTab="roles" />} />
        <Route path="/trips" element={<TripList />} />
        <Route path="/trips/:id" element={<TripDetail />} />
        <Route path="/register-itinerary" element={<RegistrationPage />} />
        <Route path="/flights" element={<FlightMonitoring />} />
        <Route path="/bookings" element={<AdminCustomerManagementPage defaultTab="bookings" />} />
        <Route path="/hotels" element={<RecoveryPlanComparison />} />
        <Route path="/rides" element={<RecoveryPlanComparison />} />
        <Route path="/meetings" element={<RecoveryPlanComparison />} />
        <Route path="/disruptions" element={<FlightMonitoring />} />
        <Route path="/agents" element={<AgentActivity />} />
        <Route path="/adk" element={<AgentActivity />} />
        <Route path="/ml" element={<RiskAndProbabilityAnalytics />} />
        <Route path="/recovery" element={<RecoveryPlanComparison />} />
        <Route path="/approvals" element={<HumanApprovalCenter />} />
        <Route path="/decisions" element={<DecisionLedger />} />
        <Route path="/event-queue" element={<HybridWorkflowCenter />} />
        <Route path="/hybrid-workflow" element={<HybridWorkflowCenter />} />
        <Route path="/evaluation" element={<ResearchEvaluationCenter />} />
        <Route path="/notifications" element={<NotificationCenter />} />
        <Route path="/verifiers" element={<VerificationDashboard />} />
        <Route path="/analytics" element={<SystemHealth />} />
        <Route path="/system" element={<SystemHealth />} />
        <Route path="/security" element={<HybridWorkflowCenter />} />
        <Route path="/audit" element={<DecisionLedger />} />
        <Route path="/reports" element={<ResearchEvaluationCenter />} />
        <Route path="/profile" element={<AccountSettingsPage />} />
        <Route path="/settings" element={<AccountSettingsPage />} />
      </Route>

      <Route path="*" element={<RoleRedirect />} />
    </Routes>
  );
}

export default App;
