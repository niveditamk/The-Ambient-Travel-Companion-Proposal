/** Type of ground transportation. */
export declare enum TransportationType {
    RIDE_HAILING = "RIDE_HAILING",
    RENTAL = "RENTAL",
    SHUTTLE = "SHUTTLE",
    PRIVATE = "PRIVATE"
}
/** Operational status of a transportation booking. */
export declare enum TransportationStatus {
    PENDING = "PENDING",
    BOOKED = "BOOKED",
    CONFIRMED = "CONFIRMED",
    EN_ROUTE = "EN_ROUTE",
    ARRIVED = "ARRIVED",
    COMPLETED = "COMPLETED",
    CANCELLED = "CANCELLED"
}
/** A ground transportation arrangement for a trip. */
export interface Transportation {
    id: string;
    tripId: string;
    type: TransportationType;
    pickupLocation: string;
    pickupLatitude?: number;
    pickupLongitude?: number;
    dropoffLocation: string;
    dropoffLatitude?: number;
    dropoffLongitude?: number;
    scheduledPickup: string;
    provider?: string;
    status: TransportationStatus;
    rideId?: string;
    driverName?: string;
    vehicleModel?: string;
    eta?: string;
    estimatedFare?: number;
    createdAt: Date;
    updatedAt: Date;
}
//# sourceMappingURL=transportation.d.ts.map