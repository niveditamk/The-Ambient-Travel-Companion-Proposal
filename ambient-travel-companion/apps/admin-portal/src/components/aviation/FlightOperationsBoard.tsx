import { Plane } from 'lucide-react';
import clsx from 'clsx';
import { RouteCorridorBadge } from './AirportCodeBadge';
import { DelayStatusBadge } from './DelayStatusBadge';

export interface FlightBoardRow {
  id: string;
  tripId?: string;
  flightNumber: string;
  airline: string;
  origin: string;
  destination: string;
  scheduledDeparture: string | number;
  scheduledArrival: string | number;
  gate?: string;
  terminal?: string;
  status: string;
  delayMinutes: number;
  pArriveOnTime?: number;
  travellerName?: string;
}

export function FlightOperationsBoard({
  flights,
  title = 'Airport Flight Information Display (FIDS)',
  subtitle = 'Live schedule, gate, and disruption board synchronized with ATC backend',
  onSelectFlight,
  selectedFlightId,
}: Readonly<{
  flights: FlightBoardRow[];
  title?: string;
  subtitle?: string;
  onSelectFlight?: (flight: FlightBoardRow) => void;
  selectedFlightId?: string;
}>) {
  return (
    <div className="atc-surface-panel rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#D8E5F2] bg-[#EAF4FF]/65 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Plane className="h-4 w-4 text-[#2563EB]" />
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#102A43]">{title}</h3>
            <p className="text-[11px] text-[#52677D]">{subtitle}</p>
          </div>
        </div>
        <span className="text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded bg-white border border-[#D8E5F2] text-[#2563EB]">
          {flights.length} ACTIVE SECTORS
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#D8E5F2] bg-[#F3F8FD] text-[10px] font-mono uppercase tracking-wider text-[#52677D]">
              <th className="py-2.5 px-3">Flight</th>
              <th className="py-2.5 px-3">Corridor</th>
              <th className="py-2.5 px-3">STD / ETD</th>
              <th className="py-2.5 px-3">ETA</th>
              <th className="py-2.5 px-3">Terminal / Gate</th>
              <th className="py-2.5 px-3">P(Arr)</th>
              <th className="py-2.5 px-3 text-right">Ops Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D8E5F2]">
            {flights.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-[#52677D] text-xs">
                  No scheduled sectors found for this workspace filter.
                </td>
              </tr>
            ) : (
              flights.map((f) => {
                const depTime = new Date(f.scheduledDeparture);
                const estArr = new Date(new Date(f.scheduledArrival).getTime() + (f.delayMinutes || 0) * 60_000);
                const selected = selectedFlightId === f.id;
                return (
                  <tr
                    key={f.id}
                    onClick={() => onSelectFlight?.(f)}
                    className={clsx(
                      'atc-fids-row transition-colors',
                      onSelectFlight && 'cursor-pointer hover:bg-[#F3F8FD]',
                      selected && 'bg-[#EAF4FF]'
                    )}
                  >
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-[#102A43]">{f.flightNumber}</div>
                      <div className="text-[11px] text-[#52677D] truncate max-w-[140px]">
                        {f.airline}
                        {f.travellerName ? ` · ${f.travellerName.split(' ')[0]}` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <RouteCorridorBadge
                        origin={f.origin}
                        destination={f.destination}
                        disrupted={f.status === 'DISRUPTED' || f.status === 'CANCELLED' || f.delayMinutes >= 45}
                        compact
                      />
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#102A43] tabular-nums">
                      {depTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      <span className={f.delayMinutes > 0 ? 'text-[#D97706] font-semibold' : 'text-[#102A43]'}>
                        {estArr.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#52677D]">
                      {f.terminal || f.gate ? `${f.terminal ?? '—'} · ${f.gate ?? '—'}` : 'Not assigned'}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {f.pArriveOnTime != null ? (
                        <span className={f.pArriveOnTime >= 75 ? 'text-[#2563EB] font-semibold' : 'text-[#D97706] font-semibold'}>
                          {f.pArriveOnTime}%
                        </span>
                      ) : (
                        <span className="text-[#52677D]">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <DelayStatusBadge status={f.status} delayMinutes={f.delayMinutes} />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
