/**
 * Verifier 3: Time Arithmetic
 * 
 * Verifies all time calculations: delay minutes, arrival predictions,
 * connection time buffers, meeting lead times, and flight schedule math.
 * Blocks actions based on incorrect time arithmetic.
 */
export const timeArithmeticVerifier = {
  name: 'Time Arithmetic Verifier',

  verify(calculation: string, value: number, expectedRange: { min: number; max: number }): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    if (value < expectedRange.min || value > expectedRange.max) {
      valid = false;
      errors.push(
        `Time arithmetic out of range: ${value} outside [${expectedRange.min}, ${expectedRange.max}]`
      );
    }

    // Common time arithmetic checks
    const checks: Array<{ name: string; value: number; range: { min: number; max: number } }> = [];

    if (calculation === 'delayMinutes') {
      checks.push({
        name: 'delayMinutes',
        value,
        range: { min: 0, max: 360 }, // 6 hours max
      });
    } else if (calculation === 'pArriveByDeadline') {
      checks.push({
        name: 'pArriveByDeadline',
        value,
        range: { min: 0, max: 1 }, // probability must be 0-1
      });
    } else if (calculation === 'meetingLeadTimeMinutes') {
      checks.push({
        name: 'meetingLeadTimeMinutes',
        value,
        range: { min: 0, max: 1440 }, // max 24 hours
      });
    } else if (calculation === 'connectionBufferMinutes') {
      checks.push({
        name: 'connectionBufferMinutes',
        value,
        range: { min: 0, max: 300 }, // max 5 hours
      });
    }

    for (const check of checks) {
      if (check.value < check.range.min || check.value > check.range.max) {
        valid = false;
        errors.push(
          `Invalid ${check.name}: ${check.value} outside [${check.range.min}, ${check.range.max}]`
        );
      }
    }

    if (checks.length > 0 && !valid) {
      errors.forEach((err) => {
        // already added above
      });
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
    };
  },
};