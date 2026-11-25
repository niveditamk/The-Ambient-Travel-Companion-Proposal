import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  type: text('type'),
  channel: text('channel'),
  recipient: text('recipient').notNull(),
  subject: text('subject'),
  body: text('body').notNull(),
  status: text('status').default('PENDING'),
  sentAt: integer('sent_at'),
  response: text('response'),
  respondedAt: integer('responded_at'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
