/** Possible responses to a recovery-plan approval request. */
export enum ApprovalResponse {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

/** An approval request / response record for a recovery plan. */
export interface Approval {
  id: string;
  tripId: string;
  recoveryPlanId: string;
  requestedAt: string;    // ISO-8601
  respondedAt?: string;   // ISO-8601
  response: ApprovalResponse;
  respondedBy?: string;   // user id or 'AUTO'
  expiresAt: string;      // ISO-8601
  createdAt: string;      // ISO-8601
}
