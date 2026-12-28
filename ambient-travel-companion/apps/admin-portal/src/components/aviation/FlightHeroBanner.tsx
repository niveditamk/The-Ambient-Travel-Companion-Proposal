import { AlertTriangle, CheckCircle2, Clock, Plane } from 'lucide-react';
import { resolveAirport } from './airports';
import { DelayStatusBadge } from './DelayStatusBadge';
import type { Trip } from '../../hooks/useTrips';
import { Button } from '../ui/Button';

export function FlightHeroBanner({
  trip,
  onRegisterTrip,
  onOpenTrip,
  onOpenApprovals,
}: Readonly<{
  trip: Trip | undefined;
  onRegisterTrip?: () => void;
  onOpenTrip?: (tripId: string) => void;
  onOpenApprovals?: () => void;
}>) {
  if (!trip || trip.flightLegs.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4DCF0] bg-white overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-center space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#762197] font-semibold">
            <Plane className="h-4 w-4" /> Aviation Operations Command
          </div>
          <h2 className="text-2xl font-bold text-[#302B36] tracking-tight">
            No Active Flight Sectors Registered
          </h2>
          <p className="text-sm text-[#6B6275] leading-relaxed">
            Register an executive traveller itinerary to initialize live schedule telemetry, multi-agent risk probabilities, and proactive recovery options.
          </p>
          {onRegisterTrip && (
            <div className="pt-1">
              <Button variant="primary" size="md" onClick={onRegisterTrip} leftIcon={<Plane className="h-4 w-4" />}>
                Register Traveller &amp; Flight
              </Button>
            </div>
          )}
        </div>
        <div className="lg:col-span-5 relative min-h-[200px] bg-[#F4E8FC]">
          <img
            src="/images/login-aircraft-sky.jpg"
            alt="Passenger aircraft cruising above white clouds"
            className="w-full h-full object-cover object-center"
          />
        </div>
      </div>
    );
  }

  const firstLeg = trip.flightLegs[0]!;
  const lastLeg = trip.flightLegs[trip.flightLegs.length - 1]!;
  const orig = resolveAirport(firstLeg.origin);
  const dest = resolveAirport(lastLeg.destination);
  const estArr = new Date(new Date(lastLeg.scheduledArrival).getTime() + trip.delayMinutes * 60_000);
  const isDisrupted = trip.status === 'DISRUPTED' || trip.delayMinutes >= 45 || firstLeg.status === 'CANCELLED';

  return (
    <div className="rounded-xl border border-[#E4DCF0] bg-white overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Dynamic Flight Route & Telemetry */}
      <div className="lg:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-5">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#762197]">
              {isDisrupted ? (
                <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#762197]" />
              )}
              <span>
                {orig.city} to {dest.city}
              </span>
            </div>
            <DelayStatusBadge status={firstLeg.status} delayMinutes={trip.delayMinutes} />
          </div>

          {/* Dotted Aviation Corridor: MAA ······· ✈ ······· DEL */}
          <div className="rounded-xl bg-[#F4E8FC]/50 border border-[#E4DCF0] px-4 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-2xl sm:text-3xl font-bold font-mono tracking-wider text-[#302B36]">
                  {orig.code}
                </div>
                <div className="text-xs text-[#6B6275]">{orig.city}</div>
              </div>

              <div className="flex-1 flex flex-col items-center px-2">
                <div className="w-full flex items-center gap-2">
                  <span className="flex-1 border-b-2 border-dotted border-[#762197]/55" />
                  <span className="h-8 w-8 rounded-full bg-[#FFBC12] text-[#302B36] flex items-center justify-center shadow-sm shrink-0">
                    <Plane className="h-4 w-4" />
                  </span>
                  <span className="flex-1 border-b-2 border-dotted border-[#762197]/55" />
                </div>
                <div className="mt-1.5 text-xs font-mono font-semibold text-[#302B36]">
                  {firstLeg.flightNumber} | {firstLeg.airline}
                  {trip.delayMinutes > 0 ? ` | ${trip.delayMinutes} min delay` : ' | On schedule'}
                </div>
              </div>

              <div className="text-right">
                <div className="text-2xl sm:text-3xl font-bold font-mono tracking-wider text-[#302B36]">
                  {dest.code}
                </div>
                <div className="text-xs text-[#6B6275]">{dest.city}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-[#E4DCF0] bg-[#FAF8FB] px-3 py-2">
              <div className="text-[10px] font-mono uppercase text-[#6B6275]">Scheduled Dep</div>
              <div className="font-mono font-bold text-[#302B36] mt-0.5 flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#762197]" />
                {new Date(firstLeg.scheduledDeparture).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <div className="rounded-lg border border-[#E4DCF0] bg-[#FAF8FB] px-3 py-2">
              <div className="text-[10px] font-mono uppercase text-[#6B6275]">Estimated Arr</div>
              <div className="font-mono font-bold text-[#302B36] mt-0.5">
                {estArr.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
            <div className="rounded-lg border border-[#E4DCF0] bg-[#FAF8FB] px-3 py-2">
              <div className="text-[10px] font-mono uppercase text-[#6B6275]">P(Arrive)</div>
              <div className="font-mono font-bold text-[#762197] mt-0.5">{trip.pArriveOnTime}%</div>
            </div>
            <div className="rounded-lg border border-[#E4DCF0] bg-[#FAF8FB] px-3 py-2">
              <div className="text-[10px] font-mono uppercase text-[#6B6275]">Traveller</div>
              <div className="font-semibold text-[#302B36] truncate mt-0.5">{trip.travellerName}</div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenTrip && (
            <Button variant="outline" size="sm" onClick={() => onOpenTrip(trip.id)}>
              Inspect Flight Dossier
            </Button>
          )}
          {onOpenApprovals && isDisrupted && (
            <Button variant="primary" size="sm" onClick={onOpenApprovals}>
              Review Recovery Proposals
            </Button>
          )}
        </div>
      </div>

      {/* Right: Daylight Aircraft Above Clouds Photography */}
      <div className="lg:col-span-5 relative min-h-[220px] bg-[#302B36]">
        <img
          src="/images/login-aircraft-sky.jpg"
          alt="Commercial passenger aircraft flying above white clouds"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(180deg, rgba(48,43,54,0.12) 0%, rgba(48,43,54,0.78) 100%)',
          }}
        />
        <div className="relative z-10 h-full flex flex-col justify-end p-5 text-white">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#FFBC12]">
            Flight Status Overview · {trip.status}
          </div>
          <div className="text-sm font-semibold mt-0.5">{trip.title}</div>
        </div>
      </div>
    </div>
  );
}
