// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { UserSignupPage } from '../pages/UserSignupPage';
import { Header } from '../components/layout/Header';
import { api } from '../services/api';

afterEach(() => {
  cleanup();
});

function ProtectedDashboardStub() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div>Checking session...</div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return (
    <div>
      <Header />
      <main data-testid="protected-dashboard">Protected Executive Workspace</main>
    </div>
  );
}

describe('Dashboard Authentication, Protection & Logout RTL Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated visitors to /login, toggles password, handles error and logs in with rememberMe', async () => {
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('Unauthorized'));
    const loginSpy = vi
      .spyOn(api, 'login')
      .mockRejectedValueOnce(new Error('Invalid email or password'))
      .mockResolvedValueOnce({
        token: 'tok-123',
        expiresAt: Date.now() + 3600_000,
        user: { id: 'u-1', email: 'approver@acme.com', name: 'Executive Approver', role: 'APPROVER' },
      });
    vi.spyOn(api, 'logout').mockResolvedValue(undefined);

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<ProtectedDashboardStub />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    const emailInput = await screen.findByLabelText(/email address/i);
    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    // Toggle Show password
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput.type).toBe('text');

    fireEvent.change(emailInput, { target: { value: 'approver@acme.com' } });
    fireEvent.change(passwordInput, { target: { value: 'wrong-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument();

    // Check Remember me and login cleanly
    const rememberCheckbox = screen.getByRole('checkbox', { name: /remember me/i });
    fireEvent.click(rememberCheckbox);
    fireEvent.change(passwordInput, { target: { value: 'atc-approver-2026' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenLastCalledWith('approver@acme.com', 'atc-approver-2026', true);
    });

    expect(await screen.findByTestId('protected-dashboard')).toBeInTheDocument();

    // Open profile menu in Header and Logout
    fireEvent.click(screen.getByRole('button', { name: /user profile menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /logout/i }));

    expect(await screen.findByText(/you have been logged out securely/i)).toBeInTheDocument();
  });

  it('validates registration form password match and registers new user', async () => {
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('Unauthorized'));
    const registerSpy = vi.spyOn(api, 'registerUser').mockResolvedValue({
      message: 'Account registered successfully.',
      user: { id: 'u-2', email: 'sarah@acme.com', name: 'Sarah Chen', role: 'TRAVELLER' },
    });

    render(
      <MemoryRouter initialEntries={['/signup']}>
        <AuthProvider>
          <Routes>
            <Route path="/signup" element={<UserSignupPage />} />
            <Route path="/login" element={<LoginPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText(/full name/i), { target: { value: 'Sarah Chen' } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'sarah@acme.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'secret123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'mismatch' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'secret123' } });
    fireEvent.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(registerSpy).toHaveBeenCalledWith(
        expect.objectContaining({ fullName: 'Sarah Chen', email: 'sarah@acme.com' })
      );
    });

    expect(await screen.findByText(/registration complete/i)).toBeInTheDocument();
  });
});
