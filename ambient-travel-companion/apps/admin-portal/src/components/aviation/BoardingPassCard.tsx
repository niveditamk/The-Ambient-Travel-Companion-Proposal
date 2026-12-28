import { ReactNode } from 'react';
import { Plane } from 'lucide-react';
import clsx from 'clsx';
import { resolveAirport } from './airports';
import { DelayStatusBadge } from './DelayStatusBadge';
import { FlightProgressTracker } from './FlightProgressTracker';

function formatFlightDuration(dep: string | number, arr: string | number): string {
  const diffMin = Math.max(0, Math.round((new Date(arr).getTime() - new Date(dep).getTime()) / 60_000));
  if (!Number.isFinite(diffMin) || diffMin === 0) return 'Duration pending';
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `${hrs}h ${mins.toString().padStart(2, '0')}m`;
}

export function BoardingPassCard({
  flightNumber,
  airline,
  origin,
  destination,
  scheduledDeparture,
  scheduledArrival,
  status,
  delayMinutes = 0,
  travellerName,
  terminal,
  gate,
  seatClass = 'Business Priority',
  tripStatus,
  footerActions,
}: Readonly<{
  flightNumber: string;
  airline: string;
  origin: string;
  destination: string;
  scheduledDeparture: string | number;
  scheduledArrival: string | number;
  status: string;
  delayMinutes?: number;
  travellerName?: string;
  terminal?: string;
  gate?: string;
  seatClass?: string;
  tripStatus?: string;
  footerActions?: ReactNode;
}>) {
  const origMeta = resolveAirport(origin);
  const destMeta = resolveAirport(destination);
  const isDisrupted = status === 'DISRUPTED' || status === 'CANCELLED' || tripStatus === 'DISRUPTED' || delayMinutes >= 45;
  const durationLabel = formatFlightDuration(scheduledDeparture, scheduledArrival);

  const adjustedEta = new Date(new Date(scheduledArrival).getTime() + delayMinutes * 60_000).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const hasGateAssignment = Boolean(terminal || gate);
  const gateDisplay =
    terminal && gate ? `${terminal} / Gate ${gate}` : terminal ? `Terminal ${terminal}` : `Gate ${gate}`;

  return (
    <div
      className={clsx(
        'rounded-lg border overflow-hidden shadow-sm transition-colors bg-white',
        isDisrupted ? 'border-[#DC2626]/45' : 'border-[#D8E5F2]'
      )}
    >
      {/* Top boarding pass airline header strip */}
      <div
        className={clsx(
          'px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2',
          isDisrupted ? 'border-[#DC2626]/25 bg-[#FEF2F2]' : 'border-[#D8E5F2] bg-[#EAF4FF]'
        )}
      >
        <div className="flex items-center gap-2 text-xs">
          <Plane className={clsx('h-3.5 w-3.5', isDisrupted ? 'text-[#DC2626]' : 'text-[#2563EB]')} />
          <span className="font-mono font-bold text-[#102A43]">{flightNumber}</span>
          <span className="text-[#52677D]">· {airline}</span>
          {travellerName && <span className="text-[#1E40AF] font-medium">· {travellerName}</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#52677D]">{seatClass}</span>
          <DelayStatusBadge status={status} delayMinutes={delayMinutes} />
        </div>
      </div>

      {/* Main Pass Body + Tear-Off Flight Stub */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-9 p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#52677D]">Departure</div>
              <div className="text-2xl sm:text-3xl font-mono font-bold tracking-wider text-[#102A43]">
                {origMeta.code}
              </div>
              <div className="text-xs text-[#52677D] truncate">{origMeta.city}</div>
            </div>

            <div className="flex-1 flex flex-col items-center px-2">
              <div className="w-full flex items-center gap-2">
                <span className="flex-1 border-b border-dotted border-[#2563EB]" />
                <Plane className={clsx('h-4 w-4 shrink-0', isDisrupted ? 'text-[#DC2626]' : 'text-[#2563EB]')} />
                <span className="flex-1 border-b border-dotted border-[#2563EB]" />
              </div>
              <span className="text-[11px] font-mono text-[#1E40AF] font-medium mt-1">
                {new Date(scheduledDeparture).toLocaleDateString([], { month: 'short', day: 'numeric' })} · {durationLabel}
              </span>
            </div>

            <div className="min-w-0 text-right">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[#52677D]">Arrival</div>
              <div className="text-2xl sm:text-3xl font-mono font-bold tracking-wider text-[#102A43]">
                {destMeta.code}
              </div>
              <div className="text-xs text-[#52677D] truncate">{destMeta.city}</div>
            </div>
          </div>

          <FlightProgressTracker
            origin={origMeta.code}
            destination={destMeta.code}
            flightNumber={flightNumber}
            scheduledDeparture={scheduledDeparture}
            scheduledArrival={scheduledArrival}
            status={status}
            delayMinutes={delayMinutes}
          />
        </div>

        {/* Tear-off Stub */}
        <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-dashed border-[#D8E5F2] bg-[#F3F8FD] p-5 flex flex-col justify-between gap-3">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5 text-xs">
            {hasGateAssignment && (
              <div>
                <div className="text-[10px] font-mono uppercase text-[#52677D]">Terminal / Gate</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5">{gateDisplay}</div>
              </div>
            )}
            <div>
              <div className="text-[10px] font-mono uppercase text-[#52677D]">Scheduled STD</div>
              <div className="font-mono font-semibold text-[#102A43] mt-0.5">
                {new Date(scheduledDeparture).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-[#52677D]">Adjusted ETA</div>
              <div
                className={clsx(
                  'font-mono font-semibold mt-0.5',
                  delayMinutes >= 45
                    ? 'text-[#DC2626]'
                    : delayMinutes > 0
                    ? 'text-[#D97706]'
                    : 'text-[#2563EB]'
                )}
              >
                {adjustedEta}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase text-[#52677D]">Flight Time</div>
              <div className="font-mono text-[#52677D] mt-0.5">{durationLabel}</div>
            </div>
          </div>

          {footerActions && <div className="pt-2 border-t border-[#D8E5F2]">{footerActions}</div>}
        </div>
      </div>
    </div>
  );
}
