/** Types of automated verifiers in the ATC system. */
export var VerifierType;
(function (VerifierType) {
    VerifierType["MCP_CONTRACT"] = "MCP_CONTRACT";
    VerifierType["POLLING_LEDGER"] = "POLLING_LEDGER";
    VerifierType["TIME_ARITHMETIC"] = "TIME_ARITHMETIC";
    VerifierType["RISK_BOUNDS"] = "RISK_BOUNDS";
    VerifierType["IMPACT_GOLDEN_SET"] = "IMPACT_GOLDEN_SET";
    VerifierType["CONNECTION_CONSISTENCY"] = "CONNECTION_CONSISTENCY";
    VerifierType["ORCHESTRATOR_DECISION"] = "ORCHESTRATOR_DECISION";
    VerifierType["NOTIFICATION_QUALITY"] = "NOTIFICATION_QUALITY";
    VerifierType["CALENDAR_POSTCONDITION"] = "CALENDAR_POSTCONDITION";
    VerifierType["BOOKING_READBACK"] = "BOOKING_READBACK";
    VerifierType["RIDE_VERIFICATION"] = "RIDE_VERIFICATION";
    VerifierType["HOTEL_VERIFICATION"] = "HOTEL_VERIFICATION";
    VerifierType["POST_ARRIVAL_STATE"] = "POST_ARRIVAL_STATE";
    VerifierType["E2E_VERIFIER"] = "E2E_VERIFIER";
})(VerifierType || (VerifierType = {}));
/** Severity levels for verification findings. */
export var FindingSeverity;
(function (FindingSeverity) {
    FindingSeverity["INFO"] = "INFO";
    FindingSeverity["WARNING"] = "WARNING";
    FindingSeverity["ERROR"] = "ERROR";
    FindingSeverity["CRITICAL"] = "CRITICAL";
})(FindingSeverity || (FindingSeverity = {}));
//# sourceMappingURL=verification.js.map