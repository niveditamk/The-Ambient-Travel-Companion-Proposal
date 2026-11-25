/** Type of AI agent in the ATC system. */
export var AgentType;
(function (AgentType) {
    AgentType["TIME"] = "TIME";
    AgentType["RISK"] = "RISK";
    AgentType["IMPACT"] = "IMPACT";
    AgentType["CONNECTION"] = "CONNECTION";
})(AgentType || (AgentType = {}));
/** Execution status of an agent run. */
export var AgentRunStatus;
(function (AgentRunStatus) {
    AgentRunStatus["RUNNING"] = "RUNNING";
    AgentRunStatus["COMPLETED"] = "COMPLETED";
    AgentRunStatus["FAILED"] = "FAILED";
    AgentRunStatus["TIMEOUT"] = "TIMEOUT";
})(AgentRunStatus || (AgentRunStatus = {}));
//# sourceMappingURL=agent.js.map