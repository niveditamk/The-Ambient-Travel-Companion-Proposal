/** The audience / purpose of a notification. */
export declare enum NotificationType {
    TRAVELLER_ALERT = "TRAVELLER_ALERT",
    ATTENDEE_MESSAGE = "ATTENDEE_MESSAGE",
    PROVIDER_REQUEST = "PROVIDER_REQUEST"
}
/** Communication channel for a notification. */
export declare enum NotificationChannel {
    SLACK = "SLACK",
    EMAIL = "EMAIL",
    SMS = "SMS",
    IN_APP = "IN_APP"
}
/** Delivery status of a notification. */
export declare enum NotificationStatus {
    PENDING = "PENDING",
    SENT = "SENT",
    DELIVERED = "DELIVERED",
    READ = "READ",
    FAILED = "FAILED"
}
/** Possible traveller responses to a disruption alert. */
export declare enum TravellerResponse {
    CONFIRM_LATE = "CONFIRM_LATE",
    ASK_LATER = "ASK_LATER",
    ALL_GOOD = "ALL_GOOD"
}
/** A notification dispatched to any recipient. */
export interface Notification {
    id: string;
    tripId: string;
    type: NotificationType;
    channel: NotificationChannel;
    recipient: string;
    subject?: string;
    body: string;
    status: NotificationStatus;
    sentAt?: string;
    response?: TravellerResponse;
    respondedAt?: string;
    createdAt: string;
}
//# sourceMappingURL=notification.d.ts.map