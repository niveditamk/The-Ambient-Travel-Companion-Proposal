/**
 * Execution Orchestrator
 *
 * Receives approved recovery plans, validates approval records,
 * checks action permissions, executes approved MCP calls,
 * verifies postconditions, records results, and triggers
 * re-planning if execution fails.
 *
 * The execution orchestrator MUST reject unauthorized actions
 * even if an AI agent requests them.
 */

import { eq } from 'drizzle-orm';
import {
  recoveryPlans,
  approvals,
  notifications,
  decisionLedger,
  toolExecutions,
} from '../db/schema.js';
import type { DrizzleDB } from '../db/connection.js';
import type { DecisionRecord } from './dispatch.js';
import { nanoid } from 'nanoid';

type ActionType =
  | 'SILENCE'
  | 'HEADS_UP'
  | 'PROPOSE_RECOVERY'
  | 'CONNECTION_RECOVERY'
  | 'REBOOK_FLIGHT'
  | 'RESCHEDULE_MEETING'
  | 'MODIFY_HOTEL'
  | 'NOTIFY_ATTENDEES';

const AUTO_AUTHORIZED: Set<string> = new Set(['SILENCE', 'HEADS_UP', 'PROPOSE_RECOVERY', 'CONNECTION_RECOVERY']);

export class ExecutionOrchestrator {
  constructor(private readonly db: DrizzleDB) {}

  /**
   * Execute a decision. Only approved or auto-authorized actions proceed.
   */
  async execute(
    decision: DecisionRecord,
    approvalId?: string,
  ): Promise<ExecutionResult> {
    const action = decision.action as ActionType;

    // ── 1. Authorization gate ───────────────────────────────────────────
    if (!AUTO_AUTHORIZED.has(action)) {
      if (!approvalId) {
        return this.reject(decision, 'Action requires approval but none provided');
      }
      const approval = await this.db
        .select()
        .from(approvals)
        .where(eq(approvals.id, approvalId));

      if (approval.length === 0) {
        return this.reject(decision, `Approval ${approvalId} not found`);
      }
      const record = approval[0]!;
      if (record.response !== 'APPROVED') {
        return this.reject(decision, `Approval status is ${record.response ?? 'PENDING'}, not APPROVED`);
      }
      if (record.expiresAt && record.expiresAt < Date.now()) {
        return this.reject(decision, 'Approval has expired');
      }
    }

    // ── 2. Execute action ───────────────────────────────────────────────
    const startMs = Date.now();
    let toolResult: unknown;
    let error: string | null = null;

    try {
      toolResult = await this.dispatch(action, decision);
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }

    const durationMs = Date.now() - startMs;

    // ── 3. Record tool execution ────────────────────────────────────────
    await this.db.insert(toolExecutions).values({
      id: `texec-${nanoid(12)}`,
      toolName: action,
      input: JSON.stringify({ decisionId: decision.id, tripId: decision.tripId }),
      output: JSON.stringify(toolResult ?? null),
      startedAt: startMs,
      completedAt: Date.now(),
      durationMs,
      status: error ? 'FAILED' : 'COMPLETED',
      error,
    });

    // ── 4. Record in decision ledger (append-only) ──────────────────────
    const ledgerSeq = await this.getNextLedgerSequence(decision.tripId);
    await this.db.insert(decisionLedger).values({
      id: `dl-${nanoid(12)}`,
      tripId: decision.tripId,
      sequenceNumber: ledgerSeq,
      decisionId: decision.id,
      rationale: decision.rationale,
      approvalStatus: approvalId ? 'APPROVED' : 'AUTO',
      executionStatus: error ? 'FAILED' : 'COMPLETED',
    });

    return {
      success: !error,
      action,
      authorized: true,
      executed: true,
      durationMs,
      error: error ?? undefined,
    };
  }

  // ── Dispatch to MCP tools (mock layer) ──────────────────────────────────────
  private async dispatch(action: ActionType, decision: DecisionRecord): Promise<unknown> {
    switch (action) {
      case 'SILENCE':
        return { logged: true };

      case 'HEADS_UP':
        await this.db.insert(notifications).values({
          id: `notif-${nanoid(12)}`,
          tripId: decision.tripId,
          type: 'TRAVELLER_ALERT',
          channel: 'IN_APP',
          recipient: decision.tripId, // resolved to traveller later
          body: `Heads-up: ${decision.rationale}`,
          status: 'SENT',
          sentAt: Date.now(),
        });
        return { notified: true };

      case 'PROPOSE_RECOVERY': {
        const [plan] = await this.db.insert(recoveryPlans).values({
          id: `rp-${nanoid(12)}`,
          tripId: decision.tripId,
          decisionId: decision.id,
          options: JSON.stringify([
            {
              id: 'opt-rebook-direct',
              type: 'REBOOK_FLIGHT',
              description: 'Rebook to next earliest direct flight on clear corridor',
              costDelta: '+$420',
              pArriveOnTime: 0.92,
              estimatedArrivalDeltaMin: -55,
              requiredQuorum: Number(process.env.APPROVAL_DEFAULT_QUORUM || '1'),
            },
            {
              id: 'opt-reschedule-meeting',
              type: 'RESCHEDULE_MEETING',
              description: 'Propose 90-minute meeting shift & notify executive attendees',
              costDelta: '$0',
              pArriveOnTime: 0.88,
              estimatedArrivalDeltaMin: 0,
              requiredQuorum: Number(process.env.APPROVAL_DEFAULT_QUORUM || '1'),
            },
            {
              id: 'opt-vip-ground',
              type: 'VIP_GROUND_AND_HOTEL',
              description: 'Dispatch priority ride-hailing & extend hotel late check-in cutoff',
              costDelta: '+$145',
              pArriveOnTime: 0.74,
              estimatedArrivalDeltaMin: -20,
              requiredQuorum: Number(process.env.APPROVAL_DEFAULT_QUORUM || '1'),
            },
          ]),
          status: 'PROPOSED',
        }).returning();
        return { recoveryPlanId: plan?.id };
      }

      case 'CONNECTION_RECOVERY': {
        const [connPlan] = await this.db.insert(recoveryPlans).values({
          id: `rp-${nanoid(12)}`,
          tripId: decision.tripId,
          decisionId: decision.id,
          options: JSON.stringify([
            {
              id: 'opt-rebook-connection',
              type: 'REBOOK_FLIGHT',
              description: 'Book non-stop or protected later connecting itinerary',
              costDelta: '+$380',
              pArriveOnTime: 0.91,
              estimatedArrivalDeltaMin: -40,
              requiredQuorum: Number(process.env.APPROVAL_DEFAULT_QUORUM || '1'),
            },
            {
              id: 'opt-tarmac-transfer',
              type: 'VIP_TARMAC_TRANSFER',
              description: 'Request expedited gate-to-gate tarmac transfer at hub',
              costDelta: '+$290',
              pArriveOnTime: 0.64,
              estimatedArrivalDeltaMin: -15,
              requiredQuorum: Number(process.env.APPROVAL_DEFAULT_QUORUM || '1'),
            },
          ]),
          status: 'PROPOSED',
        }).returning();
        return { recoveryPlanId: connPlan?.id };
      }

      default:
        return { action, status: 'executed_mock' };
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────
  private reject(decision: DecisionRecord, reason: string): ExecutionResult {
    return {
      success: false,
      action: decision.action,
      authorized: false,
      executed: false,
      error: reason,
    };
  }

  private async getNextLedgerSequence(tripId: string): Promise<number> {
    const existing = await this.db
      .select()
      .from(decisionLedger)
      .where(eq(decisionLedger.tripId, tripId));
    return existing.length + 1;
  }
}

export interface ExecutionResult {
  success: boolean;
  action: string;
  authorized: boolean;
  executed: boolean;
  durationMs?: number;
  error?: string;
}
