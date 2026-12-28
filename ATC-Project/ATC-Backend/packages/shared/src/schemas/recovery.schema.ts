import { z } from 'zod';

export const RecoveryOptionTypeSchema = z.enum([
  'DEFER_30MIN',
  'DEFER_LATER_SLOT',
  'DEFER_NEXT_DAY',
  'REBOOK_FLIGHT',
  'CANCEL_MEETING',
  'MODIFY_HOTEL',
  'ADJUST_RIDE',
]);

export type ValidatedRecoveryOptionType = z.infer<typeof RecoveryOptionTypeSchema>;

export const RecoveryPlanStatusSchema = z.enum([
  'PROPOSED',
  'APPROVED',
  'REJECTED',
  'EXECUTING',
  'COMPLETED',
  'FAILED',
]);

export type ValidatedRecoveryPlanStatus = z.infer<typeof RecoveryPlanStatusSchema>;

export const RecoveryOptionSchema = z.object({
  id: z.string(),
  type: RecoveryOptionTypeSchema,
  description: z.string().min(1),
  details: z.record(z.string(), z.unknown()),
  estimatedImpact: z.string().optional(),
});

export type ValidatedRecoveryOption = z.infer<typeof RecoveryOptionSchema>;

export const RecoveryPlanSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  decisionId: z.string(),
  options: z.array(RecoveryOptionSchema).min(1),
  selectedOptionId: z.string().optional(),
  status: RecoveryPlanStatusSchema,
  createdAt: z.string().datetime(),
  approvedAt: z.string().datetime().optional(),
  approvedBy: z.string().optional(),
});

export type ValidatedRecoveryPlan = z.infer<typeof RecoveryPlanSchema>;

export const RecoveryActionSchema = z.object({
  id: z.string(),
  recoveryPlanId: z.string(),
  type: z.string().min(1),
  description: z.string().min(1),
  details: z.record(z.string(), z.unknown()),
  status: z.string().min(1),
  executedAt: z.string().datetime().optional(),
  result: z.unknown().optional(),
  error: z.string().optional(),
});

export type ValidatedRecoveryAction = z.infer<typeof RecoveryActionSchema>;
