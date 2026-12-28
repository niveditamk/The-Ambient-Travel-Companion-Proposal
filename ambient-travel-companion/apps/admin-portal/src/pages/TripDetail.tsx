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
import { AviationPageBanner, BoardingPassCard, MultiLegTimeline, DelayStatusBadge, FlightProgressTracker } from '../components/aviation';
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
          <p className="text-sm text-[#52677D]">Itinerary &ldquo;{id}&rdquo; could not be located.</p>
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
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#102A43] bg-white/95 border border-[#BDD4EB] px-3 py-1.5 rounded-lg shadow-xs hover:bg-[#EAF4FF] transition-colors"
      >
        <ChevronLeft className="h-3.5 w-3.5" /> Back to Trip Directory
      </button>

      <AviationPageBanner
        imageSrc="/images/fleet-terminal-apron.jpg"
        imageAlt="Flight Corridor Dossier and Airport Fleet Gates"
        eyebrow="Flight Sector Dossier"
        title={trip.title}
        subtitle={`${trip.travellerName} · ${trip.flightLegs.length} flight leg(s) · ${trip.meetings.length} meeting(s) · ${trip.hotels.length} hotel hold(s)`}
        badgeText={trip.status}
        origin={trip.flightLegs[0]?.origin || 'SFO'}
        destination={trip.flightLegs[trip.flightLegs.length - 1]?.destination || 'JFK'}
      />

      {notice && (
        <div role="status" className="p-3 rounded-lg bg-[#EAF4FF] border border-[#2563EB]/30 text-xs text-[#1E40AF] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Header Dossier Card */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg sm:text-xl font-bold text-[#102A43]">{trip.title}</h2>
              <Badge variant={statusVariant} pulse={trip.status === 'DISRUPTED'}>
                {trip.status}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#52677D] font-mono">
              <span>ID: <strong className="text-[#102A43]">{trip.id}</strong></span>
              <span className="flex items-center gap-1 text-[#2563EB] font-semibold">
                <Plane className="h-3.5 w-3.5" /> {trip.route}
              </span>
              <span className="flex items-center gap-1 text-[#102A43]">
                <Users className="h-3.5 w-3.5 text-[#52677D]" /> {trip.travellerName}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="secondary" size="sm" onClick={() => void runAgentsNow()} loading={busyAction === 'agents'} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Run Agent Evaluation
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate('/flights')} leftIcon={<Radio className="h-3.5 w-3.5" />}>
              Live Radar
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/approvals')} leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}>
              Approval Gate
            </Button>
          </div>
        </div>
      </Card>

      {/* Boarding-Pass Flight Summary */}
      {trip.flightLegs[0] && (
        <BoardingPassCard
          flightNumber={trip.flightLegs[0].flightNumber}
          airline={trip.flightLegs[0].airline}
          origin={trip.flightLegs[0].origin}
          destination={trip.flightLegs[trip.flightLegs.length - 1]?.destination || trip.flightLegs[0].destination}
          scheduledDeparture={trip.flightLegs[0].scheduledDeparture}
          scheduledArrival={trip.flightLegs[trip.flightLegs.length - 1]?.scheduledArrival || trip.flightLegs[0].scheduledArrival}
          status={trip.flightLegs[0].status}
          delayMinutes={trip.delayMinutes}
          travellerName={trip.travellerName}
          terminal={trip.flightLegs[0].terminal}
          gate={trip.flightLegs[0].gate}
          tripStatus={trip.status}
        />
      )}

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
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[#D8E5F2]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setActiveTab(t.key)}
            className={`px-4 py-2.5 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${
              activeTab === t.key
                ? 'border-[#2563EB] text-[#2563EB]'
                : 'border-transparent text-[#52677D] hover:text-[#102A43]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <Card title="Multi-Leg Flight Timeline & Downstream Coordination" subtitle="Transfer MCT buffers, arrival-to-meeting slack, and hotel late check-in readiness">
            <MultiLegTimeline
              flightLegs={trip.flightLegs}
              meetings={trip.meetings}
              hotels={trip.hotels}
              pConnection={trip.pConnection}
            />
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Itinerary Event Log" subtitle="Persisted timeline from /api/trips/:id/events">
              <Timeline items={timelineItems} />
            </Card>
            <Card title="Protected Commitments" subtitle="Downstream meetings, hotel holds, and rides">
              <div className="space-y-3 text-xs">
                {trip.meetings.map((m) => (
                  <div key={m.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#102A43]">{m.title}</div>
                      <div className="text-[#52677D] font-mono mt-0.5">{m.location}</div>
                    </div>
                    <Badge variant={m.importance === 'CRITICAL' ? 'danger' : 'warning'}>{m.importance}</Badge>
                  </div>
                ))}
                {trip.hotels.map((h) => (
                  <div key={h.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#102A43]">{h.hotelName}</div>
                      <div className="text-[#52677D] text-[11px]">Late check-in: {h.lateCheckInAllowed ? 'Protected' : 'Unconfirmed'}</div>
                    </div>
                    <Badge variant={h.lateCheckInAllowed ? 'success' : 'warning'}>{h.lateCheckInAllowed ? 'Protected' : 'Standard'}</Badge>
                  </div>
                ))}
                {!trip.meetings.length && !trip.hotels.length && (
                  <p className="text-[#52677D]">No downstream meetings or hotels attached to this trip.</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'flights' && (
        <div className="space-y-4">
          {trip.flightLegs.map((leg, i) => (
            <Card key={leg.id}>
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-[#52677D]">LEG {i + 1}</span>
                      <span className="font-mono font-bold text-[#102A43]">{leg.flightNumber}</span>
                      <DelayStatusBadge status={leg.status} delayMinutes={leg.delayMinutes} />
                    </div>
                    <div className="text-sm font-mono text-[#2563EB] font-semibold mt-1">
                      {leg.origin} → {leg.destination} ({leg.airline})
                    </div>
                  </div>
                  <div className="text-xs font-mono text-[#52677D] flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#52677D]" />
                    {new Date(leg.scheduledDeparture).toLocaleTimeString()} → {new Date(leg.scheduledArrival).toLocaleTimeString()}
                  </div>
                </div>
                <FlightProgressTracker
                  origin={leg.origin}
                  destination={leg.destination}
                  flightNumber={leg.flightNumber}
                  scheduledDeparture={leg.scheduledDeparture}
                  scheduledArrival={leg.scheduledArrival}
                  status={leg.status}
                  delayMinutes={leg.delayMinutes}
                />
              </div>
            </Card>
          ))}
        </div>
      )}

      {activeTab === 'meetings' && (
        <div className="space-y-3">
          {trip.meetings.length === 0 ? (
            <Card><p className="text-xs text-[#52677D]">No meetings registered for this trip.</p></Card>
          ) : (
            trip.meetings.map((m) => (
              <Card key={m.id}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#2563EB]" />
                      <span className="font-semibold text-[#102A43]">{m.title}</span>
                      <Badge variant="warning">{m.importance}</Badge>
                    </div>
                    <div className="text-xs text-[#52677D] font-mono">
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
        <div className="space-y-6">
          <div className="relative overflow-hidden rounded-xl border border-[#D8E5F2] bg-[#0B2239] shadow-sm">
            <img
              src="/images/business-lounge-hotel.jpg"
              alt="Executive Airport Lounge and Hotel Hospitality Desk"
              className="w-full h-32 object-cover object-center opacity-50"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239] via-[#0B2239]/80 to-transparent p-4 flex flex-col justify-end">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#7DD3FC] font-semibold">
                Hospitality &amp; Ground Transfer Desk
              </span>
              <div className="text-sm font-bold text-white">
                Automated Hotel Late Check-In Protection &amp; Chauffeur Dispatch
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Hotel Reservations" subtitle="Manage late check-in protection">
              <div className="space-y-3">
                {trip.hotels.length === 0 ? (
                  <p className="text-xs text-[#52677D]">No hotels attached.</p>
                ) : (
                  trip.hotels.map((h) => (
                    <div key={h.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-[#102A43] text-xs flex items-center gap-1.5">
                          <Building2 className="h-3.5 w-3.5 text-[#2563EB]" /> {h.hotelName}
                        </div>
                        <div className="text-[11px] font-mono text-[#52677D] mt-0.5">{h.address}</div>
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
                  <p className="text-[#52677D]">No rides dispatched yet.</p>
                ) : (
                  trip.transportation.map((r) => (
                    <div key={r.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#102A43]">{r.provider} · {r.pickupLocation} → {r.dropoffLocation}</div>
                        <div className="text-[11px] font-mono text-[#52677D] mt-0.5">ETA {r.eta}m · Est. ${r.estimatedFare}</div>
                      </div>
                      <Badge variant="info">{r.status}</Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'decisions' && (
        <Card title="Recorded Policy Decisions" subtitle="From /api/trips/:id/decisions">
          {decisions.length === 0 ? (
            <p className="text-xs text-[#52677D]">No decisions recorded yet. Click &ldquo;Run Agent Evaluation&rdquo; above.</p>
          ) : (
            <div className="space-y-2.5">
              {decisions.map((d) => (
                <div key={d.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant={d.action.includes('RECOVERY') || d.action.includes('REBOOK') ? 'danger' : 'info'}>
                      {d.action}
                    </Badge>
                    <span className="font-mono text-[#52677D]">{new Date(d.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-[#102A43]">{d.rationale}</p>
                  <div className="text-[11px] font-mono text-[#52677D]">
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
