import { EventProcessor } from '../core/event-processor.js';
import { DecisionLedger } from '../core/decision-ledger.js';
import { Event, EventType, EventStatus } from '../core/types.js';

/**
 * Event System Operations
 * 
 * Factory functions for creating events, processing them,
 * and managing the event lifecycle.
 */

export const createEvent = async (
  processor: EventProcessor,
  tripId: string,
  type: EventType,
  payload: any,
  metadata?: any,
  idempotencyKey?: string
) => {
  return await processor.createEvent(tripId, type, payload, metadata, idempotencyKey);
};

export const processEvent = async (
  processor: EventProcessor,
  event: Event
) => {
  return await processor.processEvent(event);
};

export const markEventProcessed = async (
  processor: EventProcessor,
  eventId: string
) => {
  return await processor.updateEventStatus(eventId, EventStatus.COMPLETED);
};

export const replayEvents = async (
  processor: EventProcessor,
  tripId: string,
  fromSequence?: number
) => {
  return await processor.replayEvents(tripId, fromSequence);
};

export const getUnprocessedEvents = async (
  processor: EventProcessor,
  tripId: string
) => {
  return await processor.getUnprocessedEvents(tripId);
};