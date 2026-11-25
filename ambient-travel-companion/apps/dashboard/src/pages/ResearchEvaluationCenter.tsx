import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  CopyCheck,
  DollarSign,
  Download,
  FlaskConical,
  Play,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { BarDistributionChart, HorizontalComparisonChart } from '../components/ui/Charts';
import { SkeletonCard } from '../components/ui/Skeleton';
import { api } from '../services/api';

type ResearchTab = 'comparison' | 'cpr_cfs' | 'plg_nrcd' | 'experiments';

export function ResearchEvaluationCenter() {
  const [tab, setTab] = useState<ResearchTab>('comparison');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [trialsPerScenario, setTrialsPerScenario] = useState(2);
  const [experimentName, setExperimentName] = useState('ATC Research Evaluation Benchmark');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [overview, setOverview] = useState<Awaited<ReturnType<typeof api.getResearchOverview>> | null>(null);
  const [experiments, setExperiments] = useState<Awaited<ReturnType<typeof api.getResearchExperiments>>>([]);
  const [datasetsInfo, setDatasetsInfo] = useState<Awaited<ReturnType<typeof api.getResearchDatasets>> | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, exps, ds] = await Promise.all([
        api.getResearchOverview(),
        api.getResearchExperiments(),
        api.getResearchDatasets(),
      ]);
      setOverview(ov);
      setExperiments(exps);
      setDatasetsInfo(ds);
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to load research evaluation metrics.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRunExperiment = async () => {
    setRunning(true);
    setNotice(null);
    try {
      const res = await api.runResearchExperiment({
        name: experimentName,
        datasetId: 'ds-eval-v1',
        trialsPerScenario,
        seedBase: 42,
      });
      setNotice({
        kind: 'success',
        text: `Experiment ${res.experiment.id} completed across all 3 benchmark systems.`,
      });
      await loadData();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to execute research experiment.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleReproduce = async (id: string) => {
    setRunning(true);
    setNotice(null);
    try {
      const res = await api.reproduceResearchExperiment(id);
      setNotice({
        kind: res.deterministicMatch ? 'success' : 'error',
        text: `Reproduced ${res.originalExperimentId} → ${res.reproducedExperimentId} (deterministicMatch=${res.deterministicMatch}).`,
      });
      await loadData();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Reproduction failed.',
      });
    } finally {
      setRunning(false);
    }
  };

  if (loading && !overview) {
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

  const summary = overview?.metricsSummary;
  const latestExp = overview?.latestExperiment;
  const bySystem = latestExp?.summary?.bySystem
    ? Object.values(latestExp.summary.bySystem)
    : [];

  const trialCols: Column<NonNullable<typeof overview>['recentTrials'][number]>[] = [
    { key: 'scenarioId', header: 'Scenario / Trial', render: (r) => <div><div className="font-mono text-xs text-white">{r.scenarioId}</div><div className="text-[11px] font-mono text-slate-400">Trial #{r.trialNumber}</div></div> },
    {
      key: 'systemName',
      header: 'System',
      render: (r) => (
        <Badge variant={r.systemName === 'PROPOSED_ATC' ? 'success' : r.systemName === 'SINGLE_PROMPT_LLM' ? 'warning' : 'neutral'} size="sm">
          {r.systemName}
        </Badge>
      ),
    },
    { key: 'cprPercent', header: 'CPR %', render: (r) => <span className="font-mono text-xs text-[#20C7B7]">{r.cprPercent}%</span> },
    {
      key: 'cfsFeasible',
      header: 'CFS',
      render: (r) => (
        <Badge variant={r.cfsFeasible && !r.cfsHumanCorrectionRequired ? 'success' : 'danger'} size="sm">
          {r.cfsFeasible && !r.cfsHumanCorrectionRequired ? 'FEASIBLE' : 'VIOLATION'}
        </Badge>
      ),
    },
    {
      key: 'plgMinutes',
      header: 'PLG',
      render: (r) => (
        <span className="font-mono text-xs text-[#55A9FF]">
          {r.plgEligible && r.plgMinutes !== null ? `${r.plgMinutes}m` : 'Ineligible'}
        </span>
      ),
    },
    {
      key: 'nrcdDeltaUsd',
      header: 'Cost / NRCD',
      render: (r) => (
        <div className="font-mono text-xs">
          <span className="text-white">${r.totalRecoveryCostUsd.toFixed(0)}</span>
          <span className={r.nrcdDeltaUsd < 0 ? 'text-emerald-400 ml-1.5' : 'text-amber-400 ml-1.5'}>
            ({r.nrcdDeltaUsd >= 0 ? `+$${r.nrcdDeltaUsd}` : `-$${Math.abs(r.nrcdDeltaUsd)}`})
          </span>
        </div>
      ),
    },
  ];

  const cfsCols: Column<NonNullable<typeof overview>['recentCfs'][number]>[] = [
    { key: 'systemName', header: 'System', render: (r) => <Badge variant={r.systemName === 'PROPOSED_ATC' ? 'success' : 'neutral'} size="sm">{r.systemName}</Badge> },
    { key: 'tripId', header: 'Trip / Scope', render: (r) => <span className="font-mono text-xs text-slate-300 truncate max-w-[180px] block">{r.tripId}</span> },
    { key: 'feasible', header: 'Hard Constraints', render: (r) => <Badge variant={r.feasible ? 'success' : 'danger'} size="sm">{r.feasible ? 'SATISFIED' : `${r.hardViolationsCount} HARD VIOLATIONS`}</Badge> },
    { key: 'totalConstraintsChecked', header: 'Checks', render: (r) => <span className="font-mono text-xs">{r.totalConstraintsChecked}</span> },
    {
      key: 'violationsJson',
      header: 'Violation Evidence',
      render: (r) => {
        try {
          const list = JSON.parse(r.violationsJson) as Array<{ category: string; severity: string; message: string }>;
          return list.length === 0 ? (
            <span className="text-xs text-emerald-400">Zero violations</span>
          ) : (
            <span className="text-xs text-rose-300">{list.map((v) => `[${v.severity}] ${v.category}`).join(', ')}</span>
          );
        } catch {
          return <span className="text-xs text-slate-400">-</span>;
        }
      },
    },
  ];

  return (
    <div className="space-y-6">
      {/* Experiment Control Bar */}
      <Card>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <FlaskConical className="h-4.5 w-4.5 text-[#20C7B7]" />
              <h2 className="text-sm font-semibold text-white">Research Evaluation Center (CPR · CFS · PLG · NRCD)</h2>
              <Badge variant="info" size="sm">EVALUATION SPLIT ISOLATED</Badge>
            </div>
            <p className="text-xs text-slate-400">
              Executes and persists reproducible three-system benchmarks across identical itineraries, constraints, inventory snapshots, and cost assumptions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={experimentName}
              onChange={(e) => setExperimentName(e.target.value)}
              aria-label="Experiment name"
              className="rounded-md border border-[#293B50] bg-[#111E30] px-3 py-1.5 text-xs text-white min-w-[220px]"
            />
            <select
              value={trialsPerScenario}
              onChange={(e) => setTrialsPerScenario(Number(e.target.value))}
              aria-label="Trials per scenario"
              className="rounded-md border border-[#293B50] bg-[#111E30] px-2.5 py-1.5 text-xs font-mono text-white"
            >
              <option value={1}>1 trial/scen</option>
              <option value={2}>2 trials/scen</option>
              <option value={3}>3 trials/scen</option>
              <option value={5}>5 trials/scen</option>
            </select>
            <Button size="sm" variant="primary" loading={running} onClick={() => void handleRunExperiment()} leftIcon={<Play className="h-3.5 w-3.5" />}>
              Run Benchmark Experiment
            </Button>
            <Button size="sm" variant="ghost" loading={loading} onClick={() => void loadData()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={
            notice.kind === 'error'
              ? 'p-3.5 rounded-md bg-rose-950/40 border border-rose-500/40 text-xs text-rose-200'
              : 'p-3.5 rounded-md bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200'
          }
        >
          {notice.text}
        </div>
      )}

      {/* Four Core Research Metric KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card variant="metric">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Commitment Preservation (CPR)</span>
            <ShieldCheck className="h-4 w-4 text-[#20C7B7]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-[#20C7B7]">
            {summary?.cprPercent !== null && summary?.cprPercent !== undefined ? `${summary.cprPercent}%` : 'No Runs Yet'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {summary?.cprEvaluationsCount ?? 0} ATC baseline comparisons recorded
          </div>
        </Card>

        <Card variant="metric">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Constraint Feasibility (CFS)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-emerald-400">
            {summary?.cfsPercent !== null && summary?.cfsPercent !== undefined ? `${summary.cfsPercent}%` : 'No Runs Yet'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {summary?.cfsEvaluationsCount ?? 0} itineraries validated across 9 constraint rules
          </div>
        </Card>

        <Card variant="metric">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Proactive Lead-Time Gain (PLG)</span>
            <Clock className="h-4 w-4 text-[#55A9FF]" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-[#55A9FF]">
            {summary?.avgPlgMinutes !== null && summary?.avgPlgMinutes !== undefined ? `+${summary.avgPlgMinutes}m` : 'No Eligible Signal'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {summary?.plgEligibleCount ?? 0}/{summary?.plgTotalCount ?? 0} eligible confirmed early holds
          </div>
        </Card>

        <Card variant="metric">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Net Recovery Cost Delta (NRCD)</span>
            <DollarSign className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono text-white">
            {summary?.avgNrcdUsd !== null && summary?.avgNrcdUsd !== undefined
              ? `${summary.avgNrcdUsd < 0 ? `-$${Math.abs(summary.avgNrcdUsd)}` : `+$${summary.avgNrcdUsd}`}`
              : 'No Runs Yet'}
          </div>
          <div className="text-[11px] text-emerald-400 mt-1 font-mono">
            {summary?.avgCostSavingsPct !== null && summary?.avgCostSavingsPct !== undefined
              ? `${summary.avgCostSavingsPct}% savings vs reactive manual`
              : 'Run experiment to compute savings'}
          </div>
        </Card>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#293B50] pb-3">
        {(
          [
            { id: 'comparison', label: 'Three-System Comparison & Scenarios', icon: BarChart3 },
            { id: 'cpr_cfs', label: 'Commitment History & Constraint Violations', icon: AlertTriangle },
            { id: 'plg_nrcd', label: 'Proactive Timeline & Cost Breakdown', icon: DollarSign },
            { id: 'experiments', label: 'Experiment History & Export Reports', icon: Download },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                active
                  ? 'inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#16263A] text-[#20C7B7] border border-[#20C7B7]/40'
                  : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium text-slate-300 bg-[#111E30] border border-[#293B50] hover:text-white'
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: THREE-SYSTEM COMPARISON */}
      {tab === 'comparison' && (
        <div className="space-y-6">
          {bySystem.length === 0 ? (
            <Card title="No Benchmark Experiments Executed Yet">
              <p className="text-xs text-slate-400">
                Click <strong>Run Benchmark Experiment</strong> above to execute Single-Prompt LLM, Static Rule-Based, and Proposed ATC across the versioned evaluation scenarios.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card title="CPR & CFS Three-System Comparison" subtitle={`Latest Experiment: ${latestExp?.id} (${latestExp?.datasetVersion} ${latestExp?.datasetSplit})`}>
                <BarDistributionChart
                  unit="%"
                  data={bySystem.flatMap((s) => [
                    { label: `${s.systemName.slice(0, 6)} CPR`, value: s.cpr.mean, tone: s.systemName === 'PROPOSED_ATC' ? 'emerald' : 'sky' },
                    { label: `${s.systemName.slice(0, 6)} CFS`, value: s.cfsPercent, tone: s.systemName === 'PROPOSED_ATC' ? 'emerald' : 'amber' },
                  ])}
                />
              </Card>

              <Card title="Average Recovery Cost vs Reactive Manual ($ USD)" subtitle="Lower total cost produces negative NRCD savings">
                <HorizontalComparisonChart
                  unit=" USD"
                  data={bySystem.map((s) => ({
                    label: s.systemName,
                    value: s.totalRecoveryCostUsd.mean,
                    meta: `NRCD ${s.nrcdDeltaUsd.mean >= 0 ? `+$${s.nrcdDeltaUsd.mean}` : `-$${Math.abs(s.nrcdDeltaUsd.mean)}`} (${s.costSavingsPct.mean}% saved)`,
                    tone: s.systemName === 'PROPOSED_ATC' ? 'emerald' : s.systemName === 'SINGLE_PROMPT_LLM' ? 'amber' : 'rose',
                  }))}
                />
              </Card>
            </div>
          )}

          <Card title="Scenario-Wise & Trial-Wise Benchmark Results" noPadding>
            <DataTable
              columns={trialCols}
              data={overview?.recentTrials ?? []}
              keyExtractor={(r) => r.id}
              emptyMessage="No trial results recorded yet."
            />
          </Card>
        </div>
      )}

      {/* TAB 2: COMMITMENT HISTORY & CONSTRAINT VIOLATIONS */}
      {tab === 'cpr_cfs' && (
        <div className="space-y-6">
          <Card title="Constraint Feasibility Validations (9 Hard & Soft Rules)" noPadding>
            <DataTable
              columns={cfsCols}
              data={overview?.recentCfs ?? []}
              keyExtractor={(r) => r.id}
              emptyMessage="No constraint validations recorded yet."
            />
          </Card>

          <Card title="Commitment Preservation & Modification History" subtitle="Tracks every change and flags unnecessary modifications to unaffected commitments">
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {(overview?.recentModifications ?? []).map((m) => (
                <div key={m.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-white">
                      {m.modificationType} · <span className="text-slate-400">{m.actorId}</span>
                    </div>
                    <div className="text-slate-300 mt-0.5">{m.reason}</div>
                  </div>
                  <Badge variant={m.unnecessaryChangeDetected ? 'danger' : 'success'} size="sm">
                    {m.unnecessaryChangeDetected ? 'UNNECESSARY CHANGE' : 'NECESSARY'}
                  </Badge>
                </div>
              ))}
              {(overview?.recentModifications ?? []).length === 0 && (
                <p className="text-slate-400">No commitment modifications recorded yet.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: PROACTIVE INVENTORY TIMELINE & COST BREAKDOWN */}
      {tab === 'plg_nrcd' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <Card title="Proactive Inventory Event Timelines (PLG)" subtitle="Only CONFIRMED inventory secured prior to official announcement qualifies">
            <div className="space-y-2.5 max-h-96 overflow-y-auto text-xs">
              {(overview?.recentPlg ?? []).map((p) => (
                <div key={p.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-white">{p.systemName} · {p.holdState}</span>
                    <Badge variant={p.eligibleForPlg ? 'success' : 'neutral'} size="sm">
                      {p.eligibleForPlg && p.plgMinutes !== null ? `+${p.plgMinutes}m PLG` : 'INELIGIBLE'}
                    </Badge>
                  </div>
                  <div className="text-slate-400">
                    {p.ineligibleReason || `Confirmed ref: ${p.providerConfirmationRef}`}
                  </div>
                </div>
              ))}
              {(overview?.recentPlg ?? []).length === 0 && <p className="text-slate-400">No timelines recorded yet.</p>}
            </div>
          </Card>

          <Card title="Normalized Recovery Expense Ledger (USD)" subtitle="Idempotent per-event cost accounting across all categories">
            <div className="space-y-2.5 max-h-96 overflow-y-auto text-xs">
              {(overview?.recentExpenses ?? []).map((e) => (
                <div key={e.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-[#55A9FF]">{e.category} ({e.systemName})</div>
                    <div className="text-slate-300">{e.description}</div>
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <div className="text-white font-semibold">${e.normalizedUsd.toFixed(2)} USD</div>
                    <div className="text-[11px] text-slate-400">{e.originalAmount} {e.originalCurrency} · {e.costType}</div>
                  </div>
                </div>
              ))}
              {(overview?.recentExpenses ?? []).length === 0 && <p className="text-slate-400">No recovery expenses recorded yet.</p>}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: HISTORICAL EXPERIMENTS, REPRODUCIBILITY & EXPORT */}
      {tab === 'experiments' && (
        <div className="space-y-6">
          <Card title="Historical Research Experiments & Report Exports" subtitle="Reproduce any stored experiment or export persisted Markdown, CSV, or JSON reports">
            <div className="space-y-3">
              {experiments.map((exp) => (
                <div key={exp.id} className="p-4 rounded-md bg-[#111E30] border border-[#293B50] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-white flex items-center gap-2">
                      <span>{exp.name}</span>
                      <Badge variant="success" size="sm">{exp.status}</Badge>
                      <Badge variant="info" size="sm">{exp.datasetSplit} {exp.datasetVersion}</Badge>
                    </div>
                    <div className="font-mono text-[11px] text-slate-400 mt-1">
                      ID: {exp.id} · Trials/scen: {exp.trialsPerScenario} · {new Date(exp.createdAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void handleReproduce(exp.id)} leftIcon={<CopyCheck className="h-3.5 w-3.5" />}>
                      Reproduce
                    </Button>
                    <a
                      href={`/api/research/experiments/${exp.id}/report?format=markdown`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#293B50] bg-[#16263A] text-slate-200 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" /> MD
                    </a>
                    <a
                      href={`/api/research/experiments/${exp.id}/report?format=csv`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#293B50] bg-[#16263A] text-slate-200 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" /> CSV
                    </a>
                    <a
                      href={`/api/research/experiments/${exp.id}/report?format=json`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#293B50] bg-[#16263A] text-slate-200 hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5" /> JSON
                    </a>
                  </div>
                </div>
              ))}
              {experiments.length === 0 && (
                <p className="text-xs text-slate-400">No experiments executed yet.</p>
              )}
            </div>
          </Card>

          <Card title="Versioned Datasets & Split Isolation (Anti-Leakage)" subtitle="Evaluation experiments strictly enforce EVALUATION split">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(datasetsInfo?.datasets ?? []).map((ds) => (
                <div key={ds.id} className="p-3 rounded-md bg-[#111E30] border border-[#293B50] space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{ds.name} ({ds.version})</span>
                    <Badge variant={ds.split === 'EVALUATION' ? 'success' : 'warning'} size="sm">{ds.split}</Badge>
                  </div>
                  <div className="font-mono text-[11px] text-slate-400">
                    ID: {ds.id} · SHA256: {ds.checksumSha256.slice(0, 16)}…
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
