export declare const TripStatus: {
    readonly REGISTERED: "REGISTERED";
    readonly MONITORING: "MONITORING";
    readonly DISRUPTED: "DISRUPTED";
    readonly RECOVERING: "RECOVERING";
    readonly COMPLETED: "COMPLETED";
    readonly CANCELLED: "CANCELLED";
};
export type TripStatus = (typeof TripStatus)[keyof typeof TripStatus];
export declare const FlightStatus: {
    readonly SCHEDULED: "SCHEDULED";
    readonly BOARDING: "BOARDING";
    readonly DEPARTED: "DEPARTED";
    readonly ENROUTE: "ENROUTE";
    readonly LANDED: "LANDED";
    readonly CANCELLED: "CANCELLED";
    readonly DIVERTED: "DIVERTED";
};
export type FlightStatus = (typeof FlightStatus)[keyof typeof FlightStatus];
export declare const EventType: {
    readonly FLIGHT_STATUS_CHANGED: "FLIGHT_STATUS_CHANGED";
    readonly FLIGHT_DELAY_DETECTED: "FLIGHT_DELAY_DETECTED";
    readonly FLIGHT_CANCELLED: "FLIGHT_CANCELLED";
    readonly GATE_CHANGED: "GATE_CHANGED";
    readonly WEATHER_CHANGED: "WEATHER_CHANGED";
    readonly TRAFFIC_CHANGED: "TRAFFIC_CHANGED";
    readonly MEETING_AT_RISK: "MEETING_AT_RISK";
    readonly CONNECTION_AT_RISK: "CONNECTION_AT_RISK";
    readonly RECOVERY_PROPOSED: "RECOVERY_PROPOSED";
    readonly USER_APPROVED: "USER_APPROVED";
    readonly USER_REJECTED: "USER_REJECTED";
    readonly RECOVERY_EXECUTED: "RECOVERY_EXECUTED";
    readonly RECOVERY_VERIFIED: "RECOVERY_VERIFIED";
};
export type EventType = (typeof EventType)[keyof typeof EventType];
export declare const AgentType: {
    readonly TIME: "TIME";
    readonly RISK: "RISK";
    readonly IMPACT: "IMPACT";
    readonly CONNECTION: "CONNECTION";
};
export type AgentType = (typeof AgentType)[keyof typeof AgentType];
export declare const AgentRunStatus: {
    readonly RUNNING: "RUNNING";
    readonly COMPLETED: "COMPLETED";
    readonly FAILED: "FAILED";
    readonly TIMEOUT: "TIMEOUT";
};
export type AgentRunStatus = (typeof AgentRunStatus)[keyof typeof AgentRunStatus];
export declare const DecisionAction: {
    readonly SILENCE: "SILENCE";
    readonly HEADS_UP: "HEADS_UP";
    readonly PROPOSE_RECOVERY: "PROPOSE_RECOVERY";
    readonly CONNECTION_RECOVERY: "CONNECTION_RECOVERY";
};
export type DecisionAction = (typeof DecisionAction)[keyof typeof DecisionAction];
export declare const ApprovalStatus: {
    readonly PENDING: "PENDING";
    readonly APPROVED: "APPROVED";
    readonly REJECTED: "REJECTED";
    readonly AUTO_APPROVED: "AUTO_APPROVED";
    readonly EXPIRED: "EXPIRED";
};
export type ApprovalStatus = (typeof ApprovalStatus)[keyof typeof ApprovalStatus];
export declare const ExecutionStatus: {
    readonly PENDING: "PENDING";
    readonly EXECUTING: "EXECUTING";
    readonly COMPLETED: "COMPLETED";
    readonly FAILED: "FAILED";
    readonly ROLLED_BACK: "ROLLED_BACK";
};
export type ExecutionStatus = (typeof ExecutionStatus)[keyof typeof ExecutionStatus];
export declare const MeetingImportance: {
    readonly LOW: "LOW";
    readonly MEDIUM: "MEDIUM";
    readonly HIGH: "HIGH";
    readonly CRITICAL: "CRITICAL";
};
export type MeetingImportance = (typeof MeetingImportance)[keyof typeof MeetingImportance];
export declare const MeetingFlexibility: {
    readonly RIGID: "RIGID";
    readonly SOMEWHAT_FLEXIBLE: "SOMEWHAT_FLEXIBLE";
    readonly FLEXIBLE: "FLEXIBLE";
};
export type MeetingFlexibility = (typeof MeetingFlexibility)[keyof typeof MeetingFlexibility];
export declare const NotificationType: {
    readonly TRAVELLER_ALERT: "TRAVELLER_ALERT";
    readonly ATTENDEE_MESSAGE: "ATTENDEE_MESSAGE";
    readonly PROVIDER_REQUEST: "PROVIDER_REQUEST";
};
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];
export declare const NotificationChannel: {
    readonly SLACK: "SLACK";
    readonly EMAIL: "EMAIL";
    readonly SMS: "SMS";
    readonly IN_APP: "IN_APP";
};
export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];
export declare const NotificationStatus: {
    readonly PENDING: "PENDING";
    readonly SENT: "SENT";
    readonly DELIVERED: "DELIVERED";
    readonly READ: "READ";
    readonly FAILED: "FAILED";
};
export type NotificationStatus = (typeof NotificationStatus)[keyof typeof NotificationStatus];
export declare const TravellerResponse: {
    readonly CONFIRM_LATE: "CONFIRM_LATE";
    readonly ASK_LATER: "ASK_LATER";
    readonly ALL_GOOD: "ALL_GOOD";
};
export type TravellerResponse = (typeof TravellerResponse)[keyof typeof TravellerResponse];
export declare const TransportationType: {
    readonly RIDE_HAILING: "RIDE_HAILING";
    readonly RENTAL: "RENTAL";
    readonly SHUTTLE: "SHUTTLE";
    readonly PRIVATE: "PRIVATE";
};
export type TransportationType = (typeof TransportationType)[keyof typeof TransportationType];
export declare const TransportationStatus: {
    readonly PENDING: "PENDING";
    readonly BOOKED: "BOOKED";
    readonly CONFIRMED: "CONFIRMED";
    readonly EN_ROUTE: "EN_ROUTE";
    readonly ARRIVED: "ARRIVED";
    readonly COMPLETED: "COMPLETED";
    readonly CANCELLED: "CANCELLED";
};
export type TransportationStatus = (typeof TransportationStatus)[keyof typeof TransportationStatus];
export declare const RecoveryOptionType: {
    readonly DEFER_30MIN: "DEFER_30MIN";
    readonly DEFER_LATER_SLOT: "DEFER_LATER_SLOT";
    readonly DEFER_NEXT_DAY: "DEFER_NEXT_DAY";
    readonly REBOOK_FLIGHT: "REBOOK_FLIGHT";
    readonly CANCEL_MEETING: "CANCEL_MEETING";
    readonly MODIFY_HOTEL: "MODIFY_HOTEL";
    readonly ADJUST_RIDE: "ADJUST_RIDE";
};
export type RecoveryOptionType = (typeof RecoveryOptionType)[keyof typeof RecoveryOptionType];
export declare const RecoveryPlanStatus: {
    readonly PROPOSED: "PROPOSED";
    readonly APPROVED: "APPROVED";
    readonly REJECTED: "REJECTED";
    readonly EXECUTING: "EXECUTING";
    readonly COMPLETED: "COMPLETED";
    readonly FAILED: "FAILED";
};
export type RecoveryPlanStatus = (typeof RecoveryPlanStatus)[keyof typeof RecoveryPlanStatus];
export declare const VerifierType: {
    readonly MCP_CONTRACT: "MCP_CONTRACT";
    readonly POLLING_LEDGER: "POLLING_LEDGER";
    readonly TIME_ARITHMETIC: "TIME_ARITHMETIC";
    readonly RISK_BOUNDS: "RISK_BOUNDS";
    readonly IMPACT_GOLDEN_SET: "IMPACT_GOLDEN_SET";
    readonly CONNECTION_CONSISTENCY: "CONNECTION_CONSISTENCY";
    readonly ORCHESTRATOR_DECISION: "ORCHESTRATOR_DECISION";
    readonly NOTIFICATION_QUALITY: "NOTIFICATION_QUALITY";
    readonly CALENDAR_POSTCONDITION: "CALENDAR_POSTCONDITION";
    readonly BOOKING_READBACK: "BOOKING_READBACK";
    readonly RIDE_VERIFICATION: "RIDE_VERIFICATION";
    readonly HOTEL_VERIFICATION: "HOTEL_VERIFICATION";
    readonly POST_ARRIVAL_STATE: "POST_ARRIVAL_STATE";
    readonly E2E_VERIFIER: "E2E_VERIFIER";
};
export type VerifierType = (typeof VerifierType)[keyof typeof VerifierType];
export declare const FindingSeverity: {
    readonly INFO: "INFO";
    readonly WARNING: "WARNING";
    readonly ERROR: "ERROR";
    readonly CRITICAL: "CRITICAL";
};
export type FindingSeverity = (typeof FindingSeverity)[keyof typeof FindingSeverity];
//# sourceMappingURL=enums.d.ts.map