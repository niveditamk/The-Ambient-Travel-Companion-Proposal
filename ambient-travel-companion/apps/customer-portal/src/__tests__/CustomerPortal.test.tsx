// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PublicHomePage } from '../pages/PublicHomePage';
import { CustomerLoginPage, CustomerRegisterPage } from '../pages/AuthPages';

afterEach(() => {
  cleanup();
});

vi.mock('../contexts/AuthContext', () => ({
  useCustomerAuth: () => ({
    user: null,
    loading: false,
    logoutNotice: null,
    setLogoutNotice: vi.fn(),
    setUser: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
  }),
  CustomerAuthProvider: ({ children }: { children: unknown }) => children,
}));

describe('Customer Portal Independent Website', () => {
  it('renders public flight homepage with warm ivory & marigold booking search without admin widgets', () => {
    render(
      <MemoryRouter>
        <PublicHomePage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Your Journey, Intelligently Managed/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Search Flights/i })).toBeTruthy();
    expect(screen.queryByText(/Admin Operations/i)).toBeNull();
    expect(screen.queryByText(/Research Evaluation/i)).toBeNull();
  });

  it('renders customer login and registration without an administrative role selector', () => {
    render(
      <MemoryRouter>
        <CustomerLoginPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Customer Travel Portal/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Customer Sign In/i })).toBeTruthy();
    cleanup();

    render(
      <MemoryRouter>
        <CustomerRegisterPage />
      </MemoryRouter>
    );
    expect(screen.getByText(/Customer Registration/i)).toBeTruthy();
    expect(screen.queryByRole('combobox', { name: /role/i })).toBeNull();
  });
});
