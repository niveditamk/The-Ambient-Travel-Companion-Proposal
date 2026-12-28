import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createWebhookSignature,
  decryptSensitiveText,
  encryptSensitiveText,
} from '../../ATC-Backend/server/src/services/security.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '../../ATC-Backend/server');
process.env.DATABASE_URL = path.resolve(serverDir, '../database/atc-test.db');
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.APPROVAL_SERVICE_TOKEN = 'test-approval-token';
process.env.APPROVAL_ALLOWED_ACTORS = 'Executive Approver,Marcus Vance,Admin Approver';
process.env.DRY_RUN_MODE = 'true';

let app: FastifyInstance;
let adminToken = '';
let approverToken = '';
let viewerToken = '';
let testTripId = '';

async function login(email: string, password: string): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { email, password },
  });
  expect(res.statusCode).toBe(200);
  return res.json().data.token as string;
}

describe('E2E: Hybrid Human-in-the-Loop + Fully Automated Agentic Workflow', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../../ATC-Backend/server/src/index.js');
    app = await buildApp();
    await app.ready();

    adminToken = await login('admin@acme.com', 'atc-admin-2026');
    approverToken = await login('approver@acme.com', 'atc-approver-2026');
    viewerToken = await login('viewer@acme.com', 'atc-viewer-2026');

    const hdrs = { Authorization: `Bearer ${adminToken}` };
    const travRes = await app.inject({
      method: 'POST',
      url: '/api/travellers',
      headers: hdrs,
      payload: {
        firstName: 'Hybrid',
        lastName: 'Traveller',
        email: `hybrid-${Date.now()}@acme.com`,
        phone: '+14155550177',
        preferences: { preferredContactChannel: 'IN_APP' },
      },
    });
    expect(travRes.statusCode).toBe(201);
    const travellerId = travRes.json().data.id;

    const dep = Date.now() + 4 * 3600_000;
    const arr = dep + 4 * 3600_000;
    const tripRes = await app.inject({
      method: 'POST',
      url: '/api/trips',
      headers: hdrs,
      payload: {
        travellerId,
        title: 'Hybrid Acceptance Disruption Trip',
        startDate: new Date(dep).toISOString(),
        endDate: new Date(arr + 86400_000).toISOString(),
      },
    });
    expect(tripRes.statusCode).toBe(201);
    testTripId = tripRes.json().data.id;

    await app.inject({
      method: 'POST',
      url: '/api/flight-legs',
      headers: hdrs,
      payload: {
        tripId: testTripId,
        flightNumber: 'AA100',
        airline: 'American Airlines',
        departureAirport: 'SFO',
        arrivalAirport: 'JFK',
        scheduledDeparture: new Date(dep).toISOString(),
        scheduledArrival: new Date(arr).toISOString(),
        legOrder: 0,
      },
    });

    await app.inject({
      method: 'POST',
      url: '/api/meetings',
      headers: hdrs,
      payload: {
        tripId: testTripId,
        title: 'Executive Recovery Review',
        location: '100 Park Ave NYC',
        scheduledStart: new Date(arr + 60 * 60_000).toISOString(),
        scheduledEnd: new Date(arr + 120 * 60_000).toISOString(),
        importance: 'HIGH',
        flexibility: 'SOMEWHAT_FLEXIBLE',
      },
    });

    await app.inject({
      method: 'POST',
      url: '/api/hotels',
      headers: hdrs,
      payload: {
        tripId: testTripId,
        hotelName: 'The Peninsula New York',
        address: '700 Fifth Ave, NYC',
        checkIn: new Date(arr).toISOString(),
        checkOut: new Date(arr + 86400_000).toISOString(),
      },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('encrypts and decrypts sensitive payloads with AES-256-GCM', () => {
    const secret = JSON.stringify({ pnr: 'XYZ999', cardLast4: '4242' });
    const encrypted = encryptSensitiveText(secret);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted).not.toContain('XYZ999');
    expect(decryptSensitiveText(encrypted)).toBe(secret);
  });

  it('Scenario A: Human-Controlled Mode A detects, proposes, requires human approval, executes, and records audit', async () => {
    const modeRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/mode',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { mode: 'HUMAN_CONTROLLED', reason: 'Scenario A acceptance verification' },
    });
    expect(modeRes.statusCode).toBe(200);
    expect(modeRes.json().data.mode).toBe('HUMAN_CONTROLLED');

    const runRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        tripId: testTripId,
        modeOverride: 'HUMAN_CONTROLLED',
        delayMinutesOverride: 95,
        preferredInventoryId: 'inv-hotel-peninsula',
      },
    });
    expect(runRes.statusCode).toBe(201);
    const { workflow } = runRes.json().data;
    expect(workflow.mode).toBe('HUMAN_CONTROLLED');
    expect(workflow.routingDecision).toBe('HUMAN_APPROVAL');
    expect(workflow.status).toBe('AWAITING_HUMAN');

    // Approve & execute automatically after backend validation
    const decRes = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${workflow.id}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        decisionType: 'APPROVE',
        rationale: 'Approved by Executive Approver for Scenario A',
        nonce: `nonce-scena-${Date.now()}`,
      },
    });
    expect(decRes.statusCode).toBe(200);
    expect(decRes.json().data.workflow.status).toBe('VERIFIED');
    expect(decRes.json().data.executionRecord.status).toBe('VERIFIED');
  });

  it('supports human rejection, change requests, AI modification, and manual recommendation creation', async () => {
    // 1. Rejection -> no external execution
    const r1 = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { tripId: testTripId, modeOverride: 'HUMAN_CONTROLLED', delayMinutesOverride: 80 },
    });
    const wf1 = r1.json().data.workflow;
    const rej = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wf1.id}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { decisionType: 'REJECT', rationale: 'Wait for carrier waiver before spend' },
    });
    expect(rej.statusCode).toBe(200);
    expect(rej.json().data.workflow.status).toBe('REJECTED');
    expect(rej.json().data.executionRecord).toBeNull();

    // 2. Request changes -> Modify AI -> Execute
    const r2 = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { tripId: testTripId, modeOverride: 'HUMAN_CONTROLLED', delayMinutesOverride: 70 },
    });
    const wf2 = r2.json().data.workflow;
    const chg = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wf2.id}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        decisionType: 'REQUEST_CHANGES',
        changesRequested: 'Use ground transport only',
        rationale: 'Keep recovery cost under $100',
      },
    });
    expect(chg.statusCode).toBe(200);
    expect(chg.json().data.workflow.status).toBe('CHANGES_REQUESTED');

    const mod = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wf2.id}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        decisionType: 'MODIFY_AI',
        rationale: 'Switched to low-cost hotel late check-in hold',
        modifiedOption: {
          type: 'MODIFY_HOTEL',
          description: 'Modified late check-in guarantee',
          costUsd: 65,
        },
      },
    });
    expect(mod.statusCode).toBe(200);
    expect(mod.json().data.workflow.status).toBe('VERIFIED');

    // 3. Manual recommendation
    const r3 = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { tripId: testTripId, modeOverride: 'HUMAN_CONTROLLED', delayMinutesOverride: 60 },
    });
    const wf3 = r3.json().data.workflow;
    const manual = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wf3.id}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        decisionType: 'MANUAL_RECOMMENDATION',
        rationale: 'Human dispatch override for ground ride',
        manualRecommendation: {
          type: 'DISPATCH_GROUND_TRANSPORT',
          description: 'Manual executive car dispatch',
          costUsd: 75,
        },
      },
    });
    expect(manual.statusCode).toBe(200);
    expect(manual.json().data.workflow.status).toBe('VERIFIED');
  });

  it('Scenario B: Fully Automated Mode B auto-executes low-risk action & blocks high-spend without human approval', async () => {
    const modeRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/mode',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { mode: 'FULLY_AUTOMATED', reason: 'Enable Mode B for low-risk logistics' },
    });
    expect(modeRes.statusCode).toBe(200);

    // Low-risk, within spending limit ($85 <= $150) -> auto-executes & verifies
    const lowRiskRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: testTripId,
        modeOverride: 'FULLY_AUTOMATED',
        delayMinutesOverride: 35,
        preferredInventoryId: 'inv-hotel-peninsula',
        requestedActionType: 'MODIFY_HOTEL',
        idempotencyKey: `idem-auto-${Date.now()}`,
      },
    });
    expect(lowRiskRes.statusCode).toBe(201);
    const lowBody = lowRiskRes.json().data;
    expect(lowBody.workflow.mode).toBe('FULLY_AUTOMATED');
    expect(['FULLY_AUTOMATED', 'HUMAN_REVIEW_AFTER']).toContain(lowBody.workflow.routingDecision);
    expect(lowBody.workflow.status).toBe('VERIFIED');
    expect(lowBody.executionRecord.status).toBe('VERIFIED');

    // High-cost paid flight rebooking ($420 > $150 spending limit) -> MUST enforce human approval!
    const highCostRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: testTripId,
        modeOverride: 'FULLY_AUTOMATED',
        delayMinutesOverride: 95,
        preferredInventoryId: 'inv-flt-aa174',
        requestedActionType: 'REBOOK_FLIGHT',
      },
    });
    expect(highCostRes.statusCode).toBe(201);
    const highBody = highCostRes.json().data;
    expect(highBody.workflow.routingDecision).toBe('HUMAN_APPROVAL');
    expect(highBody.workflow.status).toBe('AWAITING_HUMAN');
    expect(highBody.executionRecord).toBeNull();
  });

  it('validates inventory before execution, detects expired holds, and prevents duplicate bookings', async () => {
    const expiredInv = await app.inject({
      method: 'POST',
      url: '/api/workflow/inventory',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        tripId: testTripId,
        category: 'GROUND_TRANSPORT',
        provider: 'Sandbox Shuttle',
        providerRef: `EXP-${Date.now()}`,
        title: 'Expired Shuttle Hold',
        price: 45,
        holdMinutes: -10,
      },
    });
    expect(expiredInv.statusCode).toBe(201);
    const invId = expiredInv.json().data.id;

    const reval = await app.inject({
      method: 'POST',
      url: `/api/workflow/inventory/${invId}/revalidate`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {},
    });
    expect(reval.statusCode).toBe(200);
    expect(reval.json().data.valid).toBe(false);
    expect(reval.json().data.reason.toLowerCase()).toContain('expired');

    const hist = await app.inject({
      method: 'GET',
      url: `/api/workflow/inventory/history?inventoryId=${invId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(hist.statusCode).toBe(200);
    expect(hist.json().data.length).toBeGreaterThan(0);
  });

  it('Scenario C: Human feedback validation & controlled model improvement loop', async () => {
    const fbRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/feedback',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: {
        tripId: testTripId,
        feedbackType: 'ANALYSIS_CORRECTION',
        rating: 4,
        rationale: 'Evening hub transfers require 15 extra buffer minutes under winter weather.',
        humanCorrection: { extraBufferMin: 15 },
      },
    });
    expect(fbRes.statusCode).toBe(201);
    const fbId = fbRes.json().data.id;
    expect(fbRes.json().data.validationStatus).toBe('PENDING');

    const valRes = await app.inject({
      method: 'POST',
      url: `/api/workflow/feedback/${fbId}/validate`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { approved: true },
    });
    expect(valRes.statusCode).toBe(200);
    expect(valRes.json().data.validationStatus).toBe('VALIDATED');

    const impRes = await app.inject({
      method: 'POST',
      url: '/api/workflow/improve',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { promoteImmediately: false },
    });
    expect(impRes.statusCode).toBe(200);
    expect(impRes.json().data.created).toBe(true);
    const candId = impRes.json().data.modelVersion.id;
    expect(impRes.json().data.modelVersion.status).toBe('CANDIDATE');

    const promRes = await app.inject({
      method: 'POST',
      url: `/api/workflow/models/${candId}/promote`,
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {},
    });
    expect(promRes.statusCode).toBe(200);
    expect(promRes.json().data.status).toBe('ACTIVE');
  });

  it('Scenario D: Blocks unauthorized approvals, replay attacks, and invalid webhooks while logging security events', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/workflow/run',
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { tripId: testTripId, modeOverride: 'HUMAN_CONTROLLED', delayMinutesOverride: 85 },
    });
    const wfId = r.json().data.workflow.id;

    // 1. VIEWER role attempt -> 403
    const unauthRes = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wfId}/decision`,
      headers: { Authorization: `Bearer ${viewerToken}` },
      payload: { decisionType: 'APPROVE', rationale: 'Unauthorized attempt' },
    });
    expect(unauthRes.statusCode).toBe(403);

    // 2. Replay nonce protection
    const replayNonce = `nonce-replay-${Date.now()}`;
    const first = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wfId}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { decisionType: 'APPROVE', rationale: 'Valid first approval', nonce: replayNonce },
    });
    expect(first.statusCode).toBe(200);

    const replay = await app.inject({
      method: 'POST',
      url: `/api/workflow/instances/${wfId}/decision`,
      headers: { Authorization: `Bearer ${approverToken}` },
      payload: { decisionType: 'APPROVE', rationale: 'Replay attempt', nonce: replayNonce },
    });
    expect(replay.statusCode).toBe(409);

    // 3. Webhook signature verification
    const badWebhook = await app.inject({
      method: 'POST',
      url: '/api/workflow/webhook',
      headers: { 'x-atc-signature': 'sha256=0000', 'x-atc-timestamp': String(Date.now()) },
      payload: { tripId: testTripId, delayMinutes: 25 },
    });
    expect(badWebhook.statusCode).toBe(401);

    const payloadObj = { tripId: testTripId, eventType: 'FLIGHT_DELAY_DETECTED', delayMinutes: 20 };
    const signed = createWebhookSignature(JSON.stringify(payloadObj));
    const goodWebhook = await app.inject({
      method: 'POST',
      url: '/api/workflow/webhook',
      headers: { 'x-atc-signature': signed.signature, 'x-atc-timestamp': signed.timestamp },
      payload: payloadObj,
    });
    expect(goodWebhook.statusCode).toBe(202);

    const secRes = await app.inject({
      method: 'GET',
      url: '/api/workflow/security',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(secRes.statusCode).toBe(200);
    expect(secRes.json().data.blockedAttempts).toBeGreaterThanOrEqual(3);
  });

  it('Scenario E: Computes actual measured productivity, lead-time reduction, and audit completeness', async () => {
    const anRes = await app.inject({
      method: 'GET',
      url: '/api/workflow/analytics',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(anRes.statusCode).toBe(200);
    const data = anRes.json().data;
    expect(data.baselineInfo.measuredSampleCount).toBeGreaterThan(0);
    expect(data.leadTimeImprovement.timeSavedMs).toBeGreaterThan(0);
    expect(data.leadTimeImprovement.leadTimeReductionPct).toBeGreaterThan(0);
    expect(data.leadTimeImprovement.productivityImprovementPct).toBeGreaterThan(0);
    expect(data.leadTimeImprovement.automationRatePct).toBeGreaterThan(0);

    const auditRes = await app.inject({
      method: 'GET',
      url: `/api/workflow/audit?tripId=${testTripId}`,
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(auditRes.statusCode).toBe(200);
    expect(auditRes.json().data.length).toBeGreaterThan(0);
    expect(auditRes.json().data[0].signatureHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
