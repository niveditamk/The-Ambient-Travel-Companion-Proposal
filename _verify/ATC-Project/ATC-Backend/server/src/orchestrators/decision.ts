/**
 * Decision Orchestrator
 *
 * Implements deterministic decision policies based on agent outputs.
 * Policies:
 *   NORMAL:     P(arrive) > 0.85 AND meeting weight < 0.5 → SILENCE
 *   WARNING:    P(arrive) 0.60–0.85 AND meeting weight > 0.5 → HEADS_UP
 *   CRITICAL:   P(arrive) < 0.60 OR (delay > 90min AND weight > 0.7) → PROPOSE_RECOVERY
 *   CONNECTION: P(make_next_leg) < 0.30 → CONNECTION_RECOVERY
 */

import {
  DecisionPolicy,
  type AgentResults,
  type DecisionRecord,
} from './dispatch.js';
import { DECISION_THRESHOLDS } from '@atc/shared';

export class DecisionOrchestrator {
  /**
   * Evaluate agent results and produce a deterministic decision.
   */
  evaluate(
    tripId: string,
    delayMinutes: number,
    agentResults: AgentResults,
  ): DecisionRecord {
    const pArrive = agentResults.timeOutput?.pArriveByDeadline ?? 0.95;
    const meetingWeight = agentResults.impactOutput?.meetingWeight ?? 0.1;
    const riskMultiplier = agentResults.riskOutput?.delayMultiplier ?? 1.0;
    const pMakeNextLeg = agentResults.connectionOutput?.pMakeNextLeg ?? 1.0;

    // ── Policy evaluation (order matters: most critical first) ──────────
    let policy: DecisionPolicy;
    let action: string;
    let rationale: string;

    if (pMakeNextLeg < DECISION_THRESHOLDS.CONNECTION_P_THRESHOLD) {
      policy = DecisionPolicy.CONNECTION;
      action = 'CONNECTION_RECOVERY';
      rationale = `Connection at risk: P(make_next_leg)=${(pMakeNextLeg * 100).toFixed(1)}% < 30%`;
    } else if (
      pArrive < DECISION_THRESHOLDS.CRITICAL_P_THRESHOLD
      || (delayMinutes > DECISION_THRESHOLDS.CRITICAL_DELAY_MINUTES
        && meetingWeight > DECISION_THRESHOLDS.CRITICAL_WEIGHT_THRESHOLD)
    ) {
      policy = DecisionPolicy.CRITICAL;
      action = 'PROPOSE_RECOVERY';
      rationale = `Critical: P(arrive)=${(pArrive * 100).toFixed(1)}%, delay=${delayMinutes}min, weight=${(meetingWeight * 100).toFixed(1)}%`;
    } else if (
      pArrive >= DECISION_THRESHOLDS.WARNING_P_LOW
      && pArrive <= DECISION_THRESHOLDS.WARNING_P_HIGH
      && meetingWeight > DECISION_THRESHOLDS.WARNING_WEIGHT_THRESHOLD
    ) {
      policy = DecisionPolicy.WARNING;
      action = 'HEADS_UP';
      rationale = `Warning: P(arrive)=${(pArrive * 100).toFixed(1)}%, weight=${(meetingWeight * 100).toFixed(1)}%`;
    } else {
      policy = DecisionPolicy.NORMAL;
      action = 'SILENCE';
      rationale = `Normal: P(arrive)=${(pArrive * 100).toFixed(1)}%, weight=${(meetingWeight * 100).toFixed(1)}%`;
    }

    return {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tripId,
      agentRunIds: [],
      action,
      pArriveByDeadline: pArrive,
      meetingWeight,
      delayMinutes,
      riskMultiplier,
      pMakeNextLeg,
      rationale: `[${policy}] ${rationale}`,
      createdAt: Date.now(),
    };
  }
}
