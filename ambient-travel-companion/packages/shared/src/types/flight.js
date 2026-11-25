/** Operational status of a flight. */
export var FlightStatus;
(function (FlightStatus) {
    FlightStatus["SCHEDULED"] = "SCHEDULED";
    FlightStatus["BOARDING"] = "BOARDING";
    FlightStatus["DEPARTED"] = "DEPARTED";
    FlightStatus["ENROUTE"] = "ENROUTE";
    FlightStatus["LANDED"] = "LANDED";
    FlightStatus["CANCELLED"] = "CANCELLED";
    FlightStatus["DIVERTED"] = "DIVERTED";
})(FlightStatus || (FlightStatus = {}));
//# sourceMappingURL=flight.js.map