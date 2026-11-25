/** Types of automated verifiers in the ATC system. */
export declare enum VerifierType {
    MCP_CONTRACT = "MCP_CONTRACT",
    POLLING_LEDGER = "POLLING_LEDGER",
    TIME_ARITHMETIC = "TIME_ARITHMETIC",
    RISK_BOUNDS = "RISK_BOUNDS",
    IMPACT_GOLDEN_SET = "IMPACT_GOLDEN_SET",
    CONNECTION_CONSISTENCY = "CONNECTION_CONSISTENCY",
    ORCHESTRATOR_DECISION = "ORCHESTRATOR_DECISION",
    NOTIFICATION_QUALITY = "NOTIFICATION_QUALITY",
    CALENDAR_POSTCONDITION = "CALENDAR_POSTCONDITION",
    BOOKING_READBACK = "BOOKING_READBACK",
    RIDE_VERIFICATION = "RIDE_VERIFICATION",
    HOTEL_VERIFICATION = "HOTEL_VERIFICATION",
    POST_ARRIVAL_STATE = "POST_ARRIVAL_STATE",
    E2E_VERIFIER = "E2E_VERIFIER"
}
/** Severity levels for verification findings. */
export declare enum FindingSeverity {
    INFO = "INFO",
    WARNING = "WARNING",
    ERROR = "ERROR",
    CRITICAL = "CRITICAL"
}
/** A single finding produced by a verifier. */
export interface VerificationFinding {
    severity: FindingSeverity;
    message: string;
    details?: Record<string, unknown>;
    field?: string;
}
/** The aggregate result of a verification pass. */
export interface VerificationResult {
    id: string;
    verifierType: VerifierType;
    targetId: string;
    targetType: string;
    passed: boolean;
    findings: VerificationFinding[];
    timestamp: string;
    blockAction: boolean;
}
//# sourceMappingURL=verification.d.ts.map