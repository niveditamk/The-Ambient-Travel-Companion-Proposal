import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const toolExecutions = sqliteTable('tool_executions', {
  id: text('id').primaryKey(),
  tripId: text('trip_id'),
  agentRunId: text('agent_run_id'),
  toolName: text('tool_name').notNull(),
  serverName: text('server_name').notNull(),
  input: text('input'), // JSON
  output: text('output'), // JSON
  status: text('status'),
  startedAt: integer('started_at'),
  completedAt: integer('completed_at'),
  error: text('error'),
  dryRun: integer('dry_run').default(1),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type ToolExecution = typeof toolExecutions.$inferSelect;
export type NewToolExecution = typeof toolExecutions.$inferInsert;
