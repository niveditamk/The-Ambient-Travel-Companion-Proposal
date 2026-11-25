/**
 * Duffel Test-Mode Integration
 * 
 * Provides a mock Duffel API adapter for testing and development purposes.
 * Uses test-mode credentials and simulates flight offer search, selection,
 * and booking workflows without performing live bookings.
 * 
 * IMPORTANT: This is a test-mode adapter only. It does not perform actual
 * bookings with the real Duffel API. For production use, replace with the
 * official Duffel SDK or a production-grade adapter.
 */

export type DuffelCredentials = {
  testMode: true;
  partnerId: string;
  secretKey: string;
};

/**
 * Flight offer search result from Duffel
 */
export type DuffelFlightOffer = {
  id: string;
  price: {
    amount: number;
    currency: string;
  };
  pricingOptions: Array<{
    saleTotal: {
      amount: number;
      currency: string;
    };
    fareType: string;
    includedCheckedBags: number;
  }>;
  itinerary: {
    legs: Array<{
      origin: string;
      destination: string;
      carrier: string;
      duration: string;
    }>;
  };
  travelerPricings: Array<{
    travelerId: string;
    price: {
      total: {
        amount: number;
        currency: string;
      };
      pricingMethod: string;
    };
  }>;
};

/**
 * Booking request to Duffel
 */
export type DuffelBookingRequest = {
  offerId: string;
  travelerId: string;
  passengerNames: Array<{
    firstName: string;
    lastName: string;
  }>;
  contactEmail: string;
  contactPhoneNumber: string;
};

/**
 * Booking confirmation from Duffel
 */
export type DuffelBookingConfirmation = {
  id: string;
  status: 'CONFIRMED' | 'FAILED' | 'CANCELLED';
  offerId: string;
  travelerId: string;
  passengerNames: Array<{
    firstName: string;
    lastName: string;
  }>;
  bookedAt: string;
  totalPrice: {
    amount: number;
    currency: string;
  };
  segments: Array<{
    origin: string;
    destination: string;
    carrier: string;
    departureAt: string;
    arrivalAt: string;
  }>;
};

/**
 * Duffel API error response
 */
export type DuffelError = {
  code: string;
  message: string;
  type: 'VALIDATION_ERROR' | 'AUTHENTICATION_ERROR' | 'RATE_LIMIT_ERROR' | 'INTERNAL_ERROR';
  param?: string;
};

/**
 * Duffel API response (success or error)
 */
export type DuffelResponse<T> = {
  data?: T;
  error?: DuffelError;
};

/**
 * Duffel test-mode adapter
 * 
 * Simulates Duffel API calls using test-mode credentials.
 * All operations are deterministic and use mock data.
 * No actual bookings are performed with external services.
 */
export class DuffelTestAdapter {
  private credentials: DuffelCredentials;

  /**
   * Create a new Duffel test adapter
   * 
   * @param credentials Test-mode credentials with partnerId and secretKey
   */
  constructor(credentials: DuffelCredentials) {
    this.credentials = credentials;
  }

  /**
   * Search for flight offers using Duffel.
   * In test mode, returns pre-defined mock offers based on route.
   * 
   * @param originOriginOrigin Origin airport code
   * @param destination Destination airport code
   * @param departureDate Departure date ISO string
   * @param returnDate Return date ISO string (optional)
   * @returns DuffelResponse with flight offers or error
   */
  async searchOffers(
    origin: string,
    destination: string,
    departureDate: string,
    returnDate?: string
  ): Promise<DuffelResponse<DuffelFlightOffer[]>> {
    // Simulate API latency
    await new Promise(resolve => setTimeout(resolve, 500));

    // Validate test mode
    if (!this.credentials.testMode) {
      return {
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Duffel test-mode adapter requires testMode=true credentials',
          type: 'AUTHENTICATION_ERROR',
        },
      };
    }

    // Generate mock offers based on route
    const mockOffers = this.generateMockOffers(origin, destination);
    return { data: mockOffers };
  }

  /**
   * Get a specific flight offer by ID
   * 
   * @param offerId The offer ID to retrieve
   * @returns DuffelResponse with offer or error
   */
  async getOffer(offerId: string): Promise<DuffelResponse<DuffelFlightOffer>> {
    await new Promise(resolve => setTimeout(resolve, 300));

    if (!this.credentials.testMode) {
      return {
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Duffel test-mode adapter requires testMode=true credentials',
          type: 'AUTHENTICATION_ERROR',
        },
      };
      }

      // Mock specific offer retrieval
      const mockOffer = this.generateMockOffer(origin, destination);
      return { data: mockOffer };
    }

    /**
     * Create a booking with Duffel.
     * In test mode, simulates a successful booking without actual charges.
     * 
     * @param request Booking request with offerId, travelerId, and passenger info
     * @returns DuffelResponse with booking confirmation or error
     */
    async createBooking(
      request: DuffelBookingRequest
    ): Promise<DuffelResponse<DuffelBookingConfirmation>> {
      await new Promise(resolve => setTimeout(resolve, 800));

      if (!this.credentials.testMode) {
        return {
          error: {
            code: 'AUTHENTICATION_ERROR',
            message: 'Duffel test-mode adapter requires testMode=true credentials',
            type: 'AUTHENTICATION_ERROR',
          },
        };
      }

      // Generate mock confirmation
      const confirmation: DuffelBookingConfirmation = {
        id: `booking-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        status: 'CONFIRMED',
        offerId: request.offerId,
        travelerId: request.travelerId,
        passengerNames: request.passengerNames,
        bookedAt: new Date().toISOString(),
        totalPrice: {
          amount: Math.floor(200 + Math.random() * 800),
          currency: 'USD',
        },
        segments: [
          {
            origin: request.offerId.slice(0, 3),
            destination: request.offerId.slice(3, 6),
            carrier: 'AA',
            departureAt: new Date(Date.now() + 86400000).toISOString(),
            arrivalAt: new Date(Date.now() + 90000000).toISOString(),
          },
        ],
      };

      return { data: confirmation };
    }

    /**
     * Validate a flight offer.
     * In test mode, performs basic validation rules.
     * 
     * @param offerId The offer ID to validate
     * @returns DuffelResponse with validation result or error
     */
    async validateOffer(offerId: string): Promise<DuffelResponse<{ valid: boolean }>> {
      await new Promise(resolve => setTimeout(resolve, 300));

      if (!this.credentials.testMode) {
        return {
          error: {
            code: 'AUTHENTICATION_ERROR',
            message: 'Duffel test-mode adapter requires testMode=true credentials',
            type: 'AUTHENTICATION_ERROR',
          },
        };
      }

      // Basic validation in test mode
      const isValid = offerId && offerId.startsWith('offer-');
      return { data: { valid: isValid } };
    }

    /**
     * Check booking status.
     * In test mode, returns CONFIRMED status for previously created bookings.
     * 
     * @param bookingId The booking ID to check
     * @returns DuffelResponse with booking status or error
     */
    async checkBookingStatus(bookingId: string): Promise<DuffelResponse<{ status: string }>> {
      await new Promise(resolve => setTimeout(resolve, 300));

      if (!this.credentials.testMode) {
        return {
          error: {
            code: 'AUTHENTICATION_ERROR',
            message: 'Duffel test-mode adapter requires testMode=true credentials',
            type: 'AUTHENTICATION_ERROR',
          },
        };
      }

      // In test mode, assume booking is confirmed if it was created in this session
      const isConfirmed = bookingId && bookingId.startsWith('booking-');
      return { data: { status: isConfirmed ? 'CONFIRMED' : 'NOT_FOUND' } };
    }

    /**
     * Generate mock flight offers based on route.
     * This is used by searchOffers in test mode.
     * 
     * @param origin Origin airport code
     * @param destination Destination airport code
     * @returns Array of mock flight offers
     */
    private generateMockOffers(origin: string, destination: string): DuffelFlightOffer[] {
      const basePrice = 200 + Math.random() * 800;
      const price: DuffelFlightOffer['price'] = {
        amount: Math.floor(basePrice),
        currency: 'USD',
      };

      const pricingOptions: DuffelFlightOffer['pricingOptions'] = [
        {
          saleTotal: {
            amount: Math.floor(basePrice * 0.95),
            currency: 'USD',
          },
          fareType: 'BASIC',
          includedCheckedBags: 0,
        },
        {
          saleTotal: {
            amount: Math.floor(basePrice * 1.15),
            currency: 'USD',
          },
          fareType: 'PLUS',
          includedCheckedBags: 1,
        },
      ];

      const legs: DuffelFlightOffer['itinerary']['legs'] = [
        {
          origin,
          destination,
          carrier: Math.random() > 0.5 ? 'AA' : 'UA',
          duration: `${30 + Math.random() * 90}min`,
        },
      ];

      const travelerPricings: DuffelFlightOffer['travelerPricings'] = [
        {
          travelerId: 'traveler-1',
          price: {
            total: {
              amount: Math.floor(basePrice),
              currency: 'USD',
            },
            pricingMethod: 'total',
          },
        },
      ];

      return [
        {
          id: `offer-${origin}-to-${destination}-${Date.now()}`,
          price,
          pricingOptions,
          itinerary: { legs },
          travelerPricings,
        },
      ];
    }

    /**
     * Generate a mock offer for retrieval.
     * 
     * @param origin Origin airport code
     * @param destination Destination airport code
     * @returns Mock flight offer
     */
    private generateMockOffer(origin: string, destination: string): DuffelFlightOffer {
      return this.generateMockOffers(origin, destination)[0];
    }
  }

  /**
   * Create a Duffel test adapter with default test credentials.
   * 
   * @returns New DuffelTestAdapter instance
   */
  static create(): DuffelTestAdapter {
    return new DuffelTestAdapter({
      testMode: true,
      partnerId: 'test-partner-123',
      secretKey: 'test-secret-key',
    });
  }
}

export { DuffelCredentials, DuffelFlightOffer, DuffelBookingRequest, DuffelBookingConfirmation, DuffelError, DuffelResponse };