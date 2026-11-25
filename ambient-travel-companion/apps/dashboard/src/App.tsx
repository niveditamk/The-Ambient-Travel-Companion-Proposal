import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { Layout } from './components/layout/Layout';
import { Dashboard } from './pages/Dashboard';
import { RegistrationPage } from './pages/RegistrationPage';
import { TripList } from './pages/TripList';
import { TripDetail } from './pages/TripDetail';
import { FlightMonitoring } from './pages/FlightMonitoring';
import { AgentActivity } from './pages/AgentActivity';
import { ApprovalCenter } from './pages/ApprovalCenter';
import { DecisionLedger } from './pages/DecisionLedger';
import { NotificationCenter } from './pages/NotificationCenter';
import { RecoveryPlanComparison } from './pages/RecoveryPlanComparison';
import { RiskAndProbabilityAnalytics } from './pages/RiskAndProbabilityAnalytics';
import { VerificationDashboard } from './pages/VerificationDashboard';
import { SystemHealth } from './pages/SystemHealth';
import { HybridWorkflowCenter } from './pages/HybridWorkflowCenter';
import { ResearchEvaluationCenter } from './pages/ResearchEvaluationCenter';
import { LoginPage } from './pages/LoginPage';
import { UserSignupPage } from './pages/UserSignupPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { AccountSettingsPage } from './pages/AccountSettingsPage';
import { useAuth } from './contexts/AuthContext';

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1220] text-[#94A3B8] flex items-center justify-center text-sm font-mono">
        Verifying authenticated session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<UserSignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Protected Dashboard Portal */}
      <Route
        path="/"
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="register" element={<RegistrationPage />} />
        <Route path="trips" element={<TripList />} />
        <Route path="trips/:id" element={<TripDetail />} />
        <Route path="monitoring" element={<FlightMonitoring />} />
        <Route path="monitoring-page" element={<FlightMonitoring />} />
        <Route path="agents" element={<AgentActivity />} />
        <Route path="agent-activity-dashboard" element={<AgentActivity />} />
        <Route path="risk-probability-analytics" element={<RiskAndProbabilityAnalytics />} />
        <Route path="decisions" element={<DecisionLedger />} />
        <Route path="decision-ledger" element={<DecisionLedger />} />
        <Route path="recovery-plan-comparison" element={<RecoveryPlanComparison />} />
        <Route path="approvals" element={<ApprovalCenter />} />
        <Route path="human-approval-center" element={<ApprovalCenter />} />
        <Route path="hybrid-workflow" element={<HybridWorkflowCenter />} />
        <Route path="research-evaluation" element={<ResearchEvaluationCenter />} />
        <Route path="notifications" element={<NotificationCenter />} />
        <Route path="verification-dashboard" element={<VerificationDashboard />} />
        <Route path="system" element={<SystemHealth />} />
        <Route path="admin" element={<SystemHealth />} />
        <Route path="account" element={<AccountSettingsPage />} />
        <Route path="profile" element={<AccountSettingsPage />} />
        <Route path="settings" element={<AccountSettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default App;
