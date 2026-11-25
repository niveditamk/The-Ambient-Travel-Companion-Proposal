export declare const DECISION_THRESHOLDS: {
    readonly NORMAL_P_THRESHOLD: 0.85;
    readonly WARNING_P_LOW: 0.6;
    readonly WARNING_P_HIGH: 0.85;
    readonly CRITICAL_P_THRESHOLD: 0.6;
    readonly CRITICAL_DELAY_MINUTES: 90;
    readonly CRITICAL_WEIGHT_THRESHOLD: 0.7;
    readonly WARNING_WEIGHT_THRESHOLD: 0.5;
    readonly CONNECTION_P_THRESHOLD: 0.3;
};
export declare const TERMINAL_CLEARANCE: {
    readonly DOMESTIC_MINUTES: 15;
    readonly INTERNATIONAL_MINUTES: 40;
};
export declare const POLLING: {
    readonly INTERVAL_MS: 120000;
    readonly START_HOURS_BEFORE: 6;
    readonly TRAFFIC_INTERVAL_MS: 300000;
    readonly DISRUPTION_TRAFFIC_INTERVAL_MS: 60000;
};
export declare const NOTIFICATION_LIMITS: {
    readonly MAX_WORDS: 120;
    readonly RESPONSE_WINDOW_MS: 600000;
    readonly FALLBACK_TIMEOUT_MS: 1800000;
};
export declare const RIDE_CONFIG: {
    readonly PREBOOK_ADVANCE_MIN: 15;
    readonly VARIANCE_MULTIPLIER: 1.5;
    readonly MEDIAN_WAIT_MIN: 15;
};
//# sourceMappingURL=thresholds.d.ts.map