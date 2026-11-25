import { z } from 'zod';

export const ApprovalResponseSchema = z.enum(['APPROVED', 'REJECTED', 'EXPIRED']);
export type ValidatedApprovalResponse = z.infer<typeof ApprovalResponseSchema>;

export const ApprovalSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  recoveryPlanId: z.string(),
  requestedAt: z.string().datetime(),
  respondedAt: z.string().datetime().optional(),
  response: ApprovalResponseSchema,
  respondedBy: z.string().optional(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});

export type ValidatedApproval = z.infer<typeof ApprovalSchema>;
