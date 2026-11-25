import { eq, desc, asc, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { DrizzleDB } from '../connection.js';
import { decisionLedger } from '../schema/decision-ledger.js';
import type { DecisionLedgerEntry, NewDecisionLedgerEntry } from '../schema/decision-ledger.js';

export type AppendDecisionLedgerInput = Omit<NewDecisionLedgerEntry, 'sequenceNumber'> & {
  sequenceNumber?: number;
};

export class DecisionLedgerRepository {
  constructor(private readonly db: DrizzleDB) {}

  /**
   * Append an entry to the decision ledger.
   * This is an append-only operation that never modifies existing records.
   * sequenceNumber is computed automatically by querying the maximum sequence
   * for the given tripId + 1 unless explicitly provided.
   */
  async appendEntry(data: AppendDecisionLedgerInput): Promise<DecisionLedgerEntry> {
    let sequenceNumber = data.sequenceNumber;

    if (sequenceNumber === undefined) {
      if (data.tripId) {
        const maxSeqResult = await this.db
          .select({ maxSeq: sql<number>`COALESCE(MAX(${decisionLedger.sequenceNumber}), 0)` })
          .from(decisionLedger)
          .where(eq(decisionLedger.tripId, data.tripId));

        const maxSeq = maxSeqResult[0]?.maxSeq ?? 0;
        sequenceNumber = maxSeq + 1;
      } else {
        sequenceNumber = 1;
      }
    }

    const entryToInsert: NewDecisionLedgerEntry = {
      ...data,
      id: data.id ?? randomUUID(),
      timestamp: data.timestamp ?? Date.now(),
      createdAt: data.createdAt ?? Date.now(),
      sequenceNumber,
    };

    const result = await this.db.insert(decisionLedger).values(entryToInsert).returning();
    const inserted = result[0];

    if (!inserted) {
      throw new Error('Failed to insert decision ledger entry');
    }

    return inserted;
  }

  /**
   * Retrieve all decision ledger entries for a trip, ordered by sequenceNumber ascending.
   */
  async getEntriesByTrip(tripId: string): Promise<DecisionLedgerEntry[]> {
    return this.db
      .select()
      .from(decisionLedger)
      .where(eq(decisionLedger.tripId, tripId))
      .orderBy(asc(decisionLedger.sequenceNumber))
      .all();
  }

  /**
   * Retrieve the latest decision ledger entry for a trip (highest sequenceNumber).
   */
  async getLatestEntry(tripId: string): Promise<DecisionLedgerEntry | undefined> {
    const result = await this.db
      .select()
      .from(decisionLedger)
      .where(eq(decisionLedger.tripId, tripId))
      .orderBy(desc(decisionLedger.sequenceNumber))
      .limit(1);

    return result[0];
  }

  /**
   * Replay all decisions recorded for a trip in sequential order.
   */
  async replayDecisions(tripId: string): Promise<DecisionLedgerEntry[]> {
    return this.getEntriesByTrip(tripId);
  }
}
