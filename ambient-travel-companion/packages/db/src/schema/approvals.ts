import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';
import { recoveryPlans } from './recovery-plans.js';

export const approvals = sqliteTable('approvals', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
  requestedAt: integer('requested_at'),
  respondedAt: integer('responded_at'),
  response: text('response'),
  respondedBy: text('responded_by'),
  expiresAt: integer('expires_at').notNull(),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type Approval = typeof approvals.$inferSelect;
export type NewApproval = typeof approvals.$inferInsert;
