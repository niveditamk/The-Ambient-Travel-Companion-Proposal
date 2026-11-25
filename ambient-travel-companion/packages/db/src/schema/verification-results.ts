import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const verificationResults = sqliteTable('verification_results', {
  id: text('id').primaryKey(),
  verifierType: text('verifier_type').notNull(),
  targetId: text('target_id').notNull(),
  targetType: text('target_type').notNull(),
  passed: integer('passed').notNull(),
  findings: text('findings'), // JSON
  timestamp: integer('timestamp').notNull(),
  blockAction: integer('block_action').default(0),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

export type VerificationResult = typeof verificationResults.$inferSelect;
export type NewVerificationResult = typeof verificationResults.$inferInsert;
