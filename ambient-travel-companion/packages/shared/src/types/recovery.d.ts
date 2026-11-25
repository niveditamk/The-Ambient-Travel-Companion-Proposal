/** The type of recovery option available to the system. */
export declare enum RecoveryOptionType {
    DEFER_30MIN = "DEFER_30MIN",
    DEFER_LATER_SLOT = "DEFER_LATER_SLOT",
    DEFER_NEXT_DAY = "DEFER_NEXT_DAY",
    REBOOK_FLIGHT = "REBOOK_FLIGHT",
    CANCEL_MEETING = "CANCEL_MEETING",
    MODIFY_HOTEL = "MODIFY_HOTEL",
    ADJUST_RIDE = "ADJUST_RIDE"
}
/** Lifecycle status of a recovery plan. */
export declare enum RecoveryPlanStatus {
    PROPOSED = "PROPOSED",
    APPROVED = "APPROVED",
    REJECTED = "REJECTED",
    EXECUTING = "EXECUTING",
    COMPLETED = "COMPLETED",
    FAILED = "FAILED"
}
/** A single recovery option presented to the traveller. */
export interface RecoveryOption {
    id: string;
    type: RecoveryOptionType;
    description: string;
    details: Record<string, unknown>;
    estimatedImpact?: string;
}
/** A recovery plan containing one or more options for traveller selection. */
export interface RecoveryPlan {
    id: string;
    tripId: string;
    decisionId: string;
    options: RecoveryOption[];
    selectedOptionId?: string;
    status: RecoveryPlanStatus;
    createdAt: string;
    approvedAt?: string;
    approvedBy?: string;
}
/** A discrete action executed as part of recovery. */
export interface RecoveryAction {
    id: string;
    recoveryPlanId: string;
    type: string;
    description: string;
    details: Record<string, unknown>;
    status: string;
    executedAt?: string;
    result?: unknown;
    error?: string;
}
//# sourceMappingURL=recovery.d.ts.map