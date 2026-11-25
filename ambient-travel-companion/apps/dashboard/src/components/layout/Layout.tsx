import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';
import { TravelBackdrop } from './TravelBackdrop';

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const isAnalytics =
    pathname.includes('analytics') ||
    pathname.includes('agents') ||
    pathname.includes('decisions') ||
    pathname.includes('verification');

  return (
    <div className="min-h-screen bg-[#0B1220] text-[#F1F5F9] flex relative">
      <TravelBackdrop variant={isAnalytics ? 'analytics' : 'portal'} />
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="relative z-10 lg:pl-64 flex-1 flex flex-col min-w-0 min-h-screen">
        <Header onOpenMobileNav={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
