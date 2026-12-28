import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  Gauge,
  GitBranch,
  Lock,
  MessageSquarePlus,
  PackageCheck,
  Play,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { DataTable, type Column } from '../components/ui/DataTable';
import { BarDistributionChart, HorizontalComparisonChart } from '../components/ui/Charts';
import { StatusIndicator } from '../components/ui/StatusIndicator';
import { AviationPageBanner, AviationRadarPanel, AirportCodeBadge } from '../components/aviation';
import { useTrips } from '../hooks/useTrips';
import { useOptionalAuth } from '../contexts/AuthContext';
import { api } from '../services/api';

type TabKey = 'operations' | 'policies_feedback' | 'inventory' | 'analytics_security';

export function HybridWorkflowCenter() {
  const { trips, refresh: refreshTrips } = useTrips();
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;

  const [tab, setTab] = useState<TabKey>('operations');
  const [tripId, setTripId] = useState('');
  const [delayOverride, setDelayOverride] = useState<number>(45);
  const [modeReason, setModeReason] = useState('Operational policy switch via ATC Hybrid Console');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [modeData, setModeData] = useState<Awaited<ReturnType<typeof api.getWorkflowMode>> | null>(null);
  const [policies, setPolicies] = useState<Awaited<ReturnType<typeof api.getWorkflowPolicies>>>([]);
  const [instances, setInstances] = useState<Awaited<ReturnType<typeof api.getWorkflowInstances>>>([]);
  const [executions, setExecutions] = useState<Awaited<ReturnType<typeof api.getWorkflowExecutions>>>([]);
  const [humanDecisions, setHumanDecisions] = useState<Awaited<ReturnType<typeof api.getHumanDecisions>>>([]);
  const [feedbackRows, setFeedbackRows] = useState<Awaited<ReturnType<typeof api.getWorkflowFeedback>>>([]);
  const [inventoryData, setInventoryData] = useState<Awaited<ReturnType<typeof api.getWorkflowInventory>> | null>(null);
  const [inventoryHistory, setInventoryHistory] = useState<Awaited<ReturnType<typeof api.getInventoryHistory>>>([]);
  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof api.getWorkflowAnalytics>> | null>(null);
  const [security, setSecurity] = useState<Awaited<ReturnType<typeof api.getWorkflowSecurity>> | null>(null);
  const [auditRows, setAuditRows] = useState<Awaited<ReturnType<typeof api.getWorkflowAudit>>>([]);

  // Human decision / manual recommendation inputs
  const [decisionRationale, setDecisionRationale] = useState('Verified alternative option aligns with traveller priority and policy limits.');
  const [manualDesc, setManualDesc] = useState('Protected hotel late check-in & executive ground transfer');
  const [manualCost, setManualCost] = useState<number>(95);
  const [changesText, setChangesText] = useState('Provide lower-cost direct option under $250 limit.');

  // Feedback form
  const [fbType, setFbType] = useState<
    'ACCEPTANCE_RATIONALE' | 'REJECTION_RATIONALE' | 'ANALYSIS_CORRECTION' | 'MODIFICATION' | 'MANUAL_RECOMMENDATION' | 'OPERATIONAL_RULE'
  >('ANALYSIS_CORRECTION');
  const [fbRationale, setFbRationale] = useState('Connection buffer at hub requires +15m transfer allowance during evening bank.');

  useEffect(() => {
    if (!tripId && trips.length) {
      setTripId(trips.find((t) => t.status === 'DISRUPTED')?.id ?? trips[0]!.id);
    }
  }, [tripId, trips]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [m, p, inst, exec, hd, fb, inv, invHist, an, sec, aud] = await Promise.all([
        api.getWorkflowMode().catch(() => null),
        api.getWorkflowPolicies().catch(() => []),
        api.getWorkflowInstances().catch(() => []),
        api.getWorkflowExecutions().catch(() => []),
        api.getHumanDecisions().catch(() => []),
        api.getWorkflowFeedback().catch(() => []),
        api.getWorkflowInventory(tripId || undefined).catch(() => null),
        api.getInventoryHistory().catch(() => []),
        api.getWorkflowAnalytics().catch(() => null),
        api.getWorkflowSecurity().catch(() => null),
        api.getWorkflowAudit().catch(() => []),
      ]);
      if (m) setModeData(m);
      setPolicies(p);
      setInstances(inst);
      setExecutions(exec);
      setHumanDecisions(hd);
      setFeedbackRows(fb);
      if (inv) setInventoryData(inv);
      setInventoryHistory(invHist);
      if (an) setAnalytics(an);
      if (sec) setSecurity(sec);
      setAuditRows(aud);
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activeMode = modeData?.current.mode ?? analytics?.activeMode.mode ?? 'HUMAN_CONTROLLED';
  const canGovern = user?.role === 'ADMIN' || user?.role === 'APPROVER';

  const handleModeSwitch = async (targetMode: 'HUMAN_CONTROLLED' | 'FULLY_AUTOMATED') => {
    setNotice(null);
    try {
      const res = await api.switchWorkflowMode({ mode: targetMode, reason: modeReason });
      setNotice({ kind: 'success', text: `Switched operating mode to ${res.mode} (by ${res.changedBy}).` });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Mode switch rejected by backend RBAC.' });
    }
  };

  const handleRunWorkflow = async (modeOverride?: 'HUMAN_CONTROLLED' | 'FULLY_AUTOMATED', requestedActionType?: string) => {
    if (!tripId) return;
    setNotice(null);
    setLoading(true);
    try {
      const res = await api.runHybridWorkflow({
        tripId,
        modeOverride,
        delayMinutesOverride: delayOverride,
        requestedActionType,
      });
      setNotice({
        kind: 'success',
        text: `Workflow ${res.workflow.id} [${res.workflow.mode}] → Route: ${res.workflow.routingDecision} · Status: ${res.workflow.status}`,
      });
      await Promise.all([loadAll(), refreshTrips()]);
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Workflow execution failed.' });
    } finally {
      setLoading(false);
    }
  };

  const handleHumanDecision = async (
    instanceId: string,
    decisionType: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES' | 'MODIFY_AI' | 'MANUAL_RECOMMENDATION',
  ) => {
    setNotice(null);
    try {
      const res = await api.submitWorkflowDecision(instanceId, {
        decisionType,
        rationale: decisionRationale,
        changesRequested: decisionType === 'REQUEST_CHANGES' ? changesText : undefined,
        modifiedOption:
          decisionType === 'MODIFY_AI'
            ? { type: 'MODIFY_HOTEL', description: `${manualDesc} (Human Modified)`, costUsd: manualCost }
            : undefined,
        manualRecommendation:
          decisionType === 'MANUAL_RECOMMENDATION'
            ? { type: 'MODIFY_HOTEL', description: manualDesc, costUsd: manualCost }
            : undefined,
      });
      setNotice({
        kind: 'success',
        text: `Human decision (${decisionType}) recorded for ${res.workflow.id} → ${res.workflow.status}`,
      });
      await Promise.all([loadAll(), refreshTrips()]);
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Decision failed or blocked by security.' });
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tripId) return;
    setNotice(null);
    try {
      await api.submitWorkflowFeedback({
        tripId,
        workflowInstanceId: instances[0]?.id,
        feedbackType: fbType,
        rating: 4,
        rationale: fbRationale,
        humanCorrection: { recommendedBufferAddMin: 15 },
      });
      setNotice({ kind: 'success', text: 'Human feedback recorded as PENDING until validated by an authorized reviewer.' });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Failed to submit feedback.' });
    }
  };

  const handleValidateFeedback = async (id: string, approved: boolean) => {
    setNotice(null);
    try {
      await api.validateWorkflowFeedback(id, approved);
      setNotice({ kind: 'success', text: `Feedback ${id} ${approved ? 'VALIDATED' : 'REJECTED'}.` });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Feedback validation failed.' });
    }
  };

  const handleImprovementCycle = async () => {
    setNotice(null);
    try {
      const res = await api.runImprovementCycle(false);
      setNotice({
        kind: res.created ? 'success' : 'error',
        text: res.created
          ? `Created candidate model version ${res.modelVersion?.version} from validated feedback.`
          : res.reason || 'No validated feedback available.',
      });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Improvement cycle failed.' });
    }
  };

  const handlePromoteModel = async (versionId: string) => {
    setNotice(null);
    try {
      const res = await api.promoteModelVersion(versionId);
      setNotice({ kind: 'success', text: `Promoted ${res.version} to ACTIVE.` });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Model promotion requires ADMIN role.' });
    }
  };

  const handleRevalidateInv = async (invId: string) => {
    setNotice(null);
    try {
      const res = await api.revalidateInventory(invId);
      setNotice({ kind: res.valid ? 'success' : 'error', text: `Inventory ${invId}: ${res.reason}` });
      await loadAll();
    } catch (err) {
      setNotice({ kind: 'error', text: err instanceof Error ? err.message : 'Inventory revalidation failed.' });
    }
  };

  const pendingApprovals = instances.filter(
    (w) => w.status === 'AWAITING_HUMAN' || w.status === 'ESCALATED' || w.status === 'CHANGES_REQUESTED',
  );

  const instanceCols: Column<(typeof instances)[number]>[] = [
    {
      key: 'id',
      header: 'Workflow / Trip',
      render: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold text-[#102A43]">{r.id}</div>
          <div className="font-mono text-[11px] text-[#52677D]">{r.tripId}</div>
        </div>
      ),
    },
    {
      key: 'mode',
      header: 'Mode & Route',
      render: (r) => (
        <div className="space-y-1">
          <Badge variant={r.mode === 'FULLY_AUTOMATED' ? 'info' : 'warning'} size="sm">
            {r.mode}
          </Badge>
          <div className="text-[11px] font-mono text-[#2563EB]">{r.routingDecision}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={
            r.status === 'VERIFIED' || r.status === 'EXECUTED'
              ? 'success'
              : r.status === 'REJECTED' || r.status === 'FAILED'
              ? 'danger'
              : 'warning'
          }
          size="sm"
        >
          {r.status}
        </Badge>
      ),
    },
    {
      key: 'recoveryCostUsd',
      header: 'Cost / Risk',
      render: (r) => (
        <div className="font-mono text-xs">
          <span className="text-[#102A43] font-semibold">${r.recoveryCostUsd.toFixed(0)}</span>
          <span className="text-[#52677D] ml-1.5">({r.disruptionSeverity})</span>
        </div>
      ),
    },
    {
      key: 'explanation',
      header: 'Policy Trace',
      render: (r) => <span className="text-xs text-[#52677D] line-clamp-2 max-w-xs">{r.explanation}</span>,
    },
  ];

  const executionCols: Column<(typeof executions)[number]>[] = [
    { key: 'id', header: 'Execution ID', render: (r) => <span className="font-mono text-xs text-[#102A43] font-semibold">{r.id}</span> },
    { key: 'mode', header: 'Mode', render: (r) => <Badge variant={r.mode === 'FULLY_AUTOMATED' ? 'info' : 'neutral'} size="sm">{r.mode}</Badge> },
    { key: 'actionType', header: 'Action', render: (r) => <span className="font-mono text-xs text-[#2563EB] font-semibold">{r.actionType}</span> },
    { key: 'provider', header: 'Provider / Ref', render: (r) => <span className="text-xs text-[#52677D]">{r.provider} · {r.providerRef}</span> },
    {
      key: 'status',
      header: 'Verification',
      render: (r) => <Badge variant={r.status === 'VERIFIED' ? 'success' : 'danger'} size="sm">{r.status}</Badge>,
    },
    { key: 'latencyMs', header: 'Latency', render: (r) => <span className="font-mono text-xs tabular-nums text-[#102A43]">{r.latencyMs}ms</span> },
  ];

  const inventoryCols: Column<NonNullable<typeof inventoryData>['items'][number]>[] = [
    {
      key: 'title',
      header: 'Option / Provider',
      render: (r) => (
        <div>
          <div className="text-xs font-semibold text-[#102A43]">{r.title}</div>
          <div className="text-[11px] font-mono text-[#52677D]">
            {r.provider} · {r.providerRef} · <span className="text-[#2563EB] font-semibold">{r.inventoryLabel}</span>
          </div>
        </div>
      ),
    },
    { key: 'category', header: 'Category', render: (r) => <Badge variant="neutral" size="sm">{r.category}</Badge> },
    {
      key: 'availabilityStatus',
      header: 'Availability',
      render: (r) => (
        <div className="space-y-0.5">
          <Badge variant={r.availabilityStatus === 'AVAILABLE' ? 'success' : r.availabilityStatus === 'LIMITED' ? 'warning' : 'danger'} size="sm">
            {r.availabilityStatus} ({r.availableUnits})
          </Badge>
          {r.stale && <div className="text-[10px] text-[#D97706] font-mono font-semibold">STALE — REVALIDATE</div>}
        </div>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      render: (r) => <span className="font-mono text-xs font-semibold text-[#102A43]">{r.currency} ${r.price.toFixed(0)}</span>,
    },
    {
      key: 'lastVerifiedAt',
      header: 'Last Verified',
      render: (r) => <span className="font-mono text-[11px] text-[#52677D]">{new Date(r.lastVerifiedAt).toLocaleTimeString()}</span>,
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <Button size="sm" variant="secondary" onClick={() => void handleRevalidateInv(r.id)}>
          Revalidate
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <AviationPageBanner
        imageSrc="/images/aircraft-takeoff-runway.jpg"
        imageAlt="Aircraft Climbing Above Sunlit Runway"
        eyebrow="Mode A & Mode B Command Center"
        title="Human-in-the-Loop & Policy-Gated Flight Recovery Automation"
        subtitle="Switch between AI-Assisted and Automated execution modes with live inventory revalidation, spending caps, and feedback tuning."
        badgeText={activeMode === 'FULLY_AUTOMATED' ? 'AUTOMATED MODE' : 'HUMAN-ASSISTED'}
        origin={trips.find((t) => t.id === tripId)?.flightLegs[0]?.origin || 'ORD'}
        destination={trips.find((t) => t.id === tripId)?.flightLegs[0]?.destination || 'LHR'}
      />

      {/* Top Control Bar: Mode A vs Mode B + Workflow Trigger */}
      <Card>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <GitBranch className="h-4.5 w-4.5 text-[#2563EB]" />
              <h2 className="text-sm font-semibold text-[#102A43]">Hybrid Human-in-the-Loop &amp; Automated Agentic Workflow</h2>
              <Badge variant={activeMode === 'FULLY_AUTOMATED' ? 'info' : 'warning'} pulse>
                {activeMode === 'FULLY_AUTOMATED' ? 'MODE B: FULLY AUTOMATED' : 'MODE A: HUMAN-CONTROLLED'}
              </Badge>
              {user && (
                <Badge variant={canGovern ? 'success' : 'neutral'} size="sm">
                  {user.name} ({user.role})
                </Badge>
              )}
            </div>
            <p className="text-xs text-[#52677D]">
              Configurable policy engine with mandatory spending-limit governance, live inventory revalidation, feedback loop &amp; lead-time measurement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={activeMode === 'HUMAN_CONTROLLED' ? 'primary' : 'outline'}
              onClick={() => void handleModeSwitch('HUMAN_CONTROLLED')}
              leftIcon={<UserCheck className="h-3.5 w-3.5" />}
            >
              Mode A: Human-Controlled
            </Button>
            <Button
              size="sm"
              variant={activeMode === 'FULLY_AUTOMATED' ? 'primary' : 'outline'}
              onClick={() => void handleModeSwitch('FULLY_AUTOMATED')}
              leftIcon={<Bot className="h-3.5 w-3.5" />}
            >
              Mode B: Fully Automated
            </Button>
            <Button size="sm" variant="ghost" loading={loading} onClick={() => void loadAll()} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#D8E5F2] grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">Target Trip Itinerary</label>
            <select
              value={tripId}
              onChange={(e) => setTripId(e.target.value)}
              aria-label="Select trip for hybrid workflow"
              className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
            >
              <option value="">Select trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.status})
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">Simulated Delay (m)</label>
            <input
              type="number"
              min={0}
              max={600}
              value={delayOverride}
              onChange={(e) => setDelayOverride(Number(e.target.value))}
              className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs font-mono text-[#102A43]"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">Mode Change Reason</label>
            <input
              type="text"
              value={modeReason}
              onChange={(e) => setModeReason(e.target.value)}
              className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
            />
          </div>
          <div className="md:col-span-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              disabled={!tripId}
              loading={loading}
              onClick={() => void handleRunWorkflow('HUMAN_CONTROLLED')}
              leftIcon={<Play className="h-3.5 w-3.5" />}
            >
              Run Mode A
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!tripId}
              loading={loading}
              onClick={() => void handleRunWorkflow('FULLY_AUTOMATED')}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              Run Mode B
            </Button>
          </div>
        </div>
      </Card>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={
            notice.kind === 'error'
              ? 'p-3.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#DC2626]'
              : 'p-3.5 rounded-lg bg-[#EAF4FF] border border-[#2563EB]/35 text-xs text-[#1E40AF]'
          }
        >
          {notice.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#D8E5F2] pb-3">
        {(
          [
            { id: 'operations', label: 'Dual-Mode Ops & Approvals', icon: Activity },
            { id: 'policies_feedback', label: 'Policy Engine & Feedback Loop', icon: Sliders },
            { id: 'inventory', label: 'Travel Inventory Intelligence', icon: PackageCheck },
            { id: 'analytics_security', label: 'Productivity, Lead-Time, ML & Security', icon: Gauge },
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

      {/* Operating Modes Legend (Manual / AI-Assisted / Automated) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-lg border border-[#D8E5F2] bg-white p-3.5">
          <div className="font-semibold text-[#102A43]">1. Manual Mode</div>
          <p className="text-[#52677D] mt-1">Traveller selects or authors manual recovery recommendations directly.</p>
        </div>
        <div className="rounded-lg border border-[#2563EB]/30 bg-[#EAF4FF] p-3.5">
          <div className="font-semibold text-[#1E40AF]">2. AI-Assisted Mode (Mode A)</div>
          <p className="text-[#52677D] mt-1">AI agents recommend actions; approver confirms, rejects, or modifies.</p>
        </div>
        <div className="rounded-lg border border-[#D8E5F2] bg-white p-3.5">
          <div className="font-semibold text-[#102A43]">3. Automated Mode (Mode B)</div>
          <p className="text-[#52677D] mt-1">Auto-executes permitted low-risk monitoring and inventory holds within policy.</p>
        </div>
      </div>

      {/* TAB 1: OPERATIONS, PENDING APPROVALS & EXECUTION HISTORY */}
      {tab === 'operations' && (
        <div className="space-y-6">
          <AviationRadarPanel
            title="Aviation Recovery Process & Dual-Mode Control Diagram"
            subtitle="Live workflow routing across Mode A (Human-in-the-Loop) and Mode B (Policy-Gated Automation)"
            quadrants={[
              {
                name: 'Mode State',
                metric: modeData?.current.mode === 'FULLY_AUTOMATED' ? 'AUTO' : 'HITL',
                status: 'ACTIVE',
                angleLabel: 'MODE',
              },
              {
                name: 'Pending Approvals',
                metric: String(instances.filter((i) => i.status === 'AWAITING_HUMAN').length),
                status: instances.some((i) => i.status === 'AWAITING_HUMAN') ? 'ALERT' : 'READY',
                angleLabel: 'GATE',
              },
              {
                name: 'Verified Executions',
                metric: String(executions.filter((e) => e.status === 'VERIFIED').length),
                status: 'ACTIVE',
                angleLabel: 'EXEC',
              },
              {
                name: 'Audit Ledger Events',
                metric: String(auditRows.length),
                status: 'READY',
                angleLabel: 'AUDIT',
              },
            ]}
            activeStages={[
              { label: '1. Disruption Poller', state: 'done' },
              { label: '2. ADK Risk Eval', state: 'done' },
              {
                label: '3. Policy Routing',
                state: instances.length > 0 ? 'done' : 'active',
              },
              {
                label: '4. Human / Auto Gate',
                state: instances.some((i) => i.status === 'AWAITING_HUMAN')
                  ? 'active'
                  : executions.length > 0
                  ? 'done'
                  : 'pending',
              },
              {
                label: '5. Rebooking & Verify',
                state: executions.length > 0 ? 'done' : 'pending',
              },
            ]}
          />

          {/* Quick KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card variant="metric">
              <div className="flex items-center justify-between text-xs text-[#52677D]">
                <span>Pending Human Approvals</span>
                <UserCheck className="h-4 w-4 text-[#D97706]" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono text-[#102A43]">{pendingApprovals.length}</div>
              <div className="text-[11px] text-[#52677D] mt-1">Mode A &amp; high-spend escalations</div>
            </Card>
            <Card variant="metric">
              <div className="flex items-center justify-between text-xs text-[#52677D]">
                <span>Automation Rate</span>
                <Bot className="h-4 w-4 text-[#2563EB]" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono text-[#2563EB]">
                {analytics?.leadTimeImprovement.automationRatePct ?? 0}%
              </div>
              <div className="text-[11px] text-[#52677D] mt-1">
                {analytics?.automationPerformance.successfulAutomatedWorkflows ?? 0} verified automated runs
              </div>
            </Card>
            <Card variant="metric">
              <div className="flex items-center justify-between text-xs text-[#52677D]">
                <span>Lead-Time Reduction</span>
                <Clock className="h-4 w-4 text-[#1E40AF]" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono text-[#1E40AF]">
                {analytics?.leadTimeImprovement.leadTimeReductionPct ?? 0}%
              </div>
              <div className="text-[11px] text-[#52677D] mt-1">
                vs {Math.round((analytics?.baselineInfo.baselineProcessingMs ?? 1800000) / 60000)}m manual baseline
              </div>
            </Card>
            <Card variant="metric">
              <div className="flex items-center justify-between text-xs text-[#52677D]">
                <span>Security Blocks</span>
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono text-[#102A43]">
                {security?.unauthorizedPreventionCount ?? analytics?.securityPerformance.unauthorizedActionPreventedCount ?? 0}
              </div>
              <div className="text-[11px] text-[#52677D] mt-1">Unauthorized actions prevented</div>
            </Card>
          </div>

          {/* Pending Human-in-the-Loop Queue */}
          <Card
            title="Human-Controlled Workflow Queue (Mode A & Escalations)"
            subtitle="Approve, reject, request changes, modify AI plan, or submit manual recovery recommendation"
          >
            {pendingApprovals.length === 0 ? (
              <p className="text-xs text-[#52677D]">No workflows currently awaiting human decision. Click "Run Mode A" above to create one.</p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-[#52677D] mb-1">Decision Rationale</label>
                    <input
                      type="text"
                      value={decisionRationale}
                      onChange={(e) => setDecisionRationale(e.target.value)}
                      className="w-full rounded-md border border-[#D8E5F2] bg-white px-2.5 py-1.5 text-xs text-[#102A43]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#52677D] mb-1">Manual / Modified Plan</label>
                    <input
                      type="text"
                      value={manualDesc}
                      onChange={(e) => setManualDesc(e.target.value)}
                      className="w-full rounded-md border border-[#D8E5F2] bg-white px-2.5 py-1.5 text-xs text-[#102A43]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-mono text-[#52677D] mb-1">Cost ($ USD) / Change Note</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={manualCost}
                        onChange={(e) => setManualCost(Number(e.target.value))}
                        className="w-24 rounded-md border border-[#D8E5F2] bg-white px-2.5 py-1.5 text-xs font-mono text-[#102A43]"
                      />
                      <input
                        type="text"
                        value={changesText}
                        onChange={(e) => setChangesText(e.target.value)}
                        className="flex-1 rounded-md border border-[#D8E5F2] bg-white px-2.5 py-1.5 text-xs text-[#102A43]"
                      />
                    </div>
                  </div>
                </div>

                {pendingApprovals.map((wf) => (
                  <div key={wf.id} className="p-4 rounded-lg bg-[#F3F8FD] border border-[#D8E5F2] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusIndicator status="warning" pulse size="sm" />
                        <span className="font-mono text-xs font-bold text-[#102A43]">{wf.id}</span>
                        <Badge variant="warning" size="sm">{wf.status}</Badge>
                        <Badge variant="info" size="sm">{wf.routingDecision}</Badge>
                      </div>
                      <span className="font-mono text-xs text-[#52677D]">
                        Trip {wf.tripId} · Est. Cost ${wf.recoveryCostUsd.toFixed(0)} · AI Confidence {(wf.aiConfidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <p className="text-xs text-[#102A43]">{wf.explanation}</p>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="primary" onClick={() => void handleHumanDecision(wf.id, 'APPROVE')} leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}>
                        Approve &amp; Execute
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => void handleHumanDecision(wf.id, 'MODIFY_AI')}>
                        Modify AI Option
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleHumanDecision(wf.id, 'MANUAL_RECOMMENDATION')}>
                        Execute Manual Plan
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void handleHumanDecision(wf.id, 'REQUEST_CHANGES')}>
                        Request Changes
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => void handleHumanDecision(wf.id, 'REJECT')} leftIcon={<XCircle className="h-3.5 w-3.5" />}>
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card title="Active Agent Operations &amp; Workflow Instances" noPadding>
              <DataTable columns={instanceCols} data={instances} keyExtractor={(r) => r.id} emptyMessage="No workflow instances recorded yet." />
            </Card>
            <Card title="Automated &amp; Approved Execution History" noPadding>
              <DataTable columns={executionCols} data={executions} keyExtractor={(r) => r.id} emptyMessage="No executions recorded yet." />
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: POLICY ENGINE, FEEDBACK & CONTROLLED MODEL IMPROVEMENT */}
      {tab === 'policies_feedback' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card title="Configurable Policy Engine Rules" subtitle="Determines FULLY_AUTOMATED, HUMAN_APPROVAL, HUMAN_REVIEW_AFTER, or MANUAL_ESCALATION">
              <div className="space-y-3">
                {policies.map((p) => (
                  <div key={p.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#102A43]">{p.name}</span>
                      <Badge variant={p.defaultRoute === 'FULLY_AUTOMATED' ? 'success' : p.defaultRoute === 'MANUAL_ESCALATION' ? 'danger' : 'warning'} size="sm">
                        {p.defaultRoute}
                      </Badge>
                    </div>
                    <p className="text-[#52677D]">{p.description}</p>
                    <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#102A43] pt-1">
                      <span>Max Impact: ${p.maxFinancialImpactUsd}</span>
                      <span>Spending Limit: ${p.spendingLimitUsd}</span>
                      <span>Min AI Conf: {(p.minAiConfidence * 100).toFixed(0)}%</span>
                      <span>Paid Requires Human: {p.requireHumanForPaid ? 'YES' : 'NO'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Mode Switch Audit History" subtitle="Every mode change records who changed it, when, and why">
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {(modeData?.history ?? []).map((h) => (
                  <div key={h.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#2563EB]">
                        {h.previousMode ? `${h.previousMode} → ` : ''}
                        {h.mode}
                      </span>
                      <span className="font-mono text-[11px] text-[#52677D]">{new Date(h.changedAt).toLocaleString()}</span>
                    </div>
                    <div className="text-[#102A43]">{h.reason}</div>
                    <div className="text-[11px] font-mono text-[#52677D]">
                      Changed by: {h.changedBy} ({h.changedByRole})
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card title="Submit Human Feedback &amp; Corrections" subtitle="Validated before controlled model/policy updates — never trains on unverified feedback">
              <form onSubmit={(e) => void handleSubmitFeedback(e)} className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-mono text-[#52677D] mb-1">Feedback Category</label>
                  <select
                    value={fbType}
                    onChange={(e) => setFbType(e.target.value as typeof fbType)}
                    className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
                  >
                    <option value="ANALYSIS_CORRECTION">Correct AI Analysis</option>
                    <option value="ACCEPTANCE_RATIONALE">Acceptance Rationale</option>
                    <option value="REJECTION_RATIONALE">Rejection Rationale</option>
                    <option value="MODIFICATION">AI Modification Rationale</option>
                    <option value="MANUAL_RECOMMENDATION">Manual Recommendation</option>
                    <option value="OPERATIONAL_RULE">Propose Operational Rule</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-mono text-[#52677D] mb-1">Rationale / Rule Proposal</label>
                  <textarea
                    rows={3}
                    value={fbRationale}
                    onChange={(e) => setFbRationale(e.target.value)}
                    className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="sm" variant="primary" leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}>
                    Record Feedback
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={() => void handleImprovementCycle()} leftIcon={<Cpu className="h-3.5 w-3.5" />}>
                    Run Controlled Improvement Cycle
                  </Button>
                </div>
              </form>
            </Card>

            <Card title="Model Version Governance &amp; Controlled Promotion" subtitle="Versioned candidate builds require explicit approval before production activation">
              <div className="space-y-2.5">
                {(analytics?.modelVersions ?? []).map((mv) => (
                  <div key={mv.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-mono font-semibold text-[#102A43]">{mv.version}</div>
                      <div className="text-[11px] font-mono text-[#52677D]">Samples: {mv.trainingSamples} · {mv.metricsJson}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={mv.status === 'ACTIVE' ? 'success' : mv.status === 'CANDIDATE' ? 'warning' : 'neutral'} size="sm">
                        {mv.status}
                      </Badge>
                      {mv.status === 'CANDIDATE' && (
                        <Button size="sm" variant="primary" onClick={() => void handlePromoteModel(mv.id)}>
                          Promote
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <Card title="Human Feedback &amp; Decision History">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#102A43]">Feedback Validation Queue</div>
                {feedbackRows.map((f) => (
                  <div key={f.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#2563EB]">{f.feedbackType}</span>
                      <Badge variant={f.validationStatus === 'VALIDATED' || f.validationStatus === 'APPLIED' ? 'success' : f.validationStatus === 'REJECTED' ? 'danger' : 'warning'} size="sm">
                        {f.validationStatus}
                      </Badge>
                    </div>
                    <p className="text-[#102A43]">{f.rationale}</p>
                    <div className="flex items-center justify-between text-[11px] text-[#52677D]">
                      <span>{f.actorName} ({f.actorRole})</span>
                      {f.validationStatus === 'PENDING' && (
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => void handleValidateFeedback(f.id, true)}>Validate</Button>
                          <Button size="sm" variant="danger" onClick={() => void handleValidateFeedback(f.id, false)}>Reject</Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#102A43]">Signed Human Decisions</div>
                {humanDecisions.map((d) => (
                  <div key={d.id} className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#102A43]">{d.decisionType}</span>
                      <span className="font-mono text-[11px] text-[#52677D]">{d.actorName} ({d.actorRole})</span>
                    </div>
                    <p className="text-[#52677D]">{d.rationale}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: TRAVEL INVENTORY INTELLIGENCE */}
      {tab === 'inventory' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {['FLIGHT', 'HOTEL', 'GROUND_TRANSPORT'].map((cat) => {
              const items = (inventoryData?.items ?? []).filter((i) => i.category === cat);
              const availableUnits = items.reduce((s, i) => s + i.availableUnits, 0);
              return (
                <div key={cat} className="bg-white border border-[#D8E5F2] rounded-xl p-3.5 flex items-center justify-between text-xs shadow-xs">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#2563EB] font-semibold">{cat.replace('_', ' ')}</div>
                    <div className="font-semibold text-[#102A43] mt-0.5">{items.length} Active Inventory Options</div>
                  </div>
                  <AirportCodeBadge code={availableUnits > 0 ? 'AVL' : '0'} highlight={availableUnits > 0 ? 'royal' : 'rose'} size="sm" />
                </div>
              );
            })}
          </div>

          <Card
            title="Live &amp; Sandbox Travel Inventory Intelligence"
            subtitle={`Comparison time: ${inventoryData?.comparisonTimeMs ?? 0}ms · Available: ${inventoryData?.availableCount ?? 0} · Expired holds detected: ${inventoryData?.expiredCount ?? 0}`}
            noPadding
          >
            <DataTable
              columns={inventoryCols}
              data={inventoryData?.items ?? []}
              keyExtractor={(r) => r.id}
              emptyMessage="No inventory records loaded."
            />
          </Card>

          <Card title="Inventory Change &amp; Revalidation History" subtitle="Tracks hold acquisitions, pre-execution revalidations, bookings, and expired holds">
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {inventoryHistory.map((h) => (
                <div key={h.id} className="p-2.5 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-semibold text-[#2563EB]">{h.changeType}</span>
                    <span className="text-[#102A43] ml-2">{h.inventoryId}</span>
                    <span className="text-[#52677D] ml-2">— {h.reason}</span>
                  </div>
                  <Badge variant="neutral" size="sm">{h.previousStatus ? `${h.previousStatus} → ` : ''}{h.newStatus}</Badge>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: PRODUCTIVITY, LEAD-TIME, AI EVALUATION & SECURITY */}
      {tab === 'analytics_security' && analytics && (
        <div className="space-y-6">
          {/* Baseline Attribution Banner */}
          <Card title="Measured Productivity &amp; Lead-Time Gain Analysis" subtitle={`Baseline Source: ${analytics.baselineInfo.baselineSource} · Period: ${analytics.baselineInfo.baselinePeriod} · Measured Workflows: ${analytics.baselineInfo.measuredSampleCount}`}>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Time Saved (Avg / Workflow)</div>
                <div className="text-xl font-bold font-mono text-[#2563EB] mt-1">
                  {(analytics.leadTimeImprovement.timeSavedMs / 60_000).toFixed(2)} min
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Lead-Time Reduction</div>
                <div className="text-xl font-bold font-mono text-[#1E40AF] mt-1">
                  {analytics.leadTimeImprovement.leadTimeReductionPct}%
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Productivity Improvement</div>
                <div className="text-xl font-bold font-mono text-[#2563EB] mt-1">
                  {analytics.leadTimeImprovement.productivityImprovementPct}%
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2]">
                <div className="text-[#52677D]">Staff Time Saved (Total)</div>
                <div className="text-xl font-bold font-mono text-[#102A43] mt-1">
                  {analytics.operationalProductivity.staffTimeSavedMinutes} min
                </div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="Lead-Time Comparison (Baseline vs Actual Measured)" subtitle="Milliseconds across detection, decision, and execution phases">
              <HorizontalComparisonChart
                unit="ms"
                data={[
                  { label: 'Manual Baseline Lead Time', value: analytics.leadTimeImprovement.baselineLeadTimeMs, tone: 'amber' },
                  { label: 'Actual Measured Lead Time', value: analytics.leadTimeImprovement.actualLeadTimeMs, tone: 'royal' },
                  { label: 'Detection → Recommendation', value: analytics.leadTimeImprovement.detectionToRecommendationMs, tone: 'sky' },
                  { label: 'Recommendation → Decision', value: analytics.leadTimeImprovement.recommendationToDecisionMs, tone: 'sky' },
                  { label: 'Approval → Execution', value: analytics.leadTimeImprovement.approvalToExecutionMs, tone: 'navy' },
                ]}
              />
            </Card>

            <Card title="AI Model &amp; Workflow Performance Metrics" subtitle={`Evaluated samples: ${analytics.aiPerformance.sampleCount}`}>
              <BarDistributionChart
                unit="%"
                data={[
                  { label: 'Arrival Acc', value: Math.round(analytics.aiPerformance.arrivalPredictionAccuracy * 100), tone: 'royal' },
                  { label: 'Conn Acc', value: Math.round(analytics.aiPerformance.connectionPredictionAccuracy * 100), tone: 'sky' },
                  { label: 'Risk Acc', value: Math.round(analytics.aiPerformance.riskClassificationAccuracy * 100), tone: 'navy' },
                  { label: 'Accept Rate', value: Math.round(analytics.aiPerformance.recommendationAcceptanceRatePct), tone: 'royal' },
                  { label: 'Recovery OK', value: Math.round(analytics.automationPerformance.recoverySuccessRatePct), tone: 'sky' },
                ]}
              />
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card title="System Security Monitoring" subtitle="Unauthorized action prevention, RBAC blocks &amp; secrets posture">
              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="danger">Blocked Attempts: {security?.blockedAttempts ?? 0}</Badge>
                  <Badge variant="warning">Failed Auth: {security?.failedAuthCount ?? 0}</Badge>
                  <Badge variant="success">Audit Completeness: {security?.auditCompletenessPct ?? 100}%</Badge>
                </div>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {(security?.recentEvents ?? []).map((ev) => (
                    <div key={ev.id} className="p-2.5 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-[#DC2626]">{ev.eventType}</span>
                        <span className="text-[#52677D] ml-2">{ev.endpoint}</span>
                      </div>
                      <Badge variant={ev.blocked ? 'danger' : 'neutral'} size="sm">{ev.severity}</Badge>
                    </div>
                  ))}
                  {(security?.recentEvents ?? []).length === 0 && (
                    <p className="text-[#52677D] flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-[#2563EB]" /> Zero security violations recorded.
                    </p>
                  )}
                </div>
              </div>
            </Card>

            <Card title="Cryptographic Audit Ledger" subtitle="HMAC-SHA256 signed append-only audit trail">
              <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
                {auditRows.slice(0, 20).map((a) => (
                  <div key={a.id} className="p-2.5 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-[#2563EB] truncate">{a.action} ({a.entityType})</div>
                      <div className="text-[11px] font-mono text-[#52677D] truncate">
                        Actor: {a.actorId} · Sig: {a.signatureHash.slice(0, 14)}…
                      </div>
                    </div>
                    <Database className="h-3.5 w-3.5 text-[#52677D] shrink-0" />
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
