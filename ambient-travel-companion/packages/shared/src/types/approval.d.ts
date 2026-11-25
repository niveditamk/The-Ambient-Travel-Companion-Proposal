/** Possible responses to a recovery-plan approval request. */
export declare enum ApprovalResponse {
    APPROVED = "APPROVED",
    REJECTED = "REJECTED",
    EXPIRED = "EXPIRED"
}
/** An approval request / response record for a recovery plan. */
export interface Approval {
    id: string;
    tripId: string;
    recoveryPlanId: string;
    requestedAt: string;
    respondedAt?: string;
    response: ApprovalResponse;
    respondedBy?: string;
    expiresAt: string;
    createdAt: string;
}
//# sourceMappingURL=approval.d.ts.map