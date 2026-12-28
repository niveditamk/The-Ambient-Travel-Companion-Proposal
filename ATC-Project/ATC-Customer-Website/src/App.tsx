import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { CustomerAuthProvider } from './contexts/AuthContext';
import { CustomerLayout } from './layouts/CustomerLayout';
import { CustomerGuard } from './components/CustomerGuard';
import { PublicHomePage } from './pages/PublicHomePage';
import {
  CustomerForgotPasswordPage,
  CustomerLoginPage,
  CustomerRegisterPage,
  CustomerResetPasswordPage,
  CustomerVerifyEmailPage,
} from './pages/AuthPages';
import { BookingFlowPage } from './pages/BookingFlowPage';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import {
  CustomerApprovalsPage,
  CustomerAssistantPage,
  CustomerBookingsPage,
  CustomerExpensesPage,
  CustomerFlightTrackingPage,
  CustomerHotelsPage,
  CustomerInfoPage,
  CustomerMeetingsPage,
  CustomerNotificationsPage,
  CustomerPreferencesPage,
  CustomerProfileSettingsPage,
  CustomerRidesPage,
  CustomerTripsPage,
} from './pages/CustomerPortalPages';

export function App() {
  return (
    <CustomerAuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<CustomerLoginPage />} />
          <Route path="/register" element={<CustomerRegisterPage />} />
          <Route path="/forgot-password" element={<CustomerForgotPasswordPage />} />
          <Route path="/reset-password" element={<CustomerResetPasswordPage />} />
          <Route path="/verify-email" element={<CustomerVerifyEmailPage />} />

          <Route element={<CustomerLayout />}>
            <Route path="/" element={<PublicHomePage />} />
            <Route path="/flights" element={<BookingFlowPage />} />
            <Route path="/about" element={<CustomerInfoPage section="about" />} />
            <Route path="/contact" element={<CustomerInfoPage section="contact" />} />
            <Route path="/help" element={<CustomerInfoPage section="help" />} />

            {/* Authenticated Personal Traveller Routes */}
            <Route path="/dashboard" element={<CustomerGuard><CustomerDashboardPage /></CustomerGuard>} />
            <Route path="/trips" element={<CustomerGuard><CustomerTripsPage /></CustomerGuard>} />
            <Route path="/trips/:id" element={<CustomerGuard><CustomerTripsPage /></CustomerGuard>} />
            <Route path="/history" element={<CustomerGuard><CustomerTripsPage historyOnly /></CustomerGuard>} />
            <Route path="/bookings" element={<CustomerGuard><CustomerBookingsPage /></CustomerGuard>} />
            <Route path="/status" element={<CustomerGuard><CustomerFlightTrackingPage /></CustomerGuard>} />
            <Route path="/tracking" element={<CustomerGuard><CustomerFlightTrackingPage /></CustomerGuard>} />
            <Route path="/hotels" element={<CustomerGuard><CustomerHotelsPage /></CustomerGuard>} />
            <Route path="/rides" element={<CustomerGuard><CustomerRidesPage /></CustomerGuard>} />
            <Route path="/meetings" element={<CustomerGuard><CustomerMeetingsPage /></CustomerGuard>} />
            <Route path="/assistant" element={<CustomerGuard><CustomerAssistantPage /></CustomerGuard>} />
            <Route path="/disruptions" element={<CustomerGuard><CustomerApprovalsPage view="disruptions" /></CustomerGuard>} />
            <Route path="/rescheduling" element={<CustomerGuard><CustomerApprovalsPage view="rescheduling" /></CustomerGuard>} />
            <Route path="/approvals" element={<CustomerGuard><CustomerApprovalsPage view="approvals" /></CustomerGuard>} />
            <Route path="/notifications" element={<CustomerGuard><CustomerNotificationsPage /></CustomerGuard>} />
            <Route path="/expenses" element={<CustomerGuard><CustomerExpensesPage /></CustomerGuard>} />
            <Route path="/preferences" element={<CustomerGuard><CustomerPreferencesPage /></CustomerGuard>} />
            <Route path="/profile" element={<CustomerGuard><CustomerProfileSettingsPage /></CustomerGuard>} />
            <Route path="/settings" element={<CustomerGuard><CustomerProfileSettingsPage /></CustomerGuard>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </CustomerAuthProvider>
  );
}

export default App;
