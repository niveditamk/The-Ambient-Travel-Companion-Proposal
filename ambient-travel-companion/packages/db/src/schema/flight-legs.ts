import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const flightLegs = sqliteTable(
  'flight_legs',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    flightNumber: text('flight_number').notNull(),
    airline: text('airline'),
    departureAirport: text('departure_airport').notNull(),
    arrivalAirport: text('arrival_airport').notNull(),
    scheduledDeparture: integer('scheduled_departure').notNull(),
    scheduledArrival: integer('scheduled_arrival').notNull(),
    actualDeparture: integer('actual_departure'),
    actualArrival: integer('actual_arrival'),
    status: text('status').default('SCHEDULED'),
    delayMinutes: integer('delay_minutes').default(0),
    delayReason: text('delay_reason'),
    gate: text('gate'),
    terminal: text('terminal'),
    equipment: text('equipment'),
    legOrder: integer('leg_order').notNull(),
    isConnection: integer('is_connection').default(0),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    tripIdIdx: index('flight_legs_trip_id_idx').on(table.tripId),
  }),
);

export type FlightLeg = typeof flightLegs.$inferSelect;
export type NewFlightLeg = typeof flightLegs.$inferInsert;
