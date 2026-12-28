/** Actions the orchestrator can take after evaluating agent outputs. */
export enum DecisionAction {
  SILENCE = 'SILENCE',
  HEADS_UP = 'HEADS_UP',
  PROPOSE_RECOVERY = 'PROPOSE_RECOVERY',
  CONNECTION_RECOVERY = 'CONNECTION_RECOVERY',
}

/** Approval lifecycle status. */
export enum ApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  AUTO_APPROVED = 'AUTO_APPROVED',
  EXPIRED = 'EXPIRED',
}

/** Execution lifecycle status of a recovery plan. */
export enum ExecutionStatus {
  PENDING = 'PENDING',
  EXECUTING = 'EXECUTING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  ROLLED_BACK = 'ROLLED_BACK',
}

/** An orchestrator decision derived from agent outputs. */
export interface Decision {
  id: string;
  tripId: string;
  agentRunIds: string[];
  action: DecisionAction;
  pArriveByDeadline: number;  // 0–1
  meetingWeight: number;      // 0–1
  delayMinutes: number;
  riskMultiplier: number;     // 1.0–2.0
  pMakeNextLeg?: number;      // 0–1, present for connection scenarios
  rationale: string;
  createdAt: string; // ISO-8601
}

/** An immutable ledger entry capturing the full state of a decision cycle. */
export interface DecisionLedgerEntry {
  id: string;
  tripId: string;
  sequenceNumber: number;
  decisionId: string;
  timestamp: string; // ISO-8601
  agentInputs: unknown;
  agentOutputs: unknown;
  probabilityEstimates: Record<string, number>;
  rationale: string;
  approvalStatus: ApprovalStatus;
  executionStatus: ExecutionStatus;
  verificationResults?: unknown;
  createdAt: string; // ISO-8601
}
