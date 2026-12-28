import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock hotel data
const MOCK_HOTEL_DATA = {
  'hotel-marriott-nyc': {
    id: 'hotel-marriott-nyc',
    name: 'Marriott Downtown',
    location: '123 Main St, New York, NY',
    checkIn: '2026-01-15T15:00:00Z',
    checkOut: '2026-01-19T11:00:00Z',
    confirmationNumber: 'MRT12345',
    pricePerNight: 289,
    status: 'CONFIRMED',
  },
  'hotel-hilton-sfo': {
    id: 'hotel-hilton-sfo',
    name: 'Hilton San Francisco',
    location: '456 Mission St, San Francisco, CA',
    checkIn: '2026-01-15T15:00:00Z',
    checkOut: '2026-01-19T11:00:00Z',
    confirmationNumber: 'HTL98765',
    pricePerNight: 219,
    status: 'CONFIRMED',
  },
};

/**
 * MCP Hotel Server - Hotel reservation operations
 */
export const mcpHotelServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'hotel';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      bookHotel: z.object({
        hotelName: z.string().min(1),
        location: z.string().optional(),
        checkIn: z.string().datetime(),
        checkOut: z.string().datetime(),
        contactPhone: z.string().optional(),
        contactEmail: z.string().email().optional(),
      }),
      cancelReservation: z.object({
        confirmationNumber: z.string().min(1),
      }),
      updateReservation: z.object({
        confirmationNumber: z.string().min(1),
        specialRequests: z.string().optional(),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'bookHotel': {
        const {
          hotelName,
          location,
          checkIn,
          checkOut,
          contactPhone,
          contactEmail,
        } = rest;

        // Generate confirmation number
        const confirmationNumber = `HOTL-${Math.random().toString(36).substring(2).toUpperCase().substring(0, 8)}`;

        const reservation = {
          id: `hotel-${Date.now()}`,
          hotelName,
          location,
          checkIn,
          checkOut,
          confirmationNumber,
          contactPhone,
          contactEmail,
          status: 'CONFIRMED',
          createdAt: Date.now(),
          mode,
        };

        // Store in mock data
        const key = `hotel-${confirmationNumber}`;
        ;(MOCK_HOTEL_DATA as any)[key] = reservation;

        return {
          ...reservation,
          note: 'Reservation created in mock mode - live booking would call hotel API',
        };
      }

      case 'cancelReservation': {
        const { confirmationNumber } = rest;

        // Find and cancel the reservation
        let found = false;
        for (const [key, reservation] of Object.entries(MOCK_HOTEL_DATA)) {
          if (reservation.confirmationNumber === confirmationNumber) {
            reservation.status = 'CANCELLED';
            found = true;
            break;
          }
        }

        if (!found) {
          return { error: `Reservation ${confirmationNumber} not found` };
        }

        return {
          success: true,
          confirmationNumber,
          status: 'CANCELLED',
        };
      }

      default:
        return { error: 'Unknown hotel operation' };
    }
  }
};

/**
 * Book a hotel reservation
 */
export async function bookHotel({
  hotelName,
  location,
  checkIn,
  checkOut,
  contactPhone,
  contactEmail,
}: {
  hotelName: string;
  location?: string;
  checkIn: string;
  checkOut: string;
  contactPhone?: string;
  contactEmail?: string;
}, mode: 'mock' | 'live' = 'mock') {
  const result = await mcpHotelServer.handleRequest({
    id: `${Date.now()}-book-hotel`,
    name: 'bookHotel',
    parameters: { hotelName, location, checkIn, checkOut, contactPhone, contactEmail, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to book hotel');
  }

  return result.data;
}

/**
 * Cancel a hotel reservation
 */
export async function cancelReservation(
  confirmationNumber: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpHotelServer.handleRequest({
    id: `${Date.now()}-cancel-hotel`,
    name: 'cancelReservation',
    parameters: { confirmationNumber, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to cancel reservation');
  }

  return result.data;
}
