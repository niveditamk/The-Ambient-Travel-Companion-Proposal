import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock calendar data
const MOCK_CALENDAR_EVENTS = {
  'meeting-business-review': {
    id: 'meeting-business-review',
    title: 'Business Review',
    description: 'Quarterly business review meeting',
    start: '2026-01-15T10:00:00Z',
    end: '2026-01-15T11:00:00Z',
    importance: 'HIGH',
    flexibility: 'SOMEWHAT_FLEXIBLE',
    attendees: ['john.doe@company.com', 'jane.smith@company.com'],
  },
  'meeting-team-sync': {
    id: 'meeting-team-sync',
    title: 'Team Sync',
    description: 'Weekly team standup',
    start: '2026-01-15T14:00:00Z',
    end: '2026-01-15T14:30:00Z',
    importance: 'MEDIUM',
    flexibility: 'FLEXIBLE',
    attendees: ['team@company.com'],
  },
};

/**
 * MCP Calendar Read Server - Read calendar events
 */
export const mcpCalendarReadServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'calendar_read';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      getEvents: z.object({
        startDate: z.string().datetime(),
        endDate: z.string().datetime(),
      }),
      getEvent: z.object({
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
      case 'getEvents': {
        const start = new Date(rest.startDate);
        const end = new Date(rest.endDate);
        
        const events = Object.values(MOCK_CALENDAR_EVENTS).filter(
          (event: any) => {
            const eventStart = new Date(event.start);
            const eventEnd = new Date(event.end);
            return eventStart >= start && eventEnd <= end;
          }
        );
        
        return { events };
      }

      case 'getEvent': {
        const eventId = rest.eventId;
        const event = MOCK_CALENDAR_EVENTS[eventId];
        if (!event) {
          return { error: `Event ${eventId} not found` };
        }
        return { event };
      }

      default:
        return { error: 'Unknown calendar operation' };
    }
  }
};

/**
 * Get calendar events for a date range
 */
export async function getCalendarEvents(
  startDate: string,
  endDate: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpCalendarReadServer.handleRequest({
    id: `${Date.now()}-cal-events`,
    name: 'getEvents',
    parameters: { startDate, endDate, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get calendar events');
  }

  return result.data;
}

/**
 * Get a specific calendar event
 */
export async function getCalendarEvent(
  eventId: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpCalendarReadServer.handleRequest({
    id: `${Date.now()}-cal-event`,
    name: 'getEvent',
    parameters: { eventId, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get calendar event');
  }

  return result.data;
}
