import type { Meeting, Attendee } from './meeting.js';
/** Type of AI agent in the ATC system. */
export declare enum AgentType {
    TIME = "TIME",
    RISK = "RISK",
    IMPACT = "IMPACT",
    CONNECTION = "CONNECTION"
}
/** Execution status of an agent run. */
export declare enum AgentRunStatus {
    RUNNING = "RUNNING",
    COMPLETED = "COMPLETED",
    FAILED = "FAILED",
    TIMEOUT = "TIMEOUT"
}
/** Input to the Time Agent. */
export interface TimeAgentInput {
    estimatedArrival: string;
    remainingFlightMinutes: number;
    terminalClearanceMinutes: number;
    rideWaitMinutes: number;
    trafficMinutes: number;
    meetingDeadline: string;
    isDomestic: boolean;
}
/** Output from the Time Agent: arrival-probability distribution. */
export interface TimeAgentOutput {
    pArriveByDeadline: number;
    medianArrival: string;
    p10Arrival: string;
    p90Arrival: string;
    confidence: number;
    rationale: string;
}
/** Environmental risk factor identified by the Risk Agent. */
export interface RiskFactor {
    factor: string;
    severity: number;
    description: string;
}
/** Input to the Risk Agent. */
export interface RiskAgentInput {
    weatherConditions: string;
    delayTrend: string;
    airportCongestion: string;
    currentDelayMinutes: number;
}
/** Output from the Risk Agent: delay-risk multiplier and factors. */
export interface RiskAgentOutput {
    delayMultiplier: number;
    riskFactors: RiskFactor[];
    confidence: number;
    rationale: string;
}
/** Input to the Impact Agent. */
export interface ImpactAgentInput {
    meeting: Meeting;
    attendees: Attendee[];
}
/** Per-attendee impact assessment. */
export interface AttendeeImpact {
    name: string;
    email: string;
    importance: number;
    isExecutive: boolean;
}
/** Output from the Impact Agent: meeting-weight assessment. */
export interface ImpactAgentOutput {
    meetingWeight: number;
    attendeeList: AttendeeImpact[];
    cancellationFlexibility: string;
    rationale: string;
}
/** Input to the Connection Agent. */
export interface ConnectionAgentInput {
    arrivalDistribution: {
        medianMinutes: number;
        p10Minutes: number;
        p90Minutes: number;
    };
    airportMinConnectionTime: number;
    terminalTransferMinutes: number;
    boardingCutoffMinutes: number;
    nextDepartureTime: string;
    requiresImmigration: boolean;
}
/** Output from the Connection Agent: connection-risk assessment. */
export interface ConnectionAgentOutput {
    pMakeNextLeg: number;
    connectionRisk: string;
    requiredBufferMinutes: number;
    recommendation: string;
    rationale: string;
}
/** A record of a single agent execution run. */
export interface AgentRun {
    id: string;
    tripId: string;
    agentType: AgentType;
    input: unknown;
    output: unknown;
    startedAt: Date;
    completedAt?: Date;
    durationMs?: number;
    status: AgentRunStatus;
    error?: string;
}
//# sourceMappingURL=agent.d.ts.map