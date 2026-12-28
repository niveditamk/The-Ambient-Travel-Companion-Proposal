import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { RouteComparisonCard } from '../components/aviation';
import {
  api,
  getStoredUser,
  type ApiApprovalRequest,
  type ApiApprovalResult,
  type ApiApprovalVote,
  type AuthUser,
} from '../services/api';
import { useTrips } from '../hooks/useTrips';
import { useOptionalAuth } from '../contexts/AuthContext';

type Notice = { kind: 'success' | 'error'; message: string };

/** Server-backed recovery-plan approval with RBAC authentication, trade-off comparison, and quorum tracking. */
export function ApprovalCenter() {
  const { trips, loading: tripsLoading, refresh: refreshTrips } = useTrips();
  const [tripId, setTripId] = useState('');
  const [requests, setRequests] = useState<ApiApprovalRequest[]>([]);
  const [history, setHistory] = useState<ApiApprovalVote[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [changeRequestText, setChangeRequestText] = useState('Request lower-cost direct nonstop rebooking or confirmed late hotel hold.');
  const [manualType, setManualType] = useState('REBOOK_FLIGHT');
  const [manualDesc, setManualDesc] = useState('Manual flight rebooking to earlier direct sector within $350 cap');
  const [manualCostUsd, setManualCostUsd] = useState(220);
  const [manualRationale, setManualRationale] = useState('Operator-authored recovery plan validated against traveller schedule.');
  const [workflowInstances, setWorkflowInstances] = useState<Array<{ id: string; status: string; mode: string }>>([]);

  const auth = useOptionalAuth();
  const [localUser, setLocalUser] = useState<AuthUser | null>(() => getStoredUser());
  const user = auth ? auth.user : localUser;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (!tripId && trips.length) {
      setTripId(trips.find((t) => t.status === 'DISRUPTED')?.id ?? trips[0]!.id);
    }
  }, [tripId, trips]);

  const selectedTrip = trips.find((t) => t.id === tripId);

  const loadRequests = useCallback(async () => {
    if (!tripId) return;
    setLoading(true);
    try {
      const [state, approvals, workflows] = await Promise.all([
        api.getOrchestrationState(tripId),
        api.getApprovals(tripId).catch(() => ({ approvalHistory: [] as ApiApprovalVote[] })),
        typeof api.getWorkflowInstances === 'function'
          ? api.getWorkflowInstances(tripId).catch(() => [])
          : Promise.resolve([]),
      ]);
      setRequests(state.approvalRequests ?? []);
      setHistory(approvals.approvalHistory ?? state.approvalHistory ?? []);
      setWorkflowInstances(workflows ?? []);
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Unable to load pending recovery proposals.',
      });
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleLogin = async (e?: React.FormEvent, preset?: { email: string; password: string }) => {
    e?.preventDefault();
    setAuthLoading(true);
    setNotice(null);
    try {
      const targetEmail = preset?.email ?? email;
      const targetPassword = preset?.password ?? password;
      const loggedInUser = auth
        ? await auth.login(targetEmail, targetPassword)
        : (await api.login(targetEmail, targetPassword)).user;
      setLocalUser(loggedInUser);
      setNotice({
        kind: 'success',
        message: `Authenticated as ${loggedInUser.name} (${loggedInUser.role}).`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Authentication failed.',
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    if (auth) {
      await auth.logout();
    } else {
      await api.logout();
    }
    setLocalUser(null);
    setNotice({ kind: 'success', message: 'Signed out. Approvals are locked until signed in.' });
  };

  const canApprove = user?.role === 'APPROVER' || user?.role === 'ADMIN';

  const submit = async (
    request: ApiApprovalRequest,
    response: 'APPROVED' | 'REJECTED',
    optionId?: string
  ) => {
    if (!canApprove) {
      setNotice({
        kind: 'error',
        message: user
          ? `Role '${user.role}' cannot approve recovery plans. Sign in as APPROVER or ADMIN.`
          : 'Sign in with an APPROVER or ADMIN account before submitting a decision.',
      });
      return;
    }
    if (response === 'APPROVED' && !optionId) {
      setNotice({ kind: 'error', message: 'Select a recovery option before approving.' });
      return;
    }
    setSubmitting(request.id);
    setNotice(null);
    try {
      const result: ApiApprovalResult = await api.submitApproval(tripId, {
        response,
        respondedBy: user.name,
        recoveryPlanId: request.planId,
        selectedOptionId: optionId,
      });
      setNotice({
        kind: 'success',
        message:
          response === 'APPROVED'
            ? `Approval recorded by ${result.respondedBy} (${result.role}). ${result.execution.message}`
            : `Recovery plan rejected by ${result.respondedBy}. No external action was executed.`,
      });
      await loadRequests();
      await refreshTrips();
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Approval request failed.',
      });
    } finally {
      setSubmitting(null);
    }
  };

  const ensureActiveWorkflowInstance = async (): Promise<string> => {
    const existing = workflowInstances.find((w) => w.status === 'AWAITING_HUMAN') ?? workflowInstances[0];
    if (existing) return existing.id;
    const created = await api.runHybridWorkflow({
      tripId,
      modeOverride: 'HUMAN_CONTROLLED',
      delayMinutesOverride: selectedTrip?.delayMinutes ?? 60,
    });
    return created.workflow.id;
  };

  const handleRequestChanges = async (planId: string) => {
    if (!canApprove) {
      setNotice({ kind: 'error', message: 'Sign in with APPROVER or ADMIN privileges to request changes.' });
      return;
    }
    setSubmitting(`chg-${planId}`);
    setNotice(null);
    try {
      const instanceId = await ensureActiveWorkflowInstance();
      await api.submitWorkflowDecision(instanceId, {
        decisionType: 'REQUEST_CHANGES',
        changesRequested: changeRequestText.trim() || 'Modify recovery proposal constraints',
        rationale: `Change request on plan ${planId}: ${changeRequestText.trim()}`,
      });
      setNotice({ kind: 'success', message: `Requested changes recorded in audit trail for plan ${planId}.` });
      await loadRequests();
    } catch (err) {
      setNotice({ kind: 'error', message: err instanceof Error ? err.message : 'Unable to submit change request.' });
    } finally {
      setSubmitting(null);
    }
  };

  const handleCreateManualRecommendation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canApprove) {
      setNotice({ kind: 'error', message: 'Sign in with APPROVER or ADMIN privileges to create manual recommendations.' });
      return;
    }
    if (!tripId || !manualDesc.trim()) return;
    setSubmitting('manual');
    setNotice(null);
    try {
      const instanceId = await ensureActiveWorkflowInstance();
      const res = await api.submitWorkflowDecision(instanceId, {
        decisionType: 'MANUAL_RECOMMENDATION',
        manualRecommendation: {
          type: manualType,
          description: manualDesc.trim(),
          costUsd: Number(manualCostUsd) || 0,
        },
        rationale: manualRationale.trim() || manualDesc.trim(),
      });
      setNotice({
        kind: 'success',
        message: `Manual recommendation stored (${res.humanDecisionId}, status=${res.workflow.status}).`,
      });
      await Promise.all([loadRequests(), refreshTrips()]);
    } catch (err) {
      setNotice({ kind: 'error', message: err instanceof Error ? err.message : 'Manual recommendation failed.' });
    } finally {
      setSubmitting(null);
    }
  };

  const runOrchestration = async () => {
    if (!tripId) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await api.runOrchestration(tripId);
      await loadRequests();
      await refreshTrips();
      setNotice({
        kind: 'success',
        message: `Orchestration completed (${res.policy} → ${res.decision.action}).`,
      });
    } catch (error) {
      setNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Orchestration failed.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Travel Confirmation Banner */}
      <div className="relative overflow-hidden rounded-xl border border-[#D8E5F2] bg-[#0B2239] shadow-sm">
        <img
          src="/images/business-lounge-hotel.jpg"
          alt="Executive Aviation Confirmation Desk"
          className="w-full h-32 sm:h-36 object-cover object-center opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B2239] via-[#0B2239]/85 to-transparent p-5 flex flex-col justify-end">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#7DD3FC] font-semibold">
            Policy-Gated Authorization &amp; Quorum Ledger
          </div>
          <h2 className="text-lg font-bold text-white mt-0.5">
            Human Approval Centre — Original vs Alternative Flight Recovery
          </h2>
        </div>
      </div>

      {/* RBAC Governance Bar */}
      <Card
        title="Approval Governance & Role Authority"
        subtitle="Only backend-verified APPROVER or ADMIN accounts can authorize external itinerary changes"
      >
        {user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-[#EAF4FF] border border-[#2563EB]/30 text-[#2563EB]">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#102A43] flex items-center gap-2">
                  <span>{user.name}</span>
                  <Badge variant={canApprove ? 'success' : 'warning'}>{user.role}</Badge>
                </div>
                <div className="text-xs text-[#52677D] font-mono">{user.email}</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="ghost" onClick={() => void handleLogout()} leftIcon={<LogOut className="h-3.5 w-3.5" />}>
                Sign Out / Switch Account
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleLogin(e)} className="space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="approver@acme.com"
                className="flex-1 rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] focus:border-[#2563EB] focus:outline-none"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="flex-1 rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] focus:border-[#2563EB] focus:outline-none"
              />
              <Button type="submit" loading={authLoading} leftIcon={<KeyRound className="h-3.5 w-3.5" />}>
                Sign In to Approve
              </Button>
            </div>
            <p className="text-[11px] text-[#52677D] font-mono">
              RBAC accounts: approver@acme.com · admin@acme.com · viewer@acme.com
            </p>
          </form>
        )}
      </Card>

      {/* Trip Selector & Baseline Tradeoff Summary */}
      <Card>
        <div className="flex flex-col gap-3 md:flex-row md:items-center justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Trip for approval"
              value={tripId}
              disabled={tripsLoading}
              onChange={(event) => setTripId(event.target.value)}
              className="min-w-72 rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43] focus:border-[#2563EB] focus:outline-none"
            >
              <option value="">Select a trip</option>
              {trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.title} ({trip.status})
                </option>
              ))}
            </select>
            {selectedTrip && (
              <span className="text-xs font-mono text-[#52677D]">
                Original baseline: {selectedTrip.route} (+{selectedTrip.delayMinutes}m delay · {selectedTrip.pArriveOnTime}% arrival conf.)
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {tripId && (
              <Button
                variant="ghost"
                size="sm"
                className="text-[#2563EB] hover:bg-[#EAF4FF]"
                onClick={() => window.location.assign(`/trips/${tripId}`)}
                rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
              >
                View Details
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => void loadRequests()} loading={loading} leftIcon={<RefreshCw className="h-3.5 w-3.5" />}>
              Refresh
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void runOrchestration()} disabled={!tripId || loading}>
              Run Orchestration / Generate Plan
            </Button>
          </div>
        </div>
      </Card>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-lg border p-3.5 text-xs ${
            notice.kind === 'success'
              ? 'border-[#2563EB]/35 bg-[#EAF4FF] text-[#1E40AF]'
              : 'border-[#DC2626]/35 bg-[#FEF2F2] text-[#DC2626]'
          }`}
        >
          {notice.kind === 'success' ? <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0" /> : <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />}
          <span>{notice.message}</span>
        </div>
      )}

      {!loading && tripId && requests.length === 0 && (
        <Card title="No pending recovery plans" subtitle="Disrupted or connection-at-risk trips generate recovery proposals when orchestrated.">
          <p className="text-xs text-[#52677D]">
            No recovery plans exist yet for this trip. Click &quot;Run Orchestration / Generate Plan&quot; to evaluate.
          </p>
        </Card>
      )}

      {requests.map((request) => {
        const votesDone = request.approvedVotes ?? (request.status === 'APPROVED' ? request.requiredQuorum : 0);
        const quorumPct = Math.min(100, Math.round((votesDone / Math.max(1, request.requiredQuorum)) * 100));
        return (
          <Card key={request.id} title={request.action} subtitle={`Recovery Plan ${request.planId}`}>
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#D8E5F2]">
              <div className="flex items-center gap-2.5 flex-wrap">
                <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
                <Badge variant={request.status === 'APPROVED' ? 'success' : request.status === 'REJECTED' ? 'danger' : 'warning'}>
                  {request.status}
                </Badge>
                <span className="text-xs font-mono text-[#102A43]">
                  Quorum: {votesDone} / {request.requiredQuorum} approvals
                </span>
              </div>
              <div className="w-full sm:w-48 h-2 rounded bg-[#EAF4FF] border border-[#D8E5F2] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    request.status === 'APPROVED' ? 'bg-[#1E40AF]' : 'bg-[#2563EB]'
                  }`}
                  style={{ width: `${quorumPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-3">
              {request.options.map((option) => {
                const chosenForRequest = selectedOptions[request.id] ?? request.selectedOption?.id ?? request.options[0]?.id;
                const isSelected = chosenForRequest === option.id;
                const arrivalGain =
                  option.pArriveOnTime != null && selectedTrip
                    ? Math.round(option.pArriveOnTime * 100) - selectedTrip.pArriveOnTime
                    : null;
                const baseLeg = selectedTrip?.flightLegs[0];
                const [fallbackOrig = 'SFO', fallbackDest = 'JFK'] = (selectedTrip?.route || 'SFO -> JFK')
                  .split(/→|->/)
                  .map((s) => s.trim());
                return (
                  <div key={option.id} className="space-y-2.5">
                    <RouteComparisonCard
                      originalFlight={baseLeg?.flightNumber || selectedTrip?.title || request.planId}
                      originalRoute={selectedTrip?.route || `${fallbackOrig} → ${fallbackDest}`}
                      originalDelayMin={selectedTrip?.delayMinutes ?? 0}
                      alternativeLabel={option.description}
                      alternativeOrigin={baseLeg?.origin || fallbackOrig}
                      alternativeDestination={baseLeg?.destination || fallbackDest}
                      costDeltaUsd={option.costDelta ? Number(String(option.costDelta).replace(/[^0-9.-]/g, '')) || 0 : undefined}
                      pArriveOnTime={option.pArriveOnTime}
                      selected={isSelected}
                      onSelect={() => setSelectedOptions((prev) => ({ ...prev, [request.id]: option.id }))}
                    />
                    <div
                      className={`flex flex-col gap-3 rounded-lg border p-4 md:flex-row md:items-center md:justify-between ${
                        isSelected ? 'border-[#2563EB] bg-[#EAF4FF]' : 'border-[#D8E5F2] bg-[#F3F8FD]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <p className="text-sm font-medium text-[#102A43]">{option.description}</p>
                        <div className="flex flex-wrap gap-3 text-xs text-[#52677D] font-mono">
                          <span>Action: {option.type}</span>
                          {option.costDelta && <span>Cost delta: {option.costDelta}</span>}
                          {option.pArriveOnTime != null && (
                            <span className="text-[#1E40AF] font-semibold">
                              P(Arrive): {Math.round(option.pArriveOnTime * 100)}%
                              {arrivalGain !== null && arrivalGain > 0 ? ` (+${arrivalGain}%)` : ''}
                            </span>
                          )}
                        </div>
                      </div>

                      {request.status === 'PROPOSED' ? (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!canApprove || submitting === request.id}
                            onClick={() => void submit(request, 'APPROVED', option.id)}
                            loading={submitting === request.id}
                            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={!canApprove || submitting === request.id}
                            onClick={() => void submit(request, 'REJECTED')}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <Badge variant={isSelected ? 'success' : 'neutral'}>{isSelected ? 'SELECTED' : request.status}</Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {request.status === 'PROPOSED' && (
              <div className="mt-4 pt-4 border-t border-[#D8E5F2] space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={changeRequestText}
                    onChange={(e) => setChangeRequestText(e.target.value)}
                    aria-label="Requested plan modifications"
                    placeholder="Specify requested changes to constraints or routing..."
                    className="flex-1 rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs text-[#102A43]"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canApprove || submitting === `chg-${request.planId}` || !tripId}
                    loading={submitting === `chg-${request.planId}`}
                    onClick={() => void handleRequestChanges(request.planId)}
                  >
                    Request Changes
                  </Button>
                </div>
                <p className="flex items-center gap-2 text-xs text-[#D97706] font-medium">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  {canApprove
                    ? 'Backend validates your role, prevents duplicate votes, and logs every decision to the audit trail.'
                    : 'Sign in as APPROVER or ADMIN above to unlock Approve / Reject actions.'}
                </p>
              </div>
            )}
          </Card>
        );
      })}

      {/* Operator Manual Recommendation Workbench */}
      {tripId && (
        <Card
          title="Create Manual Recovery Recommendation"
          subtitle="Author and persist an operator recovery option directly to the hybrid approval ledger"
        >
          <form onSubmit={(e) => void handleCreateManualRecommendation(e)} className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end">
            <div className="md:col-span-3">
              <label htmlFor="manual-rec-type" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">
                Action Type
              </label>
              <select
                id="manual-rec-type"
                value={manualType}
                onChange={(e) => setManualType(e.target.value)}
                className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
              >
                <option value="REBOOK_FLIGHT">REBOOK_FLIGHT</option>
                <option value="MODIFY_HOTEL">MODIFY_HOTEL</option>
                <option value="GROUND_TRANSPORT">GROUND_TRANSPORT</option>
                <option value="RESCHEDULE_MEETING">RESCHEDULE_MEETING</option>
              </select>
            </div>
            <div className="md:col-span-5">
              <label htmlFor="manual-rec-desc" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">
                Recovery Option Description
              </label>
              <input
                id="manual-rec-desc"
                type="text"
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
                className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs text-[#102A43]"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="manual-rec-cost" className="block text-[11px] font-mono uppercase text-[#52677D] mb-1">
                Cost (USD)
              </label>
              <input
                id="manual-rec-cost"
                type="number"
                min={0}
                value={manualCostUsd}
                onChange={(e) => setManualCostUsd(Number(e.target.value))}
                className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-xs font-mono text-[#102A43]"
              />
            </div>
            <div className="md:col-span-2">
              <Button
                type="submit"
                size="md"
                variant="primary"
                className="w-full"
                disabled={!canApprove || submitting === 'manual'}
                loading={submitting === 'manual'}
              >
                Submit Manual Plan
              </Button>
            </div>
            <div className="md:col-span-12">
              <input
                type="text"
                aria-label="Manual recommendation rationale"
                value={manualRationale}
                onChange={(e) => setManualRationale(e.target.value)}
                placeholder="Rationale / operational justification..."
                className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-1.5 text-xs text-[#102A43]"
              />
            </div>
          </form>
        </Card>
      )}

      {history.length > 0 && (
        <Card title="Approval Audit History" subtitle="Persisted votes from SQLite approvals table">
          <div className="space-y-2">
            {history.map((vote) => (
              <div
                key={vote.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-md bg-[#F3F8FD] border border-[#D8E5F2] text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Badge variant={vote.response === 'APPROVED' ? 'success' : 'danger'}>{vote.response}</Badge>
                  <span className="font-semibold text-[#102A43]">{vote.respondedBy}</span>
                  <span className="font-mono text-[#52677D]">Plan {vote.recoveryPlanId}</span>
                </div>
                <span className="font-mono text-[#52677D]">
                  {vote.respondedAt ? new Date(vote.respondedAt).toLocaleString() : ''}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
