import { z } from 'zod';

export const HotelReservationStatusSchema = z.enum([
  'CONFIRMED',
  'PENDING',
  'CHECKED_IN',
  'CHECKED_OUT',
  'CANCELLED',
  'MODIFIED',
]);

export type ValidatedHotelReservationStatus = z.infer<typeof HotelReservationStatusSchema>;

export const HotelReservationSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  hotelName: z.string().min(1),
  address: z.string().min(1),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  checkIn: z.string().datetime(),
  checkOut: z.string().datetime(),
  confirmationNumber: z.string().optional(),
  lateCheckInAllowed: z.boolean(),
  lateCheckInCutoff: z.string().optional(),
  contactPhone: z.string().optional(),
  contactEmail: z.string().email().optional(),
  status: HotelReservationStatusSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type ValidatedHotelReservation = z.infer<typeof HotelReservationSchema>;
