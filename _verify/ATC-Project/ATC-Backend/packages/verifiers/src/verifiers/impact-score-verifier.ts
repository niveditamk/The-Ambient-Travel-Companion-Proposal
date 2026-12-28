/**
 * Verifier 5: Impact Scores
 * 
 * Verifies that impact scores are within [0, 1] bounds,
 * that meeting weights are correctly computed, and that
 * attendee impact multipliers are reasonable.
 */
export const impactScoreVerifier = {
  name: 'Impact Score Verifier',

  verify(impactData: {
    meetingWeight: number;
    attendeeImpactMultipliers: number[];
    cancellationFlexibility: string;
  }): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    weightValid: boolean;
    multipliersValid: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { meetingWeight, attendeeImpactMultipliers } = impactData;

    // Verify meeting weight is in [0, 1]
    if (meetingWeight < 0 || meetingWeight > 1) {
      valid = false;
      errors.push(
        `Invalid meeting weight: ${meetingWeight} outside [0, 1]`
      );
    }

    // Verify attendee impact multipliers are in [0, 1]
    if (attendeeImpactMultipliers) {
      attendeeImpactMultipliers.forEach((mult, index) => {
        if (mult < 0 || mult > 1) {
          valid = false;
          errors.push(
            `Attendee ${index} impact multiplier out of range: ${mult}`
          );
        }
      });
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
      weightValid: meetingWeight >= 0 && meetingWeight <= 1,
      multipliersValid: attendeeImpactMultipliers
        ? attendeeImpactMultipliers.every((m) => m >= 0 && m <= 1)
        : true,
    };
  },
};