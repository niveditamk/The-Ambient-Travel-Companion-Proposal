import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const auditLog = sqliteTable('audit_log', {
  id: text('id').primaryKey(),
  tripId: text('trip_id'),
  userId: text('user_id'),
  action: text('action').notNull(),
  entityType: text('entity_type'),
  entityId: text('entity_id'),
  before: text('before'), // JSON
  after: text('after'), // JSON
  timestamp: integer('timestamp').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
});

export type AuditLogEntry = typeof auditLog.$inferSelect;
export type NewAuditLogEntry = typeof auditLog.$inferInsert;
