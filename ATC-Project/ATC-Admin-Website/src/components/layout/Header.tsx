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
  '/dashboard': { group: 'Operations', title: 'Admin Operations Dashboard' },
  '/customers': { group: 'Operations', title: 'Customers, Bookings & Role Governance' },
  '/register-itinerary': { group: 'Operations', title: 'Register Traveller & Multi-Leg Itinerary' },
  '/trips': { group: 'Operations', title: 'Trip & Boarding Pass Directory' },
  '/flights': { group: 'Operations', title: 'Flight Monitoring & Route Telemetry' },
  '/agents': { group: 'AI & Intelligence', title: 'AI Agent Operations & Google ADK' },
  '/ml': { group: 'AI & Intelligence', title: 'ML Prediction, Training & Model Evaluation' },
  '/recovery': { group: 'AI & Intelligence', title: 'Recovery Comparison, Bookings, Hotel & Ride Ops' },
  '/decisions': { group: 'Governance & Audit', title: 'Append-Only Decision Ledger' },
  '/approvals': { group: 'Governance & Audit', title: 'Human-in-the-Loop Approval Monitoring' },
  '/hybrid-workflow': { group: 'AI & Decision Intelligence', title: 'Hybrid Human-in-the-Loop & Automated Workflow' },
  '/evaluation': { group: 'AI & Decision Intelligence', title: 'Research Evaluation Centre (CPR · CFS · PLG · NRCD)' },
  '/notifications': { group: 'Governance & Audit', title: 'Flight Disruption Notification Management' },
  '/verifiers': { group: 'Governance & Audit', title: '14 Independent Verifiers Suite' },
  '/analytics': { group: 'Administration', title: 'System Health, Security & Reports' },
  '/security': { group: 'Administration', title: 'Security & Audit Governance' },
  '/audit': { group: 'Administration', title: 'Compliance & Audit Ledger' },
  '/settings': { group: 'Administration', title: 'Admin Profile & Security Settings' },
};

export function Header({ onOpenMobileNav }: Readonly<{ onOpenMobileNav?: () => void }>) {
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
    return ROUTE_TITLES[pathname] || { group: 'Operations', title: 'ATC Admin Operations' };
  }, [pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { pages: [], matchedTrips: [] };
    const pages = NAV_GROUPS.flatMap((g) => g.items).filter(
      (p) => p.label.toLowerCase().includes(q) || p.path.toLowerCase().includes(q)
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
      <header className="h-16 bg-white/95 backdrop-blur-sm border-b border-[#D8E5F2] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-[#D8E5F2] bg-[#EAF4FF] text-[#102A43] hover:bg-[#DCEBFF]"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#52677D]">
              <span>ATC</span>
              <ChevronRight className="h-3 w-3 text-[#52677D]" />
              <span className="truncate">{routeMeta.group}</span>
            </div>
            <h1 className="text-sm sm:text-base font-bold text-[#102A43] tracking-tight truncate">
              {routeMeta.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="relative hidden md:block w-64">
            <Search className="h-3.5 w-3.5 text-[#52677D] absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder="Jump to flight, route, or module..."
              aria-label="Global quick search"
              className="w-full rounded-lg border border-[#D8E5F2] bg-[#F3F8FD] pl-8 pr-3 py-1.5 text-xs text-[#102A43] placeholder-[#52677D] focus:outline-none focus:border-[#2563EB] focus:bg-white"
            />
            {searchFocused && searchQuery.trim().length > 0 && (
              <div className="absolute right-0 left-0 mt-1.5 rounded-lg border border-[#D8E5F2] bg-white shadow-xl p-1.5 z-50 text-xs space-y-1">
                {searchResults.matchedTrips.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onMouseDown={() => {
                      navigate(`/trips/${t.id}`);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left hover:bg-[#EAF4FF] text-[#102A43]"
                  >
                    <span className="truncate font-medium">{t.title}</span>
                    <span className="font-mono text-[10px] text-[#2563EB] shrink-0 ml-2">{t.route}</span>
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
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left hover:bg-[#EAF4FF] text-[#102A43]"
                  >
                    <span>{p.label}</span>
                    <span className="text-[10px] text-[#52677D] font-mono">{p.path}</span>
                  </button>
                ))}
                {searchResults.matchedTrips.length === 0 && searchResults.pages.length === 0 && (
                  <div className="px-2.5 py-2 text-[#52677D]">No matching trips or modules</div>
                )}
              </div>
            )}
          </div>

          <div className="hidden xl:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#EAF4FF] border border-[#D8E5F2]">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-[#1E40AF]">
              UTC {new Date().toISOString().slice(11, 16)}Z
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#EAF4FF] border border-[#D8E5F2]">
            <StatusIndicator status="active" pulse={false} size="sm" />
            <span className="text-[11px] font-mono font-semibold text-[#102A43]">SSE</span>
          </div>

          <Link
            to="/notifications"
            className="relative p-2 rounded-lg text-[#6B6275] hover:text-[#302B36] bg-[#FAF8FB] hover:bg-[#F4E8FC] border border-[#E6D5F5] transition-colors"
            title="Notification Center"
            aria-label="Open Notification Center"
          >
            <Bell className="h-4 w-4" />
            {notifCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#DC2626] text-[9px] font-mono font-bold text-white ring-2 ring-white">
                {notifCount}
              </span>
            )}
          </Link>

          <div className="relative pl-2 border-l border-[#D8E5F2]">
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="User profile menu"
              className="flex items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-[#EAF4FF] transition-colors"
            >
              <div className="h-8 w-8 rounded-lg bg-[#762197] flex items-center justify-center font-bold text-xs text-white">
                {initials || 'AT'}
              </div>
              <div className="hidden lg:block text-left">
                <div className="text-xs font-semibold text-[#302B36] leading-tight">
                  {user?.name || 'Authenticated User'}
                </div>
                <div className="text-[10px] text-[#762197] font-mono flex items-center gap-1">
                  <Shield className="h-2.5 w-2.5" /> {user?.role || 'SESSION'}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[#6B6275]" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-lg border border-[#E6D5F5] bg-white shadow-xl p-1.5 z-50 text-xs">
                <div className="px-2.5 py-2 border-b border-[#E6D5F5] mb-1">
                  <div className="font-semibold text-[#302B36] truncate">{user?.name}</div>
                  <div className="text-[11px] font-mono text-[#6B6275] truncate">{user?.email}</div>
                </div>
                <Link
                  to="/settings"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 px-2.5 py-2 rounded text-[#302B36] hover:bg-[#F4E8FC]"
                >
                  <KeyRound className="h-3.5 w-3.5 text-[#762197]" />
                  Account &amp; Password
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded text-[#DC2626] hover:bg-[#FEF2F2] text-left font-medium"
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
        <div className="fixed bottom-5 right-5 z-50 max-w-sm p-3.5 rounded-lg bg-white border border-[#2563EB] shadow-xl text-xs text-[#102A43]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono font-semibold text-[#2563EB] uppercase tracking-wider text-[10px]">
                Live {liveToast.channel} Dispatch
              </div>
              <div className="font-semibold text-[#102A43] mt-0.5">{liveToast.title}</div>
              <p className="text-[#52677D] mt-1 leading-snug">{liveToast.body}</p>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              aria-label="Close live notification"
              className="text-[#52677D] hover:text-[#102A43]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
