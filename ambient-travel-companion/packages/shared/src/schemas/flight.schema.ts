import { z } from 'zod';

export const FlightStatusSchema = z.enum([
  'SCHEDULED',
  'BOARDING',
  'DEPARTED',
  'ENROUTE',
  'LANDED',
  'CANCELLED',
  'DIVERTED',
]);

export type ValidatedFlightStatus = z.infer<typeof FlightStatusSchema>;

export const FlightLegSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  flightNumber: z.string().min(1),
  airline: z.string().min(1),
  departureAirport: z.string().length(3),
  arrivalAirport: z.string().length(3),
  scheduledDeparture: z.string().datetime(),
  scheduledArrival: z.string().datetime(),
  actualDeparture: z.string().datetime().optional(),
  actualArrival: z.string().datetime().optional(),
  status: FlightStatusSchema,
  delayMinutes: z.number().int().min(0),
  delayReason: z.string().optional(),
  gate: z.string().optional(),
  terminal: z.string().optional(),
  equipment: z.string().optional(),
  legOrder: z.number().int().min(0),
  isConnection: z.boolean(),
});

export type ValidatedFlightLeg = z.infer<typeof FlightLegSchema>;

export const FlightStatusResponseSchema = z.object({
  currentStatus: FlightStatusSchema,
  gateTime: z.string().datetime().optional(),
  estimatedLanding: z.string().datetime(),
  delayMinutes: z.number().int().min(0),
  delayReason: z.string().optional(),
  equipment: z.string().optional(),
});

export type ValidatedFlightStatusResponse = z.infer<typeof FlightStatusResponseSchema>;
