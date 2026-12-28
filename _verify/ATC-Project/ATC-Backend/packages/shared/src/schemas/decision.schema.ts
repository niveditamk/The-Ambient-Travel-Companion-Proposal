import { z } from 'zod';

export const DecisionActionSchema = z.enum([
  'SILENCE',
  'HEADS_UP',
  'PROPOSE_RECOVERY',
  'CONNECTION_RECOVERY',
]);

export type ValidatedDecisionAction = z.infer<typeof DecisionActionSchema>;

export const ApprovalStatusSchema = z.enum([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'AUTO_APPROVED',
  'EXPIRED',
]);

export type ValidatedApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const ExecutionStatusSchema = z.enum([
  'PENDING',
  'EXECUTING',
  'COMPLETED',
  'FAILED',
  'ROLLED_BACK',
]);

export type ValidatedExecutionStatus = z.infer<typeof ExecutionStatusSchema>;

export const DecisionSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  agentRunIds: z.array(z.string()),
  action: DecisionActionSchema,
  pArriveByDeadline: z.number().min(0).max(1),
  meetingWeight: z.number().min(0).max(1),
  delayMinutes: z.number().nonnegative(),
  riskMultiplier: z.number().min(1.0).max(2.0),
  pMakeNextLeg: z.number().min(0).max(1).optional(),
  rationale: z.string().min(1),
  createdAt: z.string().datetime(),
});

export type ValidatedDecision = z.infer<typeof DecisionSchema>;

export const DecisionLedgerEntrySchema = z.object({
  id: z.string(),
  tripId: z.string(),
  sequenceNumber: z.number().int().nonnegative(),
  decisionId: z.string(),
  timestamp: z.string().datetime(),
  agentInputs: z.unknown(),
  agentOutputs: z.unknown(),
  probabilityEstimates: z.record(z.string(), z.number()),
  rationale: z.string().min(1),
  approvalStatus: ApprovalStatusSchema,
  executionStatus: ExecutionStatusSchema,
  verificationResults: z.unknown().optional(),
  createdAt: z.string().datetime(),
});

export type ValidatedDecisionLedgerEntry = z.infer<typeof DecisionLedgerEntrySchema>;
