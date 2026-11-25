import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';
interface FlightLeg {
  id: string; tripId: string; flightNumber: string; airline: string;
  departureAirport: string; arrivalAirport: string; scheduledDeparture: string;
  scheduledArrival: string; status: string; delayMinutes: number;
  actualDeparture?: string; actualArrival?: string; delayReason?: string;
  gate?: string; terminal?: string; equipment?: string; legOrder: number; isConnection: boolean;
}
interface FlightStatusResponse { currentStatus: string; estimatedLanding: string; delayMinutes: number; delayReason?: string; gate?: string; equipment?: string; }

// Mock flight data - in production, this would be replaced with live API calls
const MOCK_FLIGHT_DATA: Record<string, FlightLeg> = {
  'flight-jfk-lax-1': {
    id: 'flight-jfk-lax-1',
    tripId: 'trip-test-1',
    flightNumber: 'AA100',
    airline: 'American Airlines',
    departureAirport: 'JFK',
    arrivalAirport: 'LAX',
    scheduledDeparture: '2026-01-15T08:00:00Z',
    scheduledArrival: '2026-01-15T11:00:00Z',
    actualDeparture: undefined,
    actualArrival: undefined,
    status: 'SCHEDULED',
    delayMinutes: 0,
    delayReason: undefined,
    gate: 'B12',
    terminal: '4',
    equipment: 'B788',
    legOrder: 1,
    isConnection: false,
  },
  'flight-lax-sfo-2': {
    id: 'flight-lax-sfo-2',
    tripId: 'trip-test-1',
    flightNumber: 'AA200',
    airline: 'American Airlines',
    departureAirport: 'LAX',
    arrivalAirport: 'SFO',
    scheduledDeparture: '2026-01-15T14:00:00Z',
    scheduledArrival: '2026-01-15T15:00:00Z',
    actualDeparture: undefined,
    actualArrival: undefined,
    status: 'SCHEDULED',
    delayMinutes: 0,
    delayReason: undefined,
    gate: 'C15',
    terminal: '4',
    equipment: 'A321',
    legOrder: 2,
    isConnection: true,
  },
};

/**
 * MCP Flight Server - Flight status and leg management
 * Supports mock mode and live mode where available.
 */
export const mcpFlightServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'flight';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      // Get flight leg by trip ID
      getFlightLegs: z.object({
        tripId: z.string(),
      }),
      // Get specific flight leg
      getFlightLeg: z.object({
        legId: z.string(),
      }),
      // Update flight status
      updateFlightStatus: z.object({
        legId: z.string(),
        status: z.enum(['SCHEDULED', 'BOARDING', 'DEPARTED', 'ENROUTE', 'LANDED', 'CANCELLED', 'DIVERTED']),
        delayMinutes: z.number().int().min(0).optional(),
        delayReason: z.string().optional(),
      }),
      // Get flight status response
      getFlightStatus: z.object({
        legId: z.string(),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { mode: _mode, ...params } = parameters;

    switch (params.type) {
      case 'getFlightLegs':
        const tripLegs = Object.values(MOCK_FLIGHT_DATA)
          .filter((leg: any) => leg.tripId === params.tripId);
        return tripLegs;

      case 'getFlightLeg':
        return MOCK_FLIGHT_DATA[params.legId] || { error: 'Flight leg not found' };

      case 'updateFlightStatus':
        const leg = MOCK_FLIGHT_DATA[params.legId];
        if (!leg) return { error: 'Flight leg not found' };
        
        // Update the leg in mock data
        const updated = {
          ...leg,
          status: params.status,
          delayMinutes: params.delayMinutes ?? leg.delayMinutes,
          delayReason: params.delayReason ?? leg.delayReason,
        };
        
        // In a real system, this would update the database
        // For mock, just return the updated leg
        return updated;

      case 'getFlightStatus':
        const statusLeg = MOCK_FLIGHT_DATA[params.legId];
        if (!statusLeg) return { error: 'Flight leg not found' };
        
        return {
          currentStatus: statusLeg.status,
          estimatedLanding: statusLeg.scheduledArrival,
          delayMinutes: statusLeg.delayMinutes,
          delayReason: statusLeg.delayReason,
          gate: statusLeg.gate,
          equipment: statusLeg.equipment,
        };

      default:
        return { error: 'Unknown flight operation' };
    }
  }
};

/**
 * Get flight legs for a trip
 */
export async function getFlightLegs(tripId: string, mode: 'mock' | 'live' = 'mock'): Promise<FlightLeg[]> {
  const result = await mcpFlightServer.handleRequest({
    id: `${Date.now()}-flight-legs`,
    name: 'getFlightLegs',
    parameters: { tripId },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get flight legs');
  }

  return result.data as FlightLeg[];
}

/**
 * Get flight status for a leg
 */
export async function getFlightStatus(legId: string, mode: 'mock' | 'live' = 'mock'): Promise<FlightStatusResponse> {
  const result = await mcpFlightServer.handleRequest({
    id: `${Date.now()}-flight-status`,
    name: 'getFlightStatus',
    parameters: { legId },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get flight status');
  }

  return result.data as FlightStatusResponse;
}

/**
 * Update flight status
 */
export async function updateFlightStatus(
  legId: string,
  status: string,
  delayMinutes?: number,
  delayReason?: string,
  mode: 'mock' | 'live' = 'mock'
): Promise<FlightLeg> {
  const result = await mcpFlightServer.handleRequest({
    id: `${Date.now()}-update-status`,
    name: 'updateFlightStatus',
    parameters: { legId, status, delayMinutes, delayReason },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to update flight status');
  }

  return result.data as FlightLeg;
}
