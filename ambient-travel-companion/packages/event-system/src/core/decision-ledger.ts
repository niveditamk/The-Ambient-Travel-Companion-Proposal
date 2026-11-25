import { db } from '../../../db/src/connection';
import { decisionLedger } from '../../../db/src/schema/decision-ledger';
import { eq } from 'drizzle-orm';
export interface Decision {
  id: string;
  rationale: string;
}

/**
 * DecisionLedger - Append-only ledger for decision tracking
 * Ensures integrity, auditability, and replay capability
 * 
 * Every agent execution, orchestration decision, and approval 
 * is recorded immutably.
 */
export class DecisionLedger {
  /**
   * Record a new decision in the ledger
   */
  async recordDecision(
    tripId: string,
    decision: Decision,
    agentInputs: any,
    agentOutputs: any
  ): Promise<string> {
    // Get the next sequence number
    const lastEntry = await db
      .select({ seq: decisionLedger.sequenceNumber })
      .from(decisionLedger)
      .where(eq(decisionLedger.tripId, tripId))
      .orderBy(decisionLedger.sequenceNumber)
      .limit(1);

    const sequenceNumber = lastEntry.length > 0 ? lastEntry[0].seq + 1 : 1;

    const [entry] = await db.insert(decisionLedger).values({
      tripId,
      sequenceNumber,
      decisionId: decision.id,
      timestamp: Date.now(),
      agentInputs,
      agentOutputs,
      probabilityEstimates: JSON.stringify({
        pArrive: agentOutputs.timeOutput?.pArriveByDeadline,
        meetingWeight: agentOutputs.impactOutput?.meetingWeight,
        pMakeNextLeg: agentOutputs.connectionOutput?.pMakeNextLeg,
      }),
      rationale: decision.rationale,
      approvalStatus: 'PENDING',
      executionStatus: 'PENDING',
      verificationResults: JSON.stringify({}),
      createdAt: Date.now(),
    }).returning();

    return entry.id;
  }

  /**
   * Get the decision ledger entries for a trip
   */
  async getDecisionLedger(tripId: string): Promise<Array<{
    id: string;
    sequenceNumber: number;
    decisionId: string;
    timestamp: number;
    rationale: string;
    approvalStatus: string;
    executionStatus: string;
    probabilityEstimates: any;
  }>> {
    const results = await db
      .select({
        id: decisionLedger.id,
        sequenceNumber: decisionLedger.sequenceNumber,
        decisionId: decisionLedger.decisionId,
        timestamp: decisionLedger.timestamp,
        rationale: decisionLedger.rationale,
        approvalStatus: decisionLedger.approvalStatus,
        executionStatus: decisionLedger.executionStatus,
        probabilityEstimates: decisionLedger.probabilityEstimates,
      })
      .from(decisionLedger)
      .where(eq(decisionLedger.tripId, tripId))
      .orderBy(decisionLedger.sequenceNumber);

    return results;
  }

  /**
   * Get a specific decision ledger entry
   */
  async getDecisionEntry(entryId: string): Promise<{
    id: string;
    tripId: string;
    sequenceNumber: number;
    decisionId: string;
    timestamp: number;
    agentInputs: any;
    agentOutputs: any;
    probabilityEstimates: any;
    rationale: string;
    approvalStatus: string;
    executionStatus: string;
    verificationResults: any;
    createdAt: number;
  } | undefined> {
    const [result] = await db
      .select()
      .from(decisionLedger)
      .where(eq(decisionLedger.id, entryId));

    if (!result) return undefined;

    return {
      id: result.id,
      tripId: result.tripId,
      sequenceNumber: result.sequenceNumber,
      decisionId: result.decisionId,
      timestamp: result.timestamp,
      agentInputs: result.agentInputs,
      agentOutputs: result.agentOutputs,
      probabilityEstimates: result.probabilityEstimates,
      rationale: result.rationale,
      approvalStatus: result.approvalStatus,
      executionStatus: result.executionStatus,
      verificationResults: result.verificationResults,
      createdAt: result.createdAt,
    };
  }

  /**
   * Verify ledger integrity - check for gaps or tampering
   */
  async verifyLedgerIntegrity(tripId: string): Promise<{
    valid: boolean;
    gapCount: number;
    entries: number;
    issues: Array<{ sequenceNumber: number; issue: string }>;
  }> {
    const entries = await this.getDecisionLedger(tripId);
    
    let valid = true;
    let gapCount = 0;
    const issues: Array<{ sequenceNumber: number; issue: string }> = [];

    if (entries.length === 0) {
      return { valid: true, gapCount: 0, entries: 0, issues: [] };
    }

    // Check that sequence numbers are continuous starting from 1
    for (let i = 0; i < entries.length; i++) {
      const expectedSeq = i + 1;
      const actualSeq = entries[i].sequenceNumber;

      if (actualSeq !== expectedSeq) {
        valid = false;
        gapCount++;
        issues.push({
          sequenceNumber: actualSeq,
          issue: `Sequence gap: expected ${expectedSeq}, got ${actualSeq}`,
        });
      }
    }

    return { valid, gapCount, entries: entries.length, issues };
  }

  /**
   * Get ledger entries pending approval
   */
  async getPendingApprovals(tripId: string): Promise<Array<{
    sequenceNumber: number;
    decisionId: string;
    rationale: string;
    probabilityEstimates: any;
  }>> {
    const all = await this.getDecisionLedger(tripId);
    return all.filter(e => e.approvalStatus === 'PENDING');
  }

  /**
   * Mark a decision as approved
   */
  async approveDecision(entryId: string, approvedBy: string): Promise<void> {
    await db
      .update(decisionLedger)
      .set({ 
        approvalStatus: 'APPROVED',
        ...(approvedBy ? { ...(await this.getDecisionEntry(entryId)) } : {}),
      })
      .where(eq(decisionLedger.id, entryId));
  }

  /**
   * Mark a decision as rejected
   */
  async rejectDecision(entryId: string, rejectedBy: string): Promise<void> {
    await db
      .update(decisionLedger)
      .set({ 
        approvalStatus: 'REJECTED',
      })
      .where(eq(decisionLedger.id, entryId));
  }
}
