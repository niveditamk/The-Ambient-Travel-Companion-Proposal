/** Operational status of a flight. */
export declare enum FlightStatus {
    SCHEDULED = "SCHEDULED",
    BOARDING = "BOARDING",
    DEPARTED = "DEPARTED",
    ENROUTE = "ENROUTE",
    LANDED = "LANDED",
    CANCELLED = "CANCELLED",
    DIVERTED = "DIVERTED"
}
/** A single leg of a flight itinerary. */
export interface FlightLeg {
    id: string;
    tripId: string;
    flightNumber: string;
    airline: string;
    departureAirport: string;
    arrivalAirport: string;
    scheduledDeparture: string;
    scheduledArrival: string;
    actualDeparture?: string;
    actualArrival?: string;
    status: FlightStatus;
    delayMinutes: number;
    delayReason?: string;
    gate?: string;
    terminal?: string;
    equipment?: string;
    legOrder: number;
    isConnection: boolean;
}
/** Live status response for a flight from an MCP data source. */
export interface FlightStatusResponse {
    currentStatus: FlightStatus;
    gateTime?: string;
    estimatedLanding: string;
    delayMinutes: number;
    delayReason?: string;
    equipment?: string;
}
//# sourceMappingURL=flight.d.ts.map