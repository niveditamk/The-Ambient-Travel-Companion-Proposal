/** All event types that can occur during a trip. */
export declare enum EventType {
    FLIGHT_STATUS_CHANGED = "FLIGHT_STATUS_CHANGED",
    FLIGHT_DELAY_DETECTED = "FLIGHT_DELAY_DETECTED",
    FLIGHT_CANCELLED = "FLIGHT_CANCELLED",
    GATE_CHANGED = "GATE_CHANGED",
    WEATHER_CHANGED = "WEATHER_CHANGED",
    TRAFFIC_CHANGED = "TRAFFIC_CHANGED",
    MEETING_AT_RISK = "MEETING_AT_RISK",
    CONNECTION_AT_RISK = "CONNECTION_AT_RISK",
    RECOVERY_PROPOSED = "RECOVERY_PROPOSED",
    USER_APPROVED = "USER_APPROVED",
    USER_REJECTED = "USER_REJECTED",
    RECOVERY_EXECUTED = "RECOVERY_EXECUTED",
    RECOVERY_VERIFIED = "RECOVERY_VERIFIED"
}
/** An immutable event record for a trip in the event log. */
export interface TripEvent {
    id: string;
    tripId: string;
    type: EventType;
    timestamp: string;
    data: Record<string, unknown>;
    processed: boolean;
    processedAt?: string;
    idempotencyKey: string;
}
//# sourceMappingURL=event.d.ts.map