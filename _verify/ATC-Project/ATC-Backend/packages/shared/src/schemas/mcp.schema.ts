import { z } from 'zod';

export const MCPCategorySchema = z.enum(['READ', 'WRITE']);
export type ValidatedMCPCategory = z.infer<typeof MCPCategorySchema>;

export const MCPModeSchema = z.enum(['mock', 'live']);

export const MCPRequestSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  parameters: z.unknown(),
  timestamp: z.number().int().nonnegative().optional(),
  mode: MCPModeSchema,
});
export type ValidatedMCPRequest = z.infer<typeof MCPRequestSchema>;

export const MCPErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
  retryable: z.boolean(),
  timeout: z.boolean(),
});
export type ValidatedMCPError = z.infer<typeof MCPErrorSchema>;

export const MCPResponseSchema = z.object({
  requestId: z.string().min(1),
  success: z.boolean(),
  data: z.unknown().optional(),
  error: MCPErrorSchema.optional(),
  latencyMs: z.number().nonnegative(),
  timestamp: z.number().int().nonnegative(),
}).superRefine((value, ctx) => {
  if (value.success && value.error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['error'], message: 'Successful responses cannot contain an error.' });
  }
  if (!value.success && !value.error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['error'], message: 'Failed responses require an error.' });
  }
});
export type ValidatedMCPResponse = z.infer<typeof MCPResponseSchema>;

export const MCPToolCallSchema = z.object({
  id: z.string(),
  tripId: z.string().optional(),
  agentRunId: z.string().optional(),
  toolName: z.string().min(1),
  serverName: z.string().min(1),
  input: z.unknown(),
  output: z.unknown().optional(),
  status: z.string().min(1),
  startedAt: z.string().datetime(),
  completedAt: z.string().datetime().optional(),
  error: z.string().optional(),
  dryRun: z.boolean(),
});

export type ValidatedMCPToolCall = z.infer<typeof MCPToolCallSchema>;

export const MCPToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.unknown(),
  outputSchema: z.unknown(),
  category: MCPCategorySchema,
  requiresApproval: z.boolean(),
});

export type ValidatedMCPToolDefinition = z.infer<typeof MCPToolDefinitionSchema>;
