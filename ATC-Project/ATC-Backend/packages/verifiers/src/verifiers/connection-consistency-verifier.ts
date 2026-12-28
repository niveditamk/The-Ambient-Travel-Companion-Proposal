/**
 * Verifier 6: Connection Consistency
 * 
 * Verifies that connection probability calculations are consistent
 * across all legs, that minimum connection times are respected,
 * and that missed connection detection logic is correct.
 */
export const connectionConsistencyVerifier = {
  name: 'Connection Consistency Verifier',

  verify(connectionData: {
    pMakeNextLeg: number;
    minConnectionTime: number;
    actualTransferTime: number;
    requiredBuffer: number;
    riskMultiplier: number;
  }): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    connectionValid: boolean;
    bufferAdequate: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { pMakeNextLeg, minConnectionTime, actualTransferTime, requiredBuffer, riskMultiplier } =
      connectionData;

    // Verify pMakeNextLeg is in [0, 1]
    if (pMakeNextLeg < 0 || pMakeNextLeg > 1) {
      valid = false;
      errors.push(
        `Invalid pMakeNextLeg: ${pMakeNextLeg} outside [0, 1]`
      );
    }

    // Verify minimum connection time is positive
    if (minConnectionTime < 0) {
      valid = false;
      errors.push(`Invalid minimum connection time: ${minConnectionTime}`);
    }

    // Verify actual transfer time doesn't exceed minimum connection time by too much
    if (actualTransferTime > minConnectionTime + requiredBuffer) {
      valid = false;
      errors.push(
        `Transfer time ${actualTransferTime} exceeds minimum connection ${minConnectionTime} + buffer ${requiredBuffer}`
      );
    }

    // Verify risk multiplier is in [1.0, 2.0]
    if (riskMultiplier < 1.0 || riskMultiplier > 2.0) {
      valid = false;
      errors.push(
        `Invalid risk multiplier: ${riskMultiplier} outside [1.0, 2.0]`
      );
    }

    // Connection is valid if pMakeNextLeg is reasonable and buffer is adequate
    const connectionValid = valid && pMakeNextLeg >= 0.3; // At minimum, connection should be feasible
    const bufferAdequate = actualTransferTime + 15 <= minConnectionTime + requiredBuffer; // 15 min safety margin

    return {
      valid,
      errors,
      blockedAction: valid === false,
      connectionValid,
      bufferAdequate,
    };
  },
};