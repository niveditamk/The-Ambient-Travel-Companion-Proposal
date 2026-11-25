import { eq, and } from 'drizzle-orm';
import type { DrizzleDB } from '../connection.js';
import { events } from '../schema/events.js';
import type { Event, NewEvent } from '../schema/events.js';

export type EventFilters = {
  type?: string;
  processed?: boolean;
};

export class EventRepository {
  constructor(private readonly db: DrizzleDB) {}

  /**
   * Create an event with idempotency — if an event with the same idempotencyKey
   * already exists, return the existing one instead of inserting.
   */
  async createEvent(data: NewEvent): Promise<Event> {
    if (data.idempotencyKey) {
      const existing = await this.db
        .select()
        .from(events)
        .where(eq(events.idempotencyKey, data.idempotencyKey))
        .limit(1);
      if (existing.length > 0) {
        return existing[0];
      }
    }

    const result = await this.db.insert(events).values(data).returning();
    return result[0];
  }

  async getUnprocessedEventsByTrip(tripId: string): Promise<Event[]> {
    return this.db
      .select()
      .from(events)
      .where(and(eq(events.tripId, tripId), eq(events.processed, 0)))
      .all();
  }

  async markEventProcessed(id: string): Promise<Event | undefined> {
    const result = await this.db
      .update(events)
      .set({ processed: 1, processedAt: Date.now() })
      .where(eq(events.id, id))
      .returning();
    return result[0];
  }

  async getEventsByTrip(tripId: string, filters?: EventFilters): Promise<Event[]> {
    const conditions = [eq(events.tripId, tripId)];

    if (filters?.type) {
      conditions.push(eq(events.type, filters.type));
    }

    if (filters?.processed !== undefined) {
      conditions.push(eq(events.processed, filters.processed ? 1 : 0));
    }

    return this.db
      .select()
      .from(events)
      .where(and(...conditions))
      .all();
  }

  async getEventsByType(tripId: string, type: string): Promise<Event[]> {
    return this.db
      .select()
      .from(events)
      .where(and(eq(events.tripId, tripId), eq(events.type, type)))
      .all();
  }
}
