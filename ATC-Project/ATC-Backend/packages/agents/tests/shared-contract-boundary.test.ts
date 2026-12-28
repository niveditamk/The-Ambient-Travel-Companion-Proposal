import { describe, expect, it } from 'vitest';
import { ConnectionAgent } from '../src/agents/connection-agent.js';
import { ImpactAgent } from '../src/agents/impact-agent.js';
import { RiskAgent } from '../src/agents/risk-agent.js';
import { TimeAgent } from '../src/agents/time-agent.js';

const arrival = new Date(Date.now() + 90 * 60_000).toISOString();
const deadline = new Date(Date.now() + 4 * 60 * 60_000).toISOString();

describe('specialist agents shared contract boundary', () => {
  it('validates all four specialist inputs and outputs', async () => {
    await expect(TimeAgent.run({
      estimatedArrival: arrival,
      remainingFlightMinutes: 90,
      terminalClearanceMinutes: 15,
      rideWaitMinutes: 10,
      trafficMinutes: 20,
      meetingDeadline: deadline,
      isDomestic: true,
    })).resolves.toMatchObject({ pArriveByDeadline: expect.any(Number) });

    await expect(RiskAgent.run({
      weatherConditions: 'storm',
      delayTrend: 'worsening',
      airportCongestion: 'high',
      currentDelayMinutes: 45,
    })).resolves.toMatchObject({ delayMultiplier: expect.any(Number) });

    await expect(ImpactAgent.run({
      meetingImportance: 'HIGH',
      meetingFlexibility: 'SOMEWHAT_FLEXIBLE',
      attendeeList: [{ name: 'Avery', email: 'avery@example.com', importance: 0.8, isExecutive: true }],
      meetingLeadTimeMinutes: 60,
    })).resolves.toMatchObject({ meetingWeight: expect.any(Number) });

    await expect(ConnectionAgent.run({
      arrivalDistribution: { medianMinutes: 40, p10Minutes: 30, p90Minutes: 55 },
      airportMinConnectionTime: 45,
      terminalTransferMinutes: 10,
      boardingCutoffMinutes: 60,
      nextDepartureTime: deadline,
      requiresImmigration: false,
    })).resolves.toMatchObject({ pMakeNextLeg: expect.any(Number) });
  });

  it('rejects malformed input before agent computation', async () => {
    await expect(RiskAgent.run({
      weatherConditions: 'clear',
      delayTrend: 'stable',
      airportCongestion: 'low',
      currentDelayMinutes: -1,
    })).rejects.toThrow('Agent input validation failed');
  });
});
