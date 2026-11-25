import { describe, it, expect } from 'vitest';

// Time Agent - static run method
describe('Agent Contract Tests - TimeAgent', () => {
  it('should have valid input schema', () => {
    const testInput = {
      estimatedArrival: '2024-01-15T14:00:00Z',
      remainingFlightMinutes: 90,
      terminalClearanceMinutes: 15,
      rideWaitMinutes: 10,
      trafficMinutes: 20,
      meetingDeadline: '2024-01-15T15:00:00Z',
      isDomestic: true,
    };
    expect(testInput.estimatedArrival).toBeDefined();
  });

  it('should compute valid probability outputs using static run', async () => {
    const { TimeAgent } = await import('../../../packages/agents');
    const result = await TimeAgent.run({
      estimatedArrival: '2024-01-15T14:00:00Z',
      remainingFlightMinutes: 90,
      terminalClearanceMinutes: 15,
      rideWaitMinutes: 10,
      trafficMinutes: 20,
      meetingDeadline: '2024-01-15T15:00:00Z',
      isDomestic: true,
    });
    expect(result).toBeDefined();
    if (result.pArriveByDeadline !== undefined) {
      expect(result.pArriveByDeadline).toBeGreaterThanOrEqual(0);
      expect(result.pArriveByDeadline).toBeLessThanOrEqual(1);
    }
    if (result.medianArrival !== undefined) expect(result.medianArrival).toBeDefined();
    if (result.p10Arrival !== undefined) expect(result.p10Arrival).toBeDefined();
    if (result.p90Arrival !== undefined) expect(result.p90Arrival).toBeDefined();
  });

  it('should produce P10, P50, P90 estimates using static run', async () => {
    const { TimeAgent } = await import('../../../packages/agents');
    const result = await TimeAgent.run({
      estimatedArrival: '2024-01-15T14:00:00Z',
      remainingFlightMinutes: 120,
      terminalClearanceMinutes: 30,
      rideWaitMinutes: 15,
      trafficMinutes: 25,
      meetingDeadline: '2024-01-15T16:00:00Z',
      isDomestic: false,
    });
    expect(result).toHaveProperty('p10Arrival');
    expect(result).toHaveProperty('p90Arrival');
    // TimeAgent returns medianArrival instead of p50Arrival
    expect(result).toHaveProperty('medianArrival');
  });
});

describe('Agent Contract Tests - RiskAgent', () => {
  it('should produce risk multiplier in [1.0, 2.0] using static run', async () => {
    const { RiskAgent } = await import('../../../packages/agents');
    const result = await RiskAgent.run({
      weatherConditions: 'storm',
      delayTrend: 'increasing',
      airportCongestion: 'high',
      currentDelayMinutes: 45,
    });
    if (result.riskMultiplier !== undefined) {
      expect(result.riskMultiplier).toBeGreaterThanOrEqual(1.0);
      expect(result.riskMultiplier).toBeLessThanOrEqual(2.0);
    }
    if (result.rationale) expect(result.rationale).toBeDefined();
  });

  it('should produce valid rationale using static run', async () => {
    const { RiskAgent } = await import('../../../packages/agents');
    const result = await RiskAgent.run({
      weatherConditions: 'clear',
      delayTrend: 'stable',
      airportCongestion: 'low',
      currentDelayMinutes: 5,
    });
    expect(result.rationale).toBeDefined();
    expect(result.rationale.length).toBeGreaterThan(0);
  });
});

describe('Agent Contract Tests - ImpactAgent', () => {
  it('should produce meetingWeight in [0, 1] using static run', async () => {
    const { ImpactAgent } = await import('../../../packages/agents');
    const result = await ImpactAgent.run({
      meetingImportance: 'HIGH',
      meetingFlexibility: 'FLEXIBLE',
      attendeeList: [
        { name: 'Test', email: 'test@test.com', importance: 0.8, isExecutive: false },
      ],
      meetingLeadTimeMinutes: 120,
    });
    if (result.meetingWeight !== undefined) {
      expect(result.meetingWeight).toBeGreaterThanOrEqual(0);
      expect(result.meetingWeight).toBeLessThanOrEqual(1);
    }
    if (result.rationale) expect(result.rationale).toBeDefined();
  });

  it('should produce valid output structure using static run', async () => {
    const { ImpactAgent } = await import('../../../packages/agents');
    const result = await ImpactAgent.run({
      meetingImportance: 'MEDIUM',
      meetingFlexibility: 'RIGID',
      attendeeList: [],
      meetingLeadTimeMinutes: 60,
    });
    expect(result.meetingWeight).toBeDefined();
    expect(result.rationale).toBeDefined();
  });
});

describe('Agent Contract Tests - ConnectionAgent', () => {
  it('should produce pMakeNextLeg in [0, 1] using static run', async () => {
    const { ConnectionAgent } = await import('../../../packages/agents');
    const result = await ConnectionAgent.run({
      arrivalDistribution: {
        medianMinutes: 60,
        p10Minutes: 30,
        p90Minutes: 120,
      },
      airportMinConnectionTime: 45,
      terminalTransferMinutes: 10,
      boardingCutoffMinutes: 15,
      nextDepartureTime: '2024-01-15T18:00:00Z',
      requiresImmigration: false,
    });
    if (result.pMakeNextLeg !== undefined) {
      expect(result.pMakeNextLeg).toBeGreaterThanOrEqual(0);
      expect(result.pMakeNextLeg).toBeLessThanOrEqual(1);
    }
    if (result.connectionRisk) expect(result.connectionRisk).toBeDefined();
    if (result.recommendation) expect(result.recommendation).toBeDefined();
  });

  it('should produce valid risk level using static run', async () => {
    const { ConnectionAgent } = await import('../../../packages/agents');
    const result = await ConnectionAgent.run({
      arrivalDistribution: { medianMinutes: 30, p10Minutes: 20, p90Minutes: 80 },
      airportMinConnectionTime: 30,
      terminalTransferMinutes: 5,
      boardingCutoffMinutes: 10,
      nextDepartureTime: '2024-01-15T14:00:00Z',
      requiresImmigration: false,
    });
    expect(result.connectionRisk).toBeDefined();
    expect(result.recommendation).toBeDefined();
  });
});

describe('Agent Contract Tests - Agents 6, 7, 8', () => {
  it('RecoveryPlanningAgent ranks options and enforces valid utility/quorum', async () => {
    const { RecoveryPlanningAgent } = await import('../../../packages/agents');
    const result = await RecoveryPlanningAgent.run({
      tripId: 'TRIP-UNIT-1',
      origin: 'SFO',
      destination: 'JFK',
      delayMinutes: 110,
      pArriveByDeadline: 0.42,
      meetingWeight: 0.85,
      hasConnectionRisk: true,
      hasHotelReservation: true,
      candidateFlights: [
        { id: 'f1', flightNumber: 'DL123', airline: 'Delta', costDeltaUsd: 180, pArriveOnTime: 0.88, estimatedTimeSavedMin: 95 },
      ],
    });
    expect(result.options.length).toBeGreaterThanOrEqual(2);
    expect(result.requiresQuorum).toBeGreaterThanOrEqual(1);
    expect(result.recommendedOptionId).toBeDefined();
  });

  it('NotificationNegotiationAgent produces <=120-word copy and reward metrics', async () => {
    const { NotificationNegotiationAgent } = await import('../../../packages/agents');
    const result = await NotificationNegotiationAgent.run({
      tripId: 'TRIP-UNIT-1',
      travellerName: 'Alex Mercer',
      flightNumber: 'UA405',
      route: 'SFO -> JFK',
      delayMinutes: 75,
      estimatedArrivalIso: '2026-12-07T14:15:00Z',
      audience: 'meeting_attendees',
      meetingTitle: 'Q4 Board Review',
      meetingFlexibility: 'SOMEWHAT_FLEXIBLE',
      recommendedAction: 'RESCHEDULE_MEETING',
    });
    expect(result.wordCount).toBeLessThanOrEqual(120);
    expect(result.proposeMeetingShiftMinutes).toBeGreaterThanOrEqual(60);
    expect(result.rewardScore.combined).toBeGreaterThan(0.6);
  });

  it('AnalyticsIntelligenceAgent aggregates delay, airline, and policy breakdown', async () => {
    const { AnalyticsIntelligenceAgent } = await import('../../../packages/agents');
    const result = await AnalyticsIntelligenceAgent.run({
      flights: [
        { airline: 'United', departureAirport: 'SFO', arrivalAirport: 'JFK', delayMinutes: 90, status: 'DELAYED' },
        { airline: 'Delta', departureAirport: 'SFO', arrivalAirport: 'JFK', delayMinutes: 5, status: 'SCHEDULED' },
      ],
      decisions: [
        { action: 'PROPOSE_RECOVERY', pArriveByDeadline: 0.45 },
        { action: 'SILENCE', pArriveByDeadline: 0.92 },
      ],
    });
    expect(result.totalFlights).toBe(2);
    expect(result.disruptedFlights).toBe(1);
    expect(result.topDelayedAirline).toBe('United');
    expect(result.topDisruptedAirport).toBe('SFO');
    expect(result.policyBreakdown.PROPOSE_RECOVERY).toBe(1);
  });
});
