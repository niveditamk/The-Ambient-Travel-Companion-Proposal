// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RoleBasedRoute } from '../components/routing/RoleGuard';
import { AccessDeniedPage } from '../pages/AccessDeniedPage';
import * as AuthCtx from '../contexts/AuthContext';

afterEach(() => {
  cleanup();
});

describe('Admin Portal Role-Based Access Guard RTL', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks TRAVELLER role from accessing Admin Dashboard routes with HTTP 403 Access Denied', () => {
    vi.spyOn(AuthCtx, 'useAuth').mockReturnValue({
      user: { id: 'usr-t1', email: 'ananya@example.com', name: 'Ananya', role: 'TRAVELLER' },
      loading: false,
      logoutNotice: null,
      setLogoutNotice: vi.fn(),
      setUser: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
      refreshSession: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <RoleBasedRoute allowedRoles={['ADMIN', 'APPROVER', 'OPERATOR', 'VIEWER']}>
                <div>Secret Admin Panel</div>
              </RoleBasedRoute>
            }
          />
          <Route path="/access-denied" element={<AccessDeniedPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText('Secret Admin Panel')).not.toBeInTheDocument();
    expect(screen.getByText(/unauthorized portal area/i)).toBeInTheDocument();
    expect(screen.getByText(/HTTP 403/i)).toBeInTheDocument();
  });
});
