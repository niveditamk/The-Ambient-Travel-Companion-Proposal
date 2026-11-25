/** The type of recovery option available to the system. */
export var RecoveryOptionType;
(function (RecoveryOptionType) {
    RecoveryOptionType["DEFER_30MIN"] = "DEFER_30MIN";
    RecoveryOptionType["DEFER_LATER_SLOT"] = "DEFER_LATER_SLOT";
    RecoveryOptionType["DEFER_NEXT_DAY"] = "DEFER_NEXT_DAY";
    RecoveryOptionType["REBOOK_FLIGHT"] = "REBOOK_FLIGHT";
    RecoveryOptionType["CANCEL_MEETING"] = "CANCEL_MEETING";
    RecoveryOptionType["MODIFY_HOTEL"] = "MODIFY_HOTEL";
    RecoveryOptionType["ADJUST_RIDE"] = "ADJUST_RIDE";
})(RecoveryOptionType || (RecoveryOptionType = {}));
/** Lifecycle status of a recovery plan. */
export var RecoveryPlanStatus;
(function (RecoveryPlanStatus) {
    RecoveryPlanStatus["PROPOSED"] = "PROPOSED";
    RecoveryPlanStatus["APPROVED"] = "APPROVED";
    RecoveryPlanStatus["REJECTED"] = "REJECTED";
    RecoveryPlanStatus["EXECUTING"] = "EXECUTING";
    RecoveryPlanStatus["COMPLETED"] = "COMPLETED";
    RecoveryPlanStatus["FAILED"] = "FAILED";
})(RecoveryPlanStatus || (RecoveryPlanStatus = {}));
//# sourceMappingURL=recovery.js.map