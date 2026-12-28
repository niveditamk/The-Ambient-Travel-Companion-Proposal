import { z } from 'zod';

export const TransportationTypeSchema = z.enum([
  'RIDE_HAILING',
  'RENTAL',
  'SHUTTLE',
  'PRIVATE',
]);

export type ValidatedTransportationType = z.infer<typeof TransportationTypeSchema>;

export const TransportationStatusSchema = z.enum([
  'PENDING',
  'BOOKED',
  'CONFIRMED',
  'EN_ROUTE',
  'ARRIVED',
  'COMPLETED',
  'CANCELLED',
]);

export type ValidatedTransportationStatus = z.infer<typeof TransportationStatusSchema>;

export const TransportationSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  type: TransportationTypeSchema,
  pickupLocation: z.string().min(1),
  pickupLatitude: z.number().min(-90).max(90).optional(),
  pickupLongitude: z.number().min(-180).max(180).optional(),
  dropoffLocation: z.string().min(1),
  dropoffLatitude: z.number().min(-90).max(90).optional(),
  dropoffLongitude: z.number().min(-180).max(180).optional(),
  scheduledPickup: z.string().datetime(),
  provider: z.string().optional(),
  status: TransportationStatusSchema,
  rideId: z.string().optional(),
  driverName: z.string().optional(),
  vehicleModel: z.string().optional(),
  eta: z.string().datetime().optional(),
  estimatedFare: z.number().nonnegative().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ValidatedTransportation = z.infer<typeof TransportationSchema>;
