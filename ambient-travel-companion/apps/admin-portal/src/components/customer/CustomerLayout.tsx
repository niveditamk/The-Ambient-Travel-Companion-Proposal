import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  Bell,
  Briefcase,
  ChevronDown,
  Compass,
  CreditCard,
  HelpCircle,
  History,
  Hotel,
  LogOut,
  Menu,
  MessageSquareHeart,
  Plane,
  Radio,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
  Car,
  AlertCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const PRIMARY_LINKS = [
  { label: 'Home', path: '/customer/dashboard', icon: Compass },
  { label: 'My Trips', path: '/customer/trips', icon: Plane },
  { label: 'My Flights', path: '/customer/flights', icon: Ticket },
  { label: 'Flight Tracking', path: '/customer/tracking', icon: Radio },
  { label: 'AI Assistant', path: '/customer/assistant', icon: Sparkles },
  { label: 'My Approvals', path: '/customer/approvals', icon: ShieldCheck },
];

const SERVICES_MENU = [
  { label: 'My Bookings', path: '/customer/bookings', icon: Ticket },
  { label: 'My Meetings', path: '/customer/meetings', icon: Briefcase },
  { label: 'Hotels', path: '/customer/hotels', icon: Hotel },
  { label: 'Airport Transfers', path: '/customer/rides', icon: Car },
  { label: 'Disruption Alerts', path: '/customer/disruptions', icon: AlertCircle },
  { label: 'Rescheduling & Alternatives', path: '/customer/recovery', icon: RefreshCw },
  { label: 'My Expenses', path: '/customer/expenses', icon: CreditCard },
  { label: 'Travel History', path: '/customer/history', icon: History },
];

export function CustomerNavbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [servicesOpen, setServicesOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = (user?.name || 'Traveller')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const handleLogout = async () => {
    setProfileOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#FFE5D5] shadow-xs">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Airline Customer Brand */}
        <Link to="/customer/dashboard" className="flex items-center gap-3 shrink-0">
          <div className="h-9 w-9 rounded-xl bg-[#FFBC12] flex items-center justify-center shadow-xs">
            <Plane className="h-4.5 w-4.5 text-[#302B36]" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-base tracking-tight text-[#302B36]">ATC</span>
              <span className="rounded-full bg-[#F4E8FC] text-[#762197] px-2 py-0.5 text-[10px] font-semibold">
                Travel Companion
              </span>
            </div>
            <p className="text-[10px] text-[#6D6575] hidden sm:block">Personal Aviation Care</p>
          </div>
        </Link>

        {/* Horizontal Primary Nav */}
        <nav aria-label="Customer portal navigation" className="hidden lg:flex items-center gap-1">
          {PRIMARY_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  clsx(
                    'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors',
                    isActive
                      ? 'bg-[#F4E8FC] text-[#762197]'
                      : 'text-[#302B36]/80 hover:text-[#762197] hover:bg-[#FFF9F1]'
                  )
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          {/* Travel Services Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setServicesOpen((o) => !o);
                setProfileOpen(false);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-[#302B36]/80 hover:text-[#762197] hover:bg-[#FFF9F1]"
            >
              <span>Travel Services</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {servicesOpen && (
              <div className="absolute left-0 mt-2 w-60 rounded-xl bg-white border border-[#FFE5D5] shadow-xl p-1.5 z-50">
                {SERVICES_MENU.map((srv) => {
                  const Icon = srv.icon;
                  return (
                    <Link
                      key={srv.path}
                      to={srv.path}
                      onClick={() => setServicesOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#302B36] hover:bg-[#FFF9F1] hover:text-[#762197]"
                    >
                      <Icon className="h-3.5 w-3.5 text-[#762197]" />
                      <span>{srv.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          <Link
            to="/customer/notifications"
            aria-label="Customer notifications"
            className="p-2 rounded-lg bg-[#FFF9F1] border border-[#FFE5D5] text-[#302B36] hover:bg-[#FFE5D5] transition-colors"
          >
            <Bell className="h-4 w-4 text-[#762197]" />
          </Link>

          <Link
            to="/customer/help"
            aria-label="Help and support"
            className="hidden sm:inline-flex p-2 rounded-lg bg-[#FFF9F1] border border-[#FFE5D5] text-[#302B36] hover:bg-[#FFE5D5] transition-colors"
          >
            <HelpCircle className="h-4 w-4 text-[#762197]" />
          </Link>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((o) => !o);
                setServicesOpen(false);
              }}
              className="flex items-center gap-2 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2.5 py-1.5 hover:bg-[#FFE5D5]/50 transition-colors"
            >
              <div className="h-7 w-7 rounded-lg bg-[#762197] text-white text-xs font-bold flex items-center justify-center">
                {initials || 'TR'}
              </div>
              <div className="hidden md:block text-left">
                <div className="text-xs font-semibold text-[#302B36] leading-tight">{user?.name || 'Traveller'}</div>
                <div className="text-[10px] font-medium text-[#762197]">Customer Portal</div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-[#302B36]/70" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-[#FFE5D5] shadow-xl p-1.5 z-50 text-xs">
                <div className="px-3 py-2 border-b border-[#FFE5D5] mb-1">
                  <div className="font-semibold text-[#302B36] truncate">{user?.name}</div>
                  <div className="text-[11px] text-[#6D6575] truncate">{user?.email}</div>
                </div>
                <Link
                  to="/customer/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#302B36] hover:bg-[#FFF9F1]"
                >
                  <User className="h-3.5 w-3.5 text-[#762197]" />
                  My Profile
                </Link>
                <Link
                  to="/customer/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#302B36] hover:bg-[#FFF9F1]"
                >
                  <Settings className="h-3.5 w-3.5 text-[#762197]" />
                  Travel Preferences &amp; Settings
                </Link>
                <Link
                  to="/customer/help"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#302B36] hover:bg-[#FFF9F1]"
                >
                  <MessageSquareHeart className="h-3.5 w-3.5 text-[#762197]" />
                  Help &amp; Support
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#762197] font-semibold hover:bg-[#FFE5D5] text-left mt-1"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Logout
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle customer navigation menu"
            className="lg:hidden p-2 rounded-lg border border-[#FFE5D5] bg-[#FFF9F1] text-[#302B36]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#FFE5D5] bg-white px-4 py-3 space-y-1">
          {[...PRIMARY_LINKS, ...SERVICES_MENU].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold',
                    isActive ? 'bg-[#F4E8FC] text-[#762197]' : 'text-[#302B36] hover:bg-[#FFF9F1]'
                  )
                }
              >
                <Icon className="h-4 w-4 text-[#762197]" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#762197] bg-[#FFE5D5]/50 mt-2"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      )}
    </header>
  );
}

export function CustomerLayout() {
  return (
    <div className="min-h-screen bg-[#FFF9F1] text-[#302B36] flex flex-col">
      <CustomerNavbar />
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <Outlet />
      </main>
    </div>
  );
}
