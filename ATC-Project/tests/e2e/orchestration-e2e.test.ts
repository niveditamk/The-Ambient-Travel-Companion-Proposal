import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '../../ATC-Backend/server');
process.env.DATABASE_URL = path.resolve(serverDir, '../database/atc-test.db');
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.APPROVAL_SERVICE_TOKEN = 'test-approval-token';
process.env.APPROVAL_ALLOWED_ACTORS = 'Executive Approver,Marcus Vance,Admin Approver';
process.env.DRY_RUN_MODE = 'true';

let app: FastifyInstance;
let authHeaders: { authorization: string } = { authorization: '' };

describe('E2E: Fastify Server Full API & Approval Workflow', () => {
  beforeAll(async () => {
    const { buildApp } = await import('../../ATC-Backend/server/src/index.js');
    const { ensureSampleTripData } = await import('../../ATC-Backend/server/src/db/ensure-sample-data.js');
    app = await buildApp();
    await app.ready();
    await ensureSampleTripData(app.db);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'admin@acme.com', password: 'atc-admin-2026' },
    });
    expect(loginRes.statusCode).toBe(200);
    authHeaders = { authorization: `Bearer ${loginRes.json().data.token}` };
  });

  afterAll(async () => {
    await app?.close();
  });

  it('serves health & config endpoints with live SQLite connectivity', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe('healthy');
    expect(body.database).toBe('connected');
  });

  it('executes full register → orchestrate → RBAC → approve → duplicate-block → notify → verify flow', async () => {
    // 1. Register traveller
    const travRes = await app.inject({
      method: 'POST',
      url: '/api/travellers',
      headers: authHeaders,
      payload: {
        firstName: 'E2E',
        lastName: 'Tester',
        email: `e2e-${Date.now()}@acme.com`,
        phone: '+1 4155550199',
        preferences: { preferredContactChannel: 'SLACK' },
      },
    });
    expect(travRes.statusCode).toBe(201);
    const travellerId = travRes.json().data.id;

    // 2. Create trip
    const start = new Date(Date.now() + 2 * 3600_000);
    const arr = new Date(Date.now() + 5 * 3600_000);
    const mtgStart = new Date(Date.now() + 5.2 * 3600_000);
    const mtgEnd = new Date(Date.now() + 6.2 * 3600_000);

    const tripRes = await app.inject({
      method: 'POST',
      url: '/api/trips',
      headers: authHeaders,
      payload: {
        travellerId,
        title: 'E2E Board Recovery Test',
        startDate: start.toISOString(),
        endDate: arr.toISOString(),
      },
    });
    expect(tripRes.statusCode).toBe(201);
    const tripId = tripRes.json().data.id;

    // 3. Add delayed flight leg + CRITICAL meeting
    const legRes = await app.inject({
      method: 'POST',
      url: '/api/flight-legs',
      headers: authHeaders,
      payload: {
        tripId,
        flightNumber: 'AA100',
        airline: 'American Airlines',
        departureAirport: 'SFO',
        arrivalAirport: 'JFK',
        scheduledDeparture: start.toISOString(),
        scheduledArrival: arr.toISOString(),
        legOrder: 0,
      },
    });
    expect(legRes.statusCode).toBe(201);
    const legId = legRes.json().data.id;

    await app.inject({
      method: 'PATCH',
      url: `/api/flight-legs/${legId}/delay`,
      headers: authHeaders,
      payload: { delayMinutes: 110, delayReason: 'Mechanical check' },
    });

    const mtgRes = await app.inject({
      method: 'POST',
      url: '/api/meetings',
      headers: authHeaders,
      payload: {
        tripId,
        title: 'Critical Board Briefing',
        location: '100 Park Ave NYC',
        scheduledStart: mtgStart.toISOString(),
        scheduledEnd: mtgEnd.toISOString(),
        importance: 'CRITICAL',
        flexibility: 'RIGID',
      },
    });
    expect(mtgRes.statusCode).toBe(201);

    // 4. Run orchestration -> should be CRITICAL / PROPOSE_RECOVERY
    const orchRes = await app.inject({ method: 'POST', url: `/api/orchestrate/${tripId}`, headers: authHeaders, payload: {} });
    expect(orchRes.statusCode).toBe(200);
    const orchJson = orchRes.json().data;
    expect(orchJson.policy).toBe('CRITICAL');
    expect(orchJson.decision.action).toBe('PROPOSE_RECOVERY');
    const planId = orchJson.execution.action ? (await app.inject({ method: 'GET', url: `/api/orchestrate/${tripId}`, headers: authHeaders })).json().data.recoveryPlans[0].id : '';
    expect(planId).toMatch(/^rp-/);

    // 5. Authenticate as VIEWER (must be 403) and APPROVER (must succeed)
    const viewerLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'viewer@acme.com', password: 'atc-viewer-2026' },
    });
    expect(viewerLogin.statusCode).toBe(200);
    const viewerToken = viewerLogin.json().data.token;

    const viewerApprove = await app.inject({
      method: 'POST',
      url: `/api/orchestrate/approve/${tripId}`,
      headers: { authorization: `Bearer ${viewerToken}` },
      payload: { response: 'APPROVED', recoveryPlanId: planId, selectedOptionId: 'opt-rebook-direct' },
    });
    expect(viewerApprove.statusCode).toBe(403);

    const approverLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'approver@acme.com', password: 'atc-approver-2026' },
    });
    expect(approverLogin.statusCode).toBe(200);
    const approverToken = approverLogin.json().data.token;

    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/orchestrate/approve/${tripId}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { response: 'APPROVED', recoveryPlanId: planId, selectedOptionId: 'opt-rebook-direct' },
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().data.planStatus).toBe('APPROVED');

    // 6. Duplicate approval must be rejected with 409
    const dupRes = await app.inject({
      method: 'POST',
      url: `/api/orchestrate/approve/${tripId}`,
      headers: { authorization: `Bearer ${approverToken}` },
      payload: { response: 'APPROVED', recoveryPlanId: planId, selectedOptionId: 'opt-rebook-direct' },
    });
    expect(dupRes.statusCode).toBe(409);

    // 7. Compose notification + search alternatives + run 14 verifiers
    const notifRes = await app.inject({
      method: 'POST',
      url: '/api/notifications/compose',
      headers: authHeaders,
      payload: { tripId, channel: 'SLACK', audience: 'traveller' },
    });
    expect(notifRes.statusCode).toBe(201);
    expect(notifRes.json().data.reward.combined).toBeGreaterThan(0.7);

    const altRes = await app.inject({ method: 'GET', url: `/api/recovery/alternatives/${tripId}`, headers: authHeaders });
    expect(altRes.statusCode).toBe(200);
    expect(altRes.json().data.alternatives.length).toBeGreaterThan(0);

    const vrfRes = await app.inject({ method: 'POST', url: `/api/verifications/run/${tripId}`, headers: authHeaders, payload: {} });
    expect(vrfRes.statusCode).toBe(200);
    expect(vrfRes.json().data.total).toBe(14);
    expect(vrfRes.json().data.passedCount).toBe(14);
  }, 15_000);

  it('delivers IN_APP live via SSE/DB and dispatches real HTTP POST for SMS when enabled', async () => {
    const http = await import('node:http');
    const receivedSms: Array<{ to: string; body: string; channel: string }> = [];
    const webhookServer = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        receivedSms.push(JSON.parse(raw));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
    });

    await new Promise<void>((resolve) => webhookServer.listen(0, '127.0.0.1', resolve));
    const addr = webhookServer.address() as { port: number };
    const prevDry = process.env.DRY_RUN_MODE;
    const prevSms = process.env.USE_LIVE_SMS_API;
    const prevHook = process.env.SMS_WEBHOOK_URL;

    try {
      const integRes = await app.inject({ method: 'GET', url: '/api/integrations/status' });
      expect(integRes.statusCode).toBe(200);
      expect(integRes.json().data.channels.IN_APP.mode).toBe('LIVE_SSE');

      // 1. Live IN_APP push
      const inAppRes = await app.inject({
        method: 'POST',
        url: '/api/notifications/compose',
        headers: authHeaders,
        payload: { tripId: 'TRIP-20261120-0001', channel: 'IN_APP', audience: 'traveller' },
      });
      expect(inAppRes.statusCode).toBe(201);
      expect(inAppRes.json().data.delivery.delivered).toBe(true);
      expect(inAppRes.json().data.delivery.deliveryMode).toBe('IN_APP_SSE_LIVE');

      // 2. Live HTTP SMS dispatch via local HTTP endpoint
      process.env.DRY_RUN_MODE = 'false';
      process.env.USE_LIVE_SMS_API = 'true';
      process.env.SMS_WEBHOOK_URL = `http://127.0.0.1:${addr.port}/sms`;

      const smsRes = await app.inject({
        method: 'POST',
        url: '/api/notifications/compose',
        headers: authHeaders,
        payload: {
          tripId: 'TRIP-20261120-0001',
          channel: 'SMS',
          audience: 'traveller',
          recipientOverride: '+14155550188',
        },
      });
      expect(smsRes.statusCode).toBe(201);
      expect(smsRes.json().data.delivery.delivered).toBe(true);
      expect(smsRes.json().data.delivery.deliveryMode).toBe('LIVE_HTTP_WEBHOOK');
      expect(receivedSms.length).toBe(1);
      expect(receivedSms[0]!.to).toBe('+14155550188');
      expect(receivedSms[0]!.channel).toBe('SMS');
    } finally {
      if (prevDry === undefined) delete process.env.DRY_RUN_MODE; else process.env.DRY_RUN_MODE = prevDry;
      if (prevSms === undefined) delete process.env.USE_LIVE_SMS_API; else process.env.USE_LIVE_SMS_API = prevSms;
      if (prevHook === undefined) delete process.env.SMS_WEBHOOK_URL; else process.env.SMS_WEBHOOK_URL = prevHook;
      await new Promise<void>((resolve) => webhookServer.close(() => resolve()));
    }
  }, 15_000);

  it('wires OpenWeatherMap, AeroAPI, Duffel v2, and Slack webhook HTTP adapters behind .env flags', async () => {
    const http = await import('node:http');
    const hits: string[] = [];
    const mockVendors = http.createServer((req, res) => {
      hits.push(`${req.method} ${req.url?.split('?')[0]}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url?.startsWith('/data/2.5/weather')) {
        res.end(JSON.stringify({ weather: [{ main: 'Thunderstorm' }], main: { temp: 11, humidity: 90, pressure: 1002 }, wind: { speed: 10, deg: 210 }, visibility: 2000 }));
      } else if (req.url?.startsWith('/aeroapi/flights/')) {
        res.end(JSON.stringify({ flights: [{ status: 'En Route / Delayed', arrival_delay: 3900, gate_origin: 'B22', terminal_origin: 'T2', aircraft_type: 'B77W', operator: 'American Airlines', origin: { code_iata: 'SFO' }, destination: { code_iata: 'JFK' } }] }));
      } else if (req.url?.startsWith('/air/offer_requests')) {
        res.end(JSON.stringify({ data: { offers: [{ id: 'off-live-1', total_amount: '510.00', total_currency: 'USD', owner: { name: 'Delta Air Lines' }, slices: [{ segments: [{ operating_carrier: { iata_code: 'DL', name: 'Delta' }, operating_carrier_flight_number: '123', departing_at: '2026-12-07T10:00:00Z', arriving_at: '2026-12-07T18:15:00Z' }] }] }] } }));
      } else {
        res.end('ok');
      }
    });

    await new Promise<void>((resolve) => mockVendors.listen(0, '127.0.0.1', resolve));
    const port = (mockVendors.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;
    const savedEnv = {
      USE_LIVE_WEATHER_API: process.env.USE_LIVE_WEATHER_API,
      OPENWEATHERMAP_KEY: process.env.OPENWEATHERMAP_KEY,
      WEATHER_API_BASE: process.env.WEATHER_API_BASE,
      USE_LIVE_FLIGHT_API: process.env.USE_LIVE_FLIGHT_API,
      AEROAPI_KEY: process.env.AEROAPI_KEY,
      AEROAPI_BASE: process.env.AEROAPI_BASE,
      USE_LIVE_BOOKING_API: process.env.USE_LIVE_BOOKING_API,
      DUFFEL_TOKEN: process.env.DUFFEL_TOKEN,
      DUFFEL_API_BASE: process.env.DUFFEL_API_BASE,
      DRY_RUN_MODE: process.env.DRY_RUN_MODE,
      SLACK_WEBHOOK_URL: process.env.SLACK_WEBHOOK_URL,
    };

    try {
      process.env.USE_LIVE_WEATHER_API = 'true';
      process.env.OPENWEATHERMAP_KEY = 'owm-test-key';
      process.env.WEATHER_API_BASE = base;
      process.env.USE_LIVE_FLIGHT_API = 'true';
      process.env.AEROAPI_KEY = 'aero-test-key';
      process.env.AEROAPI_BASE = base;
      process.env.USE_LIVE_BOOKING_API = 'true';
      process.env.DUFFEL_TOKEN = 'duffel_test_token';
      process.env.DUFFEL_API_BASE = base;
      process.env.DRY_RUN_MODE = 'false';
      process.env.SLACK_WEBHOOK_URL = `${base}/slack/hook`;

      const wx = await app.inject({ method: 'GET', url: '/api/integrations/weather?lat=40.64&lon=-73.78' });
      expect(wx.statusCode).toBe(200);
      expect(wx.json().data.source).toBe('openweathermap-live-http');
      expect(wx.json().data.weather.condition).toBe('STORM');

      const fl = await app.inject({ method: 'GET', url: '/api/integrations/flight/AA100' });
      expect(fl.statusCode).toBe(200);
      expect(fl.json().data.source).toBe('flightaware-aeroapi-live-http');
      expect(fl.json().data.flight.delayMinutes).toBe(65);

      const df = await app.inject({ method: 'GET', url: '/api/recovery/alternatives/TRIP-20261120-0001', headers: authHeaders });
      expect(df.statusCode).toBe(200);
      expect(df.json().data.source).toBe('duffel-live-http');
      expect(df.json().data.alternatives[0].id).toBe('off-live-1');

      const sl = await app.inject({
        method: 'POST',
        url: '/api/notifications/compose',
        headers: authHeaders,
        payload: { tripId: 'TRIP-20261120-0001', channel: 'SLACK', audience: 'traveller' },
      });
      expect(sl.statusCode).toBe(201);
      expect(sl.json().data.delivery.deliveryMode).toBe('LIVE_HTTP_SLACK');
      expect(hits).toEqual([
        'GET /data/2.5/weather',
        'GET /aeroapi/flights/AA100',
        'POST /air/offer_requests',
        'POST /slack/hook',
      ]);
    } finally {
      for (const [k, v] of Object.entries(savedEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      await new Promise<void>((resolve) => mockVendors.close(() => resolve()));
    }
  }, 15_000);

  it('persists live GPS traveller coordinates, enriches weather/ETA, and returns latest location', async () => {
    const postLoc = await app.inject({
      method: 'POST',
      url: '/api/trips/TRIP-20261120-0001/location',
      headers: authHeaders,
      payload: {
        latitude: 37.6213,
        longitude: -122.379,
        accuracyMeters: 12,
        speedKmh: 0,
        heading: 90,
        source: 'BROWSER_GPS',
      },
    });
    expect(postLoc.statusCode).toBe(200);
    const body = postLoc.json();
    expect(body.success).toBe(true);
    expect(body.data.latitude).toBeCloseTo(37.6213, 4);
    expect(body.data.longitude).toBeCloseTo(-122.379, 4);
    expect(body.data.source).toBe('BROWSER_GPS');
    expect(body.data.weather).toBeDefined();
    expect(body.data.routeToDestination).toBeDefined();

    const getLoc = await app.inject({
      method: 'GET',
      url: '/api/trips/TRIP-20261120-0001/location',
      headers: authHeaders,
    });
    expect(getLoc.statusCode).toBe(200);
    expect(getLoc.json().data.latitude).toBeCloseTo(37.6213, 4);
  });

  it('serves live database + Agent 8 operational analytics from /api/analytics/overview', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/analytics/overview', headers: authHeaders });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.data.dataOrigin).toBe('sqlite_live_database');
    expect(body.data.totals.flights).toBeGreaterThanOrEqual(1);
    expect(body.data.agentIntelligence.totalFlights).toBe(body.data.totals.flights);
    expect(body.data.delayBuckets.length).toBe(4);
  });
});
