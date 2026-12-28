import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock calendar write operations
const MOCK_CALENDAR_WRITE = {
  createEvent: (event: any) => ({
    success: true,
    eventId: `event-${Date.now()}`,
    event,
  }),
  updateEvent: (eventId: string, updates: any) => ({
    success: true,
    eventId,
    updates,
  }),
  deleteEvent: (eventId: string) => ({
    success: true,
    eventId,
  }),
};

/**
 * MCP Calendar Write Server - Create/update/delete calendar events
 */
export const mcpCalendarWriteServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'calendar_write';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      createEvent: z.object({
        title: z.string().min(1),
        description: z.string().optional(),
        start: z.string().datetime(),
        end: z.string().datetime(),
        importance: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
        flexibility: z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']),
        attendees: z.array(
          z.object({
            email: z.string().email(),
            name: z.string().optional(),
            role: z.string().optional(),
          })
        ),
      }),
      updateEvent: z.object({
        eventId: z.string(),
        updates: z.object({
          title: z.string().optional(),
          start: z.string().datetime().optional(),
          end: z.string().datetime().optional(),
          importance: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
          flexibility: z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']).optional(),
        }),
      }),
      deleteEvent: z.object({
        eventId: z.string(),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'createEvent': {
        const event = rest.event;
        return MOCK_CALENDAR_WRITE.createEvent(event);
      }

      case 'updateEvent': {
        const { eventId, updates } = rest;
        return MOCK_CALENDAR_WRITE.updateEvent(eventId, updates);
      }

      case 'deleteEvent': {
        const eventId = rest.eventId;
        return MOCK_CALENDAR_WRITE.deleteEvent(eventId);
      }

      default:
        return { error: 'Unknown calendar write operation' };
    }
  }
};

/**
 * Create a calendar event
 */
export async function createCalendarEvent(
  event: {
    title: string;
    description?: string;
    start: string;
    end: string;
    importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    flexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE';
    attendees: { email: string; name?: string; role?: string }[];
  },
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpCalendarWriteServer.handleRequest({
    id: `${Date.now()}-create-event`,
    name: 'createEvent',
    parameters: { event, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to create calendar event');
  }

  return result.data;
}

/**
 * Update a calendar event
 */
export async function updateCalendarEvent(
  eventId: string,
  updates: {
    title?: string;
    start?: string;
    end?: string;
    importance?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    flexibility?: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE';
  },
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpCalendarWriteServer.handleRequest({
    id: `${Date.now()}-update-event`,
    name: 'updateEvent',
    parameters: { eventId, updates, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to update calendar event');
  }

  return result.data;
}

/**
 * Delete a calendar event
 */
export async function deleteCalendarEvent(
  eventId: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpCalendarWriteServer.handleRequest({
    id: `${Date.now()}-delete-event`,
    name: 'deleteEvent',
    parameters: { eventId, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to delete calendar event');
  }

  return result.data;
}
