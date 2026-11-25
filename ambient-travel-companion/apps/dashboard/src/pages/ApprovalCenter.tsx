import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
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

  const auth = useOptionalAuth();
  const [localUser, setLocalUser] = useState<AuthUser | null>(() => getStoredUser());
  const user = auth ? auth.user : localUser;
  const [email, setEmail] = useState('approver@acme.com');
  const [password, setPassword] = useState('atc-approver-2026');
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
      const [state, approvals] = await Promise.all([
        api.getOrchestrationState(tripId),
        api.getApprovals(tripId).catch(() => ({ approvalHistory: [] as ApiApprovalVote[] })),
      ]);
      setRequests(state.approvalRequests ?? []);
      setHistory(approvals.approvalHistory ?? state.approvalHistory ?? []);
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
      {/* RBAC Governance Bar */}
      <Card
        title="Approval Governance & Role Authority"
        subtitle="Only backend-verified APPROVER or ADMIN accounts can authorize external itinerary changes"
      >
        {user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                <UserCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm font-semibold text-white flex items-center gap-2">
                  <span>{user.name}</span>
                  <Badge variant={canApprove ? 'success' : 'warning'}>{user.role}</Badge>
                </div>
                <div className="text-xs text-slate-400 font-mono">{user.email}</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleLogin(undefined, { email: 'viewer@acme.com', password: 'atc-viewer-2026' })}
              >
                Switch to VIEWER (Test RBAC)
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleLogin(undefined, { email: 'approver@acme.com', password: 'atc-approver-2026' })}
              >
                Switch to APPROVER
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void handleLogout()} leftIcon={<LogOut className="h-3.5 w-3.5" />}>
                Sign Out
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
                className="flex-1 rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="flex-1 rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100"
              />
              <Button type="submit" loading={authLoading} leftIcon={<KeyRound className="h-3.5 w-3.5" />}>
                Sign In to Approve
              </Button>
            </div>
            <p className="text-[11px] text-slate-400 font-mono">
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
              className="min-w-72 rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-xs text-slate-100"
            >
              <option value="">Select a trip</option>
              {trips.map((trip) => (
                <option key={trip.id} value={trip.id}>
                  {trip.title} ({trip.status})
                </option>
              ))}
            </select>
            {selectedTrip && (
              <span className="text-xs font-mono text-slate-400">
                Original baseline: {selectedTrip.route} (+{selectedTrip.delayMinutes}m delay · {selectedTrip.pArriveOnTime}% arrival conf.)
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
          className={`flex items-center gap-2 rounded-md border p-3.5 text-xs ${
            notice.kind === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
              : 'border-rose-500/40 bg-rose-950/35 text-rose-200'
          }`}
        >
          {notice.kind === 'success' ? <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" /> : <XCircle className="h-4 w-4 text-rose-400 shrink-0" />}
          <span>{notice.message}</span>
        </div>
      )}

      {!loading && tripId && requests.length === 0 && (
        <Card title="No pending recovery plans" subtitle="Disrupted or connection-at-risk trips generate recovery proposals when orchestrated.">
          <p className="text-xs text-slate-400">
            No recovery plans exist yet for this trip. Click &quot;Run Orchestration / Generate Plan&quot; to evaluate.
          </p>
        </Card>
      )}

      {requests.map((request) => {
        const votesDone = request.approvedVotes ?? (request.status === 'APPROVED' ? request.requiredQuorum : 0);
        const quorumPct = Math.min(100, Math.round((votesDone / Math.max(1, request.requiredQuorum)) * 100));
        return (
          <Card key={request.id} title={request.action} subtitle={`Recovery Plan ${request.planId}`}>
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#293B50]">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#55A9FF]" />
                <Badge variant={request.status === 'APPROVED' ? 'success' : request.status === 'REJECTED' ? 'danger' : 'warning'}>
                  {request.status}
                </Badge>
                <span className="text-xs font-mono text-slate-300">
                  Quorum: {votesDone} / {request.requiredQuorum} approvals
                </span>
              </div>
              <div className="w-full sm:w-48 h-2 rounded bg-[#16263A] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    request.status === 'APPROVED' ? 'bg-emerald-500' : 'bg-sky-500'
                  }`}
                  style={{ width: `${quorumPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-3">
              {request.options.map((option) => {
                const isSelected = request.selectedOption?.id === option.id;
                const arrivalGain =
                  option.pArriveOnTime != null && selectedTrip
                    ? Math.round(option.pArriveOnTime * 100) - selectedTrip.pArriveOnTime
                    : null;
                return (
                  <div
                    key={option.id}
                    className={`flex flex-col gap-3 rounded-md border p-4 md:flex-row md:items-center md:justify-between ${
                      isSelected ? 'border-emerald-500/45 bg-emerald-950/15' : 'border-[#293B50] bg-[#111E30]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium text-white">{option.description}</p>
                      <div className="flex flex-wrap gap-3 text-xs text-slate-400 font-mono">
                        <span>Action: {option.type}</span>
                        {option.costDelta && <span>Cost delta: {option.costDelta}</span>}
                        {option.pArriveOnTime != null && (
                          <span className="text-[#55A9FF]">
                            P(Arrive): {Math.round(option.pArriveOnTime * 100)}%
                            {arrivalGain !== null && arrivalGain > 0 ? ` (+${arrivalGain}%)` : ''}
                          </span>
                        )}
                      </div>
                    </div>

                    {request.status === 'PROPOSED' ? (
                      <div className="flex gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="success"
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
                );
              })}
            </div>

            {request.status === 'PROPOSED' && (
              <p className="mt-4 flex items-center gap-2 text-xs text-amber-300">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                {canApprove
                  ? 'Backend validates your role, prevents duplicate votes, and logs every decision to the audit trail.'
                  : 'Sign in as APPROVER or ADMIN above to unlock Approve / Reject actions.'}
              </p>
            )}
          </Card>
        );
      })}

      {history.length > 0 && (
        <Card title="Approval Audit History" subtitle="Persisted votes from SQLite approvals table">
          <div className="space-y-2">
            {history.map((vote) => (
              <div
                key={vote.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-md bg-[#111E30] border border-[#293B50] text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Badge variant={vote.response === 'APPROVED' ? 'success' : 'danger'}>{vote.response}</Badge>
                  <span className="font-semibold text-white">{vote.respondedBy}</span>
                  <span className="font-mono text-slate-400">Plan {vote.recoveryPlanId}</span>
                </div>
                <span className="font-mono text-slate-400">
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
