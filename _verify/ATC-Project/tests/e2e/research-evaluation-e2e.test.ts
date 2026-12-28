import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '../../ATC-Backend/server');
process.env.DATABASE_URL = path.resolve(serverDir, '../database/atc-test.db');
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.APPROVAL_SERVICE_TOKEN = 'test-approval-token';
process.env.DRY_RUN_MODE = 'true';

const T0 = Date.UTC(2026, 11, 21, 8, 0, 0, 0);

let app: FastifyInstance;
let adminToken = '';

async function loginAdmin(): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email: 'admin@acme.com', password: 'atc-admin-2026' },
  });
  expect(res.statusCode).toBe(200);
  return res.json().data.token as string;
}

describe('E2E: Research Evaluation Metrics, 3-System Benchmarks & Persistence', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../../ATC-Backend/server/src/index.js');
    app = await buildApp();
    await app.ready();
    adminToken = await loginAdmin();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('Acceptance 1: freezes immutable baseline & preserves unaffected commitments across multiple disruptions (CPR=100%)', async () => {
    const tripId = `TRIP-CPR-${Date.now()}`;
    const freezeRes = await app.inject({
      method: 'POST',
      url: '/api/research/cpr/freeze',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId,
        commitments: [
          { id: 'c-flt1', commitmentType: 'FLIGHT', externalRefId: 'leg-1', title: 'AA100', startAt: T0, endAt: T0 + 4 * 3600_000, costUsd: 500, currency: 'USD' },
          { id: 'c-flt2', commitmentType: 'FLIGHT', externalRefId: 'leg-2', title: 'AA101 Return', startAt: T0 + 48 * 3600_000, endAt: T0 + 52 * 3600_000, costUsd: 500, currency: 'USD' },
          { id: 'c-htl', commitmentType: 'HOTEL', externalRefId: 'htl-1', title: 'Peninsula NY', startAt: T0 + 5 * 3600_000, endAt: T0 + 45 * 3600_000, costUsd: 400, currency: 'USD' },
          { id: 'c-mtg', commitmentType: 'MEETING', externalRefId: 'mtg-1', title: 'Board Review', startAt: T0 + 7 * 3600_000, endAt: T0 + 8 * 3600_000, costUsd: 0, currency: 'USD' },
        ],
      },
    });
    expect(freezeRes.statusCode).toBe(201);
    const baselineId = freezeRes.json().data.baseline.id;

    // Multi-disruption evaluation: only c-flt1 disrupted; c-flt2, c-htl, c-mtg unaffected and preserved
    const evalRes = await app.inject({
      method: 'POST',
      url: '/api/research/cpr/evaluate',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId,
        baselineId,
        systemName: 'PROPOSED_ATC',
        disruptedCommitmentIds: ['c-flt1'],
        disruptionEventIds: ['evt-1', 'evt-2'],
        recoveredStates: [
          { commitmentId: 'c-flt1', status: 'MODIFIED', startAt: T0 + 3600_000, endAt: T0 + 5 * 3600_000, reason: 'Rebooked flight' },
          { commitmentId: 'c-flt2', status: 'PRESERVED' },
          { commitmentId: 'c-htl', status: 'PRESERVED' },
          { commitmentId: 'c-mtg', status: 'PRESERVED' },
        ],
      },
    });
    expect(evalRes.statusCode).toBe(201);
    expect(evalRes.json().data.evaluation.cprPercent).toBe(100);
    expect(evalRes.json().data.evaluation.unnecessaryChanges).toBe(0);
    expect(evalRes.json().data.evaluation.disruptionCount).toBe(2);
  });

  it('Acceptance 2, 3 & 4: rejects invalid MCT connections, hotel operating-hour conflicts, and budget violations', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/research/cfs/validate',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: 'TRIP-CFS-CHECK',
        systemName: 'STATIC_RULE_BASED',
        itinerary: {
          legs: [
            { id: 'l1', flightNumber: 'UA1', departureAirport: 'SFO', arrivalAirport: 'ORD', departureAt: T0, arrivalAt: T0 + 3 * 3600_000 },
            { id: 'l2', flightNumber: 'UA2', departureAirport: 'ORD', arrivalAirport: 'JFK', departureAt: T0 + 3.25 * 3600_000, arrivalAt: T0 + 8.5 * 3600_000 },
          ],
          hotels: [
            { id: 'h1', hotelName: 'Strict Cutoff Hotel', checkIn: T0 + 5 * 3600_000, checkOut: T0 + 24 * 3600_000, lateCheckInAllowed: false, lateCheckInCutoff: T0 + 7 * 3600_000 },
          ],
          meetings: [],
          totalRecoveryCostUsd: 620,
        },
        constraints: {
          budgetCapUsd: 400,
          defaultMctMinutes: 45,
          hotelOperatingHours: { lateCheckInAllowed: false, checkInCutoffAt: T0 + 7 * 3600_000 },
        },
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().rejectedBeforeExecution).toBe(true);
    const data = res.json().data;
    expect(data.feasible).toBe(false);
    expect(data.hardViolations.map((v: any) => v.category)).toEqual(
      expect.arrayContaining(['MIN_CONNECTION_TIME', 'HOTEL_OPERATING_HOURS', 'BUDGET_CAP']),
    );
  });

  it('Acceptance 5 & 6: secures/verifies inventory before announcement and calculates PLG accurately', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/research/plg/record',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: 'TRIP-PLG-01',
        systemName: 'PROPOSED_ATC',
        scenarioType: 'EARLY_WARNING_REPRODUCIBLE',
        earlyWarningSignalAt: T0 - 50 * 60_000,
        aiDetectedAt: T0 - 49 * 60_000,
        inventorySearchedAt: T0 - 48 * 60_000,
        availabilityVerifiedAt: T0 - 47 * 60_000,
        inventoryHoldAt: T0 - 46 * 60_000,
        inventoryConfirmedAt: T0 - 40 * 60_000,
        officialDisruptionAt: T0 - 10 * 60_000,
        revalidatedBeforeExecAt: T0 - 9 * 60_000,
        providerConfirmationRef: 'DUFFEL-CONF-PLG01',
        holdState: 'CONFIRMED',
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().data.eligibleForPlg).toBe(true);
    expect(res.json().data.plgMinutes).toBe(30);
  });

  it('Acceptance 7: normalizes currency and prevents duplicate recovery expenses (NRCD)', async () => {
    const evtId = `revt-nrcd-${Date.now()}`;
    const k1 = `exp-key-1-${Date.now()}`;

    const e1 = await app.inject({
      method: 'POST',
      url: '/api/research/nrcd/expense',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: 'TRIP-NRCD-01',
        recoveryEventId: evtId,
        systemName: 'PROPOSED_ATC',
        category: 'FLIGHT_FARE_DIFF',
        originalAmount: 200,
        originalCurrency: 'EUR', // 200 * 1.08 = 216 USD
        costType: 'CONFIRMED',
        idempotencyKey: k1,
        description: 'Rebooking fare difference in EUR',
      },
    });
    expect(e1.statusCode).toBe(201);
    expect(e1.json().data.expense.normalizedUsd).toBe(216);

    // Duplicate submission with same idempotencyKey must NOT double count
    const dup = await app.inject({
      method: 'POST',
      url: '/api/research/nrcd/expense',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: 'TRIP-NRCD-01',
        recoveryEventId: evtId,
        systemName: 'PROPOSED_ATC',
        category: 'FLIGHT_FARE_DIFF',
        originalAmount: 200,
        originalCurrency: 'EUR',
        costType: 'CONFIRMED',
        idempotencyKey: k1,
        description: 'Duplicate retry',
      },
    });
    expect(dup.statusCode).toBe(200);
    expect(dup.json().data.duplicate).toBe(true);

    const nrcdRes = await app.inject({
      method: 'POST',
      url: '/api/research/nrcd/evaluate',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: 'TRIP-NRCD-01',
        recoveryEventId: evtId,
        reactiveManualCostUsd: 500,
      },
    });
    expect(nrcdRes.statusCode).toBe(201);
    expect(nrcdRes.json().data.evaluation.atcTotalCostUsd).toBe(216);
    expect(nrcdRes.json().data.evaluation.netRecoveryCostDeltaUsd).toBe(-284);
    expect(nrcdRes.json().data.evaluation.costSavingsPct).toBe(56.8);
  });

  it('Acceptance 8, 9, 11 & 12: runs 3-system experiment, blocks TRAIN leakage, reproduces, exports report, and survives server restart', async () => {
    // 1. Data leakage prevention check: running eval on TRAIN split must fail 400
    const leakRes = await app.inject({
      method: 'POST',
      url: '/api/research/experiments/run',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { name: 'Leakage Check', datasetId: 'ds-train-v1', trialsPerScenario: 1 },
    });
    expect(leakRes.statusCode).toBe(400);
    expect(leakRes.json().error.toLowerCase()).toContain('leakage');

    // 2. Run 3-system benchmark experiment on EVALUATION split
    const runRes = await app.inject({
      method: 'POST',
      url: '/api/research/experiments/run',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { name: 'Acceptance Three-System Benchmark', datasetId: 'ds-eval-v1', trialsPerScenario: 2, seedBase: 100 },
    });
    expect(runRes.statusCode).toBe(201);
    const exp = runRes.json().data.experiment;
    const summary = runRes.json().data.summary;
    expect(summary.totalTrialsExecuted).toBe(18); // 3 scenarios * 2 trials * 3 systems
    expect(summary.bySystem.PROPOSED_ATC.cpr.mean).toBeGreaterThanOrEqual(summary.bySystem.SINGLE_PROMPT_LLM.cpr.mean);
    expect(summary.bySystem.PROPOSED_ATC.cfsPercent).toBeGreaterThanOrEqual(summary.bySystem.STATIC_RULE_BASED.cfsPercent);

    // 3. Reproduce exact experiment configuration
    const repRes = await app.inject({
      method: 'POST',
      url: `/api/research/experiments/${exp.id}/reproduce`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {},
    });
    expect(repRes.statusCode).toBe(201);
    expect(repRes.json().data.deterministicMatch).toBe(true);

    // 4. Export Markdown, CSV, JSON reports from persisted data
    const mdRes = await app.inject({
      method: 'GET',
      url: `/api/research/experiments/${exp.id}/report?format=markdown`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(mdRes.statusCode).toBe(200);
    expect(mdRes.body).toContain(exp.id);
    expect(mdRes.body).toContain('PROPOSED_ATC');

    const csvRes = await app.inject({
      method: 'GET',
      url: `/api/research/experiments/${exp.id}/report?format=csv`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.body).toContain('cprPercent,cfsFeasible');

    // 5. Simulate backend restart: close Fastify app and build fresh instance on same SQLite DB
    await app.close();
    const { buildApp } = await import('../../ATC-Backend/server/src/index.js');
    app = await buildApp();
    await app.ready();

    const afterRestart = await app.inject({
      method: 'GET',
      url: `/api/research/experiments/${exp.id}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(afterRestart.statusCode).toBe(200);
    expect(afterRestart.json().data.experiment.id).toBe(exp.id);
    expect(afterRestart.json().data.trials.length).toBe(18);
  });
});
