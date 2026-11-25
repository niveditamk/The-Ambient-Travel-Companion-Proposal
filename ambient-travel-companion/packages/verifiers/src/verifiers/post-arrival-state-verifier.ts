/**
 * Verifier 13: Post-Arival States
 * 
 * Verifies post-arrival states are correctly recorded:
 - Flight landing time is recorded
 - Meeting commitments are recalculated
 - Hotel checkout is processed
 - Transportation is completed
 - Downstream commitments are recalculated
 */
export const postArrivalStateVerifier = {
  name: 'Post-Arival State Verifier',

  verify(
    arrivalState: {
      flightLandedAt?: string;
      meetingsRecalculated: boolean;
      hotelCheckedOut: boolean;
      transportationCompleted: boolean;
      downstreamRecalculated: boolean;
    },
    currentTime: string
  ): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    allStatesRecorded: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { flightLandedAt, meetingsRecalculated, hotelCheckedOut, transportationCompleted, downstreamRecalculated } =
      arrivalState;
    const current = new Date(currentTime);

    // Check: flight landing time should be recorded
    if (!flightLandedAt) {
      valid = false;
      errors.push('Flight landing time not recorded');
    } else {
      const landed = new Date(flightLandedAt);
      if (isNaN(landed.getTime())) {
        valid = false;
        errors.push('Flight landing time is not a valid date');
      } else if (landed > current) {
        errors.push('Flight landing time is in the future');
      }
    }

    // Check: all key states should be recorded
    const recordedStates = [
      { name: 'meetingsRecalculated', value: meetingsRecalculated },
      { name: 'hotelCheckedOut', value: hotelCheckedOut },
      { name: 'transportationCompleted', value: transportationCompleted },
      { name: 'downstreamRecalculated', value: downstreamRecalculated },
    ];

    let recordedCount = 0;
    for (const state of recordedStates) {
      if (state.value === true) {
        recordedCount++;
      } else {
        errors.push(`Post-arrival state not recorded: ${state.name}`);
      }
    }

    if (recordedCount < recordedStates.length) {
      valid = false;
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
      allStatesRecorded: recordedCount === recordedStates.length,
    };
  },
};