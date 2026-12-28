import { z } from 'zod';

export const EventTypeSchema = z.enum([
  'FLIGHT_STATUS_CHANGED',
  'FLIGHT_DELAY_DETECTED',
  'FLIGHT_CANCELLED',
  'GATE_CHANGED',
  'WEATHER_CHANGED',
  'TRAFFIC_CHANGED',
  'MEETING_AT_RISK',
  'CONNECTION_AT_RISK',
  'RECOVERY_PROPOSED',
  'USER_APPROVED',
  'USER_REJECTED',
  'RECOVERY_EXECUTED',
  'RECOVERY_VERIFIED',
]);

export type ValidatedEventType = z.infer<typeof EventTypeSchema>;

export const TripEventSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  type: EventTypeSchema,
  timestamp: z.string().datetime(),
  data: z.record(z.string(), z.unknown()),
  processed: z.boolean(),
  processedAt: z.string().datetime().optional(),
  idempotencyKey: z.string().min(1),
});

export type ValidatedTripEvent = z.infer<typeof TripEventSchema>;
