/** MCP tool access category. */
export enum MCPCategory {
  READ = 'READ',
  WRITE = 'WRITE',
}

export type MCPMode = 'mock' | 'live';

/** Canonical request envelope shared by every MCP integration. */
export interface MCPRequest<TParameters = unknown> {
  id: string;
  name: string;
  parameters: TParameters;
  timestamp?: number;
  mode: MCPMode;
}

export interface MCPError {
  code: string;
  message: string;
  details?: unknown;
  retryable: boolean;
  timeout: boolean;
}

/** Canonical response envelope shared by every MCP integration. */
export interface MCPResponse<TData = unknown> {
  requestId: string;
  success: boolean;
  data?: TData;
  error?: MCPError;
  latencyMs: number;
  timestamp: number;
}

/** A record of a single MCP tool invocation. */
export interface MCPToolCall {
  id: string;
  tripId?: string;
  agentRunId?: string;
  toolName: string;
  serverName: string;
  input: unknown;
  output?: unknown;
  status: string; // PENDING | SUCCESS | FAILED
  startedAt: string;    // ISO-8601
  completedAt?: string; // ISO-8601
  error?: string;
  dryRun: boolean;
}

/** Definition of an MCP tool registered in the system. */
export interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema?: unknown;  // JSON Schema
  outputSchema?: unknown; // JSON Schema
  category?: MCPCategory;
  requiresApproval?: boolean;
  /** Tool-local Zod schema, where the integration uses Zod directly. */
  schema?: unknown;
  mode?: MCPMode;
  timeoutMs?: number;
  retryCount?: number;
}
