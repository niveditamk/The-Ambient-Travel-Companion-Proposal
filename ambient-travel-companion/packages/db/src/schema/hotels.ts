import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const hotelReservations = sqliteTable('hotel_reservations', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  hotelName: text('hotel_name').notNull(),
  address: text('address'),
  latitude: real('latitude'),
  longitude: real('longitude'),
  checkIn: integer('check_in').notNull(),
  checkOut: integer('check_out').notNull(),
  confirmationNumber: text('confirmation_number'),
  lateCheckInAllowed: integer('late_check_in_allowed').default(0),
  lateCheckInCutoff: integer('late_check_in_cutoff'),
  contactPhone: text('contact_phone'),
  contactEmail: text('contact_email'),
  status: text('status').default('CONFIRMED'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

export type HotelReservation = typeof hotelReservations.$inferSelect;
export type NewHotelReservation = typeof hotelReservations.$inferInsert;
