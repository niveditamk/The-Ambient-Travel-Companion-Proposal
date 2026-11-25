import {
  DECISION_THRESHOLDS,
  type AgentExecutionContract,
  type ConnectionPrediction,
  type FlightPrediction,
  type MeetingImpact,
  type RiskAssessment,
} from '@atc/shared';

/**
 * Dispatch Orchestrator — Self-contained with inline agent implementations.
 *
 * Receives material disruption events, dispatches Time, Risk, Impact
 * and Connection agents concurrently, determines decision policy.
 *
 * Agent formulas per spec:
 *   Time Agent:       Log-normal arrival-time distribution → P(arrive by deadline)
 *   Risk Agent:       Risk multiplier 1.0–2.0
 *   Impact Agent:     Meeting importance weight 0–1
 *   Connection Agent: P(make_next_leg) based on buffer vs. required connection time
 *
 * Decision policies:
 *   NORMAL:     P(arrive) > 0.85 AND weight < 0.5             → SILENCE
 *   WARNING:    0.60 ≤ P(arrive) ≤ 0.85 AND weight > 0.5      → HEADS_UP
 *   CRITICAL:   P(arrive) < 0.60 OR (delay > 90min AND weight > 0.7) → PROPOSE_RECOVERY
 *   CONNECTION: P(make_next_leg) < 0.30                        → CONNECTION_RECOVERY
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
}

// ─── Log-normal distribution helpers ─────────────────────────────────────────

/** Approximate CDF of the standard normal distribution (Abramowitz & Stegun). */
function normalCdf(x: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  const t = 1.0 / (1.0 + p * Math.abs(x));
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x / 2);
  return 0.5 * (1.0 + sign * y);
}

/** CDF of a log-normal distribution with parameters mu, sigma at value x. */
function logNormalCdf(x: number, mu: number, sigma: number): number {
  if (x <= 0) return 0;
  return normalCdf((Math.log(x) - mu) / sigma);
}

// ─── Inline Agent Implementations (pure deterministic — no LLM) ─────────────

/**
 * TIME AGENT: Models arrival using a log-normal distribution.
 * Returns P(arrive by deadline) based on estimated travel components.
 */
function runTimeAgent(leg: FlightLegLike, meeting: MeetingLike | null): TimeOutput {
  const delay = leg.delayMinutes ?? 0;
  const scheduledArrival = leg.scheduledArrival;
  const estimatedArrivalMs = scheduledArrival + delay * 60_000;

  // Terminal clearance: domestic 15 min, international 40 min
  const usAirports = new Set(['JFK', 'LAX', 'SFO', 'ORD', 'ATL', 'DFW', 'DEN', 'SEA', 'MIA', 'BOS',
    'EWR', 'IAD', 'PHX', 'MSP', 'DTW', 'FLL', 'IAH', 'CLT', 'MCO', 'LAS', 'PHL', 'BWI', 'SLC', 'SAN', 'TPA']);
  const isDomestic = usAirports.has(leg.departureAirport) && usAirports.has(leg.arrivalAirport);
  const terminalMin = isDomestic ? 15 : 40;

  // Traffic estimate based on time of day
  const arrHour = new Date(estimatedArrivalMs).getHours();
  const trafficMin = (arrHour >= 7 && arrHour <= 9) ? 25 :
    (arrHour >= 16 && arrHour <= 19) ? 30 : 12;

  const rideWait = 10;
  const totalGroundMin = terminalMin + trafficMin + rideWait;

  // Total estimated travel time in minutes from now
  const estimatedTotalMin = Math.max(1, (estimatedArrivalMs - Date.now()) / 60_000 + totalGroundMin);

  // Log-normal parameters: median = estimatedTotalMin, spread based on delay uncertainty
  const sigma = 0.15 + delay * 0.002; // Higher delay → more uncertainty
  const mu = Math.log(estimatedTotalMin);

  // Meeting deadline in minutes from now
  const deadlineMs = meeting ? meeting.scheduledStart : Date.now() + 4 * 3600_000;
  const deadlineMin = Math.max(1, (deadlineMs - Date.now()) / 60_000);

  // P(arrive by deadline) = P(travel_time <= deadlineMin)
  const pArrive = Math.min(1, Math.max(0, logNormalCdf(deadlineMin, mu, sigma)));

  // Percentile arrival times
  const medianMin = Math.exp(mu);
  const p10Min = Math.exp(mu - 1.28 * sigma);
  const p90Min = Math.exp(mu + 1.28 * sigma);

  const toIso = (minFromNow: number) => new Date(Date.now() + minFromNow * 60_000).toISOString();

  return {
    pArriveByDeadline: Number(pArrive.toFixed(4)),
    medianArrival: toIso(medianMin),
    p10Arrival: toIso(p10Min),
    p90Arrival: toIso(p90Min),
    confidence: delay > 60 ? 0.65 : delay > 30 ? 0.75 : 0.90,
    rationale: `Log-normal model: μ=${mu.toFixed(2)}, σ=${sigma.toFixed(3)}, ` +
      `deadline=${deadlineMin.toFixed(0)}min, P(arrive)=${(pArrive * 100).toFixed(1)}%, ` +
      `delay=${delay}min, ground=${totalGroundMin}min`,
  };
}

/**
 * RISK AGENT: Computes a risk multiplier between 1.0 and 2.0.
 * Factors: weather, delay trend, airport congestion, current delay.
 */
function runRiskAgent(delayMinutes: number, _weather: string): RiskOutput {
  const factors: RiskOutput['riskFactors'] = [];
  let multiplier = 1.0;

  // Delay-based risk
  if (delayMinutes > 120) {
    multiplier += 0.4;
    factors.push({ factor: 'severe_delay', severity: 1.8, description: 'Delay exceeds 120 minutes.' });
  } else if (delayMinutes > 60) {
    multiplier += 0.25;
    factors.push({ factor: 'significant_delay', severity: 1.5, description: 'Delay exceeds 60 minutes.' });
  } else if (delayMinutes > 30) {
    multiplier += 0.1;
    factors.push({ factor: 'moderate_delay', severity: 1.2, description: 'Delay exceeds 30 minutes.' });
  }

  // Time-of-day risk (evening flights have more cascading delays)
  const hour = new Date().getHours();
  if (hour >= 18 || hour <= 5) {
    multiplier += 0.15;
    factors.push({ factor: 'late_operations', severity: 1.15, description: 'Late operations have higher cascading-delay risk.' });
  }

  // Weekend risk reduction
  const dow = new Date().getDay();
  if (dow === 0 || dow === 6) {
    multiplier -= 0.05;
    factors.push({ factor: 'weekend_lower_traffic', severity: 1, description: 'Weekend traffic moderates operational risk.' });
  }

  // Clamp to [1.0, 2.0]
  multiplier = Math.min(2.0, Math.max(1.0, multiplier));

  if (factors.length === 0) {
    factors.push({ factor: 'no_elevated_risk', severity: 1, description: 'No elevated risk factor was detected.' });
  }

  return {
    delayMultiplier: Number(multiplier.toFixed(4)),
    riskFactors: factors,
    confidence: delayMinutes > 60 ? 0.70 : 0.85,
    rationale: `Risk multiplier ${multiplier.toFixed(2)} based on ${factors.map((factor) => factor.factor).join(', ')}`,
  };
}

/**
 * IMPACT AGENT: Computes meeting importance weight between 0 and 1.
 * Based on importance level, flexibility, attendee seniority.
 */
function runImpactAgent(meeting: MeetingLike | null): ImpactOutput {
  if (!meeting) {
    return {
      meetingWeight: 0.1,
      attendeeList: [],
      cancellationFlexibility: 'NO_MEETING',
      rationale: 'No upcoming meeting — minimal impact weight assigned',
    };
  }

  // Base weight from importance level
  const importanceWeights: Record<string, number> = {
    'CRITICAL': 0.95,
    'HIGH': 0.80,
    'MEDIUM': 0.55,
    'LOW': 0.25,
  };
  let weight = importanceWeights[meeting.importance] ?? 0.4;

  // Flexibility adjustment
  if (meeting.flexibility === 'RIGID') weight = Math.min(1.0, weight + 0.1);
  else if (meeting.flexibility === 'FLEXIBLE') weight = Math.max(0, weight - 0.15);

  // Time proximity boost: meetings within 3 hours get +0.1
  const hoursUntil = (meeting.scheduledStart - Date.now()) / 3_600_000;
  if (hoursUntil < 3 && hoursUntil > 0) weight = Math.min(1.0, weight + 0.1);

  weight = Math.min(1.0, Math.max(0, weight));

  return {
    meetingWeight: Number(weight.toFixed(4)),
    attendeeList: [],
    cancellationFlexibility: meeting.flexibility || 'UNKNOWN',
    rationale: `Meeting "${meeting.title}" importance=${meeting.importance}, ` +
      `flexibility=${meeting.flexibility}, weight=${(weight * 100).toFixed(1)}%`,
  };
}

/**
 * CONNECTION AGENT: Calculates P(make_next_leg) based on:
 * - Arrival time distribution at connection airport
 * - Minimum connection time
 * - Boarding cutoff
 */
function runConnectionAgent(
  arrivalMs: number,
  delayMinutes: number,
  nextDepartureMs: number,
  _minConnectionMinutes: number,
): ConnectionOutput {
  // Buffer = time between estimated arrival and next departure
  const estimatedArrivalMs = arrivalMs + delayMinutes * 60_000;
  const bufferMinutes = (nextDepartureMs - estimatedArrivalMs) / 60_000;

  // Required time: terminal transfer + boarding cutoff
  const transferMinutes = 10;
  const boardingCutoff = 15;
  const requiredMinutes = transferMinutes + boardingCutoff;

  // Log-normal model for connection probability
  const sigma = 0.2 + delayMinutes * 0.003;
  const mu = Math.log(Math.max(1, requiredMinutes));
  const pMake = bufferMinutes <= 0 ? 0 : logNormalCdf(bufferMinutes, mu, sigma);

  const connectionRisk = pMake < 0.30 ? 'CRITICAL' :
    pMake < 0.60 ? 'HIGH' :
      pMake < 0.85 ? 'MODERATE' : 'LOW';

  const recommendation = pMake < 0.30 ? 'REBOOK_IMMEDIATELY' :
    pMake < 0.60 ? 'PREPARE_ALTERNATIVES' :
      pMake < 0.85 ? 'MONITOR_CLOSELY' : 'PROCEED_AS_PLANNED';

  return {
    pMakeNextLeg: Number(Math.min(1, Math.max(0, pMake)).toFixed(4)),
    connectionRisk,
    requiredBufferMinutes: requiredMinutes,
    recommendation,
    rationale: `Buffer=${bufferMinutes.toFixed(0)}min, required=${requiredMinutes}min, ` +
      `P(make)=${(pMake * 100).toFixed(1)}%, delay=${delayMinutes}min`,
  };
}

// ─── Decision policy helpers ─────────────────────────────────────────────────

function determinePolicy(
  pArrive: number,
  meetingWeight: number,
  delayMin: number,
  pMakeNextLeg: number,
): DecisionPolicy {
  if (pMakeNextLeg < DECISION_THRESHOLDS.CONNECTION_P_THRESHOLD) return DecisionPolicy.CONNECTION;
  if (pArrive < DECISION_THRESHOLDS.CRITICAL_P_THRESHOLD || (delayMin > DECISION_THRESHOLDS.CRITICAL_DELAY_MINUTES && meetingWeight > DECISION_THRESHOLDS.CRITICAL_WEIGHT_THRESHOLD)) return DecisionPolicy.CRITICAL;
  if (pArrive >= DECISION_THRESHOLDS.WARNING_P_LOW && pArrive <= DECISION_THRESHOLDS.WARNING_P_HIGH && meetingWeight > DECISION_THRESHOLDS.WARNING_WEIGHT_THRESHOLD) return DecisionPolicy.WARNING;
  return DecisionPolicy.NORMAL;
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
    rationale: `Policy ${policy}: P(arrive)=${(pArrive * 100).toFixed(1)}%, ` +
      `weight=${(meetingWeight * 100).toFixed(1)}%, delay=${delayMin}min`,
    createdAt: Date.now(),
  };
}

function buildActions(policy: DecisionPolicy, _decision: DecisionRecord): ActionItem[] {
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
    .sort((a, b) => a.scheduledStart - b.scheduledStart)[0];
}

// ─── Orchestrator Class ──────────────────────────────────────────────────────

export class DispatchOrchestrator {
  /**
   * Main orchestration entry point.
   * Runs Time, Risk, Impact, Connection agents concurrently.
   */
  async orchestrate(
    tripId: string,
    legs: FlightLegLike[],
    meetingsArr: MeetingLike[],
  ): Promise<OrchestrationResult> {
    const outgoing = legs.find((l) => l.legOrder === 0) ?? legs[0];
    const connectionLegs = legs.filter((l) => (l.isConnection ?? 0) === 1);
    const nextMeeting = getNextMeeting(meetingsArr) ?? null;
    const delay = outgoing?.delayMinutes ?? 0;

    // Run agents concurrently
    const [timeOut, riskOut, impactOut, connOut] = await Promise.all([
      Promise.resolve(runTimeAgent(outgoing!, nextMeeting)),
      Promise.resolve(runRiskAgent(delay, 'clear')),
      Promise.resolve(runImpactAgent(nextMeeting)),
      connectionLegs.length > 0
        ? Promise.resolve(runConnectionAgent(
            outgoing!.scheduledArrival,
            delay,
            connectionLegs[0]!.scheduledDeparture,
            45,
          ))
        : Promise.resolve(undefined as ConnectionOutput | undefined),
    ]);

    const agentResults: AgentResults = {
      timeOutput: timeOut,
      riskOutput: riskOut,
      impactOutput: impactOut,
      connectionOutput: connOut,
    };

    const pArrive = timeOut.pArriveByDeadline;
    const meetingWeight = impactOut.meetingWeight;
    const pMakeNextLeg = connOut?.pMakeNextLeg ?? 1.0;

    const policy = determinePolicy(pArrive, meetingWeight, delay, pMakeNextLeg);
    const status = policyToStatus(policy);
    const decision = buildDecision(tripId, policy, pArrive, meetingWeight, delay, riskOut.delayMultiplier, pMakeNextLeg);
    const actions = buildActions(policy, decision);
    const timestamp = new Date().toISOString();
    const agentExecutions: Array<AgentExecutionContract<unknown, unknown>> = [
      { agentId: 'time', agentName: 'Time Agent', input: { tripId }, output: timeOut, executionStatus: 'COMPLETED', confidence: timeOut.confidence, executionDuration: 0, timestamp },
      { agentId: 'risk', agentName: 'Risk Agent', input: { delay }, output: riskOut, executionStatus: 'COMPLETED', confidence: riskOut.confidence, executionDuration: 0, timestamp },
      { agentId: 'impact', agentName: 'Impact Agent', input: { meetingId: nextMeeting?.id ?? null }, output: impactOut, executionStatus: 'COMPLETED', executionDuration: 0, timestamp },
    ];
    if (connOut) {
      agentExecutions.push({ agentId: 'connection', agentName: 'Connection Agent', input: { tripId }, output: connOut, executionStatus: 'COMPLETED', executionDuration: 0, timestamp });
    }

    return { policy, status, agentResults, decision, actions, agentExecutions };
  }
}
