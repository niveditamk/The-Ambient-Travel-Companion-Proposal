import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';
import { decisions } from './decisions.js';

export const recoveryPlans = sqliteTable('recovery_plans', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  decisionId: text('decision_id').references(() => decisions.id),
  options: text('options'), // JSON
  selectedOptionId: text('selected_option_id'),
  status: text('status').default('PROPOSED'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  approvedAt: integer('approved_at'),
  approvedBy: text('approved_by'),
});

export const recoveryActions = sqliteTable('recovery_actions', {
  id: text('id').primaryKey(),
  recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
  type: text('type'),
  description: text('description'),
  details: text('details'), // JSON
  status: text('status').default('PENDING'),
  executedAt: integer('executed_at'),
  result: text('result'), // JSON
  error: text('error'),
});

export type RecoveryPlan = typeof recoveryPlans.$inferSelect;
export type NewRecoveryPlan = typeof recoveryPlans.$inferInsert;
export type RecoveryAction = typeof recoveryActions.$inferSelect;
export type NewRecoveryAction = typeof recoveryActions.$inferInsert;
