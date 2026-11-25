import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { travellers } from './travellers.js';

export const trips = sqliteTable('trips', {
  id: text('id').primaryKey(),
  travellerId: text('traveller_id')
    .references(() => travellers.id)
    .notNull(),
  status: text('status').default('REGISTERED').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

export type Trip = typeof trips.$inferSelect;
export type NewTrip = typeof trips.$inferInsert;
