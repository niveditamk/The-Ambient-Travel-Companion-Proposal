import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';

export const decisions = sqliteTable('decisions', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  agentRunIds: text('agent_run_ids'), // JSON array
  action: text('action').notNull(),
  pArriveByDeadline: real('p_arrive_by_deadline'),
  meetingWeight: real('meeting_weight'),
  delayMinutes: integer('delay_minutes'),
  riskMultiplier: real('risk_multiplier'),
  pMakeNextLeg: real('p_make_next_leg'),
  rationale: text('rationale'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type Decision = typeof decisions.$inferSelect;
export type NewDecision = typeof decisions.$inferInsert;
