import { NavLink, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  LayoutDashboard,
  PlusCircle,
  Plane,
  Radio,
  Activity,
  Scale,
  ShieldCheck,
  Bell,
  Cpu,
  GitCompare,
  Target,
  CheckSquare,
  LogOut,
  X,
  FlaskConical,
  GitBranch,
  Settings,
  Users,
} from 'lucide-react';
import { StatusIndicator } from '../ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';

export interface NavGroup {
  group: string;
  items: Array<{ label: string; path: string; icon: typeof LayoutDashboard }>;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    group: 'Operations',
    items: [
      { label: 'Admin Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Customers & Roles', path: '/customers', icon: Users },
      { label: 'Trip Management', path: '/trips', icon: Plane },
      { label: 'Flight Monitoring', path: '/flights', icon: Radio },
      { label: 'Register Itinerary', path: '/register-itinerary', icon: PlusCircle },
    ],
  },
  {
    group: 'AI & Decision Intelligence',
    items: [
      { label: 'Hybrid Workflow', path: '/hybrid-workflow', icon: GitBranch },
      { label: 'Research Evaluation', path: '/evaluation', icon: FlaskConical },
      { label: 'AI Agent Monitoring', path: '/agents', icon: Activity },
      { label: 'ML & Risk Models', path: '/ml', icon: Target },
      { label: 'Recovery & Bookings', path: '/recovery', icon: GitCompare },
    ],
  },
  {
    group: 'Governance & Audit',
    items: [
      { label: 'Approval Monitoring', path: '/approvals', icon: ShieldCheck },
      { label: 'Decision Ledger', path: '/decisions', icon: Scale },
      { label: 'Notifications', path: '/notifications', icon: Bell },
      { label: '14 Verifiers', path: '/verifiers', icon: CheckSquare },
    ],
  },
  {
    group: 'Administration',
    items: [
      { label: 'System & Health', path: '/analytics', icon: Cpu },
      { label: 'Security & Settings', path: '/settings', icon: Settings },
    ],
  },
];

export function AdminSidebar({
  mobileOpen,
  onClose,
}: Readonly<{
  mobileOpen: boolean;
  onClose: () => void;
}>) {
  return <Sidebar mobileOpen={mobileOpen} onClose={onClose} />;
}

export function Sidebar({
  mobileOpen,
  onClose,
}: Readonly<{
  mobileOpen: boolean;
  onClose: () => void;
}>) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    onClose();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#0B2239]/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={clsx(
          'w-64 h-screen fixed left-0 top-0 bg-[#F4E8FC] border-r border-[#E6D5F5] text-[#302B36] flex flex-col z-40 select-none transition-transform duration-200 ease-out',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Identity */}
        <div className="px-5 py-4 border-b border-[#E6D5F5] flex items-center justify-between gap-2 bg-white/70">
          <NavLink to="/dashboard" onClick={onClose} className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#762197] flex items-center justify-center shrink-0 shadow-sm">
              <Plane className="h-4.5 w-4.5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-base tracking-tight text-[#302B36]">ATC</span>
                <span className="text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded bg-white text-[#762197] border border-[#E6D5F5]">
                  ADMIN
                </span>
              </div>
              <p className="text-[10px] text-[#6B6275] truncate">
                Operations Control
              </p>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-md text-[#6B6275] hover:text-[#302B36] hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 px-3 py-3 space-y-3 overflow-y-auto">
          {NAV_GROUPS.map((section) => (
            <div key={section.group} className="space-y-0.5">
              <div className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#762197]/80">
                {section.group}
              </div>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/dashboard'}
                    onClick={onClose}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-100',
                        isActive
                          ? 'bg-[#762197] text-white shadow-sm'
                          : 'text-[#302B36]/85 hover:text-[#762197] hover:bg-white/80'
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className={clsx('h-4 w-4 shrink-0', isActive ? 'text-white' : 'text-[#762197]')} />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* System Status & Session Exit */}
        <div className="p-3.5 border-t border-[#E6D5F5] bg-white/80 space-y-2.5">
          <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white border border-[#E6D5F5]">
            <div className="flex items-center gap-2">
              <StatusIndicator status="active" pulse={false} size="sm" />
              <div>
                <div className="text-[11px] font-semibold text-[#302B36] leading-tight">Airspace Ops Ready</div>
                <div className="text-[10px] text-[#762197] font-mono">ADK + ML Connected</div>
              </div>
            </div>
            <span className="text-[10px] font-mono text-[#6B6275]">UTC</span>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-bold text-[#302B36] bg-[#FFBC12] hover:bg-[#ECA806] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
