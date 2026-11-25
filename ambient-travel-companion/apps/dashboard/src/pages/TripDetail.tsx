import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Plane,
  Play,
  Radio,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ProbabilityGauge } from '../components/ui/ProbabilityGauge';
import { Timeline, type TimelineItem } from '../components/ui/Timeline';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiDecisionRecord } from '../services/api';

type TabType = 'overview' | 'flights' | 'meetings' | 'hotel_ride' | 'decisions';

export function TripDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getTripById, refresh } = useTrips();
  const trip = getTripById(id || '');

  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [decisions, setDecisions] = useState<ApiDecisionRecord[]>([]);
  const [events, setEvents] = useState<Array<{ id: string; type: string; data: string; timestamp: number }>>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTripTelemetry = useCallback(async () => {
    if (!id) return;
    const [decList, evtList] = await Promise.all([
      api.getTripDecisions(id).catch(() => []),
      api.getTripEvents(id).catch(() => []),
    ]);
    setDecisions(decList);
    setEvents(evtList);
  }, [id]);

  useEffect(() => {
    void loadTripTelemetry();
  }, [loadTripTelemetry]);

  const timelineItems: TimelineItem[] = useMemo(() => {
    return events.map((e) => {
      let detail = e.data;
      try {
        const parsed = JSON.parse(e.data) as Record<string, unknown>;
        detail = String(parsed.reason || parsed.flightNumber || parsed.message || e.type);
      } catch {
        // leave text
      }
      return {
        id: e.id,
        title: e.type,
        timestamp: new Date(e.timestamp),
        description: detail,
        type: e.type.includes('DELAY') ? 'danger' : 'info',
      };
    });
  }, [events]);

  if (!trip) {
    return (
      <Card>
        <div className="py-10 text-center space-y-3">
          <p className="text-sm text-slate-400">Itinerary &ldquo;{id}&rdquo; could not be located.</p>
          <Button variant="secondary" size="sm" onClick={() => navigate('/trips')}>
            Return to Trip Directory
          </Button>
        </div>
      </Card>
    );
  }

  const runAgentsNow = async () => {
    setBusyAction('agents');
    setError(null);
    try {
      const res = await api.runOrchestration(trip.id);
      setNotice(`Decision Orchestrator ran: ${res.decision.action} (${res.decision.rationale})`);
      await Promise.all([refresh(), loadTripTelemetry()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Agent execution failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCalendarShift = async (meetingId: string, title: string) => {
    setBusyAction('calendar');
    setError(null);
    try {
      const res = await api.calendarNegotiate({ tripId: trip.id, meetingId, shiftMinutes: 90 });
      setNotice(`Proposed +90m shift for "${title}" → ${new Date(res.proposedStart).toLocaleTimeString()} (dryRun=${res.dryRun}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calendar negotiation failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleHotelProtect = async (hotelId: string) => {
    setBusyAction('hotel');
    setError(null);
    try {
      const res = await api.hotelModify({ tripId: trip.id, hotelId, lateCheckInAllowed: true });
      setNotice(`Hotel "${res.hotel.hotelName}" late check-in protection updated (dryRun=${res.dryRun}).`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hotel modification failed');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRideDispatch = async () => {
    setBusyAction('ride');
    setError(null);
    try {
      const origin = `${trip.flightLegs[0]?.destination || 'Airport'} Terminal`;
      const dest = trip.meetings[0]?.location || 'Downtown Hotel';
      const res = await api.rideHail({ tripId: trip.id, pickupLocation: origin, dropoffLocation: dest, provider: 'Uber Black' });
      setNotice(`Ground transfer ${res.transportation.status}: ${origin} → ${dest} (${res.transportation.eta}m ETA, est. $${res.transportation.estimatedFare}).`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ride dispatch failed');
    } finally {
      setBusyAction(null);
    }
  };

  const statusVariant =
    trip.status === 'DISRUPTED' ? 'danger' : trip.status === 'RECOVERING' ? 'warning' : 'success';

  const TABS: Array<{ key: TabType; label: string }> = [
    { key: 'overview', label: 'Overview & Timeline' },
    { key: 'flights', label: `Flight Legs (${trip.flightLegs.length})` },
    { key: 'meetings', label: `Meetings (${trip.meetings.length})` },
    { key: 'hotel_ride', label: `Hotels & Rides (${trip.hotels.length + trip.transportation.length})` },
    { key: 'decisions', label: `Decisions (${decisions.length})` },
  ];

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/trips')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
      >
        <ChevronLeft className="h-3.5 w-3.5" /> Back to Trip Directory
      </button>

      {notice && (
        <div role="status" className="p-3 rounded-md bg-emerald-950/35 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-md bg-rose-950/35 border border-rose-500/40 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Header Dossier Card */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg sm:text-xl font-bold text-white">{trip.title}</h2>
              <Badge variant={statusVariant} pulse={trip.status === 'DISRUPTED'}>
                {trip.status}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 font-mono">
              <span>ID: <strong className="text-slate-200">{trip.id}</strong></span>
              <span className="flex items-center gap-1 text-[#55A9FF]">
                <Plane className="h-3.5 w-3.5" /> {trip.route}
              </span>
              <span className="flex items-center gap-1 text-slate-300">
                <Users className="h-3.5 w-3.5" /> {trip.travellerName}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => void runAgentsNow()} loading={busyAction === 'agents'} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Run Agent Evaluation
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/monitoring')} leftIcon={<Radio className="h-3.5 w-3.5" />}>
              Live Radar
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/approvals')} leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Approval Gate
            </Button>
          </div>
        </div>
      </Card>

      {/* Gauges Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="flex justify-center">
          <ProbabilityGauge value={trip.pArriveOnTime} label="P(Arrive)" subtitle="Log-Normal" size={102} />
        </Card>
        <Card className="flex justify-center">
          <ProbabilityGauge value={trip.pConnection} label="P(Connection)" subtitle="Transfer" size={102} />
        </Card>
        <Card className="flex justify-center">
          <ProbabilityGauge value={trip.riskScore} mode="risk" label="Risk Score" subtitle={`+${trip.delayMinutes}m`} size={102} />
        </Card>
        <Card className="flex justify-center">
          <ProbabilityGauge value={trip.impactScore} mode="risk" label="Meeting Impact" subtitle="Business Wt" size={102} />
        </Card>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#293B50]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === t.key
                ? 'border-[#20C7B7] text-[#20C7B7]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card title="Itinerary Event Log" subtitle="Persisted timeline from /api/trips/:id/events">
            <Timeline items={timelineItems} />
          </Card>
          <Card title="Protected Commitments" subtitle="Downstream meetings, hotel holds, and rides">
            <div className="space-y-3 text-xs">
              {trip.meetings.map((m) => (
                <div key={m.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">{m.title}</div>
                    <div className="text-slate-400 font-mono mt-0.5">{m.location}</div>
                  </div>
                  <Badge variant={m.importance === 'CRITICAL' ? 'danger' : 'warning'}>{m.importance}</Badge>
                </div>
              ))}
              {trip.hotels.map((h) => (
                <div key={h.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">{h.hotelName}</div>
                    <div className="text-slate-400 text-[11px]">Late check-in: {h.lateCheckInAllowed ? 'Protected' : 'Unconfirmed'}</div>
                  </div>
                  <Badge variant={h.lateCheckInAllowed ? 'success' : 'warning'}>{h.lateCheckInAllowed ? 'Protected' : 'Standard'}</Badge>
                </div>
              ))}
              {!trip.meetings.length && !trip.hotels.length && (
                <p className="text-slate-400">No downstream meetings or hotels attached to this trip.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'flights' && (
        <div className="space-y-3">
          {trip.flightLegs.map((leg, i) => (
            <Card key={leg.id}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-slate-400">LEG {i + 1}</span>
                    <span className="font-mono font-bold text-white">{leg.flightNumber}</span>
                    <Badge variant={leg.delayMinutes > 0 ? 'danger' : 'success'}>
                      {leg.delayMinutes > 0 ? `+${leg.delayMinutes}m ${leg.status}` : leg.status}
                    </Badge>
                  </div>
                  <div className="text-sm font-mono text-[#55A9FF] mt-1">
                    {leg.origin} → {leg.destination} ({leg.airline})
                  </div>
                </div>
                <div className="text-xs font-mono text-slate-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {new Date(leg.scheduledDeparture).toLocaleTimeString()} → {new Date(leg.scheduledArrival).toLocaleTimeString()}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {activeTab === 'meetings' && (
        <div className="space-y-3">
          {trip.meetings.length === 0 ? (
            <Card><p className="text-xs text-slate-400">No meetings registered for this trip.</p></Card>
          ) : (
            trip.meetings.map((m) => (
              <Card key={m.id}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#55A9FF]" />
                      <span className="font-semibold text-white">{m.title}</span>
                      <Badge variant="warning">{m.importance}</Badge>
                    </div>
                    <div className="text-xs text-slate-400 font-mono">
                      {m.location} · Start: {new Date(m.startTime).toLocaleString()}
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={busyAction === 'calendar'}
                    onClick={() => void handleCalendarShift(m.id, m.title)}
                  >
                    Negotiate +90m Shift
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {activeTab === 'hotel_ride' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card title="Hotel Reservations" subtitle="Manage late check-in protection">
            <div className="space-y-3">
              {trip.hotels.length === 0 ? (
                <p className="text-xs text-slate-400">No hotels attached.</p>
              ) : (
                trip.hotels.map((h) => (
                  <div key={h.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-emerald-400" /> {h.hotelName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">{h.address}</div>
                    </div>
                    <Button size="sm" variant="outline" loading={busyAction === 'hotel'} onClick={() => void handleHotelProtect(h.id)}>
                      Ensure Late Check-In
                    </Button>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card
            title="Ground Ride-Hailing"
            subtitle="Dispatch airport pickup to protected meeting"
            actions={
              <Button size="sm" variant="primary" loading={busyAction === 'ride'} onClick={() => void handleRideDispatch()} leftIcon={<Car className="h-3.5 w-3.5" />}>
                Dispatch Ride
              </Button>
            }
          >
            <div className="space-y-2.5 text-xs">
              {trip.transportation.length === 0 ? (
                <p className="text-slate-400">No rides dispatched yet.</p>
              ) : (
                trip.transportation.map((r) => (
                  <div key={r.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-white">{r.provider} · {r.pickupLocation} → {r.dropoffLocation}</div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">ETA {r.eta}m · Est. ${r.estimatedFare}</div>
                    </div>
                    <Badge variant="info">{r.status}</Badge>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'decisions' && (
        <Card title="Recorded Policy Decisions" subtitle="From /api/trips/:id/decisions">
          {decisions.length === 0 ? (
            <p className="text-xs text-slate-400">No decisions recorded yet. Click &ldquo;Run Agent Evaluation&rdquo; above.</p>
          ) : (
            <div className="space-y-2.5">
              {decisions.map((d) => (
                <div key={d.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant={d.action.includes('RECOVERY') || d.action.includes('REBOOK') ? 'danger' : 'info'}>
                      {d.action}
                    </Badge>
                    <span className="font-mono text-slate-400">{new Date(d.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-200">{d.rationale}</p>
                  <div className="text-[11px] font-mono text-slate-400">
                    P(arrive)={d.pArriveByDeadline != null ? `${(d.pArriveByDeadline * 100).toFixed(1)}%` : '—'} · Weight={d.meetingWeight != null ? `${(d.meetingWeight * 100).toFixed(0)}%` : '—'} · Risk={d.riskMultiplier ?? 1}x · P(conn)={d.pMakeNextLeg != null ? `${(d.pMakeNextLeg * 100).toFixed(0)}%` : '—'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
