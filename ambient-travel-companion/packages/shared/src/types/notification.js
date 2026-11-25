/** The audience / purpose of a notification. */
export var NotificationType;
(function (NotificationType) {
    NotificationType["TRAVELLER_ALERT"] = "TRAVELLER_ALERT";
    NotificationType["ATTENDEE_MESSAGE"] = "ATTENDEE_MESSAGE";
    NotificationType["PROVIDER_REQUEST"] = "PROVIDER_REQUEST";
})(NotificationType || (NotificationType = {}));
/** Communication channel for a notification. */
export var NotificationChannel;
(function (NotificationChannel) {
    NotificationChannel["SLACK"] = "SLACK";
    NotificationChannel["EMAIL"] = "EMAIL";
    NotificationChannel["SMS"] = "SMS";
    NotificationChannel["IN_APP"] = "IN_APP";
})(NotificationChannel || (NotificationChannel = {}));
/** Delivery status of a notification. */
export var NotificationStatus;
(function (NotificationStatus) {
    NotificationStatus["PENDING"] = "PENDING";
    NotificationStatus["SENT"] = "SENT";
    NotificationStatus["DELIVERED"] = "DELIVERED";
    NotificationStatus["READ"] = "READ";
    NotificationStatus["FAILED"] = "FAILED";
})(NotificationStatus || (NotificationStatus = {}));
/** Possible traveller responses to a disruption alert. */
export var TravellerResponse;
(function (TravellerResponse) {
    TravellerResponse["CONFIRM_LATE"] = "CONFIRM_LATE";
    TravellerResponse["ASK_LATER"] = "ASK_LATER";
    TravellerResponse["ALL_GOOD"] = "ALL_GOOD";
})(TravellerResponse || (TravellerResponse = {}));
//# sourceMappingURL=notification.js.map