import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Calendar, Car, CheckCircle2, Plane, RefreshCw, ShieldCheck } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { RouteComparisonCard, MultiLegTimeline, FlightRouteMap } from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiAlternativeFlight } from '../services/api';

export function RecoveryPlanComparison() {
  const navigate = useNavigate();
  const { trips, loading: tripsLoading, refresh } = useTrips();
  const [tripId, setTripId] = useState('');
  const [alternatives, setAlternatives] = useState<ApiAlternativeFlight[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId && trips.length) {
      setTripId(trips.find((t) => t.status === 'DISRUPTED')?.id ?? trips[0]!.id);
    }
  }, [tripId, trips]);

  const selectedTrip = trips.find((t) => t.id === tripId);

  const loadAlternatives = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRecoveryAlternatives(tripId);
      setAlternatives(res.alternatives);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch alternative flights');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadAlternatives();
  }, [loadAlternatives]);

  const handleNegotiateCalendar = async () => {
    if (!selectedTrip?.meetings.length) return;
    setError(null);
    try {
      const mtg = selectedTrip.meetings[0]!;
      const res = await api.calendarNegotiate({ tripId: selectedTrip.id, meetingId: mtg.id, shiftMinutes: 90 });
      setActionNotice(
        `Calendar negotiation queued for "${mtg.title}" (+90m → ${new Date(res.proposedStart).toLocaleTimeString()}). Notification ${res.notificationId} (dryRun=${res.dryRun}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calendar negotiation failed');
    }
  };

  const handleModifyHotel = async () => {
    if (!selectedTrip?.hotels.length) return;
    setError(null);
    try {
      const hotel = selectedTrip.hotels[0]!;
      const res = await api.hotelModify({ tripId: selectedTrip.id, hotelId: hotel.id, lateCheckInAllowed: true });
      setActionNotice(`Hotel "${res.hotel.hotelName}" updated for late check-in protection (dryRun=${res.dryRun}).`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hotel modification failed');
    }
  };

  const handleRideHail = async () => {
    if (!selectedTrip) return;
    setError(null);
    try {
      const dest = selectedTrip.meetings[0]?.location || 'Manhattan Downtown';
      const orig = `${selectedTrip.flightLegs[0]?.destination || 'JFK'} Terminal`;
      const res = await api.rideHail({
        tripId: selectedTrip.id,
        pickupLocation: orig,
        dropoffLocation: dest,
        provider: 'Uber Black',
      });
      setActionNotice(
        `Ride-hail dispatched (${res.transportation.status}): ${orig} → ${dest}, ETA ${res.transportation.eta}m, est. $${res.transportation.estimatedFare}.`
      );
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ride-hail dispatch failed');
    }
  };

  const currentLeg = selectedTrip?.flightLegs[0];

  return (
    <div className="space-y-6">
      {/* Recovery Route & Departure Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#D8E5F2] bg-[#0B2239] shadow-sm">
        <img
          src="/images/fleet-terminal-apron.jpg"
          alt="Commercial Aircraft Fleet Parked at Terminal Gates"
          className="w-full h-32 sm:h-36 object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239] via-[#0B2239]/85 to-transparent p-5 flex flex-col justify-end">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#7DD3FC] font-semibold">
            Multi-Leg Recovery &amp; Commitment Protection
          </div>
          <h2 className="text-lg font-bold text-white mt-0.5">
            Alternative Flight Comparison, Hotel Holds &amp; Calendar Rescheduling
          </h2>
        </div>
      </div>

      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Plane className="h-4 w-4 text-[#2563EB]" />
            <select
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for recovery comparison"
              className="rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] min-w-[240px]"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            {selectedTrip && (
              <Badge variant={selectedTrip.status === 'DISRUPTED' ? 'danger' : 'info'}>
                {selectedTrip.route} · Delay {selectedTrip.delayMinutes}m
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" loading={loading} onClick={() => void loadAlternatives()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Search Alternative Flights
            </Button>
            <Button size="sm" variant="primary" onClick={() => navigate('/approvals')} leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Open Approval Gate
            </Button>
          </div>
        </div>
      </Card>

      {actionNotice && (
        <div role="status" className="p-3.5 rounded-lg bg-[#EAF4FF] border border-[#2563EB]/30 text-xs text-[#1E40AF] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Original vs Recommended Alternative Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card title="Original Itinerary Baseline" subtitle="Current scheduled/delayed carrier">
          {!currentLeg ? (
            <p className="text-xs text-[#52677D]">No baseline flight leg loaded.</p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-[#102A43] text-sm">{currentLeg.flightNumber}</span>
                <Badge variant={currentLeg.delayMinutes > 0 ? 'danger' : 'success'}>
                  +{currentLeg.delayMinutes}m delay
                </Badge>
              </div>
              <div className="font-mono text-[#52677D]">
                {currentLeg.origin} → {currentLeg.destination} ({currentLeg.airline})
              </div>
              <div className="p-2.5 rounded bg-[#F3F8FD] border border-[#D8E5F2] font-mono text-[11px] text-[#102A43]">
                P(Arrive): {selectedTrip?.pArriveOnTime ?? 0}% · Risk: {selectedTrip?.riskScore ?? 0}%
              </div>
            </div>
          )}
        </Card>

        <div className="xl:col-span-2">
          <Card title="Alternative Flight Options (Duffel Sandbox / Recovery Search)" subtitle="Select & approve in the Approval Center before live rebooking">
            {alternatives.length === 0 ? (
              <p className="text-xs text-[#52677D]">No alternative flights retrieved yet.</p>
            ) : (
              <div className="space-y-3">
                {alternatives.map((alt) => {
                  const [altOrig = currentLeg?.origin || 'SFO', altDest = currentLeg?.destination || 'JFK'] = alt.route
                    .split(/→|->|-/)
                    .map((s) => s.trim());
                  return (
                    <RouteComparisonCard
                      key={alt.id}
                      originalFlight={currentLeg?.flightNumber || 'ORIGINAL'}
                      originalRoute={selectedTrip?.route || `${altOrig} → ${altDest}`}
                      originalDelayMin={currentLeg?.delayMinutes ?? selectedTrip?.delayMinutes ?? 0}
                      alternativeLabel={`${alt.flightNumber} · ${alt.cabin}`}
                      alternativeFlightNumber={alt.flightNumber}
                      alternativeCarrier={alt.airline}
                      alternativeOrigin={altOrig}
                      alternativeDestination={altDest}
                      costDeltaUsd={alt.costDeltaUsd}
                      pArriveOnTime={alt.pArriveOnTime}
                    />
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Multi-leg Connection, Meeting Arrival Slack & Hotel Check-In Coordination */}
      {selectedTrip && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <FlightRouteMap
            title="Original vs Recovery Route Corridor Overlay"
            routes={[
              ...selectedTrip.flightLegs.map((leg) => ({
                id: leg.id,
                flightNumber: leg.flightNumber,
                origin: leg.origin,
                destination: leg.destination,
                status: leg.status,
                delayMinutes: leg.delayMinutes,
                scheduledDeparture: leg.scheduledDeparture,
                scheduledArrival: leg.scheduledArrival,
                pArriveOnTime: selectedTrip.pArriveOnTime,
              })),
              ...alternatives.slice(0, 2).map((alt) => {
                const [altOrig = currentLeg?.origin || 'SFO', altDest = currentLeg?.destination || 'JFK'] = alt.route
                  .split(/→|->|-/)
                  .map((s) => s.trim());
                return {
                  id: `alt-${alt.id}`,
                  flightNumber: alt.flightNumber,
                  origin: altOrig,
                  destination: altDest,
                  status: 'ON_TIME',
                  delayMinutes: 0,
                  scheduledDeparture: Date.now() + 1800_000,
                  scheduledArrival: Date.now() + 5 * 3600_000,
                  pArriveOnTime: Math.round((alt.pArriveOnTime ?? 0.9) * 100),
                  isAlternative: true,
                };
              }),
            ]}
            heightClass="h-64"
          />

          <Card title="Arrival-to-Meeting & Hotel Check-In Timeline" subtitle="Downstream SLA buffer tracking across flights, meetings, and hotel holds">
            <MultiLegTimeline
              flightLegs={selectedTrip.flightLegs}
              meetings={selectedTrip.meetings}
              hotels={selectedTrip.hotels}
              pConnection={selectedTrip.pConnection}
            />
          </Card>
        </div>
      )}

      {/* Downstream Operations Workbench: Calendar, Hotel, Ride-Hailing */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card title="Calendar Negotiation" subtitle="Propose +90m meeting shift">
          <div className="space-y-3 text-xs">
            <p className="text-[#52677D]">
              {selectedTrip?.meetings[0]
                ? `Protected meeting: "${selectedTrip.meetings[0].title}" (${selectedTrip.meetings[0].importance})`
                : 'No meeting attached to this trip.'}
            </p>
            <Button
              size="sm"
              variant="secondary"
              disabled={!selectedTrip?.meetings.length}
              onClick={() => void handleNegotiateCalendar()}
              leftIcon={<Calendar className="h-3.5 w-3.5" />}
            >
              Send Shift Proposal (+90m)
            </Button>
          </div>
        </Card>

        <Card title="Hotel Late Check-In" subtitle="Protect room guarantee on delay">
          <div className="space-y-3 text-xs">
            <p className="text-[#52677D]">
              {selectedTrip?.hotels[0]
                ? `${selectedTrip.hotels[0].hotelName} · Late hold: ${selectedTrip.hotels[0].lateCheckInAllowed ? 'Enabled' : 'Disabled'}`
                : 'No hotel reservation attached.'}
            </p>
            <Button
              size="sm"
              variant="secondary"
              disabled={!selectedTrip?.hotels.length}
              onClick={() => void handleModifyHotel()}
              leftIcon={<Building2 className="h-3.5 w-3.5" />}
            >
              Guarantee Late Check-In
            </Button>
          </div>
        </Card>

        <Card title="Ride-Hailing Dispatch" subtitle="Book airport-to-meeting transfer">
          <div className="space-y-3 text-xs">
            <p className="text-[#52677D]">
              Route: {selectedTrip?.flightLegs[0]?.destination || 'Airport'} → {selectedTrip?.meetings[0]?.location || 'Downtown'}
            </p>
            <Button
              size="sm"
              variant="primary"
              disabled={!selectedTrip}
              onClick={() => void handleRideHail()}
              leftIcon={<Car className="h-3.5 w-3.5" />}
            >
              Dispatch Uber Black
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
