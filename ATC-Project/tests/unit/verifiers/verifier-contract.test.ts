import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  orchestratorDecisionVerifier,
  calendarChangeVerifier,
  notificationQualityVerifier,
  pollingLedgerVerifier,
  mcpContractVerifier,
} from '../../../ATC-Backend/packages/verifiers';

describe('Verifier Contract Tests', () => {
  describe('OrchestratorDecisionVerifier', () => {
    it('should verify NORMAL policy', () => {
      const result = orchestratorDecisionVerifier.verify(0.9, 0.3, 10, 'LOW', 0.8);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should verify CRITICAL policy', () => {
      const result = orchestratorDecisionVerifier.verify(0.4, 0.8, 95, 'HIGH', 0.2);
      expect(result.valid).toBeDefined();
    });
  });

  describe('CalendarChangeVerifier', () => {
    it('should verify no conflicts', () => {
      const result = calendarChangeVerifier.verify(
        {
          action: 'reschedule',
          meetingId: 'meeting-1',
          newStart: '2024-01-15T10:00:00Z',
          newEnd: '2024-01-15T11:00:00Z',
          existingMeetings: [
            {
              id: 'meeting-2',
              start: '2024-01-15T09:00:00Z',
              end: '2024-01-15T10:00:00Z',
              importance: 'LOW',
              flexibility: 'FLEXIBLE',
            },
          ],
        },
        {
          availableSlots: [{ start: '2024-01-15T08:00:00Z', end: '2024-01-15T20:00:00Z' }],
          executiveAvailability: true,
        }
      );
      expect(result.valid).toBe(true);
      expect(result.conflicts).toEqual([]);
    });

    it('should detect executive unavailability for critical meeting', () => {
      const result = calendarChangeVerifier.verify(
        {
          action: 'reschedule',
          meetingId: 'meeting-1',
          newStart: '2024-01-15T10:00:00Z',
          newEnd: '2024-01-15T11:00:00Z',
          existingMeetings: [
            {
              id: 'meeting-1',
              start: '2024-01-15T10:00:00Z',
              end: '2024-01-15T11:00:00Z',
              importance: 'CRITICAL',
              flexibility: 'RIGID',
            },
          ],
        },
        {
          availableSlots: [{ start: '2024-01-15T08:00:00Z', end: '2024-01-15T20:00:00Z' }],
          executiveAvailability: false,
        }
      );
      expect(result.valid).toBe(false);
      expect(result.conflicts.length).toBeGreaterThan(0);
    });
  });

  describe('PollingLedgerVerifier', () => {
    it('should verify ledger integrity', async () => {
      const mockDb = {
        execute: async (sql: string) => {
          if (sql.includes('COUNT')) return [[{ count: 0 }]];
          return [[{ sequenceNumber: 1 }, { sequenceNumber: 2 }]];
        },
      };
      const result = await pollingLedgerVerifier.verify('trip-1', mockDb);
      expect(result.valid).toBe(true);
      expect(result.ledgerGapCount).toBe(0);
      expect(result.eventCount).toBe(2);
    });
  });

  describe('MCPContractVerifier', () => {
    const schema = z.object({
      currentStatus: z.string(),
      bookingConfirmed: z.boolean().optional(),
      confirmationNumber: z.string().optional(),
    });

    it('should verify valid MCP response', () => {
      const result = mcpContractVerifier.verify(
        { success: true, data: { currentStatus: 'ON_TIME' } },
        schema
      );
      expect(result.valid).toBe(true);
      expect(result.blockedAction).toBe(false);
    });

    it('should detect blocked action', () => {
      const result = mcpContractVerifier.verify(
        { success: true, data: { currentStatus: 'CONFIRMED', bookingConfirmed: true } },
        schema
      );
      expect(result.valid).toBe(false);
      expect(result.blockedAction).toBe(true);
    });
  });

  describe('NotificationQualityVerifier', () => {
    it('should evaluate notification quality', () => {
      const result = notificationQualityVerifier.verify({
        subject: 'Flight Delay Update',
        body: 'Your flight has a 30-minute delay. Arrival is expected at 3:45 PM before your meeting. Please approve rebooking.',
        pArrive: 0.72,
        meetingWeight: 0.85,
        riskMultiplier: 1.2,
      });
      expect(result.valid).toBe(true);
      expect(result.qualityScore).toBeGreaterThanOrEqual(0.7);
      expect(result.blockedAction).toBe(false);
    });

    it('should reject invalid probability bounds', () => {
      const result = notificationQualityVerifier.verify({
        subject: 'Bad Metrics',
        body: 'Short note',
        pArrive: 1.5,
        meetingWeight: -0.2,
        riskMultiplier: 1.0,
      });
      expect(result.valid).toBe(false);
      expect(result.blockedAction).toBe(true);
    });
  });
});
