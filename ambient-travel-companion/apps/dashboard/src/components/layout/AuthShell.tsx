import type { ReactNode } from 'react';
import { TravelBackdrop } from './TravelBackdrop';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0B1220] text-[#F1F5F9] flex items-center justify-center p-6 sm:p-10 relative">
      <TravelBackdrop variant="auth" />
      <div className="relative z-10 w-full max-w-md">{children}</div>
    </div>
  );
}
