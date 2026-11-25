import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const meetings = sqliteTable('meetings', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  title: text('title').notNull(),
  description: text('description'),
  location: text('location'),
  scheduledStart: integer('scheduled_start').notNull(),
  scheduledEnd: integer('scheduled_end').notNull(),
  importance: text('importance').default('MEDIUM'),
  flexibility: text('flexibility').default('SOMEWHAT_FLEXIBLE'),
  tags: text('tags'), // JSON array
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;
