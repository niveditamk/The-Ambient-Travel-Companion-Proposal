import { useCallback, useEffect, useState } from 'react';
import { Activity, Clock, Cpu, GitFork, Play, RefreshCw, ShieldAlert, Target, Terminal } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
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
      tone: 'text-[#55A9FF]',
    },
    {
      name: '2. Risk Agent',
      subtitle: 'Weather & disruption severity (1.0–2.0×)',
      icon: ShieldAlert,
      metric:
        parsedOutputs.risk?.riskMultiplier != null ? `${parsedOutputs.risk.riskMultiplier.toFixed(2)}×` : '—',
      metricLabel: 'Risk Multiplier',
      rationale: parsedOutputs.risk?.rationale || 'Awaiting weather & delay risk computation.',
      tone: 'text-amber-400',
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
      tone: 'text-emerald-400',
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
      tone: 'text-indigo-400',
    },
  ];

  const runCols: Column<NonNullable<ApiOrchestrationState['agentRuns']>[number]>[] = [
    { key: 'agentType', header: 'Workflow Stage', sortable: true, render: (r) => <span className="font-mono font-semibold text-white">{r.agentType}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge variant={r.status === 'COMPLETED' ? 'success' : 'danger'}>{r.status}</Badge> },
    { key: 'durationMs', header: 'Latency', sortable: true, render: (r) => <span className="font-mono text-slate-300">{r.durationMs ?? 0}ms</span> },
    { key: 'completedAt', header: 'Executed At', sortable: true, render: (r) => <span className="font-mono text-xs text-slate-400">{r.completedAt ? new Date(r.completedAt).toLocaleString() : '—'}</span> },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Cpu className="h-4 w-4 text-[#55A9FF]" />
            <select
              value={tripId}
              disabled={tripsLoading}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for agent swarm"
              className="rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100 min-w-[240px]"
            >
              <option value="">Select a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
            {latestDecision && <Badge variant="info">Policy Action: {latestDecision.action}</Badge>}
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
        {liveError && <div className="mt-3 p-2.5 rounded-md bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200">{liveError}</div>}
      </Card>

      {/* 4 Core Specialized Agents */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {agentCards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.name} variant="metric">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.subtitle}</div>
                  </div>
                  <Icon className={`h-4 w-4 ${c.tone}`} />
                </div>
                <div className="pt-2 border-t border-[#293B50]">
                  <div className={`text-2xl font-bold font-mono tabular-nums ${c.tone}`}>{c.metric}</div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">{c.metricLabel}</div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{c.rationale}</p>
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
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Selected Policy</div>
                <div className="font-mono font-bold text-white mt-0.5">{latestDecision.action}</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Delay Observed</div>
                <div className="font-mono font-bold text-amber-300 mt-0.5">{latestDecision.delayMinutes}m</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Proposals Pending</div>
                <div className="font-mono font-bold text-[#20C7B7] mt-0.5">{stateData?.approvalRequests?.length ?? 0}</div>
              </div>
              <div className="p-3 rounded-md bg-[#111E30] border border-[#293B50]">
                <div className="text-slate-400">Agent Runs Logged</div>
                <div className="font-mono font-bold text-emerald-400 mt-0.5">{stateData?.agentRuns?.length ?? 0}</div>
              </div>
            </div>
            <p className="text-xs text-slate-200">{latestDecision.rationale}</p>

            {showRawJson && (
              <pre className="p-3 rounded-md bg-[#111E30] border border-[#293B50] text-[11px] font-mono text-sky-200 overflow-x-auto max-h-72">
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
