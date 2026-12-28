import { CheckCircle2, Radio, ShieldCheck } from 'lucide-react';
import clsx from 'clsx';

export interface RadarQuadrant {
  name: string;
  metric: string;
  status: 'READY' | 'ACTIVE' | 'ALERT';
  angleLabel: string;
}

export function AviationRadarPanel({
  quadrants,
  activeStages,
  title = 'Google ADK Airspace Radar & Recovery Pipeline',
  subtitle = 'Live agent sector bearings and automated recovery execution stages',
}: Readonly<{
  quadrants: RadarQuadrant[];
  activeStages?: Array<{ label: string; state: 'done' | 'active' | 'pending' | 'blocked' }>;
  title?: string;
  subtitle?: string;
}>) {
  const defaultStages: Array<{ label: string; state: 'done' | 'active' | 'pending' | 'blocked' }> =
    activeStages ?? [
      { label: '1. Poller & Event Ingress', state: 'done' },
      { label: '2. Google ADK 4-Agent Swarm', state: 'active' },
      { label: '3. Policy Gate', state: 'done' },
      { label: '4. Approval / Auto', state: 'active' },
      { label: '5. Provider Exec & 14 Verifiers', state: 'pending' },
      { label: '6. Audit Ledger', state: 'pending' },
    ];

  return (
    <div className="bg-white border border-[#D8E5F2] rounded-xl p-5 space-y-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[#2563EB]" />
          <div>
            <h3 className="text-sm font-semibold text-[#102A43]">{title}</h3>
            <p className="text-xs text-[#52677D]">{subtitle}</p>
          </div>
        </div>
        <span className="text-[10px] font-mono px-2.5 py-0.5 rounded bg-[#EAF4FF] border border-[#2563EB]/25 text-[#1E40AF] font-semibold">
          ADK TELEMETRY SCOPE
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* Crisp Aviation Radar Scope SVG */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="relative w-56 h-56 rounded-full bg-[#EAF4FF] border-2 border-[#D8E5F2] shadow-inner overflow-hidden flex items-center justify-center">
            <svg viewBox="0 0 220 220" className="w-full h-full">
              {/* Range rings */}
              <circle cx="110" cy="110" r="32" fill="none" stroke="#2563EB" strokeOpacity="0.22" strokeWidth="1" />
              <circle cx="110" cy="110" r="64" fill="none" stroke="#2563EB" strokeOpacity="0.18" strokeWidth="1" />
              <circle cx="110" cy="110" r="96" fill="none" stroke="#2563EB" strokeOpacity="0.28" strokeWidth="1" />
              {/* Crosshairs */}
              <line x1="110" y1="8" x2="110" y2="212" stroke="#93C5FD" strokeWidth="1" />
              <line x1="8" y1="110" x2="212" y2="110" stroke="#93C5FD" strokeWidth="1" />

              {/* Subtle restrained radar sweep sector */}
              <g className="atc-radar-sweep">
                <path d="M 110 110 L 110 14 A 96 96 0 0 1 178 42 Z" fill="#2563EB" fillOpacity="0.14" />
                <line x1="110" y1="110" x2="110" y2="14" stroke="#2563EB" strokeOpacity="0.7" strokeWidth="1.5" />
              </g>

              {/* Agent quadrant blips */}
              {[
                { cx: 70, cy: 65, q: quadrants[0] },
                { cx: 155, cy: 65, q: quadrants[1] },
                { cx: 70, cy: 155, q: quadrants[2] },
                { cx: 155, cy: 155, q: quadrants[3] },
              ].map(
                (item, idx) =>
                  item.q && (
                    <g key={idx}>
                      <circle
                        cx={item.cx}
                        cy={item.cy}
                        r="5"
                        fill={
                          item.q.status === 'ALERT' ? '#DC2626' : item.q.status === 'ACTIVE' ? '#2563EB' : '#102A43'
                        }
                      />
                      <text
                        x={item.cx}
                        y={item.cy - 9}
                        textAnchor="middle"
                        fill="#102A43"
                        fontSize="8"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        {item.q.angleLabel}
                      </text>
                    </g>
                  )
              )}
            </svg>
          </div>
        </div>

        {/* Quadrant Readouts & Process Flow Diagram */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {quadrants.map((q) => (
              <div
                key={q.name}
                className="rounded-md border border-[#D8E5F2] bg-[#F3F8FD] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-[#2563EB] font-semibold uppercase">{q.angleLabel}</div>
                  <div className="text-xs font-semibold text-[#102A43] truncate">{q.name}</div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div
                    className={clsx(
                      'text-sm font-bold',
                      q.status === 'ALERT'
                        ? 'text-[#DC2626]'
                        : q.status === 'ACTIVE'
                        ? 'text-[#2563EB]'
                        : 'text-[#102A43]'
                    )}
                  >
                    {q.metric}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Aviation Recovery Process Diagram */}
          <div className="rounded-md border border-[#D8E5F2] bg-[#EAF4FF]/60 p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#52677D] mb-2 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
              Aviation Recovery Execution Stages
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {defaultStages.map((st, idx) => (
                <div key={st.label} className="flex items-center gap-1.5">
                  <span
                    className={clsx(
                      'inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-mono border',
                      st.state === 'done'
                        ? 'border-[#2563EB]/35 bg-[#EFF6FF] text-[#1E40AF] font-semibold'
                        : st.state === 'active'
                        ? 'border-[#2563EB] bg-[#2563EB] text-white font-semibold'
                        : st.state === 'blocked'
                        ? 'border-[#DC2626]/40 bg-[#FEF2F2] text-[#DC2626] font-semibold'
                        : 'border-[#D8E5F2] bg-white text-[#52677D]'
                    )}
                  >
                    {st.state === 'done' && <CheckCircle2 className="h-3 w-3" />}
                    {st.label}
                  </span>
                  {idx < defaultStages.length - 1 && <span className="text-[#2563EB] text-xs font-bold">→</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
