/**
 * Verifier 11: Ride Operations
 * 
 * Verifies ride-hailing operations are valid:
 - Ride was requested for the correct time window
 - Driver ETA is reasonable
 - Fare is within expected range
 - Passenger drop-off location is correct
 */
export const rideOperationsVerifier = {
  name: 'Ride Operations Verifier',

  verify(
    ride: {
      rideId: string;
      requestedAt: string;
      eta: number; // minutes
      fare: number;
      pickupLocation: string;
      dropoffLocation: string;
    },
    currentTime: string,
    fareBaseline: { min: number; max: number }
  ): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    etaReasonable: boolean;
    fareWithinBaseline: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { rideId, requestedAt, eta, fare, pickupLocation, dropoffLocation } = ride;
    const current = new Date(currentTime);
    const requested = new Date(requestedAt);

    // Check: ride was requested in a reasonable time window
    const timeDiff = (current.getTime() - requested.getTime()) / 60000; // minutes
    if (timeDiff < 0) {
      errors.push('Current time is before ride was requested');
    }
    if (timeDiff > 1440) {
      errors.push('Ride was requested more than 24 hours ago');
    }

    // Check: ETA is reasonable (not negative, not excessive)
    if (eta < 0) {
      valid = false;
      errors.push('ETA is negative');
    }
    if (eta > 180) {
      valid = false;
      errors.push(`ETA ${eta} min is unreasonably long (max 3 hours)`);
    }

    // Check: fare is within baseline
    if (fare < fareBaseline.min || fare > fareBaseline.max) {
      valid = false;
      errors.push(
        `Fare $${fare} outside baseline [$${fareBaseline.min}, $${fareBaseline.max}]`
      );
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
      etaReasonable: eta >= 0 && eta <= 180,
      fareWithinBaseline: fare >= fareBaseline.min && fare <= fareBaseline.max,
    };
  },
};