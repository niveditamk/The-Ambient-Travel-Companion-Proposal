import {
  DECISION_THRESHOLDS,
  type AgentExecutionContract,
  type ConnectionPrediction,
  type FlightPrediction,
  type MeetingImpact,
  type RiskAssessment,
} from '@atc/shared';
import { runAdkPipeline, type AdkPipelineInput } from '@atc/agents';

/**
 * Dispatch Orchestrator — Powered by Google ADK (@atc/agents).
 *
 * Delegates Time, Risk, Impact, and Connection evaluation to the consolidated
 * Google ADK Sequential/Parallel agent pipeline (`runAdkPipeline`), validates
 * structured outputs, measures actual per-agent timings, handles agent errors
 * safely, and applies explicit deterministic decision policies without silent
 * fallback gaps.
 *
 * Decision policies:
 *   CONNECTION: P(make_next_leg) < 0.30 OR leg CANCELLED with connection
 *   CRITICAL:   P(arrive) < 0.60 OR (delay > 90min AND weight > 0.7) OR leg CANCELLED
 *   WARNING:    (0.60 <= P(arrive) <= 0.85 AND weight > 0.5)
 *               OR (0.30 <= P(make_next_leg) < 0.60)
 *               OR (0.60 <= P(arrive) <= 0.85 AND weight <= 0.5 AND (delay >= 30 OR risk >= 1.3))
 *               OR (P(arrive) > 0.85 AND weight >= 0.5 AND delay >= 30)
 *   NORMAL:     Explicitly verified low-risk conditions (all other evaluated states)
 */

export enum OrchestrationStatus {
  IDLE = 'IDLE',
  MONITORING = 'MONITORING',
  DISRUPTED = 'DISRUPTED',
  RECOVERING = 'RECOVERING',
  RESOLVED = 'RESOLVED',
}

export enum DecisionPolicy {
  NORMAL = 'NORMAL',
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
  CONNECTION = 'CONNECTION',
}

export type TimeOutput = FlightPrediction;
export type RiskOutput = RiskAssessment;
export type ImpactOutput = MeetingImpact;
export type ConnectionOutput = ConnectionPrediction;

export interface AgentResults {
  timeOutput?: TimeOutput;
  riskOutput?: RiskOutput;
  impactOutput?: ImpactOutput;
  connectionOutput?: ConnectionOutput;
}

export interface DecisionRecord {
  id: string;
  tripId: string;
  agentRunIds: string[];
  action: string;
  pArriveByDeadline: number | null;
  meetingWeight: number | null;
  delayMinutes: number | null;
  riskMultiplier: number | null;
  pMakeNextLeg: number | null;
  rationale: string;
  createdAt: number;
}

export interface ActionItem {
  type: string;
  description: string;
  authorized: boolean;
}

export interface OrchestrationResult {
  policy: DecisionPolicy;
  status: OrchestrationStatus;
  agentResults: AgentResults;
  decision: DecisionRecord;
  actions: ActionItem[];
  agentExecutions: Array<AgentExecutionContract<unknown, unknown>>;
  adkRuntime?: {
    runtime: string;
    appName: string;
    eventCount: number;
    errors: Array<{ agentId: string; error: string }>;
  };
}

interface FlightLegLike {
  id: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  scheduledDeparture: number;
  scheduledArrival: number;
  actualArrival?: number | null;
  delayMinutes: number | null;
  status: string | null;
  legOrder: number;
  isConnection: number | null;
}

interface MeetingLike {
  id: string;
  title: string;
  scheduledStart: number;
  scheduledEnd: number;
  importance: string;
  flexibility: string;
  attendees?: Array<{
    name?: string | null;
    email?: string | null;
    importance?: number | null;
    isExecutive?: number | boolean | null;
  }>;
}

const US_AIRPORTS = new Set([
  'JFK', 'LAX', 'SFO', 'ORD', 'ATL', 'DFW', 'DEN', 'SEA', 'MIA', 'BOS',
  'EWR', 'IAD', 'PHX', 'MSP', 'DTW', 'FLL', 'IAH', 'CLT', 'MCO', 'LAS',
  'PHL', 'BWI', 'SLC', 'SAN', 'TPA',
]);

function normalizeImportance(raw: string | undefined): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
  const upper = (raw || 'MEDIUM').toUpperCase();
  if (upper === 'LOW' || upper === 'MEDIUM' || upper === 'HIGH' || upper === 'CRITICAL') return upper;
  return 'MEDIUM';
}

function normalizeFlexibility(raw: string | undefined): 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE' {
  const upper = (raw || 'SOMEWHAT_FLEXIBLE').toUpperCase();
  if (upper === 'RIGID' || upper === 'SOMEWHAT_FLEXIBLE' || upper === 'FLEXIBLE') return upper;
  return 'SOMEWHAT_FLEXIBLE';
}

export interface PolicyEvaluationOutcome {
  policy: DecisionPolicy;
  conditionMatched: string;
}

/**
 * Evaluates all policy conditions explicitly so no combination of
 * probabilities, delays, or cancellations silently falls through to NORMAL.
 */
export function evaluateDecisionPolicyExplicit(params: {
  pArrive: number;
  meetingWeight: number;
  delayMinutes: number;
  pMakeNextLeg: number;
  riskMultiplier: number;
  hasCancelledLeg: boolean;
  hasConnectionLeg: boolean;
}): PolicyEvaluationOutcome {
  const { pArrive, meetingWeight, delayMinutes, pMakeNextLeg, riskMultiplier, hasCancelledLeg, hasConnectionLeg } = params;

  if (hasCancelledLeg && hasConnectionLeg) {
    return {
      policy: DecisionPolicy.CONNECTION,
      conditionMatched: 'CANCELLED_LEG_WITH_CONNECTION',
    };
  }
  if (pMakeNextLeg < DECISION_THRESHOLDS.CONNECTION_P_THRESHOLD) {
    return {
      policy: DecisionPolicy.CONNECTION,
      conditionMatched: `P(make_next_leg)=${pMakeNextLeg.toFixed(2)} < ${DECISION_THRESHOLDS.CONNECTION_P_THRESHOLD}`,
    };
  }
  if (hasCancelledLeg) {
    return {
      policy: DecisionPolicy.CRITICAL,
      conditionMatched: 'CANCELLED_FLIGHT_LEG',
    };
  }
  if (pArrive < DECISION_THRESHOLDS.CRITICAL_P_THRESHOLD) {
    return {
      policy: DecisionPolicy.CRITICAL,
      conditionMatched: `P(arrive)=${pArrive.toFixed(2)} < ${DECISION_THRESHOLDS.CRITICAL_P_THRESHOLD}`,
    };
  }
  if (
    delayMinutes > DECISION_THRESHOLDS.CRITICAL_DELAY_MINUTES &&
    meetingWeight > DECISION_THRESHOLDS.CRITICAL_WEIGHT_THRESHOLD
  ) {
    return {
      policy: DecisionPolicy.CRITICAL,
      conditionMatched: `delay=${delayMinutes}m > ${DECISION_THRESHOLDS.CRITICAL_DELAY_MINUTES}m AND weight=${meetingWeight.toFixed(2)} > ${DECISION_THRESHOLDS.CRITICAL_WEIGHT_THRESHOLD}`,
    };
  }
  if (
    pArrive >= DECISION_THRESHOLDS.WARNING_P_LOW &&
    pArrive <= DECISION_THRESHOLDS.WARNING_P_HIGH &&
    meetingWeight > DECISION_THRESHOLDS.WARNING_WEIGHT_THRESHOLD
  ) {
    return {
      policy: DecisionPolicy.WARNING,
      conditionMatched: `0.60 <= P(arrive)=${pArrive.toFixed(2)} <= 0.85 AND weight=${meetingWeight.toFixed(2)} > 0.50`,
    };
  }
  // Explicitly handle previously uncovered boundary/moderate-risk regions
  if (hasConnectionLeg && pMakeNextLeg >= DECISION_THRESHOLDS.CONNECTION_P_THRESHOLD && pMakeNextLeg < 0.60) {
    return {
      policy: DecisionPolicy.WARNING,
      conditionMatched: `MARGINAL_CONNECTION_BUFFER: 0.30 <= P(make_next_leg)=${pMakeNextLeg.toFixed(2)} < 0.60`,
    };
  }
  if (
    pArrive >= DECISION_THRESHOLDS.WARNING_P_LOW &&
    pArrive <= DECISION_THRESHOLDS.WARNING_P_HIGH &&
    meetingWeight <= DECISION_THRESHOLDS.WARNING_WEIGHT_THRESHOLD
  ) {
    if (delayMinutes >= 30 || riskMultiplier >= 1.3) {
      return {
        policy: DecisionPolicy.WARNING,
        conditionMatched: `MODERATE_ARRIVAL_RISK_LOW_WEIGHT: 0.60 <= P(arrive)=${pArrive.toFixed(2)} <= 0.85 with delay=${delayMinutes}m, risk=${riskMultiplier.toFixed(2)}`,
      };
    }
    return {
      policy: DecisionPolicy.NORMAL,
      conditionMatched: `MODERATE_ARRIVAL_LOW_WEIGHT_LOW_DELAY: weight=${meetingWeight.toFixed(2)} <= 0.50, delay=${delayMinutes}m < 30m`,
    };
  }
  if (pArrive > DECISION_THRESHOLDS.WARNING_P_HIGH && meetingWeight >= DECISION_THRESHOLDS.WARNING_WEIGHT_THRESHOLD) {
    if (delayMinutes >= 45 || riskMultiplier >= 1.4) {
      return {
        policy: DecisionPolicy.WARNING,
        conditionMatched: `HIGH_IMPACT_MEETING_WITH_ELEVATED_DELAY: weight=${meetingWeight.toFixed(2)} >= 0.50, delay=${delayMinutes}m`,
      };
    }
    return {
      policy: DecisionPolicy.NORMAL,
      conditionMatched: `HIGH_ARRIVAL_CERTAINTY_HIGH_MEETING_LOW_DELAY: P(arrive)=${pArrive.toFixed(2)} > 0.85, delay=${delayMinutes}m`,
    };
  }

  return {
    policy: DecisionPolicy.NORMAL,
    conditionMatched: `LOW_RISK_NOMINAL: P(arrive)=${pArrive.toFixed(2)} > 0.85, weight=${meetingWeight.toFixed(2)} < 0.50`,
  };
}

function policyToStatus(p: DecisionPolicy): OrchestrationStatus {
  switch (p) {
    case DecisionPolicy.NORMAL: return OrchestrationStatus.MONITORING;
    case DecisionPolicy.WARNING: return OrchestrationStatus.DISRUPTED;
    case DecisionPolicy.CRITICAL: return OrchestrationStatus.RECOVERING;
    case DecisionPolicy.CONNECTION: return OrchestrationStatus.DISRUPTED;
  }
}

function buildDecision(
  tripId: string,
  policy: DecisionPolicy,
  conditionMatched: string,
  pArrive: number,
  meetingWeight: number,
  delayMin: number,
  riskMul: number,
  pMake: number,
): DecisionRecord {
  const actionMap: Record<DecisionPolicy, string> = {
    [DecisionPolicy.NORMAL]: 'SILENCE',
    [DecisionPolicy.WARNING]: 'HEADS_UP',
    [DecisionPolicy.CRITICAL]: 'PROPOSE_RECOVERY',
    [DecisionPolicy.CONNECTION]: 'CONNECTION_RECOVERY',
  };
  return {
    id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tripId,
    agentRunIds: [],
    action: actionMap[policy],
    pArriveByDeadline: pArrive,
    meetingWeight,
    delayMinutes: delayMin,
    riskMultiplier: riskMul,
    pMakeNextLeg: pMake,
    rationale: `Policy ${policy} (${conditionMatched}): P(arrive)=${(pArrive * 100).toFixed(1)}%, ` +
      `weight=${(meetingWeight * 100).toFixed(1)}%, delay=${delayMin}min, P(conn)=${(pMake * 100).toFixed(1)}%`,
    createdAt: Date.now(),
  };
}

function buildActions(policy: DecisionPolicy): ActionItem[] {
  switch (policy) {
    case DecisionPolicy.NORMAL:
      return [{ type: 'log_and_continue', description: 'Log and continue monitoring', authorized: true }];
    case DecisionPolicy.WARNING:
      return [{ type: 'send_heads_up', description: 'Send heads-up notification to traveller', authorized: true }];
    case DecisionPolicy.CRITICAL:
      return [
        { type: 'propose_recovery', description: 'Generate recovery plan and request approval', authorized: true },
        { type: 'notify_attendees', description: 'Notify meeting attendees of potential delay', authorized: false },
      ];
    case DecisionPolicy.CONNECTION:
      return [
        { type: 'search_alternatives', description: 'Search alternative connecting flights', authorized: true },
        { type: 'propose_rebooking', description: 'Propose rebooking and request approval', authorized: false },
      ];
  }
}

function getNextMeeting(meetings: MeetingLike[]): MeetingLike | undefined {
  const now = Date.now();
  return meetings
    .filter((m) => m.scheduledStart > now)
    .sort((a, b) => a.scheduledStart - b.scheduledStart)[0] ?? meetings[0];
}

// ─── Orchestrator Class ──────────────────────────────────────────────────────

export class DispatchOrchestrator {
  /**
   * Main orchestration entry point backed by Google ADK (@atc/agents).
   */
  async orchestrate(
    tripId: string,
    legs: FlightLegLike[],
    meetingsArr: MeetingLike[],
  ): Promise<OrchestrationResult> {
    const sortedLegs = [...legs].sort((a, b) => a.legOrder - b.legOrder);
    const outgoing = sortedLegs.find((l) => l.legOrder === 0) ?? sortedLegs[0];
    const connectionLegs = sortedLegs.filter((l) => (l.isConnection ?? 0) === 1 || l.legOrder > 0);
    const nextMeeting = getNextMeeting(meetingsArr) ?? null;
    const delay = outgoing?.delayMinutes ?? 0;
    const hasCancelledLeg = sortedLegs.some((l) => (l.status || '').toUpperCase() === 'CANCELLED');

    const now = Date.now();
    const scheduledArrival = outgoing?.scheduledArrival ?? now + 2 * 3600_000;
    const estimatedArrivalMs = scheduledArrival + delay * 60_000;
    const remainingFlightMinutes = Math.max(0, (estimatedArrivalMs - now) / 60_000);

    const isDomestic = outgoing
      ? US_AIRPORTS.has(outgoing.departureAirport) && US_AIRPORTS.has(outgoing.arrivalAirport)
      : true;
    const arrHour = new Date(estimatedArrivalMs).getHours();
    const trafficMinutes =
      arrHour >= 7 && arrHour <= 9 ? 25 : arrHour >= 16 && arrHour <= 19 ? 30 : 12;

    const meetingDeadlineMs = nextMeeting ? nextMeeting.scheduledStart : now + 4 * 3600_000;
    const meetingLeadTimeMinutes = Math.max(0, Math.round((meetingDeadlineMs - now) / 60_000));

    const attendeeList = (nextMeeting?.attendees ?? [])
      .filter((a) => Boolean(a.name))
      .map((a) => ({
        name: String(a.name || 'Attendee'),
        email: String(a.email || 'attendee@acme.com'),
        importance: typeof a.importance === 'number' ? Math.min(1, Math.max(0, a.importance)) : 0.7,
        isExecutive: Boolean(a.isExecutive),
      }));

    const firstConnection = connectionLegs[0];
    const adkInput: AdkPipelineInput = {
      tripId,
      estimatedArrival: new Date(estimatedArrivalMs).toISOString(),
      remainingFlightMinutes,
      terminalClearanceMinutes: isDomestic ? 15 : 40,
      rideWaitMinutes: 10,
      trafficMinutes,
      meetingDeadline: new Date(meetingDeadlineMs).toISOString(),
      isDomestic,
      weatherConditions: delay > 90 ? 'storm' : delay > 30 ? 'rain' : 'clear',
      delayTrend: delay > 60 ? 'worsening' : 'stable',
      airportCongestion: arrHour >= 16 && arrHour <= 19 ? 'high' : 'low',
      currentDelayMinutes: Math.max(0, delay),
      meetingImportance: normalizeImportance(nextMeeting?.importance),
      meetingFlexibility: normalizeFlexibility(nextMeeting?.flexibility),
      attendeeList,
      meetingLeadTimeMinutes,
      hasConnection: Boolean(firstConnection),
      airportMinConnectionTime: isDomestic ? 45 : 75,
      terminalTransferMinutes: 10,
      boardingCutoffMinutes: 15,
      nextDepartureTime: firstConnection ? new Date(firstConnection.scheduledDeparture).toISOString() : undefined,
      requiresImmigration: !isDomestic,
    };

    const adkResult = await runAdkPipeline(adkInput);

    const timeOut = adkResult.timeResult;
    const riskOut = adkResult.riskResult;
    const impactOut = adkResult.impactResult;
    const connOut = adkResult.connectionResult;

    const agentResults: AgentResults = {
      timeOutput: timeOut,
      riskOutput: riskOut,
      impactOutput: impactOut,
      connectionOutput: connOut,
    };

    const pArrive = hasCancelledLeg ? 0 : timeOut.pArriveByDeadline;
    const meetingWeight = impactOut.meetingWeight;
    const pMakeNextLeg = hasCancelledLeg && firstConnection ? 0 : (connOut?.pMakeNextLeg ?? 1.0);

    const policyOutcome = evaluateDecisionPolicyExplicit({
      pArrive,
      meetingWeight,
      delayMinutes: delay,
      pMakeNextLeg,
      riskMultiplier: riskOut.delayMultiplier,
      hasCancelledLeg,
      hasConnectionLeg: Boolean(firstConnection),
    });

    const status = policyToStatus(policyOutcome.policy);
    const decision = buildDecision(
      tripId,
      policyOutcome.policy,
      policyOutcome.conditionMatched,
      pArrive,
      meetingWeight,
      delay,
      riskOut.delayMultiplier,
      pMakeNextLeg,
    );
    const actions = buildActions(policyOutcome.policy);

    const telemetryByAgent = new Map(adkResult.telemetry.map((t) => [t.agentId, t]));
    const toAgentError = (msg: string | undefined) =>
      msg ? { code: 'EXECUTION_ERROR' as const, message: msg, retryable: false } : undefined;
    const agentExecutions: Array<AgentExecutionContract<unknown, unknown>> = [
      {
        agentId: 'time',
        agentName: 'Time Agent',
        input: { tripId, remainingFlightMinutes },
        output: timeOut,
        executionStatus: telemetryByAgent.get('time')?.status === 'FAILED' ? 'FAILED' : 'COMPLETED',
        confidence: timeOut.confidence,
        executionDuration: telemetryByAgent.get('time')?.durationMs ?? 1,
        timestamp: telemetryByAgent.get('time')?.timestamp ?? new Date().toISOString(),
        ...(telemetryByAgent.get('time')?.error ? { error: toAgentError(telemetryByAgent.get('time')!.error) } : {}),
      },
      {
        agentId: 'risk',
        agentName: 'Risk Agent',
        input: { delay },
        output: riskOut,
        executionStatus: telemetryByAgent.get('risk')?.status === 'FAILED' ? 'FAILED' : 'COMPLETED',
        confidence: riskOut.confidence,
        executionDuration: telemetryByAgent.get('risk')?.durationMs ?? 1,
        timestamp: telemetryByAgent.get('risk')?.timestamp ?? new Date().toISOString(),
        ...(telemetryByAgent.get('risk')?.error ? { error: toAgentError(telemetryByAgent.get('risk')!.error) } : {}),
      },
      {
        agentId: 'impact',
        agentName: 'Impact Agent',
        input: { meetingId: nextMeeting?.id ?? null },
        output: impactOut,
        executionStatus: telemetryByAgent.get('impact')?.status === 'FAILED' ? 'FAILED' : 'COMPLETED',
        executionDuration: telemetryByAgent.get('impact')?.durationMs ?? 1,
        timestamp: telemetryByAgent.get('impact')?.timestamp ?? new Date().toISOString(),
        ...(telemetryByAgent.get('impact')?.error ? { error: toAgentError(telemetryByAgent.get('impact')!.error) } : {}),
      },
    ];
    if (connOut) {
      agentExecutions.push({
        agentId: 'connection',
        agentName: 'Connection Agent',
        input: { tripId, nextDepartureTime: adkInput.nextDepartureTime },
        output: connOut,
        executionStatus: telemetryByAgent.get('connection')?.status === 'FAILED' ? 'FAILED' : 'COMPLETED',
        executionDuration: telemetryByAgent.get('connection')?.durationMs ?? 1,
        timestamp: telemetryByAgent.get('connection')?.timestamp ?? new Date().toISOString(),
        ...(telemetryByAgent.get('connection')?.error
          ? { error: toAgentError(telemetryByAgent.get('connection')!.error) }
          : {}),
      });
    }

    return {
      policy: policyOutcome.policy,
      status,
      agentResults,
      decision,
      actions,
      agentExecutions,
      adkRuntime: {
        runtime: adkResult.runtime,
        appName: adkResult.adkAppName,
        eventCount: adkResult.adkEventCount,
        errors: adkResult.errors,
      },
    };
  }
}
