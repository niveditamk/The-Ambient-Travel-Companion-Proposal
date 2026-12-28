import { describe, it, expect } from 'vitest';
import { EventType, EventStatus } from '../src/core/types.js';

describe('@atc/event-system Contracts', () => {
  it('defines canonical event types and processing statuses', () => {
    expect(EventType.FLIGHT_DELAY).toBe('FLIGHT_DELAY');
    expect(EventType.TRIP_DISRUPTED).toBe('TRIP_DISRUPTED');
    expect(EventType.RECOVERY_PROPOSED).toBe('RECOVERY_PROPOSED');
    expect(EventType.RECOVERY_EXECUTED).toBe('RECOVERY_EXECUTED');

    expect(EventStatus.PENDING).toBe('PENDING');
    expect(EventStatus.PROCESSING).toBe('PROCESSING');
    expect(EventStatus.COMPLETED).toBe('COMPLETED');
    expect(EventStatus.DUPLICATE).toBe('DUPLICATE');
    expect(EventStatus.DEAD_LETTER).toBe('DEAD_LETTER');
  });
});
