import { z } from 'zod';

export const TripStatusSchema = z.enum([
  'REGISTERED',
  'MONITORING',
  'DISRUPTED',
  'RECOVERING',
  'COMPLETED',
  'CANCELLED',
]);

export type ValidatedTripStatus = z.infer<typeof TripStatusSchema>;

export const TripSchema = z.object({
  id: z.string(),
  travellerId: z.string(),
  status: TripStatusSchema,
  title: z.string().min(1),
  description: z.string().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ValidatedTrip = z.infer<typeof TripSchema>;
