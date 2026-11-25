import { useEffect, useMemo, useState } from 'react';
import { Bell, ChevronDown, ChevronRight, KeyRound, LogOut, Menu, Search, Shield, X } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { StatusIndicator } from '../ui/StatusIndicator';
import { sseClient } from '../../services/sse';
import { api } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { NAV_GROUPS } from './Sidebar';
import { useTrips } from '../../hooks/useTrips';

const ROUTE_TITLES: Record<string, { group: string; title: string }> = {
  '/': { group: 'Operations', title: 'Executive Travel Intelligence Overview' },
  '/register': { group: 'Operations', title: 'Register Traveller & Multi-Leg Itinerary' },
  '/trips': { group: 'Operations', title: 'Trip & Itinerary Directory' },
  '/monitoring': { group: 'Operations', title: 'Live Flight Radar & GPS Telemetry' },
  '/monitoring-page': { group: 'Operations', title: 'Live Flight Radar & GPS Telemetry' },
  '/agents': { group: 'AI & Intelligence', title: 'Multi-Agent Swarm Execution Console' },
  '/agent-activity-dashboard': { group: 'AI & Intelligence', title: 'Multi-Agent Swarm Execution Console' },
  '/risk-probability-analytics': { group: 'AI & Intelligence', title: 'Risk, ML Prediction & Model Evaluation' },
  '/recovery-plan-comparison': { group: 'AI & Intelligence', title: 'Recovery Options, Calendar, Hotel & Ride Ops' },
  '/decisions': { group: 'Governance & Audit', title: 'Append-Only Decision Ledger' },
  '/decision-ledger': { group: 'Governance & Audit', title: 'Append-Only Decision Ledger' },
  '/approvals': { group: 'Governance & Audit', title: 'Human-in-the-Loop Approval Center' },
  '/human-approval-center': { group: 'Governance & Audit', title: 'Human-in-the-Loop Approval Center' },
  '/hybrid-workflow': { group: 'AI & Decision Intelligence', title: 'Hybrid Human-in-the-Loop & Automated Workflow' },
  '/research-evaluation': { group: 'AI & Decision Intelligence', title: 'Research Evaluation Center (CPR · CFS · PLG · NRCD)' },
  '/notifications': { group: 'Governance & Audit', title: '4-Step Notification & Reward Studio' },
  '/verification-dashboard': { group: 'Governance & Audit', title: '14 Independent Verifiers Suite' },
  '/system': { group: 'Administration', title: 'System Health & Live Providers' },
  '/account': { group: 'Administration', title: 'User Profile & Security Settings' },
};

export function Header({ onOpenMobileNav }: { onOpenMobileNav?: () => void }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { trips } = useTrips();

  const [notifCount, setNotifCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [liveToast, setLiveToast] = useState<{ title: string; body: string; channel: string } | null>(null);

  const routeMeta = useMemo(() => {
    if (pathname.startsWith('/trips/')) {
      return { group: 'Operations', title: `Itinerary Dossier · ${pathname.split('/')[2] || ''}` };
    }
    return ROUTE_TITLES[pathname] || { group: 'Operations', title: 'ATC Operations Workspace' };
  }, [pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { pages: [], matchedTrips: [] };
    const pages = NAV_GROUPS.flatMap((g) => g.items).filter((p) =>
      p.label.toLowerCase().includes(q) || p.path.toLowerCase().includes(q)
    );
    const matchedTrips = trips
      .filter(
        (t) =>
          t.id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.route.toLowerCase().includes(q) ||
          t.travellerName.toLowerCase().includes(q)
      )
      .slice(0, 4);
    return { pages: pages.slice(0, 4), matchedTrips };
  }, [searchQuery, trips]);

  useEffect(() => {
    api
      .getNotifications()
      .then((rows) => setNotifCount(rows.length))
      .catch(() => null);

    const unsub = sseClient.subscribe('notification-sent', (msg) => {
      setNotifCount((c) => c + 1);
      const d = msg.data ?? {};
      setLiveToast({
        title: String(d.subject || 'Flight Disruption Alert'),
        body: String(d.body || 'New itinerary notification delivered via SSE.'),
        channel: String(d.channel || 'IN_APP'),
      });
      setTimeout(() => setLiveToast(null), 6000);
    });
    return () => unsub();
  }, []);

  const initials = (user?.name || 'ATC')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <header className="h-16 bg-[#111E30]/95 backdrop-blur-sm border-b border-[#293B50] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
        {/* Left: Mobile drawer trigger + Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-md border border-[#293B50] bg-[#16263A] text-[#F1F5F9] hover:bg-[#192B40]"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#94A3B8]">
              <span>ATC</span>
              <ChevronRight className="h-3 w-3 text-[#293B50]" />
              <span className="truncate">{routeMeta.group}</span>
            </div>
            <h1 className="text-sm sm:text-base font-semibold text-[#F1F5F9] tracking-tight truncate">
              {routeMeta.title}
            </h1>
          </div>
        </div>

        {/* Right: Quick Search + Telemetry + Notifications + Profile */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Global Quick Search */}
          <div className="relative hidden md:block w-64">
            <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder="Jump to trip, route, or module..."
              aria-label="Global quick search"
              className="w-full rounded-md border border-[#293B50] bg-[#16263A] pl-8 pr-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#20C7B7]"
            />
            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute right-0 left-0 mt-1.5 rounded-md border border-[#293B50] bg-[#192B40] shadow-2xl p-1.5 z-50 text-xs space-y-1">
                {searchResults.matchedTrips.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onMouseDown={() => {
                      navigate(`/trips/${t.id}`);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left hover:bg-[#16263A] text-[#F1F5F9]"
                  >
                    <span className="truncate font-medium">{t.title}</span>
                    <span className="font-mono text-[10px] text-[#20C7B7] shrink-0 ml-2">{t.route}</span>
                  </button>
                ))}
                {searchResults.pages.map((p) => (
                  <button
                    key={p.path}
                    type="button"
                    onMouseDown={() => {
                      navigate(p.path);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left hover:bg-[#16263A] text-[#F1F5F9]"
                  >
                    <span>{p.label}</span>
                    <span className="text-[10px] text-[#94A3B8] font-mono">{p.path}</span>
                  </button>
                ))}
                {searchResults.matchedTrips.length === 0 && searchResults.pages.length === 0 && (
                  <div className="px-2.5 py-2 text-[#94A3B8]">No matching trips or modules</div>
                )}
              </div>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#16263A] border border-[#293B50]">
            <StatusIndicator status="green" pulse={true} size="sm" />
            <span className="text-[11px] font-mono text-[#F1F5F9]">SSE</span>
          </div>

          <Link
            to="/notifications"
            className="relative p-2 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] bg-[#16263A] hover:bg-[#192B40] border border-[#293B50] transition-colors"
            title="Notification Center"
            aria-label="Open Notification Center"
          >
            <Bell className="h-4 w-4" />
            {notifCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-600 text-[9px] font-mono font-bold text-white ring-2 ring-[#111E30]">
                {notifCount}
              </span>
            )}
          </Link>

          <div className="relative pl-2 border-l border-[#293B50]">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="User profile menu"
              className="flex items-center gap-2.5 rounded-md px-2 py-1 hover:bg-[#16263A] transition-colors"
            >
              <div className="h-8 w-8 rounded-md bg-[#20C7B7] flex items-center justify-center font-bold text-xs text-[#0B1220]">
                {initials || 'AT'}
              </div>
              <div className="hidden lg:block text-left">
                <div className="text-xs font-semibold text-[#F1F5F9] leading-tight">
                  {user?.name || 'Authenticated User'}
                </div>
                <div className="text-[10px] text-[#55A9FF] font-mono flex items-center gap-1">
                  <Shield className="h-2.5 w-2.5" /> {user?.role || 'SESSION'}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[#94A3B8]" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-md border border-[#293B50] bg-[#192B40] shadow-2xl p-1.5 z-50 text-xs">
                <div className="px-2.5 py-2 border-b border-[#293B50] mb-1">
                  <div className="font-semibold text-[#F1F5F9] truncate">{user?.name}</div>
                  <div className="text-[11px] font-mono text-[#94A3B8] truncate">{user?.email}</div>
                </div>
                <Link
                  to="/account"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-2 rounded text-[#F1F5F9] hover:bg-[#16263A]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#20C7B7]" />
                  Account &amp; Password
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-rose-300 hover:bg-rose-950/50 text-left"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {liveToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm p-3.5 rounded-md bg-[#192B40] border border-[#20C7B7]/60 shadow-2xl text-xs text-[#F1F5F9]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono font-semibold text-[#20C7B7] uppercase tracking-wider text-[10px]">
                Live {liveToast.channel} Dispatch
              </div>
              <div className="font-semibold text-white mt-0.5">{liveToast.title}</div>
              <p className="text-[#94A3B8] mt-1 leading-snug">{liveToast.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Close live notification"
              className="text-[#94A3B8] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
