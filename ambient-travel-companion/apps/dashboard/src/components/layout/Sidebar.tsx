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
  Compass,
  FlaskConical,
  GitBranch,
  Settings,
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
      { label: 'Executive Overview', path: '/', icon: LayoutDashboard },
      { label: 'Trip Directory', path: '/trips', icon: Plane },
      { label: 'Live Radar & GPS', path: '/monitoring', icon: Radio },
      { label: 'Register Itinerary', path: '/register', icon: PlusCircle },
    ],
  },
  {
    group: 'AI & Decision Intelligence',
    items: [
      { label: 'Hybrid Workflow', path: '/hybrid-workflow', icon: GitBranch },
      { label: 'Research Metrics', path: '/research-evaluation', icon: FlaskConical },
      { label: 'Agent Swarm', path: '/agents', icon: Activity },
      { label: 'Risk & ML Analytics', path: '/risk-probability-analytics', icon: Target },
      { label: 'Recovery & Ops', path: '/recovery-plan-comparison', icon: GitCompare },
    ],
  },
  {
    group: 'Governance & Audit',
    items: [
      { label: 'Approval Center', path: '/approvals', icon: ShieldCheck },
      { label: 'Decision Ledger', path: '/decisions', icon: Scale },
      { label: 'Notification Center', path: '/notifications', icon: Bell },
      { label: '14 Verifiers', path: '/verification-dashboard', icon: CheckSquare },
    ],
  },
  {
    group: 'Administration',
    items: [
      { label: 'System & Providers', path: '/system', icon: Cpu },
      { label: 'Account & Security', path: '/account', icon: Settings },
    ],
  },
];

export function Sidebar({
  mobileOpen,
  onClose,
}: {
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    onClose();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary navigation"
        className={clsx(
          'w-64 h-screen fixed left-0 top-0 bg-[#111E30]/95 border-r border-[#293B50] flex flex-col z-40 select-none transition-transform duration-200 ease-out',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Brand Identity */}
        <div className="px-5 py-4 border-b border-[#293B50] flex items-center justify-between gap-2">
          <NavLink to="/" onClick={onClose} className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-md bg-[#20C7B7]/15 border border-[#20C7B7]/40 flex items-center justify-center shrink-0">
              <Compass className="h-4.5 w-4.5 text-[#20C7B7]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-base tracking-tight text-[#F1F5F9]">ATC</span>
                <span className="text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded bg-[#16263A] text-[#20C7B7] border border-[#293B50]">
                  OPS 2.0
                </span>
              </div>
              <p className="text-[10px] text-[#94A3B8] truncate">
                Travel Disruption Intelligence
              </p>
            </div>
          </NavLink>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden p-1.5 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#16263A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Grouped Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((section) => (
            <div key={section.group} className="space-y-1">
              <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]/80">
                {section.group}
              </div>
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onClick={onClose}
                    className={({ isActive }) =>
                      clsx(
                        'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors duration-100',
                        isActive
                          ? 'bg-[#16263A] text-[#20C7B7] border-l-2 border-[#20C7B7]'
                          : 'text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#16263A]/60'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* System Status & Session Exit */}
        <div className="p-3.5 border-t border-[#293B50] bg-[#0E1928] space-y-2.5">
          <div className="flex items-center justify-between px-2.5 py-2 rounded-md bg-[#16263A] border border-[#293B50]">
            <div className="flex items-center gap-2">
              <StatusIndicator status="green" pulse={true} size="sm" />
              <div>
                <div className="text-[11px] font-semibold text-[#F1F5F9] leading-tight">Engine Ready</div>
                <div className="text-[10px] text-[#94A3B8] font-mono">ADK + ML v0.1.0</div>
              </div>
            </div>
            <span className="text-[10px] font-mono text-[#20C7B7]">LIVE</span>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs font-semibold text-rose-300 bg-rose-950/30 hover:bg-rose-900/50 border border-rose-800/40 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
