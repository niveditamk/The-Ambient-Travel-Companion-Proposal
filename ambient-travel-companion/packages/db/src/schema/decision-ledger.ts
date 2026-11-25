import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { trips } from './trips.js';
import { decisions } from './decisions.js';

export const decisionLedger = sqliteTable(
  'decision_ledger',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').references(() => trips.id),
    sequenceNumber: integer('sequence_number').notNull(),
    decisionId: text('decision_id').references(() => decisions.id),
    timestamp: integer('timestamp').notNull(),
    agentInputs: text('agent_inputs'), // JSON
    agentOutputs: text('agent_outputs'), // JSON
    probabilityEstimates: text('probability_estimates'), // JSON
    rationale: text('rationale'),
    approvalStatus: text('approval_status').default('PENDING'),
    executionStatus: text('execution_status').default('PENDING'),
    verificationResults: text('verification_results'), // JSON
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    tripSeqUniqueIdx: uniqueIndex('decision_ledger_trip_seq_idx').on(
      table.tripId,
      table.sequenceNumber,
    ),
  }),
);

export type DecisionLedgerEntry = typeof decisionLedger.$inferSelect;
export type NewDecisionLedgerEntry = typeof decisionLedger.$inferInsert;
