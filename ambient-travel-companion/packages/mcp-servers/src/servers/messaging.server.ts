import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock messaging data
const MOCK_MESSAGES = {
  'system': {
    sendMessage: (recipient: string, subject: string, body: string) => ({
      success: true,
      messageId: `msg-${Date.now()}`,
      recipient,
      subject,
      body,
      sentAt: Date.now(),
    }),
    getMessages: (filters: any) => ({
      success: true,
      messages: [],
      total: 0,
    }),
  },
};

/**
 * MCP Messaging Server - Send and receive messages
 */
export const mcpMessagingServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'messaging';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      sendMessage: z.object({
        recipient: z.string(),
        subject: z.string().min(1),
        body: z.string().min(1),
      }),
      getMessages: z.object({
        filters: z.object({
          type: z.enum(['system', 'traveler', 'admin']).optional(),
          read: z.boolean().optional(),
        }),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'sendMessage': {
        const { recipient, subject, body } = rest;
        return MOCK_MESSAGES.system.sendMessage(recipient, subject, body);
      }

      case 'getMessages': {
        const { filters } = rest;
        return MOCK_MESSAGES.system.getMessages(filters);
      }

      default:
        return { error: 'Unknown messaging operation' };
    }
  }
};

/**
 * Send a message
 */
export async function sendMessage(
  recipient: string,
  subject: string,
  body: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpMessagingServer.handleRequest({
    id: `${Date.now()}-message`,
    name: 'sendMessage',
    parameters: { recipient, subject, body, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to send message');
  }

  return result.data;
}

/**
 * Get messages
 */
export async function getMessages(
  filters?: { type?: string; read?: boolean },
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpMessagingServer.handleRequest({
    id: `${Date.now()}-messages`,
    name: 'getMessages',
    parameters: { filters, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get messages');
  }

  return result.data;
}
