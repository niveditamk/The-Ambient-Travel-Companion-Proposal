import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.env.DATABASE_URL = path.resolve(__dirname, '../../ATC-Backend/database/atc-test.db');
process.env.JWT_SECRET = 'scenario-test-jwt-secret';
process.env.APPROVAL_SERVICE_TOKEN = 'scenario-test-approval-token';
process.env.DRY_RUN_MODE = 'true';

describe('Canonical Scenarios A-F Full Fastify + SQLite E2E Pipeline', () => {
  let app: FastifyInstance;
  let approverToken = '';

  beforeAll(async () => {
    const { buildApp } = await import('../../ATC-Backend/server/src/index.js');
    app = await buildApp();
    await app.ready();

    const login = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'approver@acme.com', password: 'atc-approver-2026' },
    });
    expect(login.statusCode).toBe(200);
    approverToken = login.json().data.token;
  });

  afterAll(async () => {
    await app?.close();
  });

  async function runCanonicalScenario(cfg: {
    label: string;
    delayMinutes: number;
    status?: string;
    minutesUntilArrival: number;
    minutesUntilMeeting: number;
    importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    flexibility: 'FLEXIBLE' | 'SOMEWHAT_FLEXIBLE' | 'RIGID';
    hasSecondLeg?: boolean;
    connectionGapMinutes?: number;
    requiresApproval: boolean;
    expectedPolicies: string[];
  }) {
    const t0 = performance.now();
    const authHeaders = { authorization: `Bearer ${approverToken}` };
    const trav = await app.inject({
      method: 'POST',
      url: '/api/travellers',
      headers: authHeaders,
      payload: { firstName: 'Scenario', lastName: cfg.label, email: `scen-${cfg.label}-${Date.now()}@acme.com` },
    });
    const travellerId = trav.json().data.id;

    const dep = new Date(Date.now() + Math.max(30, cfg.minutesUntilArrival - 180) * 60_000);
    const arr = new Date(Date.now() + cfg.minutesUntilArrival * 60_000);
    const mtgStart = new Date(Date.now() + cfg.minutesUntilMeeting * 60_000);
    const mtgEnd = new Date(mtgStart.getTime() + 60 * 60_000);

    const trip = await app.inject({
      method: 'POST',
      url: '/api/trips',
      headers: authHeaders,
      payload: {
        travellerId,
        title: `Scenario ${cfg.label}`,
        startDate: dep.toISOString(),
        endDate: new Date(arr.getTime() + 6 * 3600_000).toISOString(),
      },
    });
    const tripId = trip.json().data.id;

    const leg1 = await app.inject({
      method: 'POST',
      url: '/api/flight-legs',
      headers: authHeaders,
      payload: {
        tripId,
        flightNumber: `SC${cfg.label}1`,
        airline: 'United Airlines',
        departureAirport: 'SFO',
        arrivalAirport: 'ORD',
        scheduledDeparture: dep.toISOString(),
        scheduledArrival: arr.toISOString(),
        legOrder: 0,
      },
    });
    const leg1Id = leg1.json().data.id;

    if (cfg.hasSecondLeg) {
      const leg2Dep = new Date(arr.getTime() + (cfg.connectionGapMinutes ?? 25) * 60_000);
      await app.inject({
        method: 'POST',
        url: '/api/flight-legs',
        headers: authHeaders,
        payload: {
          tripId,
          flightNumber: `SC${cfg.label}2`,
          airline: 'United Airlines',
          departureAirport: 'ORD',
          arrivalAirport: 'JFK',
          scheduledDeparture: leg2Dep.toISOString(),
          scheduledArrival: new Date(leg2Dep.getTime() + 150 * 60_000).toISOString(),
          legOrder: 1,
          isConnection: true,
        },
      });
    }

    if (cfg.delayMinutes > 0 || cfg.status === 'CANCELLED') {
      await app.inject({
        method: 'PATCH',
        url: `/api/flight-legs/${leg1Id}/delay`,
        headers: authHeaders,
        payload: {
          delayMinutes: cfg.delayMinutes,
          status: cfg.status ?? 'DELAYED',
          delayReason: `Scenario ${cfg.label} test disruption`,
        },
      });
    }

    await app.inject({
      method: 'POST',
      url: '/api/meetings',
      headers: authHeaders,
      payload: {
        tripId,
        title: `Scenario ${cfg.label} Meeting`,
        location: 'Downtown Office',
        scheduledStart: mtgStart.toISOString(),
        scheduledEnd: mtgEnd.toISOString(),
        importance: cfg.importance,
        flexibility: cfg.flexibility,
      },
    });

    const orch = await app.inject({ method: 'POST', url: `/api/orchestrate/${tripId}`, headers: authHeaders, payload: {} });
    expect(orch.statusCode).toBe(200);
    const orchData = orch.json().data;
    expect(cfg.expectedPolicies).toContain(orchData.policy);

    const notif = await app.inject({
      method: 'POST',
      url: '/api/notifications/compose',
      headers: authHeaders,
      payload: { tripId, channel: 'IN_APP', audience: 'traveller' },
    });
    expect(notif.statusCode).toBe(201);

    if (cfg.requiresApproval) {
      const state = await app.inject({ method: 'GET', url: `/api/orchestrate/${tripId}`, headers: authHeaders });
      const plan = state.json().data.recoveryPlans?.[0];
      if (plan) {
        const approve = await app.inject({
          method: 'POST',
          url: `/api/orchestrate/approve/${tripId}`,
          headers: { authorization: `Bearer ${approverToken}` },
          payload: { response: 'APPROVED', recoveryPlanId: plan.id },
        });
        expect(approve.statusCode).toBe(200);
      }
    }

    const verifiers = await app.inject({ method: 'POST', url: `/api/verifications/run/${tripId}`, headers: authHeaders, payload: {} });
    expect(verifiers.statusCode).toBe(200);
    expect(verifiers.json().data.passedCount).toBe(14);

    return {
      policy: orchData.policy as string,
      pArrive: orchData.agents.time.pArriveByDeadline as number,
      reward: notif.json().data.reward.combined as number,
      latencyMs: Math.round(performance.now() - t0),
    };
  }

  it('executes Scenarios A-F end-to-end and verifies latency, reward, Brier score, and 14 verifiers', async () => {
    const scenarioConfigs = [
      {
        label: 'A-Minor',
        delayMinutes: 10,
        minutesUntilArrival: 90,
        minutesUntilMeeting: 300,
        importance: 'LOW' as const,
        flexibility: 'FLEXIBLE' as const,
        requiresApproval: false,
        expectedPolicies: ['NORMAL'],
      },
      {
        label: 'B-Major',
        delayMinutes: 110,
        minutesUntilArrival: 150,
        minutesUntilMeeting: 160,
        importance: 'CRITICAL' as const,
        flexibility: 'RIGID' as const,
        requiresApproval: true,
        expectedPolicies: ['CRITICAL'],
      },
      {
        label: 'C-OnTime',
        delayMinutes: 0,
        minutesUntilArrival: 60,
        minutesUntilMeeting: 240,
        importance: 'LOW' as const,
        flexibility: 'FLEXIBLE' as const,
        requiresApproval: false,
        expectedPolicies: ['NORMAL'],
      },
      {
        label: 'D-Cancelled',
        delayMinutes: 180,
        status: 'CANCELLED',
        minutesUntilArrival: 240,
        minutesUntilMeeting: 220,
        importance: 'HIGH' as const,
        flexibility: 'RIGID' as const,
        hasSecondLeg: true,
        connectionGapMinutes: 15,
        requiresApproval: true,
        expectedPolicies: ['CONNECTION', 'CRITICAL'],
      },
      {
        label: 'E-MissedConn',
        delayMinutes: 75,
        minutesUntilArrival: 140,
        minutesUntilMeeting: 240,
        importance: 'HIGH' as const,
        flexibility: 'SOMEWHAT_FLEXIBLE' as const,
        hasSecondLeg: true,
        connectionGapMinutes: 25,
        requiresApproval: true,
        expectedPolicies: ['CONNECTION', 'CRITICAL'],
      },
      {
        label: 'F-Warning',
        delayMinutes: 45,
        minutesUntilArrival: 130,
        minutesUntilMeeting: 185,
        importance: 'HIGH' as const,
        flexibility: 'SOMEWHAT_FLEXIBLE' as const,
        requiresApproval: false,
        expectedPolicies: ['WARNING', 'CRITICAL'],
      },
    ];
    const results = [];
    for (const cfg of scenarioConfigs) {
      results.push(await runCanonicalScenario(cfg));
    }

    const targets = [1, 0, 1, 0, 0, 1];
    const brier =
      results.reduce((acc, r, i) => acc + Math.pow(r.pArrive - targets[i]!, 2), 0) / results.length;
    expect(brier).toBeLessThan(0.25);
    for (const r of results) {
      expect(r.reward).toBeGreaterThanOrEqual(0.7);
      expect(r.latencyMs).toBeLessThan(10000);
    }
  }, 30_000);
});
