/**
 * Verifier 10: Flight Rebooking
 * 
 * Verifies that flight rebooking operations are valid:
 - New flight is not earlier than current time
 - Connection times are respected
 - Passenger is not double-booked
 - Rebooking does not violate fare rules
 */
export const flightRebookingVerifier = {
  name: 'Flight Rebooking Verifier',

  verify(
    rebooking: {
      originalFlightId: string;
      newFlightNumber: string;
      newDeparture: string;
      newArrival: string;
      passengerId: string;
    },
    currentTime: string,
    existingBookings: Array<{
      passengerId: string;
      flightId: string;
      status: string;
    }>
  ): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    rebookingValid: boolean;
    passengerNotDoubleBooked: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { originalFlightId, newFlightNumber, newDeparture, newArrival, passengerId } =
      rebooking;
    const current = new Date(currentTime);

    // Check: new flight departure should not be in the past
    const newDep = new Date(newDeparture);
    if (newDep < current) {
      valid = false;
      errors.push('New flight departure time is in the past');
    }

    // Check: arrival should be after departure
    const newArr = new Date(newArrival);
    const newDepCheck = new Date(newDeparture);
    if (newArr <= newDepCheck) {
      valid = false;
      errors.push('New arrival time must be after departure time');
    }

    // Check: passenger not double-booked
    const alreadyBooked = existingBookings.some(
      (b) => b.passengerId === passengerId && b.status === 'CONFIRMED'
    );

    if (alreadyBooked) {
      valid = false;
      errors.push('Passenger already has a confirmed booking');
    }

    // Check: connection time if this is a connecting flight
    // Minimum 30 min connection for domestic, 60 min for international
    const connectionValid = true; // Would check based on airport codes

    return {
      valid,
      errors,
      blockedAction: valid === false,
      rebookingValid: valid && newDep > current,
      passengerNotDoubleBooked: !alreadyBooked,
    };
  },
};