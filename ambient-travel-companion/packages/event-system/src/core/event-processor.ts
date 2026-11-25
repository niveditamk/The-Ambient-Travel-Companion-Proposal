import { Event, EventType, EventStatus, EventMetadata, EventPayload, DecisionLedgerEntry, DuplicatePreventionRecord } from './types.js';
import { db } from '../../../db/src/connection';
import { events } from '../../../db/src/schema/events';
import { decisionLedger } from '../../../db/src/schema/decision-ledger';
import { and, eq } from 'drizzle-orm';

/**
 * EventProcessor - Processes events from the per-trip ordered queue
 * Handles duplicate prevention, retry mechanisms, and dead-letter handling
 */
export class EventProcessor {
  private maxRetries = 3;
  private retryDelayMs = 5000; // 5 seconds

  /**
   * Create a new event with idempotency prevention
   */
  async createEvent(
    tripId: string,
    type: EventType,
    payload: EventPayload,
    metadata: EventMetadata = {},
    idempotencyKey?: string
  ): Promise<Event> {
    const id = `event-${tripId}-${type}-${Date.now()}`;
    const key = idempotencyKey || `evt-${id}`;

    // Check for duplicate using idempotency key
    const existing = await this.getEventByIdempotencyKey(key);
    if (existing) {
      // Return existing event with DUPLICATE status
      return {
        id: existing.id,
        tripId,
        type,
        status: EventStatus.DUPLICATE,
        payload,
        metadata: { ...metadata, duplicateOf: existing.id },
        timestamp: Date.now(),
        idempotencyKey: key,
        retryCount: 0,
        maxRetries: this.maxRetries,
      };
    }

    const event: Event = {
      id,
      tripId,
      type,
      status: EventStatus.PENDING,
      payload,
      metadata,
      timestamp: Date.now(),
      idempotencyKey: key,
      retryCount: 0,
      maxRetries: this.maxRetries,
    };

    // Insert into database
    await db.insert(events).values({
      id,
      tripId,
      type,
      status: 0 /* PENDING */,
      timestamp: Date.now(),
      data: JSON.stringify(payload),
      idempotencyKey: key,
      processed: 0,
    });

    return event;
  }

  /**
   * Get event by idempotency key (duplicate prevention)
   */
  private async getEventByIdempotencyKey(key: string): Promise<Event | undefined> {
    // In production, query the events table by idempotencyKey
    // For now, check in-memory or via database
    const [result] = await db
      .select()
      .from(events)
      .where(eq(events.idempotencyKey, key))
      .limit(1);

    if (!result) return undefined;

    return {
      id: result.id,
      tripId: result.tripId,
      type: result.type as EventType,
      status: result.processed ? EventStatus.COMPLETED : EventStatus.PENDING,
      payload: JSON.parse(result.data || '{}'),
      metadata: {},
      timestamp: result.timestamp,
      idempotencyKey: result.idempotencyKey,
      retryCount: 0,
      maxRetries: this.maxRetries,
    };
  }

  /**
   * Process an event from the queue
   */
  async processEvent(event: Event): Promise<{
    success: boolean;
    status: EventStatus;
    verification?: any;
    error?: string;
  }> {
    // Update status to PROCESSING
    await this.updateEventStatus(event.id, EventStatus.PROCESSING);

    try {
      // Execute event-specific handling
      const result = await this.handleEventByType(event);

      if (result.success) {
        // Mark as completed
        await this.updateEventStatus(event.id, EventStatus.COMPLETED);

        // Record in decision ledger
        await this.recordInDecisionLedger(event, result.data);

        return {
          success: true,
          status: EventStatus.COMPLETED,
          verification: result.data,
        };
      } else {
        // Handle failure - retry or dead-letter
        return this.handleEventFailure(event, result.error);
      }
    } catch (err: any) {
      return this.handleEventFailure(event, err.message);
    }
  }

  /**
   * Handle event by type - dispatch to appropriate handler
   */
  private async handleEventByType(event: Event): Promise<{ success: boolean; data?: any; error?: string }> {
    switch (event.type) {
      case EventType.FLIGHT_STATUS:
        return this.handleFlightStatusEvent(event.payload);
      case EventType.FLIGHT_DELAY:
        return this.handleFlightDelayEvent(event.payload);
      case EventType.TRIP_DISRUPTED:
        return this.handleTripDisruptedEvent(event.payload);
      case EventType.APPROVAL_REQUESTED:
        return this.handleApprovalRequestedEvent(event.payload);
      case EventType.AGENT_RUN:
        return this.handleAgentRunEvent(event.payload);
      case EventType.MCP_TOOL_RESPONSE:
        return this.handleMcpToolResponseEvent(event.payload);
      default:
        return { success: true, data: { message: 'Event handled', eventType: event.type } };
    }
  }

  /**
   * Handle flight status event
   */
  private async handleFlightStatusEvent(payload: EventPayload): Promise<{ success: boolean; data?: any; error?: string }> {
    // In production, this would update flight status in DB
    // and trigger the orchestration pipeline
    return { success: true, data: { flightUpdated: true } };
  }

  /**
   * Handle flight delay event
   */
  private async handleFlightDelayEvent(payload: EventPayload): Promise<{ success: boolean; data?: any; error?: string }> {
    // Trigger agent execution when delay detected
    return { success: true, data: { delayProcessed: true } };
  }

  /**
   * Handle trip disrupted event
   */
  private async handleTripDisruptedEvent(payload: EventPayload): Promise<{ success: boolean; data?: any; error?: string }> {
    // Trigger full recovery pipeline
    return { success: true, data: { recoveryInitiated: true } };
  }

  /**
   * Handle approval requested event
   */
  private async handleApprovalRequestedEvent(payload: EventPayload): Promise<{ success: boolean; data?: any; error?: string }> {
    // Process approval flow
    return { success: true, data: { approvalProcessed: true } };
  }

  /**
   * Handle agent run event
   */
  private async handleAgentRunEvent(payload: EventPayload): Promise<{ success: boolean; data?: any; error?: string }> {
    // Process agent execution results
    return { success: true, data: { agentCompleted: true } };
  }

  /**
   * Handle MCP tool response event
   */
  private async handleMcpToolResponseEvent(payload: EventPayload): Promise<{ success: boolean; data?: any; error?: string }> {
    // Process MCP tool response, update state
    return { success: true, data: { mcpResponseProcessed: true } };
  }

  /**
   * Update event status in database
   */
  async updateEventStatus(eventId: string, status: EventStatus): Promise<void> {
    const statusNum = status === EventStatus.COMPLETED ? 1 : 
                      status === EventStatus.FAILED ? 2 : 
                      status === EventStatus.DEAD_LETTER ? 3 : 0;
    
    await db
      .update(events)
      .set({ 
        processed: statusNum,
        ...(status === EventStatus.COMPLETED ? { processedAt: Date.now() } : {}),
      })
      .where(eq(events.id, eventId));
  }

  /**
   * Record event in decision ledger
   */
  private async recordInDecisionLedger(event: Event, data: any): Promise<void> {
    // Insert decision ledger entry
    await db.insert(decisionLedger).values({
      id: `ledger-${event.id}`,
      tripId: event.tripId,
      sequenceNumber: 0, // Would be calculated based on existing entries
      decisionId: event.id,
      timestamp: event.timestamp,
      agentInputs: JSON.stringify({ eventType: event.type }),
      agentOutputs: JSON.stringify(data),
      probabilityEstimates: JSON.stringify({}),
      rationale: `Event ${event.type} processed`,
      approvalStatus: 'PENDING',
      executionStatus: 'PENDING',
      verificationResults: JSON.stringify({}),
      createdAt: event.timestamp,
    });
  }

  /**
   * Handle event failure - retry or dead-letter
   */
  private async handleEventFailure(event: Event, error: string): Promise<{
    success: boolean;
    status: EventStatus;
    error: string;
  }> {
    const newRetryCount = event.retryCount + 1;

    if (newRetryCount >= event.maxRetries) {
      // Max retries exceeded - send to dead-letter
      await this.sendToDeadLetter(event, error);
      await this.updateEventStatus(event.id, EventStatus.DEAD_LETTER);

      return {
        success: false,
        status: EventStatus.DEAD_LETTER,
        error: `Max retries (${event.maxRetries}) exceeded: ${error}`,
      };
    }

    // Retry - update status and retry count
    await this.updateEventStatus(event.id, EventStatus.RETRY);
    // In production, would re-queue the event

    return {
      success: false,
      status: EventStatus.RETRY,
      error: `Retry ${newRetryCount}/${event.maxRetries}: ${error}`,
    };
  }

  /**
   * Send event to dead-letter queue
   */
  private async sendToDeadLetter(event: Event, error: string): Promise<void> {
    await db
      .update(events)
      .set({ 
        error,
        deadLetterReason: error,
        processed: 3 /* DEAD_LETTER */,
      })
      .where(eq(events.id, event.id));
  }

  /**
   * Replay events for a trip
   */
  async replayEvents(tripId: string, fromSequence?: number): Promise<Event[]> {
    const records = await db
      .select()
      .from(events)
      .where(eq(events.tripId, tripId));

    return records
      .filter((e: any) => !fromSequence || e.sequenceNumber >= fromSequence)
      .map((e: any) => ({
        id: e.id,
        tripId: e.tripId,
        type: e.type as EventType,
        status: e.processed ? EventStatus.COMPLETED : EventStatus.PENDING,
        payload: JSON.parse(e.data || '{}'),
        metadata: {},
        timestamp: e.timestamp,
        idempotencyKey: e.idempotencyKey,
        retryCount: 0,
        maxRetries: this.maxRetries,
      }));
  }

  /**
   * Get unprocessed events for a trip
   */
  async getUnprocessedEvents(tripId: string): Promise<Event[]> {
    const results = await db
      .select()
      .from(events)
      .where(and(
        eq(events.tripId, tripId),
        eq(events.processed, 0 /* PENDING */)
      ));

    return results.map((e: any) => ({
      id: e.id,
      tripId: e.tripId,
      type: e.type as EventType,
      status: e.processed ? EventStatus.COMPLETED : EventStatus.PENDING,
      payload: JSON.parse(e.data || '{}'),
      metadata: {},
      timestamp: e.timestamp,
      idempotencyKey: e.idempotencyKey,
      retryCount: 0,
      maxRetries: this.maxRetries,
    }));
  }
}
