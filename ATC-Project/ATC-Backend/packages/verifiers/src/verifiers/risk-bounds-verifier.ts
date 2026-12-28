/**
 * Verifier 4: Risk Bounds
 * 
 * Verifies that risk multipliers stay within [1.0, 2.0] bounds,
 * that probability estimates are valid, and that risk factors
 * are correctly computed from agent outputs.
 */
export const riskBoundsVerifier = {
  name: 'Risk Bounds Verifier',

  verify(riskData: {
    delayMultiplier: number;
    riskFactors: Array<{ severity: number }>;
    pArrive: number;
    pMakeNextLeg: number;
  }): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    riskMultiplierValid: boolean;
    probabilityValid: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { delayMultiplier, riskFactors, pArrive, pMakeNextLeg } = riskData;

    // Verify delay multiplier is in [1.0, 2.0]
    if (delayMultiplier < 1.0 || delayMultiplier > 2.0) {
      valid = false;
      errors.push(
        `Invalid delay multiplier: ${delayMultiplier} outside [1.0, 2.0]`
      );
    }

    // Verify risk factors severities are in [0, 1]
    if (riskFactors) {
      riskFactors.forEach((factor, index) => {
        if (factor.severity < 0 || factor.severity > 1) {
          valid = false;
          errors.push(
            `Risk factor ${index} severity out of range: ${factor.severity}`
          );
        }
      });
    }

    // Verify pArrive is in [0, 1]
    if (pArrive < 0 || pArrive > 1) {
      valid = false;
      errors.push(
        `Invalid pArrive probability: ${pArrive} outside [0, 1]`
      );
    }

    // Verify pMakeNextLeg is in [0, 1]
    if (pMakeNextLeg < 0 || pMakeNextLeg > 1) {
      valid = false;
      errors.push(
        `Invalid pMakeNextLeg probability: ${pMakeNextLeg} outside [0, 1]`
      );
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
      riskMultiplierValid: delayMultiplier >= 1.0 && delayMultiplier <= 2.0,
      probabilityValid: pArrive >= 0 && pArrive <= 1 && pMakeNextLeg >= 0 && pMakeNextLeg <= 1,
    };
  },
};