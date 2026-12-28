import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import type { AuthUser } from '../../services/api';

export type PortalRole = AuthUser['role'];

export function isAdminPortalRole(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'APPROVER' || role === 'OPERATOR' || role === 'VIEWER';
}

export function getPortalHomePath(role?: string | null): string {
  if (isAdminPortalRole(role)) return '/dashboard';
  return '/access-denied';
}

export function resolvePortalRedirect(role: string | undefined | null, fromPath?: string | null): string {
  if (!isAdminPortalRole(role)) return '/access-denied';
  if (!fromPath || fromPath === '/' || fromPath === '/login' || fromPath === '/access-denied') {
    return '/dashboard';
  }
  return fromPath;
}

export function RoleBasedRoute({
  allowedRoles,
  children,
}: Readonly<{ allowedRoles: readonly PortalRole[]; children: ReactNode }>) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8FB] flex items-center justify-center text-sm text-[#6B6275]">
        Verifying administrator session…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/access-denied" replace state={{ attemptedPath: location.pathname }} />;
  }
  return <>{children}</>;
}

export function RoleRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8FB] flex items-center justify-center text-sm text-[#6B6275]">
        Loading operations portal…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!isAdminPortalRole(user.role)) {
    return <Navigate to="/access-denied" replace />;
  }
  return <Navigate to="/dashboard" replace />;
}
