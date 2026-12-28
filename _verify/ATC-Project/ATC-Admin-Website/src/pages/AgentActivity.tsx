import { useCallback, useEffect, useState } from 'react';
import { Clock, Cpu, GitFork, Play, RefreshCw, ShieldAlert, Target, Terminal } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { AviationPageBanner, AviationRadarPanel, RouteCorridorBadge } from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { api, type ApiOrchestrationResult, type ApiOrchestrationState } from '../services/api';

export function AgentActivity() {
  const { trips, loading: tripsLoading } = useTrips();
  const [tripId, setTripId] = useState('');
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [liveResult, setLiveResult] = useState<ApiOrchestrationResult | null>(null);
  const [stateData, setStateData] = useState<ApiOrchestrationState | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);

  useEffect(() => {
    if (!tripId && trips.length) {
      setTripId(trips.find((t) => t.status === 'DISRUPTED')?.id ?? trips[0]!.id);
    }
  }, [tripId, trips]);

  const loadState = useCallback(async () => {
    if (!tripId) return;
    try {
      const s = await api.getOrchestrationState(tripId);
      setStateData(s);
    } catch {
      setStateData(null);
    }
  }, [tripId]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleRunSwarm = async () => {
    if (!tripId) return;
    setIsRunningAll(true);
    setLiveError(null);
    try {
      const result = await api.runOrchestration(tripId);
      setLiveResult(result);
      await loadState();
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Orchestration failed');
    } finally {
      setIsRunningAll(false);
    }
  };

  let parsedOutputs: {
    time?: { pArriveByDeadline?: number; medianArrival?: string; confidence?: number; rationale?: string };
    risk?: { riskMultiplier?: number; riskFactors?: Array<{ factor: string } | string>; confidence?: number; rationale?: string };
    impact?: { meetingWeight?: number; cancellationFlexibility?: string; rationale?: string };
    connection?: { pMakeNextLeg?: number; connectionRisk?: string; recommendation?: string; rationale?: string };
  } = {};

  if (liveResult) {
    parsedOutputs = {
      time: liveResult.agents.time ?? undefined,
      risk: liveResult.agents.risk ?? undefined,
      impact: liveResult.agents.impact ?? undefined,
      connection: liveResult.agents.connection ?? undefined,
    };
  } else if (stateData?.agentRuns?.length) {
    const latestRun = stateData.agentRuns[stateData.agentRuns.length - 1]!;
    if (latestRun.output) {
      try {
        const contract = JSON.parse(latestRun.output) as { output?: { timeOutput?: any; riskOutput?: any; impactOutput?: any; connectionOutput?: any } };
        const out = contract.output ?? (contract as any);
        parsedOutputs = {
          time: out.timeOutput,
          risk: out.riskOutput,
          impact: out.impactOutput,
          connection: out.connectionOutput,
        };
      } catch {
        // ignore invalid payload
      }
    }
  }

  const latestDecision = liveResult?.decision ?? stateData?.latestDecision ?? null;

  const agentCards = [
    {
      name: '1. Time Agent',
      subtitle: 'Log-normal arrival distribution',
      icon: Clock,
      metric:
        parsedOutputs.time?.pArriveByDeadline != null
          ? `${(parsedOutputs.time.pArriveByDeadline * 100).toFixed(1)}%`
          : '—',
      metricLabel: 'P(Arrive by Deadline)',
      rationale: parsedOutputs.time?.rationale || 'Awaiting orchestration run on this itinerary.',
      tone: 'text-[#2563EB]',
    },
    {
      name: '2. Risk Agent',
      subtitle: 'Weather & disruption severity (1.0–2.0×)',
      icon: ShieldAlert,
      metric:
        parsedOutputs.risk?.riskMultiplier != null ? `${parsedOutputs.risk.riskMultiplier.toFixed(2)}×` : '—',
      metricLabel: 'Risk Multiplier',
      rationale: parsedOutputs.risk?.rationale || 'Awaiting weather & delay risk computation.',
      tone: 'text-[#D97706]',
    },
    {
      name: '3. Impact Agent',
      subtitle: 'Protected meeting importance (0–1)',
      icon: Target,
      metric:
        parsedOutputs.impact?.meetingWeight != null
          ? `${(parsedOutputs.impact.meetingWeight * 100).toFixed(0)}%`
          : '—',
      metricLabel: 'Meeting Weight',
      rationale: parsedOutputs.impact?.rationale || 'Evaluates calendar rigidity & executive impact.',
      tone: 'text-[#1E40AF]',
    },
    {
      name: '4. Connection Agent',
      subtitle: 'Downstream transfer feasibility',
      icon: GitFork,
      metric:
        parsedOutputs.connection?.pMakeNextLeg != null
          ? `${(parsedOutputs.connection.pMakeNextLeg * 100).toFixed(0)}%`
          : '—',
      metricLabel: 'P(Make Next Leg)',
      rationale: parsedOutputs.connection?.rationale || 'Evaluates MCT buffer vs delayed leg ETA.',
      tone: 'text-[#102A43]',
    },
  ];

  const runCols: Column<NonNullable<ApiOrchestrationState['agentRuns']>[number]>[] = [
    { key: 'agentType', header: 'Workflow Stage', sortable: true, render: (r) => <span className="font-mono font-semibold text-[#102A43]">{r.agentType}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge variant={r.status === 'COMPLETED' ? 'success' : 'danger'}>{r.status}</Badge> },
    { key: 'durationMs', header: 'Latency', sortable: true, render: (r) => <span className="font-mono text-[#52677D]">{r.durationMs ?? 0}ms</span> },
    { key: 'completedAt', header: 'Executed At', sortable: true, render: (r) => <span className="font-mono text-xs text-[#52677D]">{r.completedAt ? new Date(r.completedAt).toLocaleString() : '—'}</span> },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/glass-cockpit-sky.svg"
        imageAlt="Commercial Glass Cockpit Avionics Overlooking Blue Sky"
        eyebrow="Google ADK 4-Agent Swarm"
        title="Autonomous AI Flight Dispatch & Airspace Risk Control"
        subtitle="Parallel Time, Risk, Impact, and Connection reasoning executing against live flight telemetry and deterministic policy gates."
        badgeText="ADK PIPELINE"
        origin={trips.find((t) => t.id === tripId)?.flightLegs[0]?.origin || 'SFO'}
        destination={trips.find((t) => t.id === tripId)?.flightLegs[0]?.destination || 'JFK'}
      />

      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Cpu className="h-4 w-4 text-[#2563EB]" />
            <select
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for agent swarm"
              className="rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] min-w-[240px] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            {latestDecision && <Badge variant="info">Policy Action: {latestDecision.action}</Badge>}
            {trips.find((t) => t.id === tripId)?.flightLegs[0] && (
              <RouteCorridorBadge
                origin={trips.find((t) => t.id === tripId)!.flightLegs[0]!.origin}
                destination={trips.find((t) => t.id === tripId)!.flightLegs[0]!.destination}
                disrupted={trips.find((t) => t.id === tripId)!.status === 'DISRUPTED'}
                compact
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => void loadState()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh State
            </Button>
            <Button variant="primary" size="sm" loading={isRunningAll} disabled={!tripId} onClick={() => void handleRunSwarm()} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Execute ADK Agent Swarm
            </Button>
          </div>
        </div>
        {liveError && <div className="mt-3 p-2.5 rounded-md bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]">{liveError}</div>}
      </Card>

      {/* Aviation Radar Swarm Scope & Pipeline */}
      <AviationRadarPanel
        quadrants={[
          {
            name: '1. Time Agent',
            metric:
              parsedOutputs.time?.pArriveByDeadline != null
                ? `${(parsedOutputs.time.pArriveByDeadline * 100).toFixed(1)}%`
                : 'READY',
            status:
              parsedOutputs.time?.pArriveByDeadline != null && parsedOutputs.time.pArriveByDeadline < 0.6
                ? 'ALERT'
                : 'ACTIVE',
            angleLabel: '045° ETA',
          },
          {
            name: '2. Risk Agent',
            metric:
              parsedOutputs.risk?.riskMultiplier != null ? `${parsedOutputs.risk.riskMultiplier.toFixed(2)}×` : 'READY',
            status:
              parsedOutputs.risk?.riskMultiplier != null && parsedOutputs.risk.riskMultiplier >= 1.5
                ? 'ALERT'
                : 'ACTIVE',
            angleLabel: '135° WX',
          },
          {
            name: '3. Impact Agent',
            metric:
              parsedOutputs.impact?.meetingWeight != null
                ? `${(parsedOutputs.impact.meetingWeight * 100).toFixed(0)}%`
                : 'READY',
            status: 'ACTIVE',
            angleLabel: '225° IMP',
          },
          {
            name: '4. Connection Agent',
            metric:
              parsedOutputs.connection?.pMakeNextLeg != null
                ? `${(parsedOutputs.connection.pMakeNextLeg * 100).toFixed(0)}%`
                : 'READY',
            status:
              parsedOutputs.connection?.pMakeNextLeg != null && parsedOutputs.connection.pMakeNextLeg < 0.5
                ? 'ALERT'
                : 'ACTIVE',
            angleLabel: '315° MCT',
          },
        ]}
        activeStages={[
          { label: '1. Event Ingress', state: 'done' },
          { label: '2. Google ADK Swarm', state: latestDecision || parsedOutputs.time ? 'done' : 'active' },
          { label: '3. Decision Policy', state: latestDecision ? 'done' : 'active' },
          { label: '4. Proposal Gate', state: (stateData?.approvalRequests?.length ?? 0) > 0 ? 'done' : 'pending' },
          { label: '5. Verifiers & Ledger', state: (stateData?.ledgerEntries?.length ?? 0) > 0 ? 'done' : 'pending' },
        ]}
      />

      {/* 4 Core Specialized Agents */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {agentCards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.name} variant="metric">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[#102A43]">{c.name}</div>
                    <div className="text-[11px] text-[#52677D]">{c.subtitle}</div>
                  </div>
                  <Icon className={`h-4 w-4 ${c.tone}`} />
                </div>
                <div className="pt-2 border-t border-[#D8E5F2]">
                  <div className={`text-2xl font-bold font-mono tabular-nums ${c.tone}`}>{c.metric}</div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[#52677D]">{c.metricLabel}</div>
                </div>
                <p className="text-xs text-[#52677D] leading-relaxed">{c.rationale}</p>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Decision Orchestrator + Downstream Workflows Summary */}
      {latestDecision && (
        <Card
          title="5. Decision Orchestrator & Downstream Workflows"
          subtitle="Deterministic policy gate (NORMAL / WARNING / CRITICAL / CONNECTION) feeding Notification & Recovery workflows"
          actions={
            <Button variant="ghost" size="sm" onClick={() => setShowRawJson((v) => !v)} leftIcon={<Terminal className="h-3.5 w-3.5" />}>
              {showRawJson ? 'Hide Payload' : 'Inspect Contract JSON'}
            </Button>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Selected Policy</div>
                <div className="font-mono font-bold text-[#102A43] mt-0.5">{latestDecision.action}</div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Delay Observed</div>
                <div className="font-mono font-bold text-[#D97706] mt-0.5">{latestDecision.delayMinutes}m</div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Proposals Pending</div>
                <div className="font-mono font-bold text-[#2563EB] mt-0.5">{stateData?.approvalRequests?.length ?? 0}</div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Agent Runs Logged</div>
                <div className="font-mono font-bold text-[#1E40AF] mt-0.5">{stateData?.agentRuns?.length ?? 0}</div>
              </div>
            </div>
            <p className="text-xs text-[#102A43]">{latestDecision.rationale}</p>

            {showRawJson && (
              <pre className="p-3 rounded-md bg-[#0B2239] border border-[#D8E5F2] text-[11px] font-mono text-[#7DD3FC] overflow-x-auto max-h-72">
                {JSON.stringify(liveResult ?? stateData, null, 2)}
              </pre>
            )}
          </div>
        </Card>
      )}

      {/* Recorded Runs Table */}
      <Card title="Persisted Agent Execution History" subtitle="SQLite agent_runs records for selected trip" noPadding>
        <DataTable
          columns={runCols}
          data={[...(stateData?.agentRuns ?? [])].reverse()}
          keyExtractor={(r) => r.id}
          pageSize={8}
          emptyMessage="No persisted agent runs for this trip yet. Click Execute ADK Agent Swarm above."
        />
      </Card>
    </div>
  );
}
