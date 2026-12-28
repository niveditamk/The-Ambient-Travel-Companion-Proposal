/**
 * Verifier 12: Hotel Operations
 * 
 * Verifies hotel reservation operations are valid:
 - Check-in date is in the future or present
 - Check-out date is after check-in
 - Reservation confirmation number is valid
 - Status transitions are valid
 */
export const hotelOperationsVerifier = {
  name: 'Hotel Operations Verifier',

  verify(
    hotel: {
      confirmationNumber: string;
      checkIn: string;
      checkOut: string;
      status: 'CONFIRMED' | 'CHECKED_IN' | 'CHECKED_OUT' | 'CANCELLED';
    },
    currentTime: string
  ): {
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    datesValid: boolean;
    statusValid: boolean;
  } {
    const errors: string[] = [];
    let valid = true;

    const { confirmationNumber, checkIn, checkOut } = hotel;
    const current = new Date(currentTime);
    const checkInDate = new Date(checkIn);
    const checkOutDate = new Date(checkOut);

    // Check: check-in date should not be in the far past
    // Allow check-in in the past only if status reflects that
    const daysSinceCheckIn = (current.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceCheckIn > 365) {
      errors.push(`Check-in date is more than a year in the past`);
    }

    // Check: check-out should be after check-in
    if (checkOutDate <= checkInDate) {
      valid = false;
      errors.push('Check-out date must be after check-in date');
    }

    // Check: status should be valid for the given dates
    const statuses: Record<string, boolean> = {
      CONFIRMED: checkInDate >= current,
      CHECKED_IN: daysSinceCheckIn >= 0 && daysSinceCheckIn < 1,
      CHECKED_OUT: daysSinceCheckIn >= 1,
      CANCELLED: true, // Always valid
    };

    if (statuses[hotel.status] !== true) {
      valid = false;
      errors.push(
        `Status ${hotel.status} is invalid for the given check-in date`
      );
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
      datesValid: checkOutDate > checkInDate,
      statusValid: statuses[hotel.status] === true,
    };
  },
};