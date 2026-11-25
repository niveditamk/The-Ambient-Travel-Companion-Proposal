import { nanoid } from 'nanoid';

export function generateId(): string {
  return nanoid(21);
}

export function generateTripId(): string {
  const d = new Date();
  const date = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `TRIP-${date}-${nanoid(4).toUpperCase()}`;
}

export function generateEventId(): string {
  return `EVT-${nanoid(16)}`;
}

export function generateAgentRunId(): string {
  return `AGR-${nanoid(16)}`;
}

export function generateDecisionId(): string {
  return `DEC-${nanoid(16)}`;
}
