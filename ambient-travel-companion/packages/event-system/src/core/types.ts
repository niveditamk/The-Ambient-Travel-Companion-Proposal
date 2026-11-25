/**
 * Event Types - Core types for the event system
 */

import { z } from 'zod';

export enum EventType {
  FLIGHT_STATUS = 'FLIGHT_STATUS',
  FLIGHT_DELAY = 'FLIGHT_DELAY',
  MEETING_SCHEDULED = 'MEETING_SCHEDULED',
  MEETING_UPDATED = 'MEETING_UPDATED',
  MEETING_CANCELLED = 'MEETING_CANCELLED',
  TRIP_REGISTERED = 'TRIP_REGISTERED',
  TRIP_UPDATED = 'TRIP_UPDATED',
  TRIP_DISRUPTED = 'TRIP_DISRUPTED',
  RECOVERY_PROPOSED = 'RECOVERY_PROPOSED',
  RECOVERY_EXECUTED = 'RECOVERY_EXECUTED',
  APPROVAL_REQUESTED = 'APPROVAL_REQUESTED',
  APPROVAL_RESPONDED = 'APPROVAL_RESPONDED',
  NOTIFICATION_SENT = 'NOTIFICATION_SENT',
  AGENT_RUN = 'AGENT_RUN',
  MCP_TOOL_CALL = 'MCP_TOOL_CALL',
  MCP_TOOL_RESPONSE = 'MCP_TOOL_RESPONSE',
  SYSTEM_ERROR = 'SYSTEM_ERROR',
  USER_APPROVAL = 'USER_APPROVAL',
}

export enum EventStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  RETRY = 'RETRY',
  DUPLICATE = 'DUPLICATE',
  DEAD_LETTER = 'DEAD_LETTER',
}

export interface EventMetadata {
  source?: string;
  correlationId?: string;
  causationId?: string;
  triggeredBy?: string;
  environment?: 'development' | 'staging' | 'production';
  duplicateOf?: string;
}

export interface EventPayload {
  tripId: string;
  data: any;
  flightLegId?: string;
  meetingId?: string;
  hotelId?: string;
}

export interface Event {
  id: string;
  tripId: string;
  type: EventType;
  status: EventStatus;
  payload: EventPayload;
  metadata: EventMetadata;
  timestamp: number;
  idempotencyKey: string;
  retryCount: number;
  maxRetries: number;
  error?: string;
  deadLetterReason?: string;
}

export interface DecisionLedgerEntry {
  id: string;
  tripId: string;
  sequenceNumber: number;
  decisionId: string;
  timestamp: number;
  agentInputs: any;
  agentOutputs: any;
  probabilityEstimates: any;
  rationale: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  executionStatus: 'PENDING' | 'EXECUTED' | 'REVERSED';
  verificationResults: any;
  createdAt: number;
  completedAt?: number;
}

export interface DuplicatePreventionRecord {
  idempotencyKey: string;
  tripId: string;
  eventType: EventType;
  createdAt: number;
  lastSeenAt: number;
}

/**
 * Event Queue ordering
 * Events for each trip are stored in an ordered queue
 * Processed events maintain sequence for determinism
 */
export enum EventOrder {
  BY_TIMESTAMP = 'TIMESTAMP',
  BY_SEQUENCE = 'SEQUENCE',
  BY_DEPENDENCY = 'DEPENDENCY',
}
