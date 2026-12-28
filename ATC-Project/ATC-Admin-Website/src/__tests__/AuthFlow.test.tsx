// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { LoginPage } from '../pages/LoginPage';
import { Header } from '../components/layout/Header';
import { api } from '../services/api';

afterEach(() => {
  cleanup();
});

function ProtectedAdminStub() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div>Checking session...</div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return (
    <div>
      <Header />
      <main data-testid="admin-protected-dashboard">Protected Admin Operations Workspace</main>
    </div>
  );
}

describe('Admin Portal Authentication, Staff Guard & Logout RTL Suite', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated visitors to /login, hides registration links, toggles password, logs in staff, and logs out', async () => {
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('Unauthorized'));
    const loginSpy = vi
      .spyOn(api, 'login')
      .mockRejectedValueOnce(new Error('Invalid administrator credentials.'))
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
            <Route path="/" element={<ProtectedAdminStub />} />
            <Route path="/dashboard" element={<ProtectedAdminStub />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    const emailInput = await screen.findByLabelText(/email address/i);
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument();

    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput.type).toBe('text');

    fireEvent.change(emailInput, { target: { value: 'approver@acme.com' } });
    fireEvent.change(passwordInput, { target: { value: 'wrong-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/invalid administrator credentials/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /remember me/i }));
    fireEvent.change(passwordInput, { target: { value: 'atc-approver-2026' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenLastCalledWith('approver@acme.com', 'atc-approver-2026', true);
    });

    expect(await screen.findByTestId('admin-protected-dashboard')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /user profile menu/i }));
    fireEvent.click(screen.getByRole('button', { name: /logout/i }));

    expect(await screen.findByText(/you have been logged out securely/i)).toBeInTheDocument();
  });

  it('denies TRAVELLER/CUSTOMER role on Admin Portal Login and routes to /access-denied', async () => {
    vi.spyOn(api, 'getMe').mockRejectedValue(new Error('Unauthorized'));
    vi.spyOn(api, 'login').mockResolvedValue({
      token: 'tok-trav',
      expiresAt: Date.now() + 3600_000,
      user: { id: 'u-t', email: 'sarah@acme.com', name: 'Sarah Chen', role: 'TRAVELLER' },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/access-denied" element={<div data-testid="admin-denied">HTTP 403 Admin Access Denied</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText(/email address/i), { target: { value: 'sarah@acme.com' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByTestId('admin-denied')).toBeInTheDocument();
  });
});
