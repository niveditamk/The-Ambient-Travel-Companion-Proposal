/** Type of ground transportation. */
export var TransportationType;
(function (TransportationType) {
    TransportationType["RIDE_HAILING"] = "RIDE_HAILING";
    TransportationType["RENTAL"] = "RENTAL";
    TransportationType["SHUTTLE"] = "SHUTTLE";
    TransportationType["PRIVATE"] = "PRIVATE";
})(TransportationType || (TransportationType = {}));
/** Operational status of a transportation booking. */
export var TransportationStatus;
(function (TransportationStatus) {
    TransportationStatus["PENDING"] = "PENDING";
    TransportationStatus["BOOKED"] = "BOOKED";
    TransportationStatus["CONFIRMED"] = "CONFIRMED";
    TransportationStatus["EN_ROUTE"] = "EN_ROUTE";
    TransportationStatus["ARRIVED"] = "ARRIVED";
    TransportationStatus["COMPLETED"] = "COMPLETED";
    TransportationStatus["CANCELLED"] = "CANCELLED";
})(TransportationStatus || (TransportationStatus = {}));
//# sourceMappingURL=transportation.js.map