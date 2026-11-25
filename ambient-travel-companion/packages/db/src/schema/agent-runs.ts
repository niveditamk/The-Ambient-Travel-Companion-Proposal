import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { trips } from './trips';

export const agentRuns = sqliteTable('agent_runs', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').references(() => trips.id),
  agentType: text('agent_type').notNull(),
  input: text('input'), // JSON
  output: text('output'), // JSON
  startedAt: integer('started_at'),
  completedAt: integer('completed_at'),
  durationMs: integer('duration_ms'),
  status: text('status'),
  error: text('error'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type AgentRun = typeof agentRuns.$inferSelect;
export type NewAgentRun = typeof agentRuns.$inferInsert;
