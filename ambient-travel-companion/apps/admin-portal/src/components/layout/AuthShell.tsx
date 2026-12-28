import type { ReactNode } from 'react';
import { Plane, ShieldCheck } from 'lucide-react';

export function AuthShell({
  children,
  imageSrc = '/images/atc-control-tower.jpg',
  imageAlt = 'Enterprise airport traffic control tower and apron operations at dusk',
  heroEyebrow = 'ENTERPRISE ADMIN OPERATIONS',
  heroHeadline = 'Ambient Travel Companion — Operations Control',
  heroCaption = 'Authorized enterprise command center for live disruptions, Google ADK orchestration, Python ML evaluation, and approval governance.',
}: Readonly<{
  children: ReactNode;
  imageSrc?: string;
  imageAlt?: string;
  heroEyebrow?: string;
  heroHeadline?: string;
  heroCaption?: string;
}>) {
  return (
    <div className="min-h-screen bg-[#FAF8FB] text-[#302B36] flex relative">
      <div className="relative z-10 w-full min-h-screen grid grid-cols-1 lg:grid-cols-10">
        {/* Left Split (~40%): Warm White & Light Lavender Enterprise Admin Panel */}
        <div className="lg:col-span-4 bg-[#F4E8FC] text-[#302B36] flex flex-col justify-between p-6 sm:p-10 border-r border-[#E6D5F5]">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#DFC6F5]">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#762197] flex items-center justify-center shadow-sm">
                <Plane className="h-5 w-5 text-white" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-[#302B36]">Ambient Travel Companion</div>
                <div className="text-[11px] font-mono font-semibold text-[#762197]">Admin Operations Portal</div>
              </div>
            </div>
            <span className="text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-white text-[#762197] border border-[#DFC6F5]">
              STAFF ONLY
            </span>
          </div>

          <div className="my-auto py-6 w-full max-w-md mx-auto">{children}</div>

          <div className="pt-4 border-t border-[#DFC6F5] flex items-center justify-between text-[11px] text-[#762197] font-mono">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-[#762197]" /> Staff RBAC &amp; Audit Protected
            </span>
            <span>Port 5174</span>
          </div>
        </div>

        {/* Right Split (~60%): Full-Height Operations Tower Photography */}
        <div className="hidden lg:flex lg:col-span-6 relative bg-[#FAF8FB] overflow-hidden flex-col justify-end p-10">
          <img
            src={imageSrc}
            alt={imageAlt}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(48,43,54,0.14) 0%, rgba(48,43,54,0.28) 52%, rgba(48,43,54,0.86) 100%)',
            }}
          />

          <div className="relative z-10 max-w-2xl text-white space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFBC12] text-[#302B36] text-[11px] font-mono font-bold tracking-wider shadow">
              <Plane className="h-3.5 w-3.5" /> {heroEyebrow}
            </div>
            <h2 className="text-3xl font-bold tracking-tight leading-tight text-white">{heroHeadline}</h2>
            <p className="text-sm text-[#FFF9F1] leading-relaxed">{heroCaption}</p>

            <div className="grid grid-cols-3 gap-3 pt-2">
              {[
                { label: 'ADMIN / APPROVER', desc: 'Policy & Quorum Governance' },
                { label: 'OPERATOR', desc: 'ADK Agents & Queue Monitoring' },
                { label: 'VIEWER', desc: 'Read-Only Compliance Audit' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl bg-white/95 text-[#302B36] px-3.5 py-2.5 border border-[#E6D5F5] shadow-sm"
                >
                  <div className="font-mono text-[11px] font-bold text-[#762197]">{item.label}</div>
                  <div className="text-[11px] text-[#6B6275] mt-0.5">{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
