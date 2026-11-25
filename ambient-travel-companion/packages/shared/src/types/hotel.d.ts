/** Status of a hotel reservation. */
export declare enum HotelReservationStatus {
    CONFIRMED = "CONFIRMED",
    PENDING = "PENDING",
    CHECKED_IN = "CHECKED_IN",
    CHECKED_OUT = "CHECKED_OUT",
    CANCELLED = "CANCELLED",
    MODIFIED = "MODIFIED"
}
/** A hotel reservation associated with a trip. */
export interface HotelReservation {
    id: string;
    tripId: string;
    hotelName: string;
    address: string;
    latitude?: number;
    longitude?: number;
    checkIn: string;
    checkOut: string;
    confirmationNumber?: string;
    lateCheckInAllowed: boolean;
    lateCheckInCutoff?: string;
    contactPhone?: string;
    contactEmail?: string;
    status: HotelReservationStatus;
    createdAt: Date;
    updatedAt: Date;
}
//# sourceMappingURL=hotel.d.ts.map