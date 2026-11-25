/** MCP tool access category. */
export declare enum MCPCategory {
    READ = "READ",
    WRITE = "WRITE"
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
    status: string;
    startedAt: string;
    completedAt?: string;
    error?: string;
    dryRun: boolean;
}
/** Definition of an MCP tool registered in the system. */
export interface MCPToolDefinition {
    name: string;
    description: string;
    inputSchema: unknown;
    outputSchema: unknown;
    category: MCPCategory;
    requiresApproval: boolean;
}
//# sourceMappingURL=mcp.d.ts.map