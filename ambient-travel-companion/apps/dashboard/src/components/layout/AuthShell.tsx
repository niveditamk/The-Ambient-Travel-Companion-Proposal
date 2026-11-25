import type { ReactNode } from 'react';
import { Compass, ShieldCheck, Activity, Plane } from 'lucide-react';
import { TravelBackdrop } from './TravelBackdrop';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#0B1220] text-[#F1F5F9] grid lg:grid-cols-12 relative">
      <TravelBackdrop variant="auth" />

      {/* Left Architectural Operations Panel (Desktop) */}
      <div className="relative z-10 hidden lg:flex lg:col-span-5 bg-[#111E30]/90 border-r border-[#293B50] p-10 flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-md bg-[#20C7B7]/15 border border-[#20C7B7]/40 flex items-center justify-center">
            <Compass className="h-5 w-5 text-[#20C7B7]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight text-[#F1F5F9]">ATC</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#16263A] text-[#20C7B7] border border-[#293B50]">
                ENTERPRISE
              </span>
            </div>
            <p className="text-[11px] text-[#94A3B8]">Ambient Travel Companion Platform</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#20C7B7]">
              Global Travel Disruption Intelligence
            </div>
            <h2 className="text-2xl font-semibold text-[#F1F5F9] tracking-tight leading-snug">
              Probabilistic disruption forecasting &amp; human-governed itinerary recovery.
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              Multi-agent risk orchestration with log-normal arrival estimation, deterministic policy enforcement, and quorum-backed approval gates.
            </p>
          </div>

          <div className="space-y-3 border-t border-[#293B50] pt-6 text-xs text-[#F1F5F9]">
            <div className="flex items-start gap-3">
              <Plane className="h-4 w-4 text-[#55A9FF] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Continuous Telemetry &amp; Connection Modeling</div>
                <div className="text-[#94A3B8]">Real-time delay poller, GPS/weather fusion, and multi-leg dependency tracking.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Activity className="h-4 w-4 text-[#20C7B7] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">8 Specialized Agents + Python ML Calibration</div>
                <div className="text-[#94A3B8]">FastAPI arrival/risk models benchmarked alongside DSPy notification rewards.</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Zero Unapproved External Bookings</div>
                <div className="text-[#94A3B8]">RBAC, HttpOnly database sessions, quorum gates, and 14 independent verifiers.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="text-[11px] font-mono text-[#94A3B8] border-t border-[#293B50] pt-4 flex items-center justify-between">
          <span>SQLite + Fastify + React + FastAPI</span>
          <span>v0.1.0</span>
        </div>
      </div>

      {/* Right Focused Credential Workspace */}
      <div className="relative z-10 lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
