import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { asc, eq } from 'drizzle-orm';
import { events } from '../../ATC-Backend/packages/db/src/schema.js';
import {
  evaluateCommitmentPreservation,
  freezeItineraryBaseline,
} from '../../ATC-Backend/server/src/services/research-metrics.service.js';
import {
  executeSinglePromptBaseline,
  type BenchmarkScenarioPacket,
} from '../../ATC-Backend/server/src/services/benchmark-systems.service.js';
import {
  PersistentEventWorker,
  enqueueEvent,
} from '../../ATC-Backend/server/src/services/event-worker.service.js';
import { rollbackModelVersion } from '../../ATC-Backend/server/src/services/hybrid-workflow.service.js';
import { createWebhookSignature } from '../../ATC-Backend/server/src/services/security.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '../../ATC-Backend/server');
process.env.DATABASE_URL = path.resolve(serverDir, '../database/atc-test.db');
process.env.JWT_SECRET = 'regression-jwt-secret-2026';
process.env.APPROVAL_SERVICE_TOKEN = 'regression-approval-token';
process.env.DRY_RUN_MODE = 'true';

let app: FastifyInstance;
let adminToken = '';
let approverToken = '';
let travellerToken = '';
let viewerToken = '';
let regressionTripId = '';

async function loginAs(email: string, password: string) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
  });
  expect(res.statusCode).toBe(200);
  return {
    token: res.json().data.token as string,
    cookies: (res.headers['set-cookie'] as string[] | string) || [],
  };
}

describe('Regression Suite: Audit Defects, Security, ML Retraining & Persistent Recovery', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../../ATC-Backend/server/src/index.js');
    app = await buildApp();
    await app.ready();

    adminToken = (await loginAs('admin@acme.com', 'atc-admin-2026')).token;
    approverToken = (await loginAs('approver@acme.com', 'atc-approver-2026')).token;
    travellerToken = (await loginAs('sarah.chen@acme.com', 'atc-traveller-2026')).token;
    viewerToken = (await loginAs('viewer@acme.com', 'atc-viewer-2026')).token;
  }, 30_000);

  afterAll(async () => {
    await app?.close();
  });

  it('1. Marks missing commitment records as MISSING in CPR (never auto-preserved)', async () => {
    const T0 = Date.UTC(2026, 11, 22, 9, 0, 0, 0);
    const tripId = `TRIP-MISS-${Date.now()}`;
    const frozen = await freezeItineraryBaseline(app.db, {
      tripId,
      commitments: [
        {
          id: 'c-flt-1',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-1',
          title: 'AA 100',
          origin: 'SFO',
          destination: 'JFK',
          startAt: T0,
          endAt: T0 + 5 * 3600_000,
          costUsd: 400,
        },
        {
          id: 'c-htl-1',
          commitmentType: 'HOTEL',
          externalRefId: 'htl-1',
          title: 'Peninsula NY',
          location: 'NYC',
          startAt: T0 + 6 * 3600_000,
          endAt: T0 + 28 * 3600_000,
          costUsd: 350,
        },
        {
          id: 'c-mtg-1',
          commitmentType: 'MEETING',
          externalRefId: 'mtg-1',
          title: 'Board Strategy',
          location: 'Midtown',
          startAt: T0 + 7 * 3600_000,
          endAt: T0 + 8 * 3600_000,
          costUsd: 0,
        },
      ],
    });

    // Omit c-htl-1 completely and change c-mtg-1 location -> only 0 of 2 unaffected preserved => CPR=0%
    const evalRes = await evaluateCommitmentPreservation(app.db, {
      tripId,
      baselineId: frozen.baseline.id,
      systemName: 'SINGLE_PROMPT_LLM',
      disruptedCommitmentIds: ['c-flt-1'],
      recoveredStates: [
        {
          commitmentId: 'c-flt-1',
          status: 'MODIFIED',
          origin: 'SFO',
          destination: 'JFK',
          startAt: T0 + 2 * 3600_000,
          endAt: T0 + 7 * 3600_000,
        },
        // c-htl-1 intentionally omitted!
        {
          commitmentId: 'c-mtg-1',
          status: 'PRESERVED',
          location: 'Brooklyn (Changed)',
        },
      ],
    });

    expect(evalRes.evaluation.cprPercent).toBe(0);
    const hotelDiff = evalRes.diffs.find((d) => d.commitmentId.endsWith('c-htl-1'));
    expect(hotelDiff?.recoveredStatus).toBe('MISSING');
    expect(hotelDiff?.unnecessaryChange).toBe(true);
  });

  it('2. Single-prompt LLM baseline selection strictly reflects actual parsed LLM output', async () => {
    const T0 = Date.UTC(2026, 11, 22, 10, 0, 0, 0);
    const packet: BenchmarkScenarioPacket = {
      scenarioId: 'SCN-LLM-DRIVER',
      tripId: 'TRIP-LLM-DRIVER',
      name: 'Custom LLM Option Selection Test',
      description: 'Verify differing LLM outputs directly select different inventory options',
      initialCommitments: [
        {
          id: 'c-flt',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-1',
          title: 'UA100',
          origin: 'SFO',
          destination: 'JFK',
          startAt: T0,
          endAt: T0 + 4 * 3600_000,
          costUsd: 400,
        },
      ],
      disruptions: [
        { eventId: 'evt-1', commitmentId: 'c-flt', delayMinutes: 90, reason: 'ATC flow' },
      ],
      constraints: { budgetCapUsd: 1000, defaultMctMinutes: 45 },
      inventorySnapshot: [
        {
          id: 'opt-cheap',
          category: 'FLIGHT',
          provider: 'SimAir',
          providerRef: 'SIM-CHEAP',
          flightNumber: 'SA 101',
          departureAirport: 'SFO',
          arrivalAirport: 'JFK',
          departureAt: T0 + 3600_000,
          arrivalAt: T0 + 5 * 3600_000,
          costUsd: 180,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
          availableUnits: 2,
        },
        {
          id: 'opt-expensive',
          category: 'FLIGHT',
          provider: 'SimAir',
          providerRef: 'SIM-EXP',
          flightNumber: 'SA 202',
          departureAirport: 'SFO',
          arrivalAirport: 'JFK',
          departureAt: T0 + 2 * 3600_000,
          arrivalAt: T0 + 6 * 3600_000,
          costUsd: 620,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
          availableUnits: 2,
        },
      ],
      costAssumptions: {
        reactiveManualCostUsd: 700,
        defaultCancellationPenaltyUsd: 50,
        defaultHotelModUsd: 40,
        defaultTransportUsd: 50,
      },
      earlyWarningSignal: { present: true, signalAt: T0 - 45 * 60_000, confidence: 0.9, source: 'ML' },
      officialDisruptionAt: T0,
      reactiveLeadTimeMinutes: 10,
      isReproducibleTest: true,
    };

    const runA = await executeSinglePromptBaseline(packet, 'Choose option', 'gemma2:9b-instruct-q4_0', async () => ({
      text: JSON.stringify({
        selectedOptionId: 'opt-cheap',
        commitmentDecisions: [{ commitmentId: 'c-flt', status: 'MODIFIED', reason: 'Selected cheaper flight' }],
        rationale: 'Lower fare',
      }),
      model: 'gemma2:9b-instruct-q4_0',
      source: 'CUSTOM_LLM',
    }));

    const runB = await executeSinglePromptBaseline(packet, 'Choose option', 'gemma2:9b-instruct-q4_0', async () => ({
      text: JSON.stringify({
        selectedOptionId: 'opt-expensive',
        commitmentDecisions: [{ commitmentId: 'c-flt', status: 'MODIFIED', reason: 'Selected later flight' }],
        rationale: 'Higher reliability',
      }),
      model: 'gemma2:9b-instruct-q4_0',
      source: 'CUSTOM_LLM',
    }));

    expect(runA.chosenOption?.id).toBe('opt-cheap');
    expect(runA.candidateItinerary.totalRecoveryCostUsd).toBe(180);
    expect(runB.chosenOption?.id).toBe('opt-expensive');
    expect(runB.candidateItinerary.totalRecoveryCostUsd).toBe(620);
  });

  it('3. Blocks public registration of ADMIN/APPROVER/OPERATOR, unauthenticated API access, cross-owner access, unsigned webhooks, and CSRF', async () => {
    for (const badRole of ['ADMIN', 'APPROVER', 'OPERATOR']) {
      const reg = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          fullName: `Escalator ${badRole}`,
          email: `esc-${badRole.toLowerCase()}-${Date.now()}@acme.com`,
          password: 'password123',
          role: badRole,
        },
      });
      expect(reg.statusCode).toBe(403);
    }

    // Direct unauthenticated API calls rejected 401
    expect((await app.inject({ method: 'GET', url: '/api/trips' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/research/overview' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: '/api/workflow/analytics' })).statusCode).toBe(401);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/events',
          payload: { tripId: 'TRIP-NONE', type: 'FLIGHT_DELAY_DETECTED', data: {} },
        })
      ).statusCode,
    ).toBe(401);

    // Create another traveller's trip as admin, then verify sarah.chen@acme.com (TRAVELLER) gets 403
    const travRes = await app.inject({
      method: 'POST',
      url: '/api/travellers',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        firstName: 'Other',
        lastName: 'Person',
        email: `other-${Date.now()}@acme.com`,
      },
    });
    const otherTravId = travRes.json().data.id;
    const otherTripRes = await app.inject({
      method: 'POST',
      url: '/api/trips',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { travellerId: otherTravId, title: 'Private Exec Trip' },
    });
    const otherTripId = otherTripRes.json().data.id;
    regressionTripId = otherTripId;

    const crossRead = await app.inject({
      method: 'GET',
      url: `/api/trips/${otherTripId}`,
      headers: { Authorization: `Bearer ${travellerToken}` },
    });
    expect(crossRead.statusCode).toBe(403);

    // Cookie auth without CSRF token rejected 403 on state-changing endpoint
    const cookieLogin = await loginAs('admin@acme.com', 'atc-admin-2026');
    const cookieArr = Array.isArray(cookieLogin.cookies) ? cookieLogin.cookies : [cookieLogin.cookies];
    const sessionPair = cookieArr.find((c) => c.startsWith('atc_session='))!.split(';')[0]!;
    const csrfPair = cookieArr.find((c) => c.startsWith('atc_csrf='))!.split(';')[0]!;
    const csrfValue = csrfPair.split('=')[1]!;

    const noCsrf = await app.inject({
      method: 'PATCH',
      url: `/api/trips/${otherTripId}/status`,
      headers: { cookie: `${sessionPair}; ${csrfPair}` },
      payload: { status: 'MONITORING' },
    });
    expect(noCsrf.statusCode).toBe(403);

    const withCsrf = await app.inject({
      method: 'PATCH',
      url: `/api/trips/${otherTripId}/status`,
      headers: { cookie: `${sessionPair}; ${csrfPair}`, 'x-csrf-token': csrfValue },
      payload: { status: 'MONITORING' },
    });
    expect(withCsrf.statusCode).toBe(200);
  });

  it('4. Retrains on validated feedback with measured held-out metrics + checkpoint and supports rollback', async () => {
    const fb = await app.inject({
      method: 'POST',
      url: '/api/workflow/feedback',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        tripId: regressionTripId,
        feedbackType: 'ACCEPTANCE_RATIONALE',
        rating: 5,
        rationale: 'Measured confidence adjustment after direct rebook verification.',
      },
    });
    expect(fb.statusCode).toBe(201);
    const fbId = fb.json().data.id;

    await app.inject({
      method: 'POST',
      url: `/api/workflow/feedback/${fbId}/validate`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { approved: true },
    });

    const imp = await app.inject({
      method: 'POST',
      url: '/api/workflow/improve',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { promoteImmediately: true },
    });
    expect(imp.statusCode).toBe(200);
    const impData = imp.json().data;
    expect(impData.created).toBe(true);
    expect(typeof impData.measuredMetrics.brierScore).toBe('number');
    expect(typeof impData.measuredMetrics.baselineBrierScore).toBe('number');
    expect(impData.measuredMetrics.checkpointPath).toBeTruthy();
    expect(fs.existsSync(impData.measuredMetrics.checkpointPath)).toBe(true);

    // Promote second version, then rollback to previous version via API
    const modelsBefore = await app.inject({
      method: 'GET',
      url: '/api/workflow/models',
      headers: { Authorization: `Bearer ${viewerToken}` },
    });
    const list = modelsBefore.json().data as Array<{ id: string; status: string }>;
    const archivedTarget = list.find((m) => m.status === 'ARCHIVED');
    expect(archivedTarget).toBeTruthy();

    const rbRes = await app.inject({
      method: 'POST',
      url: `/api/workflow/models/${archivedTarget!.id}/rollback`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { reason: 'Regression test rollback verification' },
    });
    expect(rbRes.statusCode).toBe(200);
    expect(rbRes.json().data.restored.id).toBe(archivedTarget!.id);
    expect(rbRes.json().data.restored.status).toBe('ACTIVE');

    // Also test programmatic rollback helper directly
    const activeAgain = await rollbackModelVersion(app.db, {
      targetVersionId: impData.modelVersion.id,
      actorId: 'usr-admin-01',
      actorRole: 'ADMIN',
      reason: 'Restore retrained checkpoint after test',
    });
    expect(activeAgain.restored.id).toBe(impData.modelVersion.id);
  });

  it('5. Recovers persistent queue after simulated restart, enforces per-trip sequence order, and routes failures to DLQ', async () => {
    const trav = await app.inject({
      method: 'POST',
      url: '/api/travellers',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { firstName: 'Queue', lastName: 'Worker', email: `qworker-${Date.now()}@acme.com` },
    });
    const dep = Date.now() + 5 * 3600_000;
    const arr = dep + 4 * 3600_000;
    const trip = await app.inject({
      method: 'POST',
      url: '/api/trips',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        travellerId: trav.json().data.id,
        title: 'Persistent Event Recovery Trip',
        startDate: new Date(dep).toISOString(),
        endDate: new Date(arr + 86400_000).toISOString(),
      },
    });
    const tripId = trip.json().data.id;
    await app.inject({
      method: 'POST',
      url: '/api/flight-legs',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId,
        flightNumber: 'AA999',
        airline: 'American',
        departureAirport: 'SFO',
        arrivalAirport: 'JFK',
        scheduledDeparture: new Date(dep).toISOString(),
        scheduledArrival: new Date(arr).toISOString(),
        legOrder: 0,
      },
    });

    // Enqueue 2 events via signed webhook ingress and simulate crash mid-processing on event 1
    const e1Payload = {
      tripId,
      type: 'FLIGHT_DELAY_DETECTED',
      data: { delayMinutes: 45 },
      idempotencyKey: `q-e1-${Date.now()}`,
    };
    const e1Sig = createWebhookSignature(JSON.stringify(e1Payload));
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/events',
      headers: { 'x-atc-signature': e1Sig.signature, 'x-atc-timestamp': e1Sig.timestamp },
      payload: e1Payload,
    });
    expect(res1.statusCode).toBe(201);
    const e1Id = res1.json().data.id;

    const e2Queued = await enqueueEvent(app.db, {
      tripId,
      type: 'FLIGHT_DELAY_DETECTED',
      data: { delayMinutes: 95 },
      idempotencyKey: `q-e2-${Date.now()}`,
    });
    expect(e2Queued.duplicate).toBe(false);

    // Simulate process crash while e1 was PROCESSING
    await app.db.update(events).set({ status: 'PROCESSING', processed: 0 }).where(eq(events.id, e1Id));

    // Restart worker -> recoverOnStartup + strict ordered execution
    const restartedWorker = new PersistentEventWorker(app.db, 50);
    const observedOrder: number[] = [];
    restartedWorker.setTestHook(async (evt) => {
      if (evt.tripId === tripId) {
        observedOrder.push(evt.sequenceNumber);
      }
    });
    const recovered = await restartedWorker.recoverOnStartup();
    expect(recovered).toBeGreaterThanOrEqual(1);
    await restartedWorker.drain(tripId);

    expect(observedOrder).toEqual([1, 2]);
    const finalRows = await app.db
      .select()
      .from(events)
      .where(eq(events.tripId, tripId))
      .orderBy(asc(events.sequenceNumber));
    expect(finalRows.every((r) => r.status === 'COMPLETED' && r.processed === 1)).toBe(true);

    // Retry -> DLQ verification
    const dlqQueued = await enqueueEvent(app.db, {
      tripId,
      type: 'FLIGHT_DELAY_DETECTED',
      data: { forceFail: true },
      idempotencyKey: `q-dlq-${Date.now()}`,
      maxRetries: 1,
    });
    restartedWorker.setTestHook(async () => {
      throw new Error('Simulated downstream outage');
    });
    await restartedWorker.drain(tripId);
    // Push nextRetryAt to now to allow immediate final retry to hit FAILED_DLQ
    await app.db.update(events).set({ nextRetryAt: Date.now() - 1000 }).where(eq(events.id, dlqQueued.event.id));
    await restartedWorker.drain(tripId);

    const [dlqRow] = await app.db.select().from(events).where(eq(events.id, dlqQueued.event.id));
    expect(dlqRow?.status).toBe('FAILED_DLQ');
  });
});
