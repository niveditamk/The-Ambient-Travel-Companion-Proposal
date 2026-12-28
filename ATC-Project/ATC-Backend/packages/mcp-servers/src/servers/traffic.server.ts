import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock traffic data
const MOCK_TRAFFIC_DATA = {
  'JFK': {
    congestionLevel: 'medium',
    travelTimeMinutes: 35,
    incident: null,
  },
  'LAX': {
    congestionLevel: 'high',
    travelTimeMinutes: 55,
    incident: 'accident on I-405',
  },
  'SFO': {
    congestionLevel: 'low',
    travelTimeMinutes: 20,
    incident: null,
  },
};

/**
 * MCP Traffic Server - Traffic analysis for ground transport estimation
 */
export const mcpTrafficServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'traffic';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      getTraffic: z.object({
        airportCode: z.string().length(3),
      }),
      getRoute: z.object({
        origin: z.string(),
        destination: z.string(),
        mode: z.enum(['driving', 'transit', 'walking']),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'getTraffic': {
        const airportCode = rest.airportCode;
        const traffic = MOCK_TRAFFIC_DATA[airportCode];
        if (!traffic) {
          return { error: `Traffic data not available for ${airportCode}` };
        }
        return { traffic };
      }

      case 'getRoute': {
        const origin = rest.origin;
        const destination = rest.destination;
        // Return mock route data based on cities
        const travelTime = Math.max(20, Math.min(90, Math.random() * 70));
        const congestion = ['low', 'medium', 'high'][Math.floor(Math.random() * 3)];
        
        return {
          origin,
          destination,
          mode: rest.mode || 'driving',
          travelTimeMinutes: Math.round(travelTime),
          congestionLevel: congestion,
          incident: congestion === 'high' ? 'Heavy traffic' : null,
        };
      }

      default:
        return { error: 'Unknown traffic operation' };
    }
  }
};

/**
 * Get traffic for an airport
 */
export async function getTraffic(
  airportCode: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpTrafficServer.handleRequest({
    id: `${Date.now()}-traffic`,
    name: 'getTraffic',
    parameters: { airportCode, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get traffic');
  }

  return result.data;
}

/**
 * Get route traffic between two points
 */
export async function getRouteTraffic(
  origin: string,
  destination: string,
  mode: 'driving' | 'transit' | 'walking' = 'driving',
  modeType: 'mock' | 'live' = 'mock'
) {
  const result = await mcpTrafficServer.handleRequest({
    id: `${Date.now()}-route-traffic`,
    name: 'getRoute',
    parameters: { origin, destination, mode },
    mode: modeType,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get route traffic');
  }

  return result.data;
}
