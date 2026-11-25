/** Actions the orchestrator can take after evaluating agent outputs. */
export var DecisionAction;
(function (DecisionAction) {
    DecisionAction["SILENCE"] = "SILENCE";
    DecisionAction["HEADS_UP"] = "HEADS_UP";
    DecisionAction["PROPOSE_RECOVERY"] = "PROPOSE_RECOVERY";
    DecisionAction["CONNECTION_RECOVERY"] = "CONNECTION_RECOVERY";
})(DecisionAction || (DecisionAction = {}));
/** Approval lifecycle status. */
export var ApprovalStatus;
(function (ApprovalStatus) {
    ApprovalStatus["PENDING"] = "PENDING";
    ApprovalStatus["APPROVED"] = "APPROVED";
    ApprovalStatus["REJECTED"] = "REJECTED";
    ApprovalStatus["AUTO_APPROVED"] = "AUTO_APPROVED";
    ApprovalStatus["EXPIRED"] = "EXPIRED";
})(ApprovalStatus || (ApprovalStatus = {}));
/** Execution lifecycle status of a recovery plan. */
export var ExecutionStatus;
(function (ExecutionStatus) {
    ExecutionStatus["PENDING"] = "PENDING";
    ExecutionStatus["EXECUTING"] = "EXECUTING";
    ExecutionStatus["COMPLETED"] = "COMPLETED";
    ExecutionStatus["FAILED"] = "FAILED";
    ExecutionStatus["ROLLED_BACK"] = "ROLLED_BACK";
})(ExecutionStatus || (ExecutionStatus = {}));
//# sourceMappingURL=decision.js.map