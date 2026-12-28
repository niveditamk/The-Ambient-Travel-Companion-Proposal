/**
 * Event System - Event-driven intelligence for ATC
 * 
 * Per-trip ordered event queue
 * Event processing workers
 * Duplicate-event prevention
 * Retry mechanisms
 * Dead-letter handling
 * Append-only decision ledger
 * Event replay
 */

export { 
  EventProcessor 
} from './core/event-processor.js';
export { 
  createEvent, 
  processEvent, 
  markEventProcessed, 
  replayEvents 
} from './operations/index.js';
export { 
  Event, 
  EventType, 
  EventStatus 
} from './core/types.js';
export { 
  DecisionLedger 
} from './core/decision-ledger.js';