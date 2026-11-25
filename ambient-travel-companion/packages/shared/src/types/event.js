/** All event types that can occur during a trip. */
export var EventType;
(function (EventType) {
    EventType["FLIGHT_STATUS_CHANGED"] = "FLIGHT_STATUS_CHANGED";
    EventType["FLIGHT_DELAY_DETECTED"] = "FLIGHT_DELAY_DETECTED";
    EventType["FLIGHT_CANCELLED"] = "FLIGHT_CANCELLED";
    EventType["GATE_CHANGED"] = "GATE_CHANGED";
    EventType["WEATHER_CHANGED"] = "WEATHER_CHANGED";
    EventType["TRAFFIC_CHANGED"] = "TRAFFIC_CHANGED";
    EventType["MEETING_AT_RISK"] = "MEETING_AT_RISK";
    EventType["CONNECTION_AT_RISK"] = "CONNECTION_AT_RISK";
    EventType["RECOVERY_PROPOSED"] = "RECOVERY_PROPOSED";
    EventType["USER_APPROVED"] = "USER_APPROVED";
    EventType["USER_REJECTED"] = "USER_REJECTED";
    EventType["RECOVERY_EXECUTED"] = "RECOVERY_EXECUTED";
    EventType["RECOVERY_VERIFIED"] = "RECOVERY_VERIFIED";
})(EventType || (EventType = {}));
//# sourceMappingURL=event.js.map