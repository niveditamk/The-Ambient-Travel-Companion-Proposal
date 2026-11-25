import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').references(() => trips.id),
    type: text('type').notNull(),
    timestamp: integer('timestamp').notNull(),
    data: text('data'), // JSON
    processed: integer('processed').default(0),
    processedAt: integer('processed_at'),
    idempotencyKey: text('idempotency_key').unique(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    tripProcessedIdx: index('events_trip_processed_idx').on(table.tripId, table.processed),
    idempotencyKeyIdx: uniqueIndex('events_idempotency_key_idx').on(table.idempotencyKey),
  }),
);

export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
