/** Actions the orchestrator can take after evaluating agent outputs. */
export declare enum DecisionAction {
    SILENCE = "SILENCE",
    HEADS_UP = "HEADS_UP",
    PROPOSE_RECOVERY = "PROPOSE_RECOVERY",
    CONNECTION_RECOVERY = "CONNECTION_RECOVERY"
}
/** Approval lifecycle status. */
export declare enum ApprovalStatus {
    PENDING = "PENDING",
    APPROVED = "APPROVED",
    REJECTED = "REJECTED",
    AUTO_APPROVED = "AUTO_APPROVED",
    EXPIRED = "EXPIRED"
}
/** Execution lifecycle status of a recovery plan. */
export declare enum ExecutionStatus {
    PENDING = "PENDING",
    EXECUTING = "EXECUTING",
    COMPLETED = "COMPLETED",
    FAILED = "FAILED",
    ROLLED_BACK = "ROLLED_BACK"
}
/** An orchestrator decision derived from agent outputs. */
export interface Decision {
    id: string;
    tripId: string;
    agentRunIds: string[];
    action: DecisionAction;
    pArriveByDeadline: number;
    meetingWeight: number;
    delayMinutes: number;
    riskMultiplier: number;
    pMakeNextLeg?: number;
    rationale: string;
    createdAt: string;
}
/** An immutable ledger entry capturing the full state of a decision cycle. */
export interface DecisionLedgerEntry {
    id: string;
    tripId: string;
    sequenceNumber: number;
    decisionId: string;
    timestamp: string;
    agentInputs: unknown;
    agentOutputs: unknown;
    probabilityEstimates: Record<string, number>;
    rationale: string;
    approvalStatus: ApprovalStatus;
    executionStatus: ExecutionStatus;
    verificationResults?: unknown;
    createdAt: string;
}
//# sourceMappingURL=decision.d.ts.map