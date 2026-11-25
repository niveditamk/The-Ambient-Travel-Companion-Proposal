import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const transportation = sqliteTable('transportation', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  type: text('type'), // RIDE_HAILING | RENTAL | SHUTTLE | PRIVATE
  pickupLocation: text('pickup_location'),
  pickupLatitude: real('pickup_latitude'),
  pickupLongitude: real('pickup_longitude'),
  dropoffLocation: text('dropoff_location'),
  dropoffLatitude: real('dropoff_latitude'),
  dropoffLongitude: real('dropoff_longitude'),
  scheduledPickup: integer('scheduled_pickup'),
  provider: text('provider'),
  status: text('status').default('PENDING'),
  rideId: text('ride_id'),
  driverName: text('driver_name'),
  vehicleModel: text('vehicle_model'),
  eta: integer('eta'),
  estimatedFare: real('estimated_fare'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

export type Transportation = typeof transportation.$inferSelect;
export type NewTransportation = typeof transportation.$inferInsert;
