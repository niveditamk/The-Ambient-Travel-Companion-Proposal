import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { users } from './users.js';

export const travellers = sqliteTable('travellers', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  preferences: text('preferences'), // JSON
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

export const emergencyContacts = sqliteTable('emergency_contacts', {
  id: text('id').primaryKey(),
  travellerId: text('traveller_id').references(() => travellers.id),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  relationship: text('relationship'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type Traveller = typeof travellers.$inferSelect;
export type NewTraveller = typeof travellers.$inferInsert;
export type EmergencyContact = typeof emergencyContacts.$inferSelect;
export type NewEmergencyContact = typeof emergencyContacts.$inferInsert;
