import { Plane } from 'lucide-react';
import clsx from 'clsx';
import { computeFlightProgress } from './airports';

export function FlightProgressTracker({
  origin,
  destination,
  flightNumber,
  scheduledDeparture,
  scheduledArrival,
  status,
  delayMinutes = 0,
  liveTelemetryLabel,
}: Readonly<{
  origin: string;
  destination: string;
  flightNumber: string;
  scheduledDeparture: string | number;
  scheduledArrival: string | number;
  status?: string;
  delayMinutes?: number;
  liveTelemetryLabel?: string;
}>) {
  const { percent, phase, simulated } = computeFlightProgress({
    scheduledDeparture,
    scheduledArrival,
    status,
    delayMinutes,
  });

  const isDisrupted = status === 'CANCELLED' || status === 'DISRUPTED' || delayMinutes >= 45;
  const isDelayed = delayMinutes > 0 && !isDisrupted;

  let trackFill = 'bg-[#2563EB]';
  let markerColor = 'text-[#2563EB]';
  if (isDisrupted || status === 'CANCELLED') {
    trackFill = 'bg-[#DC2626]';
    markerColor = 'text-[#DC2626]';
  } else if (isDelayed) {
    trackFill = 'bg-[#F59E0B]';
    markerColor = 'text-[#D97706]';
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-mono">
        <span className="text-[#52677D]">
          <strong className="text-[#102A43]">{flightNumber}</strong> · {origin} → {destination}
        </span>
        <span className="flex items-center gap-2">
          <span className="text-[10px] uppercase tracking-wider text-[#52677D]">
            {liveTelemetryLabel || (simulated ? 'Schedule-Derived Position' : 'Verified Gate State')}
          </span>
          <span className={clsx('font-semibold tabular-nums', markerColor)}>{percent}%</span>
        </span>
      </div>

      <div className="relative h-6 flex items-center">
        <div className="w-full h-1.5 rounded-full bg-[#EAF4FF] border border-[#D8E5F2] overflow-hidden">
          <div className={clsx('h-full rounded-full transition-all duration-500', trackFill)} style={{ width: `${percent}%` }} />
        </div>

        <span className="absolute left-0 h-2.5 w-2.5 rounded-full bg-white border-2 border-[#2563EB]" />

        <div
          className="atc-aircraft-marker absolute -translate-x-1/2 flex items-center justify-center h-6 w-6 rounded-full bg-white border border-[#D8E5F2] shadow-sm"
          style={{ left: `${Math.max(4, Math.min(96, percent))}%` }}
          title={`${flightNumber}: ${phase} (${percent}%)`}
        >
          <Plane className={clsx('h-3.5 w-3.5 rotate-45', markerColor)} />
        </div>

        <span
          className={clsx(
            'absolute right-0 h-2.5 w-2.5 rounded-full bg-white border-2',
            percent >= 100 ? 'border-[#2563EB]' : 'border-[#7DD3FC]'
          )}
        />
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-[#52677D]">
        <span>{origin} DEP {new Date(scheduledDeparture).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        <span className="text-[#1E40AF] font-semibold uppercase">{phase}</span>
        <span>
          {destination} ETA{' '}
          {new Date(new Date(scheduledArrival).getTime() + delayMinutes * 60_000).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>
    </div>
  );
}
