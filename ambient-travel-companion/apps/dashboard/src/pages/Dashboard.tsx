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

  const delayBarData = useMemo(() => {
    const buckets = analytics?.delayBuckets || [];
    const tones: Array<'emerald' | 'sky' | 'amber' | 'rose'> = ['emerald', 'sky', 'amber', 'rose'];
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
        : 'emerald') as 'rose' | 'amber' | 'sky' | 'emerald',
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

  const tripColumns: Column<DashboardTripRow>[] = [
    {
      key: 'traveller',
      header: 'Traveller / ID',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-100">{r.traveller}</div>
          <div className="text-[11px] font-mono text-slate-400">{r.id}</div>
        </div>
      ),
    },
    {
      key: 'route',
      header: 'Itinerary',
      sortable: true,
      render: (r) => (
        <div>
          <div className="font-mono font-medium text-slate-200">{r.route}</div>
          <div className="text-[11px] font-mono text-[#55A9FF]">{r.flight}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (r) => {
        const variant =
          r.status === 'DISRUPTED' ? 'danger' : r.status === 'RECOVERING' ? 'warning' : 'success';
        return (
          <Badge variant={variant} pulse={r.status === 'DISRUPTED'}>
            {r.status}
          </Badge>
        );
      },
    },
    {
      key: 'delayNum',
      header: 'Delay',
      sortable: true,
      render: (r) => (
        <span
          className={
            r.delayNum > 60
              ? 'font-mono font-semibold text-rose-400'
              : r.delayNum > 0
              ? 'font-mono font-medium text-amber-400'
              : 'font-mono text-emerald-400'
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
          <div className="w-16 bg-[#16263A] rounded h-1.5 overflow-hidden">
            <div
              className={`h-full ${
                r.riskScore > 70 ? 'bg-rose-500' : r.riskScore > 40 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(4, r.riskScore))}%` }}
            />
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-300">{r.riskScore}%</span>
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
      {/* Operational Status Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 sm:p-5 rounded-lg bg-[#192B40] border border-[#293B50]">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <StatusIndicator status="active" pulse size="sm" />
            <span className="text-xs font-mono uppercase tracking-wider text-[#55A9FF] font-semibold">
              Multi-Agent Control Plane
            </span>
            {isLive && <Badge variant="success" size="sm">SSE SYNC</Badge>}
          </div>
          <p className="text-xs text-slate-400">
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
          <Button variant="outline" size="sm" onClick={() => navigate('/register')}>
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
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Monitored Trips</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{trips.length}</div>
              <div className="text-xs text-slate-400 mt-1">{kpis.totalLegs} scheduled flight legs</div>
            </div>
            <div className="p-2 rounded-md bg-sky-500/10 border border-sky-500/25 text-[#55A9FF]">
              <Plane className="h-4 w-4" />
            </div>
          </div>
        </Card>

        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active Disruptions</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{kpis.disrupted}</div>
              <div className="text-xs text-slate-400 mt-1">
                {analytics ? `${analytics.agentIntelligence.averageDelayMinutes}m avg delay` : 'Live delay tracker'}
              </div>
            </div>
            <div className="p-2 rounded-md bg-rose-500/10 border border-rose-500/25 text-rose-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </Card>

        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Pending Approvals</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">{kpis.pendingProposals}</div>
              <div className="text-xs text-slate-400 mt-1">{kpis.recovering} in active recovery</div>
            </div>
            <div className="p-2 rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </Card>

        <Card variant="metric" className="p-0" noPadding>
          <div className="p-4 flex items-start justify-between">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Verifier Integrity</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                {kpis.verifierPct !== null ? `${kpis.verifierPct}%` : 'Ready'}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                {analytics?.totals.decisions ?? 0} logged agent decisions
              </div>
            </div>
            <div className="p-2 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-emerald-400">
              <Activity className="h-4 w-4" />
            </div>
          </div>
        </Card>
      </div>

      {/* Priority Disruption Action Callout */}
      {priorityTrip && (
        <div className="rounded-lg border border-rose-500/35 bg-[#192B40] p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <ProbabilityGauge value={priorityTrip.pArriveOnTime} mode="probability" size={76} strokeWidth={6} />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="danger" pulse>CRITICAL DISRUPTION</Badge>
                <span className="text-xs font-mono text-slate-400">{priorityTrip.id}</span>
              </div>
              <h2 className="text-sm sm:text-base font-semibold text-white">
                {priorityTrip.title} ({priorityTrip.route})
              </h2>
              <p className="text-xs text-slate-300">
                Delay: <span className="font-mono text-rose-300">+{priorityTrip.delayMinutes}m</span> · Connection P:{' '}
                <span className="font-mono text-amber-300">{priorityTrip.pConnection}%</span> · Arrival confidence:{' '}
                <span className="font-mono text-[#20C7B7]">{priorityTrip.pArriveOnTime}%</span>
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
            <Button variant="ghost" size="sm" onClick={() => navigate('/risk-probability-analytics')}>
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
              <div className="pt-3 border-t border-[#293B50] space-y-1.5">
                {analytics.agentIntelligence.insights.slice(0, 3).map((insight, idx) => (
                  <p key={idx} className="text-xs text-slate-300 leading-snug">
                    • {insight}
                  </p>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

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
              <Button variant="ghost" size="sm" onClick={() => navigate('/monitoring')}>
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
              <p className="text-xs text-slate-400">No notifications sent yet.</p>
            ) : (
              <div className="space-y-2">
                {recentNotifications.map((n) => (
                  <div key={n.id} className="flex items-start justify-between gap-2 p-2.5 rounded-md bg-[#111E30] border border-[#293B50] text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-200 truncate flex items-center gap-1.5">
                        <Bell className="h-3 w-3 text-[#55A9FF] shrink-0" />
                        <span>{n.subject || 'Itinerary Notification'}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">{n.channel}</div>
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
