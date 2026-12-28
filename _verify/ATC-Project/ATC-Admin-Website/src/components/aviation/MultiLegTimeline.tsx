import { Building2, Calendar, Clock, Plane, AlertTriangle, CheckCircle2 } from 'lucide-react';
import clsx from 'clsx';
import type { FlightLeg, Meeting } from '../../hooks/useTrips';
import type { ApiTrip } from '../../services/api';
import { DelayStatusBadge } from './DelayStatusBadge';
import { RouteCorridorBadge } from './AirportCodeBadge';

export function MultiLegTimeline({
  flightLegs,
  meetings = [],
  hotels = [],
  pConnection,
}: Readonly<{
  flightLegs: FlightLeg[];
  meetings?: Meeting[];
  hotels?: NonNullable<ApiTrip['hotelReservations']>;
  pConnection?: number;
}>) {
  if (flightLegs.length === 0) {
    return (
      <div className="rounded-lg border border-[#D8E5F2] bg-[#F3F8FD] p-4 text-xs text-[#52677D]">
        No flight sectors loaded for multi-leg timeline analysis.
      </div>
    );
  }

  const lastLeg = flightLegs[flightLegs.length - 1]!;
  const finalArrivalMs = new Date(lastLeg.scheduledArrival).getTime() + (lastLeg.delayMinutes || 0) * 60_000;

  return (
    <div className="space-y-3">
      {flightLegs.map((leg, idx) => {
        const nextLeg = flightLegs[idx + 1];
        const legArrMs = new Date(leg.scheduledArrival).getTime() + (leg.delayMinutes || 0) * 60_000;
        const nextDepMs = nextLeg ? new Date(nextLeg.scheduledDeparture).getTime() : null;
        const bufferMinutes = nextDepMs != null ? Math.round((nextDepMs - legArrMs) / 60_000) : null;
        const riskyConnection = bufferMinutes != null && bufferMinutes < 45;

        return (
          <div key={leg.id} className="space-y-2">
            <div className="rounded-lg border border-[#D8E5F2] bg-white p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-8 w-8 rounded-md bg-[#EAF4FF] border border-[#D8E5F2] flex items-center justify-center shrink-0">
                  <Plane className="h-4 w-4 text-[#2563EB]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono text-[#2563EB] font-semibold uppercase">Leg {idx + 1}</span>
                    <span className="font-mono text-xs font-bold text-[#102A43]">{leg.flightNumber}</span>
                    <RouteCorridorBadge
                      origin={leg.origin}
                      destination={leg.destination}
                      disrupted={leg.delayMinutes >= 45 || leg.status === 'CANCELLED'}
                      compact
                    />
                  </div>
                  <div className="text-[11px] font-mono text-[#52677D] mt-1">
                    DEP {new Date(leg.scheduledDeparture).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} → ETA{' '}
                    {new Date(legArrMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
              <DelayStatusBadge status={leg.status} delayMinutes={leg.delayMinutes} />
            </div>

            {bufferMinutes != null && (
              <div
                className={clsx(
                  'mx-4 rounded-md border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs',
                  riskyConnection
                    ? 'border-[#DC2626]/35 bg-[#FEF2F2] text-[#DC2626]'
                    : 'border-[#2563EB]/30 bg-[#EAF4FF] text-[#1E40AF]'
                )}
              >
                <div className="flex items-center gap-2">
                  {riskyConnection ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-[#DC2626]" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                  )}
                  <span className="font-mono">
                    Connection Transfer ({leg.destination}): <strong>{bufferMinutes}m</strong> remaining vs 45m MCT
                  </span>
                </div>
                {pConnection != null && (
                  <span className="font-mono font-semibold">P(Make Next Leg): {pConnection}%</span>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Downstream Arrival-to-Meeting & Hotel Check-In Coordination */}
      {(meetings.length > 0 || hotels.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {meetings.map((m) => {
            const mtgStartMs = new Date(m.startTime).getTime();
            const slackMinutes = Math.round((mtgStartMs - finalArrivalMs) / 60_000);
            const atRisk = slackMinutes < 45;
            return (
              <div
                key={m.id}
                className={clsx(
                  'rounded-md border p-3 text-xs flex items-start justify-between gap-2',
                  atRisk ? 'border-[#F59E0B]/45 bg-[#FFFBEB]' : 'border-[#D8E5F2] bg-[#F3F8FD]'
                )}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Calendar
                    className={clsx('h-4 w-4 shrink-0 mt-0.5', atRisk ? 'text-[#D97706]' : 'text-[#2563EB]')}
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-[#102A43] truncate">{m.title}</div>
                    <div className="text-[11px] font-mono text-[#52677D]">
                      Arrival → Meeting slack: {slackMinutes}m ({m.importance})
                    </div>
                  </div>
                </div>
                {atRisk ? (
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B]/45 shrink-0 font-semibold">
                    AT RISK
                  </span>
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0" aria-label="Feasible meeting slack" />
                )}
              </div>
            );
          })}

          {hotels.map((h) => (
            <div
              key={h.id}
              className="rounded-md border border-[#D8E5F2] bg-[#F3F8FD] p-3 text-xs flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Building2 className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-semibold text-[#102A43] truncate">{h.hotelName}</div>
                  <div className="text-[11px] font-mono text-[#52677D]">
                    Check-in coordination: {h.lateCheckInAllowed ? 'Late Check-In Protected' : 'Standard Window'} · ETA{' '}
                    {new Date(finalArrivalMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#EAF4FF] text-[#1E40AF] border border-[#2563EB]/30 shrink-0 font-semibold">
                {h.lateCheckInAllowed ? 'PROTECTED' : 'STANDARD'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
