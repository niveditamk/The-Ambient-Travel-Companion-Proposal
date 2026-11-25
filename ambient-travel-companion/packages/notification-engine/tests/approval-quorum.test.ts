import { describe, it, expect } from 'vitest';
import {
  ApprovalResponse,
  ApprovalStatus,
  createApprovalRequest,
  addResponse,
  checkQuorum,
  getQuorumStatus,
} from '../src/approval-quorum.js';

describe('@atc/notification-engine Approval & Quorum Tests', () => {
  it('enforces multi-approver 2-of-3 quorum transitions and audit logging', () => {
    const req = createApprovalRequest(
      'TRIP-QUORUM-1',
      'PROPOSE_RECOVERY',
      'decision-orchestrator',
      { required: 2, total: 3, timeoutMinutes: 10 },
      'rp-1'
    );
    expect(req.status).toBe(ApprovalStatus.PENDING);
    expect(checkQuorum(req)).toBe(false);

    const vote1 = addResponse(req, 'exec-1', ApprovalResponse.APPROVED, 'Approved first vote');
    const q1 = getQuorumStatus(vote1);
    expect(q1.approved).toBe(1);
    expect(q1.reached).toBe(false);

    const vote2 = addResponse(vote1, 'exec-2', ApprovalResponse.APPROVED, 'Quorum met');
    const q2 = getQuorumStatus(vote2);
    expect(q2.approved).toBe(2);
    expect(q2.reached).toBe(true);
    expect(vote2.auditLog.length).toBeGreaterThanOrEqual(3);
  });
});
