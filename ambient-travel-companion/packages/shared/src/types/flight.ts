/** Operational status of a flight. */
export enum FlightStatus {
  SCHEDULED = 'SCHEDULED',
  BOARDING = 'BOARDING',
  DEPARTED = 'DEPARTED',
  ENROUTE = 'ENROUTE',
  LANDED = 'LANDED',
  CANCELLED = 'CANCELLED',
  DIVERTED = 'DIVERTED',
}

/** A single leg of a flight itinerary. */
export interface FlightLeg {
  id: string;
  tripId: string;
  flightNumber: string;
  airline: string;
  departureAirport: string; // IATA code
  arrivalAirport: string;   // IATA code
  scheduledDeparture: string; // ISO-8601
  scheduledArrival: string;   // ISO-8601
  actualDeparture?: string;
  actualArrival?: string;
  status: FlightStatus;
  delayMinutes: number;
  delayReason?: string;
  gate?: string;
  terminal?: string;
  equipment?: string; // aircraft type
  legOrder: number;
  isConnection: boolean;
}

/** Live status response for a flight from an MCP data source. */
export interface FlightStatusResponse {
  currentStatus: FlightStatus;
  gateTime?: string;         // ISO-8601 estimated gate arrival/departure
  estimatedLanding: string;  // ISO-8601
  delayMinutes: number;
  delayReason?: string;
  equipment?: string;
}
