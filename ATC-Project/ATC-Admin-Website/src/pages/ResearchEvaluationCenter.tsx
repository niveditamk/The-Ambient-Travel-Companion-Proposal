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
import { AirportCodeBadge, AviationPageBanner, RouteCorridorBadge } from '../components/aviation';
import { api } from '../services/api';

type ResearchTab = 'comparison' | 'cpr_cfs' | 'plg_nrcd' | 'experiments';
type ResearchOverview = Awaited<ReturnType<typeof api.getResearchOverview>>;
type ResearchExperimentItem = Awaited<ReturnType<typeof api.getResearchExperiments>>[number];
type ResearchDatasetsInfo = Awaited<ReturnType<typeof api.getResearchDatasets>>;

function formatSignedUsd(value: number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value < 0) return `-$${Math.abs(value)}`;
  return `+$${value}`;
}

function getSystemBadgeVariant(systemName: string): 'success' | 'warning' | 'neutral' {
  if (systemName === 'PROPOSED_ATC') return 'success';
  if (systemName === 'SINGLE_PROMPT_LLM') return 'warning';
  return 'neutral';
}

function getSystemChartTone(systemName: string): 'royal' | 'amber' | 'rose' {
  if (systemName === 'PROPOSED_ATC') return 'royal';
  if (systemName === 'SINGLE_PROMPT_LLM') return 'amber';
  return 'rose';
}

function ResearchKpiGrid({ summary }: Readonly<{ summary: ResearchOverview['metricsSummary'] | undefined }>) {
  const cprDisplay =
    summary?.cprPercent !== null && summary?.cprPercent !== undefined ? `${summary.cprPercent}%` : 'No evaluation data available';
  const cfsDisplay =
    summary?.cfsPercent !== null && summary?.cfsPercent !== undefined ? `${summary.cfsPercent}%` : 'No evaluation data available';
  const plgDisplay =
    summary?.avgPlgMinutes !== null && summary?.avgPlgMinutes !== undefined
      ? `+${summary.avgPlgMinutes}m`
      : 'No Eligible Signal';
  const nrcdDisplay = formatSignedUsd(summary?.avgNrcdUsd) ?? 'No evaluation data available';
  const savingsDisplay =
    summary?.avgCostSavingsPct !== null && summary?.avgCostSavingsPct !== undefined
      ? `${summary.avgCostSavingsPct}% savings vs reactive manual`
      : 'Run experiment to compute savings';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Card variant="metric">
        <div className="flex items-center justify-between text-xs text-[#52677D]">
          <span>Commitment Preservation (CPR)</span>
          <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
        </div>
        <div className="mt-2 text-2xl font-bold font-mono text-[#2563EB]">{cprDisplay}</div>
        <div className="text-[11px] text-[#52677D] mt-1">
          {summary?.cprEvaluationsCount ?? 0} ATC baseline comparisons recorded
        </div>
      </Card>

      <Card variant="metric">
        <div className="flex items-center justify-between text-xs text-[#52677D]">
          <span>Constraint Feasibility (CFS)</span>
          <CheckCircle2 className="h-4 w-4 text-[#1E40AF]" />
        </div>
        <div className="mt-2 text-2xl font-bold font-mono text-[#1E40AF]">{cfsDisplay}</div>
        <div className="text-[11px] text-[#52677D] mt-1">
          {summary?.cfsEvaluationsCount ?? 0} itineraries validated across 9 constraint rules
        </div>
      </Card>

      <Card variant="metric">
        <div className="flex items-center justify-between text-xs text-[#52677D]">
          <span>Proactive Lead-Time Gain (PLG)</span>
          <Clock className="h-4 w-4 text-[#2563EB]" />
        </div>
        <div className="mt-2 text-2xl font-bold font-mono text-[#102A43]">{plgDisplay}</div>
        <div className="text-[11px] text-[#52677D] mt-1">
          {summary?.plgEligibleCount ?? 0}/{summary?.plgTotalCount ?? 0} eligible confirmed early holds
        </div>
      </Card>

      <Card variant="metric">
        <div className="flex items-center justify-between text-xs text-[#52677D]">
          <span>Net Recovery Cost Delta (NRCD)</span>
          <DollarSign className="h-4 w-4 text-[#D97706]" />
        </div>
        <div className="mt-2 text-2xl font-bold font-mono text-[#102A43]">{nrcdDisplay}</div>
        <div className="text-[11px] text-[#2563EB] mt-1 font-mono font-medium">{savingsDisplay}</div>
      </Card>
    </div>
  );
}

function ResearchComparisonTab({
  overview,
  trialCols,
}: Readonly<{
  overview: ResearchOverview | null;
  trialCols: Column<ResearchOverview['recentTrials'][number]>[];
}>) {
  const latestExp = overview?.latestExperiment;
  const bySystem = latestExp?.summary?.bySystem ? Object.values(latestExp.summary.bySystem) : [];

  return (
    <div className="space-y-6">
      {bySystem.length === 0 ? (
        <Card title="No Benchmark Experiments Executed Yet">
          <p className="text-xs text-[#52677D]">
            Click <strong>Run Benchmark Experiment</strong> above to execute Single-Prompt LLM, Static Rule-Based, and Proposed ATC across the versioned evaluation scenarios.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card
            title="CPR & CFS Three-System Comparison"
            subtitle={`Latest Experiment: ${latestExp?.id} (${latestExp?.datasetVersion} ${latestExp?.datasetSplit})`}
          >
            <BarDistributionChart
              unit="%"
              data={bySystem.flatMap((s) => [
                {
                  label: `${s.systemName.slice(0, 6)} CPR`,
                  value: s.cpr.mean,
                  tone: s.systemName === 'PROPOSED_ATC' ? 'royal' : 'sky',
                },
                {
                  label: `${s.systemName.slice(0, 6)} CFS`,
                  value: s.cfsPercent,
                  tone: s.systemName === 'PROPOSED_ATC' ? 'navy' : 'amber',
                },
              ])}
            />
          </Card>

          <Card
            title="Average Recovery Cost vs Reactive Manual ($ USD)"
            subtitle="Lower total cost produces negative NRCD savings"
          >
            <HorizontalComparisonChart
              unit=" USD"
              data={bySystem.map((s) => {
                const deltaStr = formatSignedUsd(s.nrcdDeltaUsd.mean) ?? '$0';
                return {
                  label: s.systemName,
                  value: s.totalRecoveryCostUsd.mean,
                  meta: `NRCD ${deltaStr} (${s.costSavingsPct.mean}% saved)`,
                  tone: getSystemChartTone(s.systemName),
                };
              })}
            />
          </Card>
        </div>
      )}

      <Card title="Scenario-Wise & Trial-Wise Benchmark Results" noPadding>
        <DataTable
          columns={trialCols}
          data={overview?.recentTrials ?? []}
          keyExtractor={(r) => r.id}
          emptyMessage="No evaluation data available."
        />
      </Card>
    </div>
  );
}

function ResearchCprCfsTab({
  overview,
  cfsCols,
}: Readonly<{
  overview: ResearchOverview | null;
  cfsCols: Column<ResearchOverview['recentCfs'][number]>[];
}>) {
  const modifications = overview?.recentModifications ?? [];
  return (
    <div className="space-y-6">
      <Card title="Constraint Feasibility Validations (9 Hard & Soft Rules)" noPadding>
        <DataTable
          columns={cfsCols}
          data={overview?.recentCfs ?? []}
          keyExtractor={(r) => r.id}
          emptyMessage="No evaluation data available."
        />
      </Card>

      <Card
        title="Commitment Preservation & Modification History"
        subtitle="Tracks every change and flags unnecessary modifications to unaffected commitments"
      >
        <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
          {modifications.map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-2"
            >
              <div>
                <div className="font-mono font-semibold text-[#102A43]">
                  {m.modificationType} · <span className="text-[#52677D]">{m.actorId}</span>
                </div>
                <div className="text-[#52677D] mt-0.5">{m.reason}</div>
              </div>
              <Badge variant={m.unnecessaryChangeDetected ? 'danger' : 'success'} size="sm">
                {m.unnecessaryChangeDetected ? 'UNNECESSARY CHANGE' : 'NECESSARY'}
              </Badge>
            </div>
          ))}
          {modifications.length === 0 && (
            <p className="text-[#52677D]">No commitment modifications recorded yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}

function ResearchPlgNrcdTab({ overview }: Readonly<{ overview: ResearchOverview | null }>) {
  const plgRows = overview?.recentPlg ?? [];
  const expenseRows = overview?.recentExpenses ?? [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <Card
        title="Proactive Inventory Event Timelines (PLG)"
        subtitle="Only CONFIRMED inventory secured prior to official announcement qualifies"
      >
        <div className="space-y-2.5 max-h-96 overflow-y-auto text-xs">
          {plgRows.map((p) => (
            <div key={p.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[#102A43]">
                  {p.systemName} · {p.holdState}
                </span>
                <Badge variant={p.eligibleForPlg ? 'success' : 'neutral'} size="sm">
                  {p.eligibleForPlg && p.plgMinutes !== null ? `+${p.plgMinutes}m PLG` : 'INELIGIBLE'}
                </Badge>
              </div>
              <div className="text-[#52677D]">
                {p.ineligibleReason || `Confirmed ref: ${p.providerConfirmationRef}`}
              </div>
            </div>
          ))}
          {plgRows.length === 0 && <p className="text-[#52677D]">No timelines recorded yet.</p>}
        </div>
      </Card>

      <Card
        title="Normalized Recovery Expense Ledger (USD)"
        subtitle="Idempotent per-event cost accounting across all categories"
      >
        <div className="space-y-2.5 max-h-96 overflow-y-auto text-xs">
          {expenseRows.map((e) => (
            <div
              key={e.id}
              className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-2"
            >
              <div>
                <div className="font-mono font-semibold text-[#2563EB]">
                  {e.category} ({e.systemName})
                </div>
                <div className="text-[#52677D]">{e.description}</div>
              </div>
              <div className="text-right font-mono shrink-0">
                <div className="text-[#102A43] font-semibold">${e.normalizedUsd.toFixed(2)} USD</div>
                <div className="text-[11px] text-[#52677D]">
                  {e.originalAmount} {e.originalCurrency} · {e.costType}
                </div>
              </div>
            </div>
          ))}
          {expenseRows.length === 0 && <p className="text-[#52677D]">No recovery expenses recorded yet.</p>}
        </div>
      </Card>
    </div>
  );
}

function ResearchExperimentsTab({
  experiments,
  datasetsInfo,
  onReproduce,
}: Readonly<{
  experiments: ResearchExperimentItem[];
  datasetsInfo: ResearchDatasetsInfo | null;
  onReproduce: (id: string) => void;
}>) {
  return (
    <div className="space-y-6">
      <Card
        title="Historical Research Experiments & Report Exports"
        subtitle="Reproduce any stored experiment or export persisted Markdown, CSV, or JSON reports"
      >
        <div className="space-y-3">
          {experiments.map((exp) => (
            <div
              key={exp.id}
              className="p-4 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-semibold text-[#102A43] flex items-center gap-2">
                  <span>{exp.name}</span>
                  <Badge variant="success" size="sm">{exp.status}</Badge>
                  <Badge variant="info" size="sm">
                    {exp.datasetSplit} {exp.datasetVersion}
                  </Badge>
                </div>
                <div className="font-mono text-[11px] text-[#52677D] mt-1">
                  ID: {exp.id} · Trials/scen: {exp.trialsPerScenario} · {new Date(exp.createdAt).toLocaleString()}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onReproduce(exp.id)}
                  leftIcon={<CopyCheck className="h-3.5 w-3.5" />}
                >
                  Reproduce
                </Button>
                <a
                  href={`/api/research/experiments/${exp.id}/report?format=markdown`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D8E5F2] bg-white text-[#102A43] hover:bg-[#EAF4FF]"
                >
                  <Download className="h-3.5 w-3.5" /> MD
                </a>
                <a
                  href={`/api/research/experiments/${exp.id}/report?format=csv`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D8E5F2] bg-white text-[#102A43] hover:bg-[#EAF4FF]"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </a>
                <a
                  href={`/api/research/experiments/${exp.id}/report?format=json`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#D8E5F2] bg-white text-[#102A43] hover:bg-[#EAF4FF]"
                >
                  <Download className="h-3.5 w-3.5" /> JSON
                </a>
              </div>
            </div>
          ))}
          {experiments.length === 0 && <p className="text-xs text-[#52677D]">No experiments executed yet.</p>}
        </div>
      </Card>

      <Card
        title="Versioned Datasets & Split Isolation (Anti-Leakage)"
        subtitle="Evaluation experiments strictly enforce EVALUATION split"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {(datasetsInfo?.datasets ?? []).map((ds) => (
            <div key={ds.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#102A43]">
                  {ds.name} ({ds.version})
                </span>
                <Badge variant={ds.split === 'EVALUATION' ? 'success' : 'warning'} size="sm">
                  {ds.split}
                </Badge>
              </div>
              <div className="font-mono text-[11px] text-[#52677D]">
                ID: {ds.id} · SHA256: {ds.checksumSha256.slice(0, 16)}…
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

const TABS: Array<{ id: ResearchTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'comparison', label: 'Three-System Comparison & Scenarios', icon: BarChart3 },
  { id: 'cpr_cfs', label: 'Commitment History & Constraint Violations', icon: AlertTriangle },
  { id: 'plg_nrcd', label: 'Proactive Timeline & Cost Breakdown', icon: DollarSign },
  { id: 'experiments', label: 'Experiment History & Export Reports', icon: Download },
];

export function ResearchEvaluationCenter() {
  const [tab, setTab] = useState<ResearchTab>('comparison');
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [trialsPerScenario, setTrialsPerScenario] = useState(2);
  const [experimentName, setExperimentName] = useState('ATC Research Evaluation Benchmark');
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [overview, setOverview] = useState<ResearchOverview | null>(null);
  const [experiments, setExperiments] = useState<ResearchExperimentItem[]>([]);
  const [datasetsInfo, setDatasetsInfo] = useState<ResearchDatasetsInfo | null>(null);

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

  const trialCols: Column<ResearchOverview['recentTrials'][number]>[] = [
    {
      key: 'scenarioId',
      header: 'Scenario / Trial',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold text-[#102A43]">{r.scenarioId}</div>
          <div className="text-[11px] font-mono text-[#52677D]">Trial #{r.trialNumber}</div>
        </div>
      ),
    },
    {
      key: 'systemName',
      header: 'System',
      render: (r) => (
        <Badge variant={getSystemBadgeVariant(r.systemName)} size="sm">
          {r.systemName}
        </Badge>
      ),
    },
    {
      key: 'cprPercent',
      header: 'CPR %',
      render: (r) => <span className="font-mono text-xs font-semibold text-[#2563EB]">{r.cprPercent}%</span>,
    },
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
        <span className="font-mono text-xs font-semibold text-[#1E40AF]">
          {r.plgEligible && r.plgMinutes !== null ? `${r.plgMinutes}m` : 'Ineligible'}
        </span>
      ),
    },
    {
      key: 'nrcdDeltaUsd',
      header: 'Cost / NRCD',
      render: (r) => {
        const deltaStr = formatSignedUsd(r.nrcdDeltaUsd) ?? '$0';
        return (
          <div className="font-mono text-xs">
            <span className="text-[#102A43] font-semibold">${r.totalRecoveryCostUsd.toFixed(0)}</span>
            <span className={r.nrcdDeltaUsd < 0 ? 'text-[#2563EB] font-semibold ml-1.5' : 'text-[#D97706] ml-1.5'}>
              ({deltaStr})
            </span>
          </div>
        );
      },
    },
  ];

  const cfsCols: Column<ResearchOverview['recentCfs'][number]>[] = [
    {
      key: 'systemName',
      header: 'System',
      render: (r) => (
        <Badge variant={r.systemName === 'PROPOSED_ATC' ? 'success' : 'neutral'} size="sm">
          {r.systemName}
        </Badge>
      ),
    },
    {
      key: 'tripId',
      header: 'Trip / Scope',
      render: (r) => (
        <span className="font-mono text-xs text-[#52677D] truncate max-w-[180px] block">{r.tripId}</span>
      ),
    },
    {
      key: 'feasible',
      header: 'Hard Constraints',
      render: (r) => (
        <Badge variant={r.feasible ? 'success' : 'danger'} size="sm">
          {r.feasible ? 'SATISFIED' : `${r.hardViolationsCount} HARD VIOLATIONS`}
        </Badge>
      ),
    },
    {
      key: 'totalConstraintsChecked',
      header: 'Checks',
      render: (r) => <span className="font-mono text-xs text-[#102A43]">{r.totalConstraintsChecked}</span>,
    },
    {
      key: 'violationsJson',
      header: 'Violation Evidence',
      render: (r) => {
        try {
          const list = JSON.parse(r.violationsJson) as Array<{
            category: string;
            severity: string;
            message: string;
          }>;
          return list.length === 0 ? (
            <span className="text-xs text-[#2563EB] font-medium">Zero violations</span>
          ) : (
            <span className="text-xs text-[#DC2626] font-medium">
              {list.map((v) => `[${v.severity}] ${v.category}`).join(', ')}
            </span>
          );
        } catch {
          return <span className="text-xs text-[#52677D]">-</span>;
        }
      },
    },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/dispatch-research-office.jpg"
        imageAlt="Aviation Research and Flight Dispatch Laboratory"
        eyebrow="Empirical Aviation Disruption Evaluation"
        title="Four-Metric Quantitative Benchmark & Comparative Systems Lab"
        subtitle="Measured Commitment Preservation (CPR), Constraint Feasibility (CFS), Proactive Lead-Time Gain (PLG), and Net Recovery Cost Delta (NRCD)."
        badgeText="EVALUATION SPLIT"
        origin="SFO"
        destination="LHR"
      />

      {/* Experiment Control Bar */}
      <Card>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <FlaskConical className="h-4.5 w-4.5 text-[#2563EB]" />
              <h2 className="text-sm font-semibold text-[#102A43]">Research Evaluation Center (CPR · CFS · PLG · NRCD)</h2>
              <Badge variant="info" size="sm">EVALUATION SPLIT ISOLATED</Badge>
              <Badge variant="warning" size="sm">SIMULATED BENCHMARK CORPUS</Badge>
            </div>
            <p className="text-xs text-[#52677D]">
              Executes and persists reproducible three-system benchmarks across identical itineraries, constraints, simulated inventory depletion, and independent reactive manual baselines.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={experimentName}
              onChange={(e) => setExperimentName(e.target.value)}
              aria-label="Experiment name"
              className="rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs text-[#102A43] min-w-[220px]"
            />
            <select
              value={trialsPerScenario}
              onChange={(e) => setTrialsPerScenario(Number(e.target.value))}
              aria-label="Trials per scenario"
              className="rounded-md border border-[#D8E5F2] bg-white px-2.5 py-1.5 text-xs font-mono text-[#102A43]"
            >
              <option value={1}>1 trial/scen</option>
              <option value={2}>2 trials/scen</option>
              <option value={3}>3 trials/scen</option>
              <option value={5}>5 trials/scen</option>
            </select>
            <Button
              size="sm"
              variant="primary"
              loading={running}
              onClick={() => void handleRunExperiment()}
              leftIcon={<Play className="h-3.5 w-3.5" />}
            >
              Run Benchmark Experiment
            </Button>
            <Button
              size="sm"
              variant="ghost"
              loading={loading}
              onClick={() => void loadData()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </div>
        </div>
      </Card>

      {notice &&
        (notice.kind === 'error' ? (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]"
          >
            {notice.text}
          </div>
        ) : (
          <output className="block p-3.5 rounded-lg bg-[#EAF4FF] border border-[#2563EB]/30 text-xs text-[#1E40AF]">
            {notice.text}
          </output>
        ))}

      {/* Aviation Scenario Telemetry Corridor Banner */}
      <div className="bg-white border border-[#D8E5F2] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <RouteCorridorBadge origin="SFO" destination="JFK" disrupted={false} compact />
          <RouteCorridorBadge origin="ORD" destination="LHR" disrupted compact />
          <span className="text-[#52677D]">
            Simulated Benchmark Airspace: North America &amp; Transatlantic Multi-Leg Disruption Suite
          </span>
        </div>
        <AirportCodeBadge code="SIM" showCity={false} highlight="royal" size="sm" />
      </div>

      {/* Four Core Research Metric KPI Cards */}
      <ResearchKpiGrid summary={overview?.metricsSummary} />

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#D8E5F2] pb-3">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                active
                  ? 'inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#2563EB] text-white shadow-xs'
                  : 'inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium text-[#52677D] bg-white border border-[#D8E5F2] hover:text-[#102A43] hover:bg-[#EAF4FF]'
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'comparison' && <ResearchComparisonTab overview={overview} trialCols={trialCols} />}
      {tab === 'cpr_cfs' && <ResearchCprCfsTab overview={overview} cfsCols={cfsCols} />}
      {tab === 'plg_nrcd' && <ResearchPlgNrcdTab overview={overview} />}
      {tab === 'experiments' && (
        <ResearchExperimentsTab
          experiments={experiments}
          datasetsInfo={datasetsInfo}
          onReproduce={(id) => void handleReproduce(id)}
        />
      )}
    </div>
  );
}
