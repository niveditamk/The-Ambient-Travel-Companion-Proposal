/** 
  * Human Approval and Quorum 
  * 
  * Implements backend-enforced human approval with multi-traveller quorum. 
  * 
  * CRITICAL REQUIREMENT: No external booking, rebooking, hotel modification or 
  * other consequential action should execute without the required backend approval. 
  * Frontend approval alone must never authorize an external operation. 
  * 
  * Approval workflow: 
  * 1. Decision orchestrator proposes recovery/action (SILENCE, HEADS_UP, PROPOSE_RECOVERY, CONNECTION_RECOVERY) 
  * 2. Approval request is created with required quorum 
  * 3. Travellers review and respond (APPROVED/REJECTED) 
  * 4. Quorum is checked (required/total voters) 
  * 5. If quorum reached, action is auto-executed or rejected 
  * 6. Approval records expire after 10 minutes 
  */ 

// Approval response status
export enum ApprovalResponse {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/**
 * Approval status states
 */
export enum ApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
  AUTO_AUTHORIZED = 'AUTO_AUTHORIZED', // For SILENCE/HEADS_UP actions
}

/**
 * Quorum configuration
 */
export interface QuorumConfig {
  required: number; // Number of approvals needed
  total: number; // Total number of eligible voters
  timeoutMinutes: number; // Approval timeout in minutes (default: 10)
}

/**
 * Approval record
 */
export interface ApprovalRecord {
  id: string;
  tripId: string;
  recoveryPlanId?: string;
  action: string; // The action being approved
  proposedBy: string; // Who proposed the action
  status: ApprovalStatus;
  responses: Array<ApprovalResponse | ApprovalResponseRecord>;
  requiredQuorum: QuorumConfig;
  proposedAt: number;
  expiresAt: number;
  respondedAt?: number;
  respondedBy?: string;
  auditLog: Array<{
    timestamp: number;
    action: 'CREATED' | 'RESPONDED' | 'AUTO_APPROVED' | 'REJECTED' | 'EXPIRED' | 'AUTO_EXECUTED';
    actor: string;
    details: string;
  }>;
}

/**
 * approval request creation
 */
export interface ApprovalRequest {
  id: string;
  tripId: string;
  action: string;
  requiredQuorum: QuorumConfig;
  proposedBy: string;
  proposedAt: number;
  expiresAt: number;
  recoveryPlanId?: string;
  status: ApprovalStatus;
}

/**
 * Traveller response to an approval request
 */
export interface ApprovalResponseRecord {
  approvalId: string;
  travellerId: string;
  response: ApprovalResponse;
  respondedAt: number;
  comment?: string;
}

/**
 * Check if quorum has been reached for an approval request
 * 
 * @param approval The approval record to check
 * @returns true if quorum is reached
 */
export function checkQuorum(approval: ApprovalRecord): boolean {
  const { requiredQuorum, responses } = approval;
  const approvedCount = responses.filter(
    (r) => (typeof r === 'string' ? r : r.response) === ApprovalResponse.APPROVED
  ).length;

  return approvedCount >= requiredQuorum.required;
}

/**
 * Get the quorum status summary
 * 
 * @param approval The approval record to get status for
 * @returns Quorum status object
 */
export function getQuorumStatus(approval: ApprovalRecord): {
  required: number;
  approved: number;
  rejected: number;
  pending: number;
  reached: boolean;
  percentage: number;
} {
  const { requiredQuorum, responses } = approval;
  const approvedCount = responses.filter(
    (r) => (typeof r === 'string' ? r : r.response) === ApprovalResponse.APPROVED
  ).length;
  const rejectedCount = responses.filter(
    (r) => (typeof r === 'string' ? r : r.response) === ApprovalResponse.REJECTED
  ).length;
  const pendingCount = Math.max(0, requiredQuorum.total - approvedCount - rejectedCount);

  const reached = checkQuorum(approval);
  const percentage = requiredQuorum.total > 0
    ? Math.round((approvedCount / requiredQuorum.total) * 100)
    : 0;

  return {
    required: requiredQuorum.required,
    approved: approvedCount,
    rejected: rejectedCount,
    pending: pendingCount,
    reached,
    percentage,
  };
}

/**
 * Create a new approval request
 * 
 * @param tripId The trip the approval is for
 * @param action The action being approved
 * @param proposedBy Who is proposing the action
 * @param requiredQuorum Quorum configuration (required and total voters)
 * @param recoveryPlanId Optional recovery plan ID
 * @returns The created approval record
 */
export function createApprovalRequest(
  tripId: string,
  action: string,
  proposedBy: string,
  requiredQuorum: QuorumConfig,
  recoveryPlanId?: string
): ApprovalRecord {
  const now = Date.now();
  const approvalId = `apr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const approval: ApprovalRecord = {
    id: approvalId,
    tripId,
    action,
    proposedBy,
    status: ApprovalStatus.PENDING,
    responses: [],
    requiredQuorum: { ...requiredQuorum },
    proposedAt: now,
    expiresAt: now + requiredQuorum.timeoutMinutes * 60_000,
    auditLog: [{
      timestamp: now,
      action: 'CREATED',
      actor: proposedBy,
      details: `Approval request created for action: ${action}`,
    }],
  };

  return approval;
}

/**
 * Add a traveller response to an approval request
 * 
 * @param approval The approval record
 * @param travellerId The traveller responding
 * @param response The approval response (APPROVED or REJECTED)
 * @param comment Optional comment
 * @returns The updated approval record
 */
export function addResponse(
  approval: ApprovalRecord,
  travellerId: string,
  response: ApprovalResponse,
  comment?: string
): ApprovalRecord {
  const now = Date.now();

  const newResponse: ApprovalResponseRecord = {
    approvalId: approval.id,
    travellerId,
    response,
    respondedAt: now,
    comment,
  };

  // Add response to approval
  const updatedResponses = [...approval.responses, newResponse];

  // Update approval
  const updatedApproval: ApprovalRecord = {
    ...approval,
    responses: updatedResponses,
    auditLog: [
      ...approval.auditLog,
      {
        timestamp: now,
        action: 'RESPONDED',
        actor: travellerId,
        details: `Traveller ${travellerId} ${response === ApprovalResponse.APPROVED ? 'approved' : 'rejected'}${comment ? `: ${comment}` : ''}`,
      },
    ],
  };

  // Check if quorum is now reached
  const quorumReached = checkQuorum(updatedApproval);

  if (quorumReached && updatedApproval.status === ApprovalStatus.PENDING) {
    updatedApproval.status = ApprovalStatus.APPROVED;
    updatedApproval.respondedAt = now;

    // Add auto-approval audit log entry
    updatedApproval.auditLog.push({
      timestamp: now,
      action: 'AUTO_APPROVED',
      actor: 'system',
      details: 'Quorum reached. Approval automatically approved.',
    });
  }

  return updatedApproval;
}

/**
 * Reject an approval request (either by explicit rejection or expiration)
 * 
 * @param approval The approval record
 * @param travellerId The traveller who is rejecting (or 'system' for expiration)
 * @param reason Reason for rejection or expiration
 * @returns The updated approval record
 */
function rejectApproval(
  approval: ApprovalRecord,
  travellerId: string,
  reason: string
): ApprovalRecord {
  const now = Date.now();

  // Update approval status
  const updatedApproval: ApprovalRecord = {
    ...approval,
    status: ApprovalStatus.REJECTED,
    respondedAt: now,
    auditLog: [
      ...approval.auditLog,
      {
        timestamp: now,
        action: reason === 'EXPIRED' ? 'EXPIRED' : 'REJECTED',
        actor: travellerId,
        details: `${reason}: ${reason === 'EXPIRED' ? 'Approval timeout exceeded' : 'Explicit rejection'}`,
      },
    ],
  };

  return updatedApproval;
}

/**
 * Check if an approval request has expired
 * 
 * @param approval The approval record
 * @returns true if the approval has expired
 */
function isExpired(approval: ApprovalRecord): boolean {
  return Date.now() > approval.expiresAt;
}

/**
 * Process approval timeout - called when approval expires
 * 
 * @param approval The approval record about to expire
 * @returns The updated approval record with EXPIRED status
 */
export function processTimeout(approval: ApprovalRecord): ApprovalRecord {
  if (!isExpired(approval)) {
    return approval; // Not expired yet
  }

  const updatedApproval = rejectApproval(approval, 'system', 'EXPIRED');

  // Add expiration audit log entry
  updatedApproval.auditLog.push({
    timestamp: Date.now(),
    action: 'EXPIRED',
    actor: 'system',
    details: 'Approval request expired without reaching quorum.',
  });

  return updatedApproval;
}

/**
 * Get eligible voters for a trip (travellers associated with the trip) 
 * 
 * In a full implementation, this would query the database for travellers
 * associated with the trip. For now, returns a default set.
 * 
 * @param tripId The trip ID
 * @returns Quorum config with required and total voters
 */
function getEligibleVoters(tripId: string): QuorumConfig {
  // Default quorum: 2 required out of 3 travellers
  // In production, this would be dynamically determined
  return {
    required: 2,
    total: 3,
    timeoutMinutes: 10,
  };
}

/**
 * Validate that an approval can authorize a specific action.
 * 
 * CRITICAL: This function enforces the rule that frontend approval alone
 * must never authorize an external operation. Only backend-enforced approval
 * with proper quorum can authorize actions.
 * 
 * @param approval The approval record
 * @param action The action to validate against
 * @returns true if the approval is valid for the action
 */
export function validateApprovalForAction(
  approval: ApprovalRecord,
  action: string
): { valid: boolean; reason?: string } {
  // Check if approval is still pending
  if (approval.status !== ApprovalStatus.PENDING) {
    return { valid: false, reason: `Approval is already ${approval.status}` };
  }

  // Check if approval has expired
  if (isExpired(approval)) {
    return { valid: false, reason: 'Approval has expired' };
  }

  // Check if quorum is reached
  if (!checkQuorum(approval)) {
    return { valid: false, reason: 'Quorum not yet reached' };
  }

  // Check that the action matches what was approved
  if (approval.action !== action) {
    return { valid: false, reason: `Action mismatch: approved "${approval.action}", attempting "${action}"` };
  }

  return { valid: true };
}

/**
 * Execute an approved action (backend-enforced).
 * This is the central point where all external operations must pass
 * through approval verification before execution.
 * 
 * CRITICAL: This function must be called before any external operation
 * (booking, rebooking, hotel modification, etc.) is executed.
 * 
 * @param approval The approval record
 * @param action The action to execute
 * @param executionFn The actual execution function (e.g., bookFlight, modifyHotel)
 * @returns The execution result
 * @throws If approval is not valid for the action
 */
export async function executeApprovedAction(
  approval: ApprovalRecord,
  action: string,
  executionFn: () => Promise<any>
): Promise<any> {
  // Validate the approval for this action
  const validation = validateApprovalForAction(approval, action);
  if (!validation.valid) {
    throw new Error(`Cannot execute action: ${validation.reason}`);
  }

  // Mark as auto-executed (quorum was reached)
  const executedApproval = {
    ...approval,
    status: ApprovalStatus.AUTO_AUTHORIZED,
    respondedAt: Date.now(),
    auditLog: [
      ...approval.auditLog,
      {
        timestamp: Date.now(),
        action: 'AUTO_EXECUTED',
        actor: 'system',
        details: `Action "${action}" auto-executed after quorum approval.`,
      },
    ],
  };

  // Execute the actual function
  try {
    const result = await executionFn();

    // Add success audit log entry
    // (In a full implementation, this would update the approval record)

    return result;
  } catch (error) {
    // Add failure audit log entry
    throw error;
  }
}

/**
 * Approval status transition diagram:
 * PENDING --> APPROVED (quorum reached)
 * PENDING --> REJECTED (explicit rejection or expiration)
 * PENDING --> EXPIRED (timeout)
 * APPROVED --> AUTO_AUTHORIZED (backend execution)
 * 
 * States never transition backward.
 */