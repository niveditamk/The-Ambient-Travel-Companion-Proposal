/** Lifecycle status of a trip. */
export declare enum TripStatus {
    REGISTERED = "REGISTERED",
    MONITORING = "MONITORING",
    DISRUPTED = "DISRUPTED",
    RECOVERING = "RECOVERING",
    COMPLETED = "COMPLETED",
    CANCELLED = "CANCELLED"
}
/** A travel trip managed by ATC. */
export interface Trip {
    id: string;
    travellerId: string;
    status: TripStatus;
    title: string;
    description?: string;
    createdAt: Date;
    updatedAt: Date;
}
//# sourceMappingURL=trip.d.ts.map