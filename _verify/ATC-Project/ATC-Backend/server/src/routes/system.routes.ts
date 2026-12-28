import type { FastifyInstance } from 'fastify';
import { trips } from '../db/schema.js';
import { fetchLiveFlight, fetchLiveWeather, getLiveProviderStatus } from '../services/live-providers.service.js';
import { ADMIN_PORTAL_ROLES, authenticateRequest } from '../middleware/auth.js';
import { ensureSampleTripData } from '../db/ensure-sample-data.js';

export async function systemRoutes(app: FastifyInstance) {
  // Health check with real DB connectivity check
  app.get('/health', async () => {
    let database = 'connected';
    let tripCount = 0;
    try {
      const rows = await app.db.select({ id: trips.id }).from(trips);
      tripCount = rows.length;
    } catch {
      database = 'disconnected';
    }
    return {
      status: database === 'connected' ? 'healthy' : 'degraded',
      service: 'atc-server',
      version: '0.1.0',
      database,
      tripCount,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: {
        rss: Math.round(process.memoryUsage().rss / 1024 / 1024),
        heapUsed: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      },
    };
  });

  // System configuration (non-secret)
  app.get('/config', async () => ({
    polling: {
      intervalMs: parseInt(process.env.POLL_INTERVAL_MS || '120000', 10),
      startHoursBefore: parseInt(process.env.POLL_START_HOURS_BEFORE || '6', 10),
      trafficIntervalMs: parseInt(process.env.TRAFFIC_POLL_INTERVAL_MS || '300000', 10),
    },
    features: {
      dryRunMode: process.env.DRY_RUN_MODE !== 'false',
      useLiveApis: {
        flight: process.env.USE_LIVE_FLIGHT_API === 'true',
        weather: process.env.USE_LIVE_WEATHER_API === 'true',
        traffic: process.env.USE_LIVE_TRAFFIC_API === 'true',
        booking: process.env.USE_LIVE_BOOKING_API === 'true',
      },
    },
    thresholds: {
      normalP: 0.85,
      warningPLow: 0.60,
      criticalP: 0.60,
      criticalDelayMin: 90,
      criticalWeight: 0.7,
      connectionP: 0.30,
    },
  }));

  // ML readiness is proxied so the browser only talks to the dashboard API.
  // A failure is returned as a failure; this endpoint never fabricates a model status.
  app.get('/ml/status', async (_request, reply) => {
    const baseUrl = (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');
    try {
      const response = await fetch(baseUrl + '/model/status', {
        signal: AbortSignal.timeout(5_000),
      });
      const body = await response.json();
      return reply.code(response.status).send(body);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ML service unavailable';
      return reply.code(503).send({
        status: 'unavailable',
        model_available: false,
        inference_ready: false,
        error: message,
      });
    }
  });

  // Seed database with test data (admin/operator only)
  app.post('/seed', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'OPERATOR']);
    if (!user) return;
    try {
      const seeded = await ensureSampleTripData(app.db);
      reply.send({
        success: true,
        seeded,
        message: seeded ? 'Sample trip data seeded' : 'Sample trip data already present',
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      reply.status(500).send({ success: false, message });
    }
  });

  // List active pollers
  app.get('/pollers', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    return {
      active: [],
      message: 'Poller status endpoint',
    };
  });

  // Live HTTP provider readiness & probes
  app.get('/integrations/status', async () => ({
    success: true,
    data: getLiveProviderStatus(),
  }));

  app.get('/integrations/weather', async (request) => {
    const q = request.query as { lat?: string; lon?: string };
    const lat = Number(q.lat ?? '40.6413');
    const lon = Number(q.lon ?? '-73.7781');
    return { success: true, data: await fetchLiveWeather(lat, lon) };
  });

  app.get<{ Params: { flightNumber: string } }>('/integrations/flight/:flightNumber', async (request) => ({
    success: true,
    data: await fetchLiveFlight(request.params.flightNumber),
  }));
}
