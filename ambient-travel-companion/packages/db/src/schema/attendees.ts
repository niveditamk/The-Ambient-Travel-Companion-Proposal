import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { meetings } from './meetings.js';

export const attendees = sqliteTable('attendees', {
  id: text('id').primaryKey(),
  meetingId: text('meeting_id').references(() => meetings.id),
  name: text('name').notNull(),
  email: text('email').notNull(),
  role: text('role'),
  title: text('title'),
  isExecutive: integer('is_executive').default(0),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type Attendee = typeof attendees.$inferSelect;
export type NewAttendee = typeof attendees.$inferInsert;
