import { eq } from 'drizzle-orm';
import type { DrizzleDB } from '../connection.js';
import { travellers } from '../schema/travellers.js';
import { emergencyContacts } from '../schema/travellers.js';
import type { NewTraveller, Traveller } from '../schema/travellers.js';

export class TravellerRepository {
  constructor(private readonly db: DrizzleDB) {}

  async createTraveller(data: NewTraveller): Promise<Traveller> {
    const result = await this.db.insert(travellers).values(data).returning();
    return result[0];
  }

  async getTravellerById(id: string): Promise<Traveller | undefined> {
    const result = await this.db
      .select()
      .from(travellers)
      .where(eq(travellers.id, id))
      .limit(1);
    return result[0];
  }

  async updateTraveller(
    id: string,
    data: Partial<Omit<NewTraveller, 'id'>>,
  ): Promise<Traveller | undefined> {
    const result = await this.db
      .update(travellers)
      .set({ ...data, updatedAt: Date.now() })
      .where(eq(travellers.id, id))
      .returning();
    return result[0];
  }

  async listTravellers(): Promise<Traveller[]> {
    return this.db.select().from(travellers).all();
  }

  async getTravellerWithContacts(id: string) {
    const traveller = await this.getTravellerById(id);
    if (!traveller) return undefined;

    const contacts = await this.db
      .select()
      .from(emergencyContacts)
      .where(eq(emergencyContacts.travellerId, id))
      .all();

    return { ...traveller, emergencyContacts: contacts };
  }
}
