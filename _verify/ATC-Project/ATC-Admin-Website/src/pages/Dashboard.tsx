import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Clock,
  Plane,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, Column } from '../components/ui/DataTable';
import { Timeline, type TimelineItem } from '../components/ui/Timeline';
import { ProbabilityGauge } from '../components/ui/ProbabilityGauge';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { BarDistributionChart, HorizontalComparisonChart } from '../components/ui/Charts';
import { SkeletonCard } from '../components/ui/Skeleton';
import {
  FlightRouteMap,
  FlightOperationsBoard,
  FlightHeroBanner,
  AirportWeatherAlert,
  RouteCorridorBadge,
  DelayStatusBadge,
  type RouteArcData,
  type FlightBoardRow,
} from '../components/aviation';
import { useTrips, Trip } from '../hooks/useTrips';
import { api } from '../services/api';

interface DashboardTripRow {
  id: string;
  traveller: string;
  route: string;
  flight: string;
  status: string;
  delay: string;
  delayNum: number;
  riskScore: number;
  pArrival: number;
}

export function Dashboard() {
  const navigate = useNavigate();
  const { trips, loading, refresh, isLive } = useTrips();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof api.getAnalyticsOverview>> | null>(null);
  const [liveEvents, setLiveEvents] = useState<Array<{ id: string; tripId: string; type: string; data: string; timestamp: number }>>([]);
  const [recentNotifications, setRecentNotifications] = useState<Array<{ id: string; subject: string | null; channel: string; status: string; sentAt: number | null; createdAt: number | null }>>([]);

  const loadTelemetry = async () => {
    const [ov, evts, notifs] = await Promise.all([
      api.getAnalyticsOverview().catch(() => null),
      api.getEvents().catch(() => []),
      api.getNotifications().catch(() => []),
    ]);
    if (ov) setAnalytics(ov);
    setLiveEvents(Array.isArray(evts) ? evts.slice(0, 8) : []);
    setRecentNotifications(Array.isArray(notifs) ? notifs.slice(0, 5) : []);
  };

  useEffect(() => {
    void loadTelemetry();
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([refresh(), loadTelemetry()]);
    setIsRefreshing(false);
  };

  const kpis = useMemo(() => {
    const disrupted = trips.filter((t) => t.status === 'DISRUPTED').length;
    const recovering = trips.filter((t) => t.status === 'RECOVERING').length;
    const totalLegs = trips.reduce((sum, t) => sum + t.flightLegs.length, 0);
    const pendingProposals = analytics?.recoveryStats.proposed ?? disrupted;
    const verifierPct =
      analytics && analytics.verifierStats.totalChecks > 0
        ? Math.round((analytics.verifierStats.passed / analytics.verifierStats.totalChecks) * 100)
        : null;

    return { disrupted, recovering, totalLegs, pendingProposals, verifierPct };
  }, [trips, analytics]);

  const tripRows: DashboardTripRow[] = useMemo(() => {
    return trips.map((t) => ({
      id: t.id,
      traveller: t.travellerName.split(' (')[0] || t.travellerName,
      route: t.route,
      flight: t.flightLegs[0]?.flightNumber || 'N/A',
      status: t.status,
      delay: t.delayMinutes > 0 ? `+${t.delayMinutes}m` : 'On Time',
      delayNum: t.delayMinutes,
      riskScore: t.riskScore,
      pArrival: t.pArriveOnTime,
    }));
  }, [trips]);

  const priorityTrip: Trip | undefined = useMemo(() => {
    return trips.filter((t) => t.status === 'DISRUPTED').sort((a, b) => b.riskScore - a.riskScore)[0];
  }, [trips]);

  const featuredTrip: Trip | undefined = useMemo(() => {
    return priorityTrip || trips[0];
  }, [priorityTrip, trips]);

  const delayBarData = useMemo(() => {
    const buckets = analytics?.delayBuckets || [];
    const tones: Array<'royal' | 'sky' | 'amber' | 'rose'> = ['royal', 'sky', 'amber', 'rose'];
    return buckets.map((b, i) => ({
      label: b.label.replace(/\s*\(.+\)/, ''),
      value: b.count,
      hint: b.label,
      tone: tones[i % tones.length]!,
    }));
  }, [analytics]);

  const policyData = useMemo(() => {
    const breakdown = analytics?.agentIntelligence.policyBreakdown || {};
    return Object.entries(breakdown).map(([policy, count]) => ({
      label: policy,
      value: count,
      tone: (policy.includes('RECOVERY') || policy.includes('CRITICAL')
        ? 'rose'
        : policy.includes('REBOOK')
        ? 'amber'
        : policy.includes('HEADS_UP')
        ? 'sky'
        : 'royal') as 'rose' | 'amber' | 'sky' | 'royal',
    }));
  }, [analytics]);

  const timelineItems: TimelineItem[] = useMemo(() => {
    return liveEvents.map((ev) => {
      let summary = ev.data;
      try {
        const parsed = JSON.parse(ev.data) as Record<string, unknown>;
        summary = String(parsed.reason || parsed.flightNumber || parsed.message || ev.type);
      } catch {
        // keep string
      }
      return {
        id: ev.id,
        title: `${ev.tripId} · ${ev.type}`,
        timestamp: new Date(ev.timestamp),
        description: summary,
        type: ev.type.includes('DELAY') || ev.type.includes('DISRUPT') ? 'danger' : 'info',
        badge: ev.type,
      };
    });
  }, [liveEvents]);

  const networkRoutes: RouteArcData[] = useMemo(() => {
    return trips.flatMap((t) =>
      t.flightLegs.map((leg) => ({
        id: leg.id,
        flightNumber: leg.flightNumber,
        origin: leg.origin,
        destination: leg.destination,
        status: leg.status === 'SCHEDULED' && t.status === 'DISRUPTED' ? 'DISRUPTED' : leg.status,
        delayMinutes: leg.delayMinutes,
        scheduledDeparture: leg.scheduledDeparture,
        scheduledArrival: leg.scheduledArrival,
        travellerName: t.travellerName,
        pArriveOnTime: t.pArriveOnTime,
      }))
    );
  }, [trips]);

  const fidsRows: FlightBoardRow[] = useMemo(() => {
    return trips.flatMap((t) =>
      t.flightLegs.map((leg) => ({
        id: leg.id,
        tripId: t.id,
        flightNumber: leg.flightNumber,
        airline: leg.airline,
        origin: leg.origin,
        destination: leg.destination,
        scheduledDeparture: leg.scheduledDeparture,
        scheduledArrival: leg.scheduledArrival,
        gate: leg.gate,
        terminal: leg.terminal,
        status: leg.status,
        delayMinutes: leg.delayMinutes,
        pArriveOnTime: t.pArriveOnTime,
        travellerName: t.travellerName,
      }))
    );
  }, [trips]);

  const tripColumns: Column<DashboardTripRow>[] = [
    {
      key: 'traveller',
      header: 'Traveller / ID',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-semibold text-[#102A43]">{r.traveller}</div>
          <div className="text-[11px] font-mono text-[#52677D]">{r.id}</div>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Itinerary',
      sortable: true,
      render: (r) => {
        const [orig = 'SFO', dest = 'JFK'] = r.route.split('→').map((s) => s.trim());
        return (
          <div className="space-y-1">
            <RouteCorridorBadge origin={orig} destination={dest} disrupted={r.delayNum >= 45} compact />
            <div className="text-[11px] font-mono text-[#2563EB]">{r.flight}</div>
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (r) => <DelayStatusBadge status={r.status} delayMinutes={r.delayNum} />,
    },
    {
      key: 'delayNum',
      header: 'Delay',
      sortable: true,
      render: (r) => (
        <span
          className={
            r.delayNum > 60
              ? 'font-mono font-semibold text-[#DC2626]'
              : r.delayNum > 0
              ? 'font-mono font-medium text-[#D97706]'
              : 'font-mono font-medium text-[#2563EB]'
          }
        >
          {r.delay}
        </span>
      ),
    },
    {
      key: 'riskScore',
      header: 'Risk Index',
      sortable: true,
      render: (r) => (
        <div className="flex items-center gap-2">
          <div className="w-16 bg-[#EAF4FF] border border-[#D8E5F2] rounded h-1.5 overflow-hidden">
            <div
              className={`h-full ${
                r.riskScore > 70 ? 'bg-[#DC2626]' : r.riskScore > 40 ? 'bg-[#F59E0B]' : 'bg-[#2563EB]'
              }`}
              style={{ width: `${Math.min(100, Math.max(4, r.riskScore))}%` }}
            />
          </div>
          <span className="text-xs font-mono tabular-nums text-[#102A43]">{r.riskScore}%</span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/trips/${r.id}`);
          }}
          rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
        >
          Dossier
        </Button>
      ),
    },
  ];

  if (loading && trips.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonCard key={i} rows={2} />
          ))}
        </div>
        <SkeletonCard rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Aviation Operations Hero Banner */}
      <FlightHeroBanner
        trip={featuredTrip}
        onOpenTrip={(tripId: string) => navigate(`/trips/${tripId}`)}
        onOpenApprovals={() => navigate('/approvals')}
        onRegisterTrip={() => navigate('/register-itinerary')}
      />

      {/* Operational Status Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 sm:p-5 rounded-xl bg-white border border-[#D8E5F2] shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <StatusIndicator status="active" pulse size="sm" />
            <span className="text-xs font-mono uppercase tracking-wider text-[#2563EB] font-semibold">
              Multi-Agent Control Plane
            </span>
            {isLive && <Badge variant="success" size="sm">SSE SYNC</Badge>}
          </div>
          <p className="text-xs text-[#52677D]">
            Monitoring {trips.length} itineraries ({kpis.totalLegs} legs) across SQLite telemetry, Python ML predictors, and deterministic policy gates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleRefresh()}
            loading={isRefreshing}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Sync Telemetry
          </Button>
          <Button variant="outline" size="sm" onClick={() => navigate('/register-itinerary')}>
            New Itinerary
          </Button>
          {kpis.pendingProposals > 0 && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => navigate('/approvals')}
              leftIcon={<ShieldCheck className="h-3.5 w-3.5" />}
            >
              Review Proposals ({kpis.pendingProposals})
            </Button>
          )}
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52677D]">Monitored Trips</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#102A43] mt-1">{trips.length}</div>
              <div className="text-xs text-[#52677D] mt-1">{kpis.totalLegs} scheduled flight legs</div>
            </div>
            <div className="p-2 rounded-md bg-[#EAF4FF] border border-[#D8E5F2] text-[#2563EB]">
              <Plane className="h-4 w-4" />
            </div>
          </div>
        </Card>

        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52677D]">Active Disruptions</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#102A43] mt-1">{kpis.disrupted}</div>
              <div className="text-xs text-[#52677D] mt-1">
                {analytics ? `${analytics.agentIntelligence.averageDelayMinutes}m avg delay` : 'Live delay tracker'}
              </div>
            </div>
            <div className="p-2 rounded-md bg-[#FEF2F2] border border-[#DC2626]/25 text-[#DC2626]">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </Card>

        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52677D]">Pending Approvals</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#102A43] mt-1">{kpis.pendingProposals}</div>
              <div className="text-xs text-[#52677D] mt-1">{kpis.recovering} in active recovery</div>
            </div>
            <div className="p-2 rounded-md bg-[#FFFBEB] border border-[#F59E0B]/30 text-[#D97706]">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </Card>

        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#52677D]">Verifier Integrity</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#102A43] mt-1">
                {kpis.verifierPct !== null ? `${kpis.verifierPct}%` : 'Ready'}
              </div>
              <div className="text-xs text-[#52677D] mt-1">
                {analytics?.totals.decisions ?? 0} logged agent decisions
              </div>
            </div>
            <div className="p-2 rounded-md bg-[#EFF6FF] border border-[#2563EB]/25 text-[#2563EB]">
              <Activity className="h-4 w-4" />
            </div>
          </div>
        </Card>
      </div>

      {/* Global Aviation Corridor Map & Disrupted Hub Alert */}
      {networkRoutes.length > 0 && (
        <div className="space-y-3">
          <FlightRouteMap
            routes={networkRoutes}
            title="Global Flight Network & Corridor Operations Map"
            onSelectRoute={(r) => {
              const matched = trips.find((t) => t.flightLegs.some((l) => l.id === r.id));
              if (matched) navigate(`/trips/${matched.id}`);
            }}
          />
          {priorityTrip?.flightLegs[0] && (
            <AirportWeatherAlert
              airportCode={priorityTrip.flightLegs[0].origin}
              delayMinutes={priorityTrip.delayMinutes}
              congestion={priorityTrip.delayMinutes >= 45 ? 'High Flow Control' : 'Nominal'}
              source="Operations Telemetry Advisory"
            />
          )}
        </div>
      )}

      {/* Priority Disruption Action Callout */}
      {priorityTrip && (
        <div className="rounded-xl border border-[#DC2626]/35 bg-white p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-4">
            <ProbabilityGauge value={priorityTrip.pArriveOnTime} mode="probability" size={76} strokeWidth={6} />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="danger" pulse>CRITICAL DISRUPTION</Badge>
                <span className="text-xs font-mono text-[#52677D]">{priorityTrip.id}</span>
              </div>
              <h2 className="text-sm sm:text-base font-semibold text-[#102A43]">
                {priorityTrip.title} ({priorityTrip.route})
              </h2>
              <p className="text-xs text-[#52677D]">
                Delay: <span className="font-mono font-semibold text-[#DC2626]">+{priorityTrip.delayMinutes}m</span> · Connection P:{' '}
                <span className="font-mono font-semibold text-[#D97706]">{priorityTrip.pConnection}%</span> · Arrival confidence:{' '}
                <span className="font-mono font-semibold text-[#2563EB]">{priorityTrip.pArriveOnTime}%</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="outline" size="sm" onClick={() => navigate(`/trips/${priorityTrip.id}`)}>
              Inspect Dossier
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={() => navigate('/approvals')}
              rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
            >
              Open Approval Gate
            </Button>
          </div>
        </div>
      )}

      {/* Real Database Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card
          title="Flight Delay Distribution"
          subtitle="Live SQLite flight_legs delay buckets"
          actions={
            <Button variant="ghost" size="sm" onClick={() => navigate('/ml')}>
              ML Studio
            </Button>
          }
        >
          <BarDistributionChart
            data={delayBarData}
            unit=" legs"
            ariaLabel="Flight delay distribution across tracked itineraries"
          />
        </Card>

        <Card
          title="Decision Policy Triggers & Agent Insights"
          subtitle="Observed orchestrator policy outcomes from database"
          actions={
            <Button variant="ghost" size="sm" onClick={() => navigate('/decisions')}>
              Full Ledger
            </Button>
          }
        >
          <div className="space-y-4">
            <HorizontalComparisonChart
              data={policyData}
              unit=" runs"
              emptyLabel="Run orchestration on a trip to populate policy decisions"
            />
            {analytics?.agentIntelligence.insights && analytics.agentIntelligence.insights.length > 0 && (
              <div className="pt-3 border-t border-[#D8E5F2] space-y-1.5">
                {analytics.agentIntelligence.insights.slice(0, 3).map((insight, idx) => (
                  <p key={idx} className="text-xs text-[#52677D] leading-snug">
                    • {insight}
                  </p>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Airport FIDS Flight Operations Board */}
      <FlightOperationsBoard
        flights={fidsRows.slice(0, 8)}
        title="Global Departure & Arrival Operations Board"
        subtitle="Synchronized active flight sectors — click any flight to inspect itinerary dossier"
        onSelectFlight={(f) => {
          if (f.tripId) navigate(`/trips/${f.tripId}`);
        }}
      />

      {/* Trips Table + Live Events / Notifications */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <Card
            title="Active Executive Itineraries"
            subtitle="Click any itinerary to inspect legs, meetings, hotel, and run recovery tools"
            noPadding
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate('/trips')}>
                View All ({trips.length})
              </Button>
            }
          >
            <DataTable
              columns={tripColumns}
              data={tripRows}
              keyExtractor={(r) => r.id}
              pageSize={6}
              onRowClick={(r) => navigate(`/trips/${r.id}`)}
              emptyMessage="No trips registered yet. Register a traveller and itinerary to begin."
            />
          </Card>
        </div>

        <div className="space-y-6">
          <Card
            title="Recent Event Stream"
            subtitle="Persisted /api/events telemetry"
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate('/flights')}>
                Radar
              </Button>
            }
          >
            <Timeline items={timelineItems.slice(0, 5)} />
          </Card>

          <Card
            title="Recent Notifications"
            subtitle="Latest dispatches across channels"
            actions={
              <Button variant="ghost" size="sm" onClick={() => navigate('/notifications')}>
                Hub
              </Button>
            }
          >
            {recentNotifications.length === 0 ? (
              <p className="text-xs text-[#52677D]">No notifications sent yet.</p>
            ) : (
              <div className="space-y-2">
                {recentNotifications.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-2 p-2.5 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#102A43] truncate flex items-center gap-1.5">
                        <Bell className="h-3 w-3 text-[#2563EB] shrink-0" />
                        <span>{n.subject || 'Itinerary Notification'}</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#52677D] mt-0.5">{n.channel}</div>
                    </div>
                    <Badge variant={n.status === 'SENT' ? 'success' : 'neutral'} size="sm">
                      {n.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
