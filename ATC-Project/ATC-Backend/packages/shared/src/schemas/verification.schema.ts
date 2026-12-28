import { z } from 'zod';

export const VerifierTypeSchema = z.enum([
  'MCP_CONTRACT',
  'POLLING_LEDGER',
  'TIME_ARITHMETIC',
  'RISK_BOUNDS',
  'IMPACT_GOLDEN_SET',
  'CONNECTION_CONSISTENCY',
  'ORCHESTRATOR_DECISION',
  'NOTIFICATION_QUALITY',
  'CALENDAR_POSTCONDITION',
  'BOOKING_READBACK',
  'RIDE_VERIFICATION',
  'HOTEL_VERIFICATION',
  'POST_ARRIVAL_STATE',
  'E2E_VERIFIER',
]);

export type ValidatedVerifierType = z.infer<typeof VerifierTypeSchema>;

export const FindingSeveritySchema = z.enum(['INFO', 'WARNING', 'ERROR', 'CRITICAL']);
export type ValidatedFindingSeverity = z.infer<typeof FindingSeveritySchema>;

export const VerificationFindingSchema = z.object({
  severity: FindingSeveritySchema,
  message: z.string().min(1),
  details: z.record(z.string(), z.unknown()).optional(),
  field: z.string().optional(),
});

export type ValidatedVerificationFinding = z.infer<typeof VerificationFindingSchema>;

export const VerificationResultSchema = z.object({
  id: z.string(),
  verifierType: VerifierTypeSchema,
  targetId: z.string(),
  targetType: z.string().min(1),
  passed: z.boolean(),
  findings: z.array(VerificationFindingSchema),
  timestamp: z.string().datetime(),
  blockAction: z.boolean(),
});

export type ValidatedVerificationResult = z.infer<typeof VerificationResultSchema>;
