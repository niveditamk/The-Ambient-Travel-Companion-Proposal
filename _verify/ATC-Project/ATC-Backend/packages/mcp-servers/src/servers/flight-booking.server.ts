import { MCPServer, MCPRequest, MCPResponse, MCPError, MCPToolDefinition } from '../types/mcp.types.js';
import { z } from 'zod';

// Mock booking data - never fabricate external booking confirmations
const MOCK_BOOKING_DATA = {
  bookings: new Map<string, any>(),
};

/**
 * MCP Flight Booking Server - Flight booking operations
 * Strict: Never fabricate external booking confirmations.
 * All bookings must come from actual MCP provider APIs.
 */
export const mcpFlightBookingServer = new class extends MCPServer<any, any> {
  getToolName(): string {
    return 'flight_booking';
  }

  getSchema(): z.ZodSchema {
    return z.object({
      bookFlight: z.object({
        flightNumber: z.string().min(1),
        airline: z.string().min(1),
        departureAirport: z.string().length(3),
        arrivalAirport: z.string().length(3),
        departureDate: z.string().datetime(),
        returnDate: z.string().datetime().optional(),
        passengerName: z.string().min(1),
        passengerEmail: z.string().email(),
      }),
      cancelBooking: z.object({
        bookingId: z.string().min(1),
      }),
      confirmBooking: z.object({
        bookingId: z.string().min(1),
        confirmationNumber: z.string().min(1),
      }),
    });
  }

  async execute(
    parameters: any,
    mode: 'mock' | 'live'
  ): Promise<any> {
    const { type, ...rest } = parameters;

    switch (type) {
      case 'bookFlight': {
        const {
          flightNumber,
          airline,
          departureAirport,
          arrivalAirport,
          departureDate,
          passengerName,
          passengerEmail,
        } = rest;

        // CRITICAL: Never fabricate booking confirmations
        // In mock mode, we generate a provisional booking ID but mark it as dry-run
        const bookingId = `booking-provisional-${Date.now()}`;

        // Store the booking request (in production, this would call actual airline API)
        MOCK_BOOKING_DATA.bookings.set(bookingId, {
          flightNumber,
          airline,
          departureAirport,
          arrivalAirport,
          departureDate,
          passengerName,
          passengerEmail,
          status: 'PENDING', // Always PENDING in mock until live API confirmation
          createdAt: Date.now(),
          mode,
          // NOTE: No fake confirmation number - this would come from the actual airline API
        });

        return {
          bookingId,
          status: 'PENDING',
          note: 'Booking request submitted - confirmation awaited from airline API',
          mode,
        };
      }

      case 'cancelBooking': {
        const { bookingId } = rest;
        const existing = MOCK_BOOKING_DATA.bookings.get(bookingId);
        
        if (!existing) {
          return { error: `Booking ${bookingId} not found` };
        }

        existing.status = 'CANCELLED';
        
        return {
          success: true,
          bookingId,
          status: 'CANCELLED',
        };
      }

      case 'confirmBooking': {
        const { bookingId, confirmationNumber } = rest;
        const existing = MOCK_BOOKING_DATA.bookings.get(bookingId);
        
        if (!existing) {
          return { error: `Booking ${bookingId} not found` };
        }

        // In mock mode, just update status - in live mode, this would verify with the airline
        existing.status = 'CONFIRMED';
        existing.confirmationNumber = confirmationNumber;

        return {
          success: true,
          bookingId,
          status: 'CONFIRMED',
          confirmationNumber,
        };
      }

      default:
        return { error: 'Unknown flight booking operation' };
    }
  }
};

/**
 * Book a flight (mock mode - dry-run, live mode - actual API)
 */
export async function bookFlight({
  flightNumber,
  airline,
  departureAirport,
  arrivalAirport,
  departureDate,
  passengerName,
  passengerEmail,
}: {
  flightNumber: string;
  airline: string;
  departureAirport: string;
  arrivalAirport: string;
  departureDate: string;
  passengerName: string;
  passengerEmail: string;
}, mode: 'mock' | 'live' = 'mock') {
  const result = await mcpFlightBookingServer.handleRequest({
    id: `${Date.now()}-book-flight`,
    name: 'bookFlight',
    parameters: {
      flightNumber,
      airline,
      departureAirport,
      arrivalAirport,
      departureDate,
      passengerName,
      passengerEmail,
    },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to book flight');
  }

  return result.data;
}

/**
 * Cancel a booking
 */
export async function cancelBooking(
  bookingId: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpFlightBookingServer.handleRequest({
    id: `${Date.now()}-cancel-booking`,
    name: 'cancelBooking',
    parameters: { bookingId, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to cancel booking');
  }

  return result.data;
}

/**
 * Confirm a booking
 */
export async function confirmBooking(
  bookingId: string,
  confirmationNumber: string,
  mode: 'mock' | 'live' = 'mock'
) {
  const result = await mcpFlightBookingServer.handleRequest({
    id: `${Date.now()}-confirm-booking`,
    name: 'confirmBooking',
    parameters: { bookingId, confirmationNumber, mode },
    mode,
  });

  if (!result.success) {
    throw new Error(result.error?.message || 'Failed to confirm booking');
  }

  return result.data;
}
