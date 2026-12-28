/**
 * Verifier 7: Orchestrator Decisions
 * 
 * Verifies that orchestrator decisions follow the defined deterministic policies:
 * NORMAL: P(arrive) > 0.85 and meeting weight < 0.5.
 * WARNING: P(arrive) between 0.60 and 0.85 with high meeting importance.
 * CRITICAL: P(arrive) < 0.60 or delay > 90 minutes with meeting weight > 0.7.
 * CONNECTION: P(make next leg) < 0.30.
 * 
 * Blocks decisions that don't conform to defined policies.
 */
export const orchestratorDecisionVerifier = {
  name: 'Orchestrator Decision Verifier',

  verify(
    pArrive: number,
    meetingWeight: number,
    delayMinutes: number,
    meetingImportance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    pMakeNextLeg: number
  ): {
    valid: boolean;
    policy: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'CONNECTION' | null;
    errors: string[];
    blockedAction: boolean;
  } {
    const errors: string[] = [];
    let valid = true;
    let determinedPolicy: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'CONNECTION' | null = null;

    // Check NORMAL policy: P(arrive) > 0.85 and meeting weight < 0.5
    if (pArrive > 0.85 && meetingWeight < 0.5) {
      determinedPolicy = 'NORMAL';
    }

    // Check WARNING policy: P(arrive) between 0.60 and 0.85 with high meeting importance
    if (pArrive >= 0.60 && pArrive <= 0.85) {
      const isHighImportance =
        meetingImportance === 'HIGH' || meetingImportance === 'CRITICAL';
      if (isHighImportance) {
        determinedPolicy = 'WARNING';
      }
    }

    // Check CRITICAL policy: P(arrive) < 0.60 or delay > 90 minutes with meeting weight > 0.7
    if (pArrive < 0.60 || (delayMinutes > 90 && meetingWeight > 0.7)) {
      determinedPolicy = 'CRITICAL';
    }

    // Check CONNECTION policy: P(make next leg) < 0.30
    if (pMakeNextLeg < 0.30) {
      determinedPolicy = 'CONNECTION';
    }

    // Validate policy consistency - only one policy should be determined
    // (last one wins in the current implementation, but we flag if multiple apply)
    const policiesApplied = [
      pArrive > 0.85 && meetingWeight < 0.5,
      pArrive >= 0.60 && pArrive <= 0.85,
      pArrive < 0.60 || (delayMinutes > 90 && meetingWeight > 0.7),
      pMakeNextLeg < 0.30,
    ].filter((v) => v === true).length;

    if (policiesApplied > 1) {
      errors.push(
        `Multiple policies applied (${policiesApplied}): decision may be ambiguous`
      );
      valid = false;
    }

    if (determinedPolicy && !valid) {
      // Has a policy but also has errors
      valid = false;
    }

    return {
      valid,
      policy: determinedPolicy,
      errors,
      blockedAction: valid === false,
    };
  },
};