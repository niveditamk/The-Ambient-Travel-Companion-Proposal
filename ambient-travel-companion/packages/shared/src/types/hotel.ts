/** Status of a hotel reservation. */
export enum HotelReservationStatus {
  CONFIRMED = 'CONFIRMED',
  PENDING = 'PENDING',
  CHECKED_IN = 'CHECKED_IN',
  CHECKED_OUT = 'CHECKED_OUT',
  CANCELLED = 'CANCELLED',
  MODIFIED = 'MODIFIED',
}

/** A hotel reservation associated with a trip. */
export interface HotelReservation {
  id: string;
  tripId: string;
  hotelName: string;
  address: string;
  latitude?: number;
  longitude?: number;
  checkIn: string;  // ISO-8601 date-time
  checkOut: string; // ISO-8601 date-time
  confirmationNumber?: string;
  lateCheckInAllowed: boolean;
  lateCheckInCutoff?: string; // ISO-8601 time e.g. "23:59"
  contactPhone?: string;
  contactEmail?: string;
  status: HotelReservationStatus;
  createdAt: Date;
  updatedAt: Date;
}
