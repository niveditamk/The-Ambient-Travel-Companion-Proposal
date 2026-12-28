import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Plane } from 'lucide-react';
import { useCustomerAuth } from '../contexts/AuthContext';

export function CustomerGuard({ children }: Readonly<{ children: ReactNode }>) {
  const { user, loading } = useCustomerAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#FFF9F1] text-[#302B36]">
        <div className="flex items-center gap-3 rounded-2xl border border-[#FFE5D5] bg-white px-5 py-3 shadow-xs">
          <Plane className="h-4 w-4 text-[#762197] animate-pulse" />
          <span className="text-sm font-semibold">Loading your personal travel desk...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(from)}`} replace />;
  }

  if (user.role !== 'TRAVELLER' && user.role !== 'CUSTOMER') {
    return (
      <div className="max-w-lg mx-auto my-12 rounded-2xl border border-[#FFE5D5] bg-white p-8 text-center shadow-xs">
        <h1 className="text-xl font-bold text-[#302B36]">Customer Portal Only</h1>
        <p className="text-sm text-[#6B6275] mt-2">
          This account belongs to an operations administrator role. Please sign in through the Admin Operations Website or use a personal traveller account.
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
