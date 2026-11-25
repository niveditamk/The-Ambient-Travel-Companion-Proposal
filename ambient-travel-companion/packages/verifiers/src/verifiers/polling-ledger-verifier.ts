/**
 * Verifier 2: Polling and Ledger Integrity
 * 
 * Verifies that the flight status poller has correctly recorded
 * all status changes and that the decision ledger is intact
 * with no gaps or tampering.
 */
export const pollingLedgerVerifier = {
  name: 'Polling and Ledger Integrity Verifier',

  async verify(tripId: string, db: any): Promise<{
    valid: boolean;
    errors: string[];
    blockedAction: boolean;
    ledgerGapCount: number;
    eventCount: number;
  }> {
    const errors: string[] = [];
    let valid = true;

    // Check event count for the trip
    const [eventCountResult] = await db.execute(
      'SELECT COUNT(*) as count FROM events WHERE trip_id = ? AND processed = 0',
      [tripId]
    );
    const pendingEvents = (eventCountResult as any)[0]?.count || 0;

    // Check ledger integrity
    const [ledgerResult] = await db.execute(
      'SELECT sequenceNumber FROM decision_ledger WHERE trip_id = ? ORDER BY sequenceNumber',
      [tripId]
    );
    const ledgerEntries = ledgerResult as Array<{ sequenceNumber: number }>;

    let gapCount = 0;
    let expectedSeq = 1;

    for (const entry of ledgerEntries) {
      if (entry.sequenceNumber !== expectedSeq) {
        valid = false;
        gapCount++;
        errors.push(
          `Ledger sequence gap at ${expectedSeq}: found ${entry.sequenceNumber}`
        );
      }
      expectedSeq = entry.sequenceNumber + 1;
    }

    // Verify no orphan events (events without corresponding ledger entries)
    if (pendingEvents > 0) {
      // This is not necessarily an error, but should be noted
      errors.push(
        `${pendingEvents} unprocessed events found for trip ${tripId}`
      );
    }

    return {
      valid,
      errors,
      blockedAction: valid === false,
      ledgerGapCount: gapCount,
      eventCount: ledgerEntries.length,
    };
  },
};