import { ShieldAlert, ArrowLeft, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, getPortalHomePath } from '../contexts/AuthContext';
import { isAdminPortalRole } from '../components/routing/RoleGuard';
import { Button } from '../components/ui/Button';

export function AccessDeniedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const canEnterAdmin = isAdminPortalRole(user?.role);
  const homePath = user && canEnterAdmin ? getPortalHomePath(user.role) : '/login';

  return (
    <div className="min-h-screen bg-[#FAF8FB] text-[#302B36] flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-2xl border border-[#E6D5F5] bg-white p-8 shadow-lg space-y-5 text-center">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-[#F4E8FC] text-[#762197] flex items-center justify-center">
          <ShieldAlert className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <div className="inline-block rounded-full bg-[#FFE5D5] px-3 py-1 text-xs font-bold text-[#762197]">
            HTTP 403 · Admin Access Denied
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Unauthorized Portal Area</h1>
          <p className="text-sm text-[#6B6275]">
            Your account role (<span className="font-semibold text-[#302B36]">{user?.role ?? 'GUEST'}</span>) is not authorized
            for the Administrative Operations Portal. Customers must use the Customer Travel Website.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          {canEnterAdmin && (
            <Button type="button" variant="primary" onClick={() => navigate(homePath, { replace: true })} leftIcon={<Home className="h-4 w-4" />}>
              Return to Admin Dashboard
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Sign Out to Staff Login
          </Button>
        </div>
      </div>
    </div>
  );
}
