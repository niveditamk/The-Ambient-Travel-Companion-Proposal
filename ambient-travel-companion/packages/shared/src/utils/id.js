import { nanoid } from 'nanoid';
export function generateId() {
    return nanoid(21);
}
export function generateTripId() {
    const d = new Date();
    const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    return `TRIP-${date}-${nanoid(4).toUpperCase()}`;
}
export function generateEventId() {
    return `EVT-${nanoid(16)}`;
}
export function generateAgentRunId() {
    return `AGR-${nanoid(16)}`;
}
export function generateDecisionId() {
    return `DEC-${nanoid(16)}`;
}
//# sourceMappingURL=id.js.map