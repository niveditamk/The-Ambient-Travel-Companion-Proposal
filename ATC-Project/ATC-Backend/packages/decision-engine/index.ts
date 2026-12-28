export type PolicyType = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'CONNECTION';

export interface DecisionInput {
  pArrive: number;
  meetingWeight: number;
  delayMinutes: number;
  meetingImportance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  pMakeNextLeg?: number;
}

export interface DecisionOutput {
  policy: PolicyType;
  action: 'SILENCE' | 'HEADS_UP' | 'PROPOSE_RECOVERY' | 'CONNECTION_RECOVERY';
  rationale: string;
}

/**
 * Deterministic Decision Engine enforcing ATC policy thresholds & precedence:
 *   1. CONNECTION: P(make_next_leg) < 0.30
 *   2. CRITICAL:   P(arrive) < 0.60 OR (delay > 90 AND weight > 0.7)
 *   3. WARNING:    0.60 <= P(arrive) <= 0.85 AND weight > 0.5
 *   4. NORMAL:     otherwise (including P(arrive) > 0.85 AND weight < 0.5)
 */
export class DecisionEngine {
  evaluate(input: DecisionInput): DecisionOutput {
    const pArrive = input.pArrive;
    const weight = input.meetingWeight;
    const delay = input.delayMinutes;
    const pMakeNextLeg = input.pMakeNextLeg ?? 1.0;

    if (pMakeNextLeg < 0.30) {
      return {
        policy: 'CONNECTION',
        action: 'CONNECTION_RECOVERY',
        rationale: `Connection at risk: P(make_next_leg)=${(pMakeNextLeg * 100).toFixed(1)}% < 30%`,
      };
    }

    if (pArrive < 0.60 || (delay > 90 && weight > 0.7)) {
      return {
        policy: 'CRITICAL',
        action: 'PROPOSE_RECOVERY',
        rationale: `Critical disruption: P(arrive)=${(pArrive * 100).toFixed(1)}%, delay=${delay}m, weight=${weight}`,
      };
    }

    if (pArrive >= 0.60 && pArrive <= 0.85 && weight > 0.5) {
      return {
        policy: 'WARNING',
        action: 'HEADS_UP',
        rationale: `Warning threshold: P(arrive)=${(pArrive * 100).toFixed(1)}%, weight=${weight}`,
      };
    }

    if (pArrive >= 0.60 && pArrive <= 0.85 && weight <= 0.5) {
      if (delay >= 30) {
        return {
          policy: 'WARNING',
          action: 'HEADS_UP',
          rationale: `Moderate arrival risk with low weight (delay=${delay}m >= 30m): issuing precautionary heads-up`,
        };
      }
      return {
        policy: 'NORMAL',
        action: 'SILENCE',
        rationale: `Explicit uncovered-boundary monitor: 0.60 <= P(arrive)=${(pArrive * 100).toFixed(1)}% <= 0.85, weight=${weight} <= 0.5, delay=${delay}m < 30m`,
      };
    }

    if (pArrive > 0.85 && weight >= 0.5) {
      return {
        policy: 'WARNING',
        action: 'HEADS_UP',
        rationale: `High-importance meeting (weight=${weight} >= 0.5) requires heads-up despite P(arrive)=${(pArrive * 100).toFixed(1)}%`,
      };
    }

    return {
      policy: 'NORMAL',
      action: 'SILENCE',
      rationale: `Normal monitoring: P(arrive)=${(pArrive * 100).toFixed(1)}%, weight=${weight}`,
    };
  }
}
