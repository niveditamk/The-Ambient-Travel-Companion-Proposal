import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock ride-hailing data
const MOCK_RIDE_DATA = {
  'ride-jfk-downtown': {
    rideId: 'ride-jfk-downtown',
    driverName: 'John D.',
    vehicleModel: 'Toyota Camry',
    estimatedFare: 45,
    eta: 5,
    status: 'ARRIVING',
  },
  'ride-lax-airport': {
    rideId: 'ride-lax-airport',
    driverName: 'Maria S.',
    vehicleModel: 'Honda Accord',
    estimatedFare: 38,
    eta: 8,
    status: 'EN_ROUTE',
  },
};

/**
 * MCP Ride-Hailing Server - Ride-hailing operations
 */
export const mcpRideHailingServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'ride_hailing';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      requestRide: z.object({
        pickupLocation: z.string(),
        dropoffLocation: z.string(),
        passengerName: z.string().min(1),
        passengerEmail: z.string().email(),
      }),
      getRideStatus: z.object({
        rideId: z.string(),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'requestRide': {
        const { pickupLocation, dropoffLocation, passengerName, passengerEmail } = rest;

        // Generate ride ID
        const rideId = `ride-${pickupLocation}-${dropoffLocation}-${Date.now()}`;

        // Select mock ride data
        const baseRide = MOCK_RIDE_DATA[rideId] || MOCK_RIDE_DATA['ride-jfk-downtown'];

        const ride = {
          rideId,
          pickupLocation,
          dropoffLocation,
          driverName: baseRide.driverName,
          vehicleModel: baseRide.vehicleModel,
          estimatedFare: baseRide.estimatedFare,
          eta: baseRide.eta,
          status: baseRide.status,
          passengerName,
          passengerEmail,
          createdAt: Date.now(),
          mode,
        };

        return ride;
      }

      case 'getRideStatus': {
        const { rideId } = rest;
        const baseRide = MOCK_RIDE_DATA[rideId];

        if (!baseRide) {
          return { error: `Ride ${rideId} not found` };
        }

        return {
          rideId,
          driverName: baseRide.driverName,
          vehicleModel: baseRide.vehicleModel,
          estimatedFare: baseRide.estimatedFare,
          eta: baseRide.eta,
          status: baseRide.status,
        };
      }

      default:
        return { error: 'Unknown ride-hailing operation' };
    }
  }
};

/**
 * Request a ride
 */
export async function requestRide({
  pickupLocation,
  dropoffLocation,
  passengerName,
  passengerEmail,
}: {
  pickupLocation: string;
  dropoffLocation: string;
  passengerName: string;
  passengerEmail: string;
}, mode: 'mock' | 'live' = 'mock') {
  const result = await mcpRideHailingServer.handleRequest({
    id: `${Date.now()}-request-ride`,
    name: 'requestRide',
    parameters: { pickupLocation, dropoffLocation, passengerName, passengerEmail, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to request ride');
  }

  return result.data;
}

/**
 * Get ride status
 */
export async function getRideStatus(
  rideId: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpRideHailingServer.handleRequest({
    id: `${Date.now()}-ride-status`,
    name: 'getRideStatus',
    parameters: { rideId, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to get ride status');
  }

  return result.data;
}
