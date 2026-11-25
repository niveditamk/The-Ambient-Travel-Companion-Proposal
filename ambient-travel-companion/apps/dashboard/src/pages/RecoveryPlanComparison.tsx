import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Calendar, Car, CheckCircle2, Plane, RefreshCw, ShieldCheck } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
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
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Plane className="h-4 w-4 text-[#55A9FF]" />
            <select
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for recovery comparison"
              className="rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100 min-w-[240px]"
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
        <div role="status" className="p-3.5 rounded-md bg-emerald-950/35 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-md bg-rose-950/35 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Original vs Recommended Alternative Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card title="Original Itinerary Baseline" subtitle="Current scheduled/delayed carrier">
          {!currentLeg ? (
            <p className="text-xs text-slate-400">No baseline flight leg loaded.</p>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-white text-sm">{currentLeg.flightNumber}</span>
                <Badge variant={currentLeg.delayMinutes > 0 ? 'danger' : 'success'}>
                  +{currentLeg.delayMinutes}m delay
                </Badge>
              </div>
              <div className="font-mono text-slate-300">
                {currentLeg.origin} → {currentLeg.destination} ({currentLeg.airline})
              </div>
              <div className="p-2.5 rounded bg-[#111E30] border border-[#293B50] font-mono text-[11px] text-slate-400">
                P(Arrive): {selectedTrip?.pArriveOnTime ?? 0}% · Risk: {selectedTrip?.riskScore ?? 0}%
              </div>
            </div>
          )}
        </Card>

        <div className="xl:col-span-2">
          <Card title="Alternative Flight Options (Duffel Sandbox / Recovery Search)" subtitle="Select & approve in the Approval Center before live rebooking">
            {alternatives.length === 0 ? (
              <p className="text-xs text-slate-400">No alternative flights retrieved yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {alternatives.map((alt) => (
                  <div key={alt.id} className="p-3.5 rounded-md bg-[#111E30] border border-[#293B50] space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-white">{alt.flightNumber}</span>
                      <Badge variant="success">P(arrive) {Math.round((alt.pArriveOnTime ?? 0.9) * 100)}%</Badge>
                    </div>
                    <div className="text-slate-300">{alt.airline} · {alt.route} ({alt.cabin})</div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-[#16263A]">
                      <span>Cost delta: {alt.costDeltaUsd >= 0 ? `+$${alt.costDeltaUsd}` : `-$${Math.abs(alt.costDeltaUsd)}`}</span>
                      <span>Source: {alt.provider}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* Downstream Operations Workbench: Calendar, Hotel, Ride-Hailing */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card title="Calendar Negotiation" subtitle="Propose +90m meeting shift">
          <div className="space-y-3 text-xs">
            <p className="text-slate-300">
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
            <p className="text-slate-300">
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
            <p className="text-slate-300">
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
