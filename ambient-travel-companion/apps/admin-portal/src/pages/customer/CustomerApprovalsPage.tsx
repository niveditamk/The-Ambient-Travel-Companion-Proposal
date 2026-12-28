import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Plane,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { customerApi, type CustomerApprovalRecord, type CustomerDashboardPayload } from '../../services/api';

export function CustomerApprovalsPage({ viewMode = 'approvals' }: Readonly<{ viewMode?: 'approvals' | 'recovery' | 'disruptions' }>) {
  const [approvals, setApprovals] = useState<CustomerApprovalRecord[]>([]);
  const [disruptions, setDisruptions] = useState<CustomerDashboardPayload['disruptions']>([]);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedPlan, setExpandedPlan] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [aprList, dash] = await Promise.all([customerApi.getApprovals(), customerApi.getDashboard()]);
      setApprovals(aprList);
      setDisruptions(dash.disruptions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your recovery proposals.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const respond = async (planId: string, decision: 'APPROVE' | 'REJECT' | 'MODIFY') => {
    setBusyPlanId(planId);
    setNotice(null);
    setError(null);
    try {
      const idx = selectedOptions[planId] ?? 0;
      const res = await customerApi.respondApproval(planId, {
        decision,
        selectedOptionIndex: idx,
      });
      setNotice(
        decision === 'APPROVE'
          ? `Approved recovery option recorded cleanly (status: ${res.status}). Your itinerary and expense ledger have been updated.`
          : decision === 'REJECT'
            ? 'You declined this change. Your original reservation remains unchanged.'
            : 'Modification request recorded. Our system is scanning additional sandbox alternatives.'
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record your decision.');
    } finally {
      setBusyPlanId(null);
    }
  };

  const title =
    viewMode === 'disruptions'
      ? 'My Flight Disruption Alerts'
      : viewMode === 'recovery'
        ? 'Alternative Flights & Rescheduling'
        : 'My Travel Approvals Centre';

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F4E8FC] px-3 py-1 text-xs font-bold text-[#762197]">
            <ShieldCheck className="h-3.5 w-3.5" /> Personal Authorization &amp; Protection
          </div>
          <h1 className="text-2xl font-bold text-[#302B36]">{title}</h1>
          <p className="text-xs text-[#6D6575]">
            No paid flight change or cancellation ever happens without your explicit confirmation here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-4 py-2 text-xs font-bold text-[#302B36]"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[#762197]" /> Refresh Status
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#F4E8FC] border border-[#762197]/30 p-3.5 text-xs font-semibold text-[#762197] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-[#FFE5D5] border border-[#762197]/30 p-3.5 text-xs font-semibold text-[#302B36]">
          {error}
        </div>
      )}

      {/* Active Disruption Breakdown */}
      {disruptions.length > 0 && (
        <div className="rounded-3xl border border-[#FFE5D5] bg-white p-6 space-y-4">
          <h2 className="text-base font-bold text-[#302B36] flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-[#762197]" /> Active Schedule Disruptions ({disruptions.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {disruptions.map((d) => (
              <div key={d.legId} className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-[#302B36]">{d.flightNumber} ({d.route})</span>
                  <span className="rounded-full bg-[#FFE5D5] text-[#762197] px-2.5 py-0.5 text-[11px] font-bold">
                    {d.delayMinutes}m shift
                  </span>
                </div>
                <p className="text-xs text-[#302B36]"><strong>What happened:</strong> {d.whatHappened}</p>
                <p className="text-xs text-[#6D6575]"><strong>Reason:</strong> {d.reason}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-[#6D6575]">Loading recovery options…</div>
      ) : approvals.length === 0 ? (
        <div className="rounded-3xl bg-white border border-[#FFE5D5] p-10 text-center space-y-3">
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#762197]" />
          <h2 className="text-base font-bold text-[#302B36]">All Bookings On Track</h2>
          <p className="text-xs text-[#6D6575] max-w-md mx-auto">
            You have no pending recovery approvals right now. Whenever a flight delay threatens a connection or meeting, side-by-side options appear here for your approval.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {approvals.map((plan) => {
            const origLeg = plan.originalFlights[0];
            const selectedIdx = selectedOptions[plan.id] ?? 0;
            const chosen = plan.parsedOptions[selectedIdx] ?? plan.parsedOptions[0];
            const isFinalized = plan.status === 'APPROVED' || plan.status === 'EXECUTED' || plan.status === 'REJECTED';
            const timeSaved = chosen?.timeSavedMinutes ?? 0;
            const costUsd = chosen?.estimatedCostUsd ?? 0;

            return (
              <div key={plan.id} className="rounded-3xl bg-white border border-[#FFE5D5] p-6 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFE5D5] pb-4">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-[#762197]">Trip {plan.tripId}</div>
                    <h3 className="text-lg font-bold text-[#302B36]">
                      {chosen?.title || 'Recommended Itinerary Adjustment'}
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      plan.status === 'APPROVED'
                        ? 'bg-[#FFBC12] text-[#302B36]'
                        : plan.status === 'REJECTED'
                          ? 'bg-[#FFE5D5] text-[#762197]'
                          : 'bg-[#F4E8FC] text-[#762197]'
                    }`}
                  >
                    {plan.status}
                  </span>
                </div>

                {/* Side-by-side Original vs Proposed Itinerary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-[#FFF9F1] border border-[#FFE5D5] p-4 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-[#6D6575]">Original Booking</div>
                    <div className="font-bold text-sm text-[#302B36] flex items-center gap-2">
                      <Plane className="h-4 w-4 text-[#762197]" />
                      {origLeg
                        ? `${origLeg.flightNumber} · ${origLeg.departureAirport} -> ${origLeg.arrivalAirport}`
                        : `Current Trip ${plan.tripId}`}
                    </div>
                    <div className="text-xs text-[#6D6575]">
                      {origLeg?.delayMinutes ? `Delayed ${origLeg.delayMinutes} minutes` : 'Affected by schedule adjustment'}
                    </div>
                    <div className="text-xs text-[#6D6575]">
                      Meetings protected: {plan.affectedMeetings.length}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F4E8FC]/60 border border-[#762197]/25 p-4 space-y-2">
                    <div className="text-[11px] font-bold uppercase text-[#762197]">Proposed Alternative</div>
                    <div className="font-bold text-sm text-[#302B36] flex items-center gap-2">
                      <ArrowRight className="h-4 w-4 text-[#762197]" />
                      {chosen?.title || chosen?.description || 'Direct Rebooking Option'}
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs font-semibold text-[#302B36]">
                      <span>Additional charge: ${costUsd} USD</span>
                      <span className="inline-flex items-center gap-1 text-[#762197]">
                        <Clock className="h-3.5 w-3.5" /> Saves ~{timeSaved} min
                      </span>
                    </div>
                    <div className="text-xs text-[#6D6575]">Retains existing hotel &amp; downstream bookings</div>
                  </div>
                </div>

                {/* Alternative Option Chooser */}
                {plan.parsedOptions.length > 1 && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => setExpandedPlan(expandedPlan === plan.id ? null : plan.id)}
                      className="text-xs font-bold text-[#762197] hover:underline"
                    >
                      {expandedPlan === plan.id ? 'Hide Alternative Options' : `View Alternatives (${plan.parsedOptions.length})`}
                    </button>
                    {expandedPlan === plan.id && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        {plan.parsedOptions.map((opt, idx) => (
                          <button
                            key={opt.id || idx}
                            type="button"
                            disabled={isFinalized}
                            onClick={() => setSelectedOptions({ ...selectedOptions, [plan.id]: idx })}
                            className={`rounded-xl border p-3 text-left text-xs ${
                              selectedIdx === idx
                                ? 'border-[#762197] bg-[#F4E8FC]'
                                : 'border-[#FFE5D5] bg-[#FFF9F1]'
                            }`}
                          >
                            <div className="font-bold text-[#302B36]">{opt.title || opt.description || `Option ${idx + 1}`}</div>
                            <div className="text-[#6D6575] mt-0.5">Est. +${opt.estimatedCostUsd ?? 0} · Saves {opt.timeSavedMinutes ?? 0}m</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Working Action Controls */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#FFE5D5]">
                  <button
                    type="button"
                    disabled={isFinalized || busyPlanId === plan.id}
                    onClick={() => void respond(plan.id, 'APPROVE')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFBC12] hover:bg-[#eab308] text-[#302B36] font-bold text-xs px-5 py-2.5 disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {busyPlanId === plan.id ? 'Submitting…' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    disabled={isFinalized || busyPlanId === plan.id}
                    onClick={() => void respond(plan.id, 'REJECT')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#762197] text-[#762197] hover:bg-[#F4E8FC] font-bold text-xs px-5 py-2.5 disabled:opacity-45"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={isFinalized || busyPlanId === plan.id}
                    onClick={() => void respond(plan.id, 'MODIFY')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] hover:bg-[#FFE5D5]/50 text-[#302B36] font-semibold text-xs px-4 py-2.5 disabled:opacity-45"
                  >
                    Modify Request
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedPlan(expandedPlan === plan.id ? null : plan.id)}
                    className="ml-auto text-xs font-bold text-[#762197] hover:underline"
                  >
                    View Alternatives
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
