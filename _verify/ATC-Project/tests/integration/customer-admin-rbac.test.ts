import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../ATC-Backend/server/src/index.js';
import { createHmac } from 'node:crypto';
import { nanoid } from 'nanoid';
import { recoveryPlans, trips } from '../../ATC-Backend/server/src/db/schema.js';
import { eq } from 'drizzle-orm';

describe('Customer vs Admin Portal RBAC & Ownership Isolation', () => {
  let app: FastifyInstance;
  let customerAToken = '';
  let customerBToken = '';
  let adminToken = '';
  let customerATripId = '';
  let customerAPlanId = '';

  beforeAll(async () => {
    process.env.VITEST = 'true';
    process.env.DISABLE_EVENT_WORKER = 'true';
    app = await buildApp();
    await app.ready();

    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'admin@acme.com', password: process.env.ATC_DEV_ADMIN_PASSWORD || 'atc-admin-2026' },
    });
    expect(adminLogin.statusCode).toBe(200);
    adminToken = adminLogin.json().data.token;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('TEST 1: Public registration assigns CUSTOMER role automatically and blocks privileged roles', async () => {
    const escalated = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        fullName: 'Privilege Tester',
        email: `priv-${Date.now()}@example.com`,
        password: 'password123',
        role: 'ADMIN',
      },
    });
    expect(escalated.statusCode).toBe(403);

    const custAEmail = `cust-a-${Date.now()}@example.com`;
    const regA = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        fullName: 'Ananya Sharma',
        email: custAEmail,
        password: 'password123',
      },
    });
    expect(regA.statusCode).toBe(201);
    expect(regA.json().data.user.role).toBe('TRAVELLER');
    customerAToken = regA.json().data.token;

    const custBEmail = `cust-b-${Date.now()}@example.com`;
    const regB = await app.inject({
      method: 'POST',
      url: '/api/auth/customer/register',
      payload: {
        fullName: 'Rohan Nair',
        email: custBEmail,
        mobile: '+919876543210',
        password: 'password123',
        confirmPassword: 'password123',
        acceptTerms: true,
      },
    });
    expect(regB.statusCode).toBe(201);
    expect(regB.json().data.user.role).toBe('TRAVELLER');
    customerBToken = regB.json().data.token;

    // Customer credentials MUST be rejected on /api/auth/admin/login with HTTP 403
    const custOnAdminLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/admin/login',
      payload: { email: custBEmail, password: 'password123' },
    });
    expect(custOnAdminLogin.statusCode).toBe(403);
  });

  it('TEST 5: Customer attempts to access admin APIs receive HTTP 403 while unauthenticated receive 401', async () => {
    const adminEndpoints = [
      '/api/admin/overview',
      '/api/admin/customers',
      '/api/analytics/overview',
      '/api/research/overview',
      '/api/workflow/analytics',
      '/api/workflow/security',
      '/api/pollers',
    ];
    for (const url of adminEndpoints) {
      const unauth = await app.inject({ method: 'GET', url });
      expect(unauth.statusCode).toBe(401);

      const custRes = await app.inject({
        method: 'GET',
        url,
        headers: { Authorization: `Bearer ${customerAToken}` },
      });
      expect(custRes.statusCode).toBe(403);

      const adminRes = await app.inject({
        method: 'GET',
        url,
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(adminRes.statusCode).toBe(200);
    }
  });

  it('TEST 7 & TEST 6: Customer creates a trip persisted under that customer; Customer B cannot access it', async () => {
    const emptyDash = await app.inject({
      method: 'GET',
      url: '/api/customer/dashboard',
      headers: { Authorization: `Bearer ${customerAToken}` },
    });
    expect(emptyDash.statusCode).toBe(200);
    expect(emptyDash.json().data.emptyState).toBe(true);
    expect(emptyDash.json().data.trips).toHaveLength(0);

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/customer/trips',
      headers: { Authorization: `Bearer ${customerAToken}` },
      payload: {
        title: 'Chennai to Delhi Summit',
        departureAirport: 'MAA',
        arrivalAirport: 'DEL',
        flightNumber: 'AI 539',
        airline: 'Air India',
        existingBookingReference: 'PNR-ATCSUM1',
        ticketAmount: 195,
        currency: 'USD',
        hotel: { hotelName: 'The Oberoi New Delhi' },
        meeting: { title: 'Board Architecture Review', importanceWeight: 0.85 },
        ride: {
          type: 'RIDE_HAILING',
          pickupLocation: 'IGI Terminal 3',
          dropoffLocation: 'The Oberoi New Delhi',
          estimatedFare: 28,
        },
      },
    });
    expect(createRes.statusCode).toBe(201);
    customerATripId = createRes.json().data.trip.id;
    expect(createRes.json().data.trip.customerId).toBeTruthy();

    // Customer A can inspect own trip
    const ownRead = await app.inject({
      method: 'GET',
      url: `/api/customer/trips/${customerATripId}`,
      headers: { Authorization: `Bearer ${customerAToken}` },
    });
    expect(ownRead.statusCode).toBe(200);
    expect(ownRead.json().data.flightLegs[0].flightNumber).toBe('AI 539');

    // Customer B receives 403 accessing Customer A's trip via /api/customer and /api/trips
    const crossCustomerApi = await app.inject({
      method: 'GET',
      url: `/api/customer/trips/${customerATripId}`,
      headers: { Authorization: `Bearer ${customerBToken}` },
    });
    expect(crossCustomerApi.statusCode).toBe(403);

    const crossLegacyApi = await app.inject({
      method: 'GET',
      url: `/api/trips/${customerATripId}`,
      headers: { Authorization: `Bearer ${customerBToken}` },
    });
    expect(crossLegacyApi.statusCode).toBe(403);

    const bDash = await app.inject({
      method: 'GET',
      url: '/api/customer/dashboard',
      headers: { Authorization: `Bearer ${customerBToken}` },
    });
    expect(bDash.statusCode).toBe(200);
    expect(bDash.json().data.emptyState).toBe(true);
    expect(bDash.json().data.trips).toHaveLength(0);
  });

  it('TEST 8: Customer approves own recovery proposal and Customer B cannot approve/reject it', async () => {
    const [tripRow] = await app.db.select().from(trips).where(eq(trips.id, customerATripId)).limit(1);
    customerAPlanId = `plan-${nanoid(8)}`;
    await app.db.insert(recoveryPlans).values({
      id: customerAPlanId,
      customerId: tripRow!.customerId,
      tripId: customerATripId,
      options: JSON.stringify([
        {
          id: 'opt-1',
          title: 'Early Rebook UK 834 (MAA -> DEL)',
          airline: 'Vistara',
          estimatedCostUsd: 85,
          timeSavedMinutes: 75,
        },
      ]),
      status: 'PROPOSED',
      createdAt: Date.now(),
    });

    // Customer B blocked from responding to Customer A's proposal
    const forbiddenResp = await app.inject({
      method: 'POST',
      url: `/api/customer/approvals/${customerAPlanId}/respond`,
      headers: { Authorization: `Bearer ${customerBToken}` },
      payload: { decision: 'APPROVE', selectedOptionIndex: 0 },
    });
    expect(forbiddenResp.statusCode).toBe(403);

    // Customer A approves proposal cleanly
    const approveResp = await app.inject({
      method: 'POST',
      url: `/api/customer/approvals/${customerAPlanId}/respond`,
      headers: { Authorization: `Bearer ${customerAToken}` },
      payload: { decision: 'APPROVE', selectedOptionIndex: 0, reason: 'Saves board meeting' },
    });
    expect(approveResp.statusCode).toBe(200);
    expect(approveResp.json().data.status).toBe('APPROVED');

    // Duplicate approve blocked 409
    const dupResp = await app.inject({
      method: 'POST',
      url: `/api/customer/approvals/${customerAPlanId}/respond`,
      headers: { Authorization: `Bearer ${customerAToken}` },
      payload: { decision: 'APPROVE', selectedOptionIndex: 0 },
    });
    expect(dupResp.statusCode).toBe(409);

    // Customer cannot invoke internal admin approval endpoint
    const adminApproveAttempt = await app.inject({
      method: 'POST',
      url: `/api/orchestrate/approve/${customerATripId}`,
      headers: { Authorization: `Bearer ${customerAToken}` },
      payload: { recoveryPlanId: customerAPlanId, decision: 'APPROVED', selectedOptionIndex: 0 },
    });
    expect(adminApproveAttempt.statusCode).toBe(403);
  });

  it('Enforces authentication on SSE flight-status endpoint', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/sse/flight-status' });
    expect(res.statusCode).toBe(401);
    expect(createHmac('sha256', 'k').digest('hex')).toHaveLength(64);
  });
});
