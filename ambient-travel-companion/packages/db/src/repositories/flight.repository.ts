import { eq } from 'drizzle-orm';
import type { DrizzleDB } from '../connection.js';
import { flightLegs } from '../schema/flight-legs.js';
import type { FlightLeg, NewFlightLeg } from '../schema/flight-legs.js';

export class FlightLegRepository {
  constructor(private readonly db: DrizzleDB) {}

  async createFlightLeg(data: NewFlightLeg): Promise<FlightLeg> {
    const result = await this.db.insert(flightLegs).values(data).returning();
    return result[0];
  }

  async getFlightLegById(id: string): Promise<FlightLeg | undefined> {
    const result = await this.db
      .select()
      .from(flightLegs)
      .where(eq(flightLegs.id, id))
      .limit(1);
    return result[0];
  }

  async getFlightLegsByTrip(tripId: string): Promise<FlightLeg[]> {
    return this.db
      .select()
      .from(flightLegs)
      .where(eq(flightLegs.tripId, tripId))
      .all();
  }

  async updateFlightStatus(id: string, status: string): Promise<FlightLeg | undefined> {
    const result = await this.db
      .update(flightLegs)
      .set({ status, updatedAt: Date.now() })
      .where(eq(flightLegs.id, id))
      .returning();
    return result[0];
  }

  async updateFlightDelay(
    id: string,
    delayMinutes: number,
    reason?: string,
  ): Promise<FlightLeg | undefined> {
    const result = await this.db
      .update(flightLegs)
      .set({ delayMinutes, delayReason: reason ?? null, updatedAt: Date.now() })
      .where(eq(flightLegs.id, id))
      .returning();
    return result[0];
  }
}
