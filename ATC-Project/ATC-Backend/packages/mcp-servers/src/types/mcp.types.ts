import { z } from 'zod';
import {
  MCPRequestSchema,
  MCPResponseSchema,
  type MCPError as SharedMCPError,
  type MCPRequest as SharedMCPRequest,
  type MCPResponse as SharedMCPResponse,
  type MCPToolDefinition as SharedMCPToolDefinition,
} from '@atc/shared';

export type MCPRequest<T = unknown> = SharedMCPRequest<T>;
export type MCPResponse<T = unknown> = SharedMCPResponse<T>;
export type MCPError = SharedMCPError;
export type MCPToolDefinition = SharedMCPToolDefinition;

/**
 * Base class for all MCP integrations. It validates the shared request and
 * response envelopes and validates the operation-specific input against each
 * server's schema before a provider call is made.
 */
export abstract class MCPServer<TRequest, TResponse> {
  abstract getToolName(): string;
  abstract getSchema(): z.ZodType;

  async handleRequest(request: MCPRequest<TRequest>): Promise<MCPResponse<TResponse>> {
    const startedAt = Date.now();

    try {
      const envelope = MCPRequestSchema.parse(request);
      const schema = this.getSchema();
      if (schema instanceof z.ZodObject) {
        const operationSchema = schema.shape[envelope.name];
        if (!operationSchema) {
          throw new AgentMCPValidationError(`Unknown ${this.getToolName()} operation: ${envelope.name}`);
        }
        operationSchema.parse(envelope.parameters);
      } else {
        schema.parse({ [envelope.name]: envelope.parameters });
      }

      const data = await this.execute(
        { ...(envelope.parameters as Record<string, unknown>), type: envelope.name },
        envelope.mode,
      );

      return MCPResponseSchema.parse({
        requestId: envelope.id,
        success: true,
        data,
        latencyMs: Date.now() - startedAt,
        timestamp: Date.now(),
      }) as MCPResponse<TResponse>;
    } catch (error: unknown) {
      const typedError: MCPError = {
        code: error instanceof z.ZodError || error instanceof AgentMCPValidationError
          ? 'VALIDATION_ERROR'
          : 'MCP_ERROR',
        message: error instanceof Error ? error.message : 'Unknown MCP error',
        details: error instanceof z.ZodError ? error.flatten() : error,
        retryable: this.isRetryable(error),
        timeout: this.isTimeout(error),
      };

      return MCPResponseSchema.parse({
        requestId: request.id,
        success: false,
        error: typedError,
        latencyMs: Date.now() - startedAt,
        timestamp: Date.now(),
      }) as MCPResponse<TResponse>;
    }
  }

  abstract execute(parameters: unknown, mode: 'mock' | 'live'): Promise<TResponse>;

  isRetryable(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'retryable' in error
      && (error as { retryable?: unknown }).retryable === true;
  }

  isTimeout(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'timeout' in error
      && (error as { timeout?: unknown }).timeout === true;
  }
}

class AgentMCPValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AgentMCPValidationError';
  }
}
