// ============================================================================
// Core Enums for Ambient Travel Companion
// Defined as const objects with TypeScript literal union types
// ============================================================================

export const TripStatus = {
  REGISTERED: 'REGISTERED',
  MONITORING: 'MONITORING',
  DISRUPTED: 'DISRUPTED',
  RECOVERING: 'RECOVERING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type TripStatus = (typeof TripStatus)[keyof typeof TripStatus];

export const FlightStatus = {
  SCHEDULED: 'SCHEDULED',
  BOARDING: 'BOARDING',
  DEPARTED: 'DEPARTED',
  ENROUTE: 'ENROUTE',
  LANDED: 'LANDED',
  CANCELLED: 'CANCELLED',
  DIVERTED: 'DIVERTED',
} as const;
export type FlightStatus = (typeof FlightStatus)[keyof typeof FlightStatus];

export const EventType = {
  FLIGHT_STATUS_CHANGED: 'FLIGHT_STATUS_CHANGED',
  FLIGHT_DELAY_DETECTED: 'FLIGHT_DELAY_DETECTED',
  FLIGHT_CANCELLED: 'FLIGHT_CANCELLED',
  GATE_CHANGED: 'GATE_CHANGED',
  WEATHER_CHANGED: 'WEATHER_CHANGED',
  TRAFFIC_CHANGED: 'TRAFFIC_CHANGED',
  MEETING_AT_RISK: 'MEETING_AT_RISK',
  CONNECTION_AT_RISK: 'CONNECTION_AT_RISK',
  RECOVERY_PROPOSED: 'RECOVERY_PROPOSED',
  USER_APPROVED: 'USER_APPROVED',
  USER_REJECTED: 'USER_REJECTED',
  RECOVERY_EXECUTED: 'RECOVERY_EXECUTED',
  RECOVERY_VERIFIED: 'RECOVERY_VERIFIED',
} as const;
export type EventType = (typeof EventType)[keyof typeof EventType];

export const AgentType = {
  TIME: 'TIME',
  RISK: 'RISK',
  IMPACT: 'IMPACT',
  CONNECTION: 'CONNECTION',
  DECISION_ORCHESTRATOR: 'DECISION_ORCHESTRATOR',
  DISPATCH: 'DISPATCH',
  EXECUTION: 'EXECUTION',
  NOTIFICATION_COMPOSER: 'NOTIFICATION_COMPOSER',
  CALENDAR_NEGOTIATION: 'CALENDAR_NEGOTIATION',
  FLIGHT_RECOVERY: 'FLIGHT_RECOVERY',
  HOTEL_RECOVERY: 'HOTEL_RECOVERY',
  RIDE_RECOVERY: 'RIDE_RECOVERY',
} as const;
export type AgentType = (typeof AgentType)[keyof typeof AgentType];

export const AgentRunStatus = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  TIMEOUT: 'TIMEOUT',
  CANCELLED: 'CANCELLED',
} as const;
export type AgentRunStatus = (typeof AgentRunStatus)[keyof typeof AgentRunStatus];

export const DecisionAction = {
  SILENCE: 'SILENCE',
  HEADS_UP: 'HEADS_UP',
  PROPOSE_RECOVERY: 'PROPOSE_RECOVERY',
  CONNECTION_RECOVERY: 'CONNECTION_RECOVERY',
} as const;
export type DecisionAction = (typeof DecisionAction)[keyof typeof DecisionAction];

export const ApprovalStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  AUTO_APPROVED: 'AUTO_APPROVED',
  EXPIRED: 'EXPIRED',
} as const;
export type ApprovalStatus = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];

export const ExecutionStatus = {
  PENDING: 'PENDING',
  EXECUTING: 'EXECUTING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  ROLLED_BACK: 'ROLLED_BACK',
} as const;
export type ExecutionStatus = (typeof ExecutionStatus)[keyof typeof ExecutionStatus];

export const MeetingImportance = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;
export type MeetingImportance = (typeof MeetingImportance)[keyof typeof MeetingImportance];

export const MeetingFlexibility = {
  RIGID: 'RIGID',
  SOMEWHAT_FLEXIBLE: 'SOMEWHAT_FLEXIBLE',
  FLEXIBLE: 'FLEXIBLE',
} as const;
export type MeetingFlexibility = (typeof MeetingFlexibility)[keyof typeof MeetingFlexibility];

export const NotificationType = {
  TRAVELLER_ALERT: 'TRAVELLER_ALERT',
  ATTENDEE_MESSAGE: 'ATTENDEE_MESSAGE',
  PROVIDER_REQUEST: 'PROVIDER_REQUEST',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const NotificationChannel = {
  SLACK: 'SLACK',
  EMAIL: 'EMAIL',
  SMS: 'SMS',
  IN_APP: 'IN_APP',
} as const;
export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

export const NotificationStatus = {
  PENDING: 'PENDING',
  SENT: 'SENT',
  DELIVERED: 'DELIVERED',
  READ: 'READ',
  FAILED: 'FAILED',
} as const;
export type NotificationStatus = (typeof NotificationStatus)[keyof typeof NotificationStatus];

export const TravellerResponse = {
  CONFIRM_LATE: 'CONFIRM_LATE',
  ASK_LATER: 'ASK_LATER',
  ALL_GOOD: 'ALL_GOOD',
} as const;
export type TravellerResponse = (typeof TravellerResponse)[keyof typeof TravellerResponse];

export const TransportationType = {
  RIDE_HAILING: 'RIDE_HAILING',
  RENTAL: 'RENTAL',
  SHUTTLE: 'SHUTTLE',
  PRIVATE: 'PRIVATE',
} as const;
export type TransportationType = (typeof TransportationType)[keyof typeof TransportationType];

export const TransportationStatus = {
  PENDING: 'PENDING',
  BOOKED: 'BOOKED',
  CONFIRMED: 'CONFIRMED',
  EN_ROUTE: 'EN_ROUTE',
  ARRIVED: 'ARRIVED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type TransportationStatus = (typeof TransportationStatus)[keyof typeof TransportationStatus];

export const RecoveryOptionType = {
  DEFER_30MIN: 'DEFER_30MIN',
  DEFER_LATER_SLOT: 'DEFER_LATER_SLOT',
  DEFER_NEXT_DAY: 'DEFER_NEXT_DAY',
  REBOOK_FLIGHT: 'REBOOK_FLIGHT',
  CANCEL_MEETING: 'CANCEL_MEETING',
  MODIFY_HOTEL: 'MODIFY_HOTEL',
  ADJUST_RIDE: 'ADJUST_RIDE',
} as const;
export type RecoveryOptionType = (typeof RecoveryOptionType)[keyof typeof RecoveryOptionType];

export const RecoveryPlanStatus = {
  PROPOSED: 'PROPOSED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  EXECUTING: 'EXECUTING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;
export type RecoveryPlanStatus = (typeof RecoveryPlanStatus)[keyof typeof RecoveryPlanStatus];

export const VerifierType = {
  MCP_CONTRACT: 'MCP_CONTRACT',
  POLLING_LEDGER: 'POLLING_LEDGER',
  TIME_ARITHMETIC: 'TIME_ARITHMETIC',
  RISK_BOUNDS: 'RISK_BOUNDS',
  IMPACT_GOLDEN_SET: 'IMPACT_GOLDEN_SET',
  CONNECTION_CONSISTENCY: 'CONNECTION_CONSISTENCY',
  ORCHESTRATOR_DECISION: 'ORCHESTRATOR_DECISION',
  NOTIFICATION_QUALITY: 'NOTIFICATION_QUALITY',
  CALENDAR_POSTCONDITION: 'CALENDAR_POSTCONDITION',
  BOOKING_READBACK: 'BOOKING_READBACK',
  RIDE_VERIFICATION: 'RIDE_VERIFICATION',
  HOTEL_VERIFICATION: 'HOTEL_VERIFICATION',
  POST_ARRIVAL_STATE: 'POST_ARRIVAL_STATE',
  E2E_VERIFIER: 'E2E_VERIFIER',
} as const;
export type VerifierType = (typeof VerifierType)[keyof typeof VerifierType];

export const FindingSeverity = {
  INFO: 'INFO',
  WARNING: 'WARNING',
  ERROR: 'ERROR',
  CRITICAL: 'CRITICAL',
} as const;
export type FindingSeverity = (typeof FindingSeverity)[keyof typeof FindingSeverity];
