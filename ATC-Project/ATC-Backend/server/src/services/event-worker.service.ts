import { and, asc, desc, eq, inArray, lte, or } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import { events, flightLegs, trips } from '../db/schema.js';
import { startHybridWorkflow } from './hybrid-workflow.service.js';
import { recordAuditEntry, recordSecurityEvent } from './security.service.js';
import { runTripVerifications } from './verification.service.js';
import { broadcastEvent } from '../sse/flight-events.js';

export interface EnqueueEventInput {
  tripId: string;
  type: string;
  data: Record<string, unknown>;
  idempotencyKey?: string;
  maxRetries?: number;
}

export async function enqueueEvent(
  db: DrizzleDB,
  input: EnqueueEventInput,
): Promise<{ duplicate: boolean; event: typeof events.$inferSelect }> {
  if (input.idempotencyKey) {
    const existing = await db
      .select()
      .from(events)
      .where(eq(events.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (existing.length > 0) {
      return { duplicate: true, event: existing[0]! };
    }
  }

  const tripEvents = await db
    .select({ sequenceNumber: events.sequenceNumber })
    .from(events)
    .where(eq(events.tripId, input.tripId))
    .orderBy(desc(events.sequenceNumber))
    .limit(1);

  const nextSeq = (tripEvents[0]?.sequenceNumber ?? 0) + 1;
  const eventId = `evt-${nanoid(12)}`;
  const [created] = await db
    .insert(events)
    .values({
      id: eventId,
      tripId: input.tripId,
      type: input.type,
      data: JSON.stringify(input.data),
      sequenceNumber: nextSeq,
      status: 'PENDING',
      retryCount: 0,
      maxRetries: input.maxRetries ?? 3,
      processed: 0,
      idempotencyKey: input.idempotencyKey ?? null,
      createdAt: Date.now(),
    })
    .returning();

  broadcastEvent('new-event', {
    id: eventId,
    tripId: input.tripId,
    type: input.type,
    sequenceNumber: nextSeq,
    data: input.data,
  });

  return { duplicate: false, event: created! };
}

export type EventProcessorHook = (event: typeof events.$inferSelect) => Promise<void>;

/**
 * Persistent Ordered Event Worker:
 * Processes persisted disruption events in strict per-trip sequence order,
 * drives Google ADK -> Decision Engine -> Hybrid Workflow -> Execution -> Verification -> Audit Ledger,
 * and supports restart recovery, exponential retries, and Dead-Letter Queue (DLQ).
 */
export class PersistentEventWorker {
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly processingTrips = new Set<string>();
  private running = false;
  private draining: Promise<void> | null = null;
  private customTestHook: EventProcessorHook | null = null;

  constructor(
    private readonly db: DrizzleDB,
    private readonly pollMs = 1500,
  ) {}

  setTestHook(hook: EventProcessorHook | null) {
    this.customTestHook = hook;
  }

  /**
   * Recover any events left in PROCESSING state from a prior server crash/restart.
   */
  async recoverOnStartup(): Promise<number> {
    // Reconcile any legacy already-processed rows that defaulted to PENDING status
    await this.db
      .update(events)
      .set({ status: 'COMPLETED' })
      .where(and(eq(events.processed, 1), eq(events.status, 'PENDING')));

    const stuck = await this.db
      .select()
      .from(events)
      .where(eq(events.status, 'PROCESSING'));
    if (stuck.length === 0) return 0;

    await this.db
      .update(events)
      .set({ status: 'PENDING', nextRetryAt: Date.now() })
      .where(eq(events.status, 'PROCESSING'));

    await recordAuditEntry(this.db, {
      entityType: 'EVENT_WORKER',
      entityId: 'startup-recovery',
      action: 'WORKER_RESTART_RECOVERY',
      actorId: 'SYSTEM',
      actorType: 'SYSTEM',
      after: { recoveredEventIds: stuck.map((e) => e.id) },
    });

    return stuck.length;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => {
      void this.processPendingBatch();
    }, this.pollMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  trigger(): void {
    if (!this.running) return;
    setImmediate(() => {
      void this.processPendingBatch();
    });
  }

  async drain(tripId?: string): Promise<void> {
    if (this.draining) return this.draining;
    this.draining = (async () => {
      let loops = 0;
      while (loops < 50) {
        loops += 1;
        const processed = await this.processPendingBatch(tripId);
        if (processed === 0) break;
      }
    })();
    try {
      await this.draining;
    } finally {
      this.draining = null;
    }
  }

  async processPendingBatch(tripId?: string): Promise<number> {
    const now = Date.now();
    const runnableCond = or(
      eq(events.status, 'PENDING'),
      and(eq(events.status, 'RETRYING'), lte(events.nextRetryAt, now)),
    );
    const candidates = await this.db
      .select()
      .from(events)
      .where(tripId ? and(eq(events.tripId, tripId), runnableCond) : runnableCond)
      .orderBy(asc(events.sequenceNumber), asc(events.createdAt))
      .limit(500);

    if (candidates.length === 0) return 0;

    // Pick at most ONE earliest runnable event per trip to guarantee strict per-trip ordering
    const firstByTrip = new Map<string, typeof events.$inferSelect>();
    for (const evt of candidates) {
      if (!firstByTrip.has(evt.tripId) && !this.processingTrips.has(evt.tripId)) {
        // Ensure no earlier sequence number for this trip is still unfinished (e.g. RETRYING in future)
        const earlierUnfinished = await this.db
          .select({ id: events.id, sequenceNumber: events.sequenceNumber })
          .from(events)
          .where(
            and(
              eq(events.tripId, evt.tripId),
              inArray(events.status, ['PENDING', 'PROCESSING', 'RETRYING']),
            ),
          )
          .orderBy(asc(events.sequenceNumber), asc(events.createdAt))
          .limit(1);

        if (earlierUnfinished[0] && earlierUnfinished[0].id === evt.id) {
          firstByTrip.set(evt.tripId, evt);
        }
      }
    }

    let handled = 0;
    await Promise.all(
      Array.from(firstByTrip.values()).map(async (evt) => {
        if (this.processingTrips.has(evt.tripId)) return;
        this.processingTrips.add(evt.tripId);
        try {
          await this.processSingleEvent(evt);
          handled += 1;
        } finally {
          this.processingTrips.delete(evt.tripId);
        }
      }),
    );

    return handled;
  }

  private async processSingleEvent(evt: typeof events.$inferSelect): Promise<void> {
    await this.db
      .update(events)
      .set({ status: 'PROCESSING' })
      .where(eq(events.id, evt.id));

    try {
      if (this.customTestHook) {
        await this.customTestHook(evt);
      }

      const payload = JSON.parse(evt.data || '{}') as Record<string, unknown>;
      const [trip] = await this.db.select().from(trips).where(eq(trips.id, evt.tripId)).limit(1);
      if (!trip) {
        throw new Error(`Trip ${evt.tripId} not found for event ${evt.id}`);
      }

      // Sync leg delay/status if event provides updated flight telemetry
      const legId = typeof payload.legId === 'string' ? payload.legId : undefined;
      const newDelay =
        typeof payload.newDelay === 'number'
          ? payload.newDelay
          : typeof payload.delayMinutes === 'number'
          ? payload.delayMinutes
          : undefined;
      const newFlightStatus =
        evt.type === 'FLIGHT_CANCELLED'
          ? 'CANCELLED'
          : typeof payload.status === 'string'
          ? payload.status
          : undefined;

      if (legId && (newDelay !== undefined || newFlightStatus !== undefined)) {
        await this.db
          .update(flightLegs)
          .set({
            ...(newDelay !== undefined ? { delayMinutes: newDelay } : {}),
            ...(newFlightStatus !== undefined ? { status: newFlightStatus } : {}),
            updatedAt: Date.now(),
          })
          .where(eq(flightLegs.id, legId));
      }

      let workflowInstanceId: string | null = null;
      const triggerTypes = new Set([
        'FLIGHT_DELAY_DETECTED',
        'FLIGHT_CANCELLED',
        'FLIGHT_STATUS_CHANGED',
        'MEETING_AT_RISK',
        'CONNECTION_AT_RISK',
        'WEATHER_CHANGED',
        'TRAFFIC_CHANGED',
      ]);

      if (triggerTypes.has(evt.type)) {
        const wfRes = await startHybridWorkflow(this.db, {
          tripId: evt.tripId,
          existingEventId: evt.id,
          eventType: evt.type,
          delayMinutesOverride: newDelay,
          idempotencyKey: `evt-wf-${evt.id}`,
          actorId: 'EVENT_WORKER',
          actorName: 'Persistent Event Worker',
          actorRole: 'SYSTEM',
        });
        workflowInstanceId = wfRes.workflow.id;

        // Run all 14 independent verifiers automatically after workflow evaluation/execution
        await runTripVerifications(this.db, evt.tripId);
      }

      const completedAt = Date.now();
      await this.db
        .update(events)
        .set({
          status: 'COMPLETED',
          processed: 1,
          processedAt: completedAt,
          workflowInstanceId,
          lastError: null,
        })
        .where(eq(events.id, evt.id));

      await recordAuditEntry(this.db, {
        tripId: evt.tripId,
        workflowInstanceId,
        entityType: 'EVENT',
        entityId: evt.id,
        action: 'EVENT_PROCESSED',
        actorId: 'EVENT_WORKER',
        actorType: 'SYSTEM',
        after: { type: evt.type, sequenceNumber: evt.sequenceNumber, workflowInstanceId },
      });

      broadcastEvent('event-processed', {
        id: evt.id,
        tripId: evt.tripId,
        type: evt.type,
        sequenceNumber: evt.sequenceNumber,
        workflowInstanceId,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const nextRetryCount = (evt.retryCount ?? 0) + 1;
      const maxRetries = evt.maxRetries ?? 3;

      if (nextRetryCount >= maxRetries) {
        await this.db
          .update(events)
          .set({
            status: 'FAILED_DLQ',
            retryCount: nextRetryCount,
            lastError: msg,
          })
          .where(eq(events.id, evt.id));

        await recordSecurityEvent(this.db, {
          eventType: 'EVENT_DLQ_EXHAUSTED',
          severity: 'HIGH',
          actorId: 'EVENT_WORKER',
          endpoint: 'event-worker',
          resourceId: evt.id,
          blocked: false,
          details: { tripId: evt.tripId, type: evt.type, retryCount: nextRetryCount, error: msg },
        });
      } else {
        const backoffMs = Math.min(30_000, 250 * Math.pow(2, nextRetryCount - 1));
        await this.db
          .update(events)
          .set({
            status: 'RETRYING',
            retryCount: nextRetryCount,
            nextRetryAt: Date.now() + backoffMs,
            lastError: msg,
          })
          .where(eq(events.id, evt.id));
      }
    }
  }
}
