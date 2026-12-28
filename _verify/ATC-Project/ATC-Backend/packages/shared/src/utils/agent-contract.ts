import type { z } from 'zod';
import {
  AgentExecutionContractSchema,
  type ValidatedAgentExecutionContract,
} from '../schemas/agent.schema.js';
import type {
  AgentError,
  AgentExecutionContract,
  AgentRunStatus,
} from '../types/agent.js';

export class AgentContractError extends Error {
  constructor(
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AgentContractError';
  }
}

/** Parse an agent input at the service boundary and retain useful Zod details. */
export function validateAgentInput<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AgentContractError('Agent input validation failed.', result.error.flatten());
  }
  return result.data;
}

/** Parse an agent output before it is returned, persisted, or passed downstream. */
export function validateAgentOutput<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  output: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(output);
  if (!result.success) {
    throw new AgentContractError('Agent output validation failed.', result.error.flatten());
  }
  return result.data;
}

export function validateAgentExecution<TInput = unknown, TOutput = unknown>(
  execution: AgentExecutionContract<TInput, TOutput>,
): AgentExecutionContract<TInput, TOutput> {
  const result = AgentExecutionContractSchema.safeParse(execution);
  if (!result.success) {
    throw new AgentContractError('Agent execution contract validation failed.', result.error.flatten());
  }
  return result.data as AgentExecutionContract<TInput, TOutput>;
}

/** Produce a JSON-safe representation only after runtime validation. */
export function serializeAgentExecution<TInput = unknown, TOutput = unknown>(
  execution: AgentExecutionContract<TInput, TOutput>,
): string {
  try {
    return JSON.stringify(validateAgentExecution(execution));
  } catch (error) {
    if (error instanceof AgentContractError) throw error;
    throw new AgentContractError('Agent execution serialization failed.', error);
  }
}

export function deserializeAgentExecution(
  serialized: string,
): ValidatedAgentExecutionContract {
  try {
    return validateAgentExecution(JSON.parse(serialized));
  } catch (error) {
    if (error instanceof AgentContractError) throw error;
    throw new AgentContractError('Agent execution deserialization failed.', error);
  }
}

export function toAgentError(error: unknown): AgentError {
  if (error instanceof AgentContractError) {
    return {
      code: 'VALIDATION_ERROR',
      message: error.message,
      retryable: false,
      details: error.details,
    };
  }

  if (error instanceof Error) {
    return {
      code: error.name === 'TimeoutError' ? 'TIMEOUT' : 'EXECUTION_ERROR',
      message: error.message,
      retryable: error.name === 'TimeoutError',
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: 'An unknown agent error occurred.',
    retryable: false,
    details: error,
  };
}

/**
 * Execute a function and return a validated, serializable outcome rather than
 * leaking ad-hoc error objects between agents or services.
 */
export async function executeAgent<TInput, TOutput>(
  metadata: Omit<AgentExecutionContract<TInput, TOutput>, 'output' | 'executionStatus' | 'executionDuration' | 'timestamp' | 'error'>,
  operation: () => Promise<TOutput>,
  outputSchema?: z.ZodType<TOutput>,
): Promise<AgentExecutionContract<TInput, TOutput>> {
  const startedAt = Date.now();
  try {
    const rawOutput = await operation();
    const output = outputSchema ? validateAgentOutput(outputSchema, rawOutput) : rawOutput;
    return validateAgentExecution({
      ...metadata,
      output,
      executionStatus: 'COMPLETED' as AgentRunStatus,
      executionDuration: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return validateAgentExecution({
      ...metadata,
      executionStatus: 'FAILED' as AgentRunStatus,
      executionDuration: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
      error: toAgentError(error),
    });
  }
}
