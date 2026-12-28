import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import {
  Bell,
  ChevronDown,
  HelpCircle,
  LogOut,
  Menu,
  Plane,
  Settings,
  User,
  X,
} from 'lucide-react';
import { useCustomerAuth } from '../contexts/AuthContext';

const PUBLIC_NAV = [
  { label: 'Home', path: '/' },
  { label: 'Flights', path: '/flights' },
  { label: 'Hotels', path: '/hotels' },
  { label: 'Manage Booking', path: '/bookings' },
  { label: 'Flight Status', path: '/status' },
  { label: 'AI Travel Assistant', path: '/assistant' },
  { label: 'About Us', path: '/about' },
  { label: 'Contact Us', path: '/contact' },
];

const CUSTOMER_SERVICES = [
  { label: 'Customer Dashboard', path: '/dashboard' },
  { label: 'My Trips & Builder', path: '/trips' },
  { label: 'Live Flight Tracking', path: '/tracking' },
  { label: 'My Meetings & Calendar', path: '/meetings' },
  { label: 'Airport Transfers', path: '/rides' },
  { label: 'Disruption Alerts', path: '/disruptions' },
  { label: 'Alternative Flights & Rescheduling', path: '/rescheduling' },
  { label: 'Human Approval Centre', path: '/approvals' },
  { label: 'Travel Expenses', path: '/expenses' },
  { label: 'Travel History', path: '/history' },
  { label: 'Automation Preferences', path: '/preferences' },
];

export function CustomerNavbar() {
  const { user, logout } = useCustomerAuth();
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
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <div className="h-9 w-9 rounded-xl bg-[#FFBC12] flex items-center justify-center shadow-xs">
            <Plane className="h-4.5 w-4.5 text-[#302B36]" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight text-[#302B36]">ATC</div>
            <div className="text-[10px] font-medium text-[#762197] -mt-0.5 hidden sm:block">
              Ambient Travel Companion
            </div>
          </div>
        </Link>

        {/* Horizontal White Navigation */}
        <nav aria-label="Customer website navigation" className="hidden xl:flex items-center gap-1">
          {PUBLIC_NAV.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                clsx(
                  'px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap',
                  isActive
                    ? 'bg-[#F4E8FC] text-[#762197]'
                    : 'text-[#302B36]/85 hover:text-[#762197] hover:bg-[#FFF9F1]'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}

          {user && (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setServicesOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#762197] bg-[#F4E8FC]/70 hover:bg-[#F4E8FC]"
              >
                <span>My Portal</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {servicesOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white border border-[#FFE5D5] shadow-xl p-1.5 z-50">
                  {CUSTOMER_SERVICES.map((srv) => (
                    <Link
                      key={srv.path}
                      to={srv.path}
                      onClick={() => setServicesOpen(false)}
                      className="block px-3 py-2 rounded-lg text-xs font-medium text-[#302B36] hover:bg-[#FFF9F1] hover:text-[#762197]"
                    >
                      {srv.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Auth / Profile Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {!user ? (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#762197] border border-[#FFE5D5] hover:bg-[#F4E8FC]/50 transition-colors"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#302B36] bg-[#FFBC12] hover:bg-[#ECA806] transition-colors"
              >
                Register
              </Link>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/notifications"
                aria-label="Customer notifications"
                className="p-2 rounded-lg bg-[#FFF9F1] border border-[#FFE5D5] hover:bg-[#FFE5D5]/50"
              >
                <Bell className="h-4 w-4 text-[#762197]" />
              </Link>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setServicesOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-2.5 py-1.5"
                >
                  <div className="h-7 w-7 rounded-lg bg-[#762197] text-white text-xs font-bold flex items-center justify-center">
                    {initials || 'TR'}
                  </div>
                  <div className="hidden md:block text-left">
                    <div className="text-xs font-semibold text-[#302B36] leading-tight">{user.name}</div>
                    <div className="text-[10px] font-medium text-[#762197]">Traveller</div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-[#302B36]/70" />
                </button>
                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-[#FFE5D5] shadow-xl p-1.5 z-50 text-xs">
                    <Link
                      to="/dashboard"
                      onClick={() => setProfileOpen(false)}
                      className="block px-3 py-2 rounded-lg font-bold text-[#762197] hover:bg-[#FFF9F1]"
                    >
                      My Travel Dashboard
                    </Link>
                    <Link
                      to="/profile"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#302B36] hover:bg-[#FFF9F1]"
                    >
                      <User className="h-3.5 w-3.5 text-[#762197]" /> My Profile
                    </Link>
                    <Link
                      to="/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#302B36] hover:bg-[#FFF9F1]"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#762197]" /> Settings &amp; Preferences
                    </Link>
                    <Link
                      to="/help"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-lg text-[#302B36] hover:bg-[#FFF9F1]"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-[#762197]" /> Help &amp; Support
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#762197] font-bold hover:bg-[#FFE5D5] text-left mt-1"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Logout
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="xl:hidden p-2 rounded-lg border border-[#FFE5D5] bg-[#FFF9F1] text-[#302B36]"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="xl:hidden border-t border-[#FFE5D5] bg-white px-4 py-3 space-y-1">
          {PUBLIC_NAV.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-xs font-semibold text-[#302B36] hover:bg-[#FFF9F1]"
            >
              {item.label}
            </NavLink>
          ))}
          {!user ? (
            <div className="flex gap-2 pt-2">
              <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg border border-[#FFE5D5] text-xs font-bold text-[#762197]">
                Login
              </Link>
              <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1 text-center py-2 rounded-lg bg-[#FFBC12] text-xs font-bold text-[#302B36]">
                Register
              </Link>
            </div>
          ) : (
            <>
              <div className="pt-2 border-t border-[#FFE5D5] text-[10px] font-bold uppercase text-[#762197] px-3">
                Personal Travel Care
              </div>
              {CUSTOMER_SERVICES.map((srv) => (
                <NavLink
                  key={srv.path}
                  to={srv.path}
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-1.5 rounded-lg text-xs text-[#302B36] hover:bg-[#FFF9F1]"
                >
                  {srv.label}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold text-[#762197] bg-[#FFE5D5]/50 mt-2"
              >
                Logout
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}

export function CustomerLayout() {
  return (
    <div className="min-h-screen bg-[#FFF9F1] text-[#302B36] flex flex-col">
      <CustomerNavbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-[#FFE5D5] bg-white py-8 px-4 sm:px-6 text-xs text-[#6B6275]">
        <div className="max-w-[1380px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-semibold text-[#302B36]">
            <Plane className="h-4 w-4 text-[#762197]" />
            Ambient Travel Companion · Personal Aviation Care
          </div>
          <div className="flex flex-wrap gap-4">
            <Link to="/about" className="hover:text-[#762197]">About Us</Link>
            <Link to="/contact" className="hover:text-[#762197]">Contact &amp; Support</Link>
            <Link to="/help" className="hover:text-[#762197]">Help &amp; FAQ</Link>
            <span>Privacy Policy · Terms of Service (Sandbox Environment)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
