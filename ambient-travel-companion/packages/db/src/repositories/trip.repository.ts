import { eq, and, inArray } from 'drizzle-orm';
import type { DrizzleDB } from '../connection.js';
import { trips } from '../schema/trips.js';
import { flightLegs } from '../schema/flight-legs.js';
import { meetings } from '../schema/meetings.js';
import { attendees } from '../schema/attendees.js';
import { hotelReservations } from '../schema/hotels.js';
import { transportation } from '../schema/transportation.js';
import type { NewTrip, Trip } from '../schema/trips.js';

export type TripFilters = {
  travellerId?: string;
  status?: string | string[];
};

export class TripRepository {
  constructor(private readonly db: DrizzleDB) {}

  async createTrip(data: NewTrip): Promise<Trip> {
    const result = await this.db.insert(trips).values(data).returning();
    return result[0];
  }

  async getTripById(id: string): Promise<Trip | undefined> {
    const result = await this.db.select().from(trips).where(eq(trips.id, id)).limit(1);
    return result[0];
  }

  async updateTripStatus(id: string, status: string): Promise<Trip | undefined> {
    const result = await this.db
      .update(trips)
      .set({ status, updatedAt: Date.now() })
      .where(eq(trips.id, id))
      .returning();
    return result[0];
  }

  async listTrips(filters?: TripFilters): Promise<Trip[]> {
    const conditions = [];

    if (filters?.travellerId) {
      conditions.push(eq(trips.travellerId, filters.travellerId));
    }

    if (filters?.status) {
      if (Array.isArray(filters.status)) {
        conditions.push(inArray(trips.status, filters.status));
      } else {
        conditions.push(eq(trips.status, filters.status));
      }
    }

    if (conditions.length === 0) {
      return this.db.select().from(trips).all();
    }

    return this.db
      .select()
      .from(trips)
      .where(and(...conditions))
      .all();
  }

  async getTripWithRelations(id: string) {
    const trip = await this.getTripById(id);
    if (!trip) return undefined;

    const [legs, meetingRows, hotelRows, transportRows] = await Promise.all([
      this.db.select().from(flightLegs).where(eq(flightLegs.tripId, id)).all(),
      this.db.select().from(meetings).where(eq(meetings.tripId, id)).all(),
      this.db.select().from(hotelReservations).where(eq(hotelReservations.tripId, id)).all(),
      this.db.select().from(transportation).where(eq(transportation.tripId, id)).all(),
    ]);

    // Attach attendees to each meeting
    const meetingIds = meetingRows.map((m) => m.id);
    let attendeeRows: (typeof attendees.$inferSelect)[] = [];
    if (meetingIds.length > 0) {
      attendeeRows = await this.db
        .select()
        .from(attendees)
        .where(inArray(attendees.meetingId, meetingIds))
        .all();
    }

    const meetingsWithAttendees = meetingRows.map((m) => ({
      ...m,
      attendees: attendeeRows.filter((a) => a.meetingId === m.id),
    }));

    return {
      ...trip,
      flightLegs: legs,
      meetings: meetingsWithAttendees,
      hotels: hotelRows,
      transportation: transportRows,
    };
  }
}
