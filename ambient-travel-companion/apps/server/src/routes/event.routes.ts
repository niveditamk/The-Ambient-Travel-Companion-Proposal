/**
 * Event & Poller Routes — Flight monitoring, persistent event ingestion, and worker queue controls
 *
 * POST /events               — Ingest an external event (persistent ordered queue)
 * GET  /events?tripId=...    — List events for a trip
 * GET  /events/queue/status  — Inspect persistent queue counts (PENDING/PROCESSING/RETRYING/COMPLETED/FAILED_DLQ)
 * POST /events/queue/drain   — Process all pending queue items immediately
 * POST /poller/start/:tripId — Start monitoring a trip
 * POST /poller/stop/:tripId  — Stop monitoring a trip
 * GET  /poller/status        — Get all active pollers
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { events, flightLegs, trips } from '../db/schema.js';
import { publishFlightStatusEvent } from '../sse/flight-events.js';
import { fetchLiveFlight } from '../services/live-providers.service.js';
import { enqueueEvent } from '../services/event-worker.service.js';
import { assertTripOwnership, authenticateRequest, isCustomerRole, verifyActiveSession, verifyCsrfForCookieAuth } from '../middleware/auth.js';
import { recordSecurityEvent, verifyIncomingWebhook } from '../services/security.service.js';

const eventSchema = z.object({
  tripId: z.string().min(1),
  type: z.enum([
    'FLIGHT_STATUS_CHANGED',
    'FLIGHT_DELAY_DETECTED',
    'FLIGHT_CANCELLED',
    'GATE_CHANGED',
    'WEATHER_CHANGED',
    'TRAFFIC_CHANGED',
    'MEETING_AT_RISK',
    'CONNECTION_AT_RISK',
    'RECOVERY_PROPOSED',
    'USER_APPROVED',
    'USER_REJECTED',
    'RECOVERY_EXECUTED',
    'RECOVERY_VERIFIED',
    'TRAVELLER_LOCATION_UPDATED',
  ]),
  data: z.record(z.unknown()),
  idempotencyKey: z.string().optional(),
});

// In-memory poller timers (backed by persistent event queue)
const activePollers = new Map<string, NodeJS.Timeout>();

export async function eventRoutes(app: FastifyInstance) {
  app.addHook('onClose', async () => {
    for (const timer of activePollers.values()) {
      clearInterval(timer);
    }
    activePollers.clear();
  });

  // POST /events — Signed webhook ingress OR authenticated operator/approver/admin enqueue
  app.post('/', async (request, reply) => {
    const sigHeader = request.headers['x-atc-signature'] as string | undefined;
    const tsHeader = request.headers['x-atc-timestamp'] as string | undefined;
    if (sigHeader || tsHeader) {
      const check = verifyIncomingWebhook({
        rawBody: JSON.stringify(request.body ?? {}),
        signatureHeader: sigHeader,
        timestampHeader: tsHeader,
      });
      if (!check.valid) {
        await recordSecurityEvent(app.db, {
          eventType: 'WEBHOOK_SIGNATURE_INVALID',
          severity: 'HIGH',
          ipAddress: request.ip,
          endpoint: '/api/events',
          blocked: true,
          details: { reason: check.reason },
        });
        return reply.code(401).send({ success: false, error: check.reason || 'Invalid webhook signature' });
      }
    } else {
      const user = await verifyActiveSession(request, app.db);
      if (!user) {
        await recordSecurityEvent(app.db, {
          eventType: 'UNAUTHORIZED_EVENT_INGRESS',
          severity: 'HIGH',
          ipAddress: request.ip,
          endpoint: '/api/events',
          blocked: true,
          details: { reason: 'Neither valid webhook signature nor active session provided' },
        });
        return reply.code(401).send({ success: false, error: 'Authentication or valid webhook signature required.' });
      }
      const csrf = verifyCsrfForCookieAuth(request);
      if (!csrf.ok) {
        return reply.code(403).send({ success: false, error: csrf.reason || 'CSRF validation failed' });
      }
      if (!['ADMIN', 'APPROVER', 'OPERATOR'].includes(user.role)) {
        return reply.code(403).send({ success: false, error: `Role ${user.role} cannot ingest operational events.` });
      }
    }

    const data = eventSchema.parse(request.body);
    const queued = await enqueueEvent(app.db, {
      tripId: data.tripId,
      type: data.type,
      data: data.data,
      idempotencyKey: data.idempotencyKey,
    });

    if (queued.duplicate) {
      return reply.code(200).send({
        success: true,
        data: queued.event,
        message: 'Event already ingested (idempotent)',
        duplicate: true,
      });
    }

    app.eventWorker.trigger();

    return reply.code(201).send({
      success: true,
      data: queued.event,
      message: 'Event queued for automated processing',
    });
  });

  // GET /events?tripId=... — List events ordered by per-trip sequence
  app.get('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { tripId?: string };
    if (!query.tripId) {
      if (isCustomerRole(user.role)) {
        return reply.code(400).send({ success: false, error: 'tripId query parameter required for customer role.' });
      }
      return {
        success: true,
        data: await app.db.select().from(events).orderBy(asc(events.createdAt)),
      };
    }
    if (!(await assertTripOwnership(app.db, user, query.tripId, reply, false))) return;
    const result = await app.db
      .select()
      .from(events)
      .where(eq(events.tripId, query.tripId))
      .orderBy(asc(events.sequenceNumber), asc(events.createdAt));
    return { success: true, data: result };
  });

  // GET /events/queue/status — Inspect persistent queue state
  app.get('/queue/status', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const all = await app.db.select().from(events);
    const counts = {
      PENDING: 0,
      PROCESSING: 0,
      RETRYING: 0,
      COMPLETED: 0,
      FAILED_DLQ: 0,
    };
    for (const e of all) {
      if (e.status in counts) {
        counts[e.status as keyof typeof counts] += 1;
      }
    }
    return { success: true, data: { total: all.length, counts } };
  });

  // POST /events/queue/drain — Trigger immediate drain of all queued events
  app.post('/queue/drain', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR']);
    if (!user) return;
    await app.eventWorker.drain();
    const all = await app.db.select().from(events);
    return {
      success: true,
      data: {
        total: all.length,
        pending: all.filter((e) => e.status === 'PENDING' || e.status === 'RETRYING' || e.status === 'PROCESSING').length,
        completed: all.filter((e) => e.status === 'COMPLETED').length,
        dlq: all.filter((e) => e.status === 'FAILED_DLQ').length,
      },
    };
  });

  // POST /poller/start/:tripId — Start flight monitoring
  app.post<{ Params: { tripId: string } }>('/poller/start/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR']);
    if (!user) return;
    const { tripId } = request.params;

    if (activePollers.has(tripId)) {
      return reply.code(200).send({ success: true, message: 'Poller already active', tripId });
    }

    const trip = await app.db.select().from(trips).where(eq(trips.id, tripId));
    if (trip.length === 0) {
      return reply.code(404).send({ success: false, error: 'Trip not found' });
    }

    await app.db.update(trips).set({ status: 'MONITORING', updatedAt: Date.now() }).where(eq(trips.id, tripId));

    const intervalMs = parseInt(process.env['POLL_INTERVAL_MS'] ?? '120000', 10);
    const timer = setInterval(() => {
      void pollFlightStatus(app, tripId).catch((err) => {
        app.log.error({ err, tripId }, 'Poller tick failed');
      });
    }, intervalMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }

    activePollers.set(tripId, timer);

    await pollFlightStatus(app, tripId);

    return reply.code(200).send({
      success: true,
      message: `Poller started for ${tripId}, interval ${intervalMs}ms`,
      tripId,
    });
  });

  // POST /poller/stop/:tripId — Stop flight monitoring
  app.post<{ Params: { tripId: string } }>('/poller/stop/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR']);
    if (!user) return;
    const { tripId } = request.params;
    const timer = activePollers.get(tripId);
    if (timer) {
      clearInterval(timer);
      activePollers.delete(tripId);
    }

    return reply.send({ success: true, message: `Poller stopped for ${tripId}`, tripId });
  });

  // GET /poller/status — Active pollers
  app.get('/poller/status', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    return {
      success: true,
      data: {
        activePollers: Array.from(activePollers.keys()),
        count: activePollers.size,
      },
    };
  });
}

/**
 * Flight status poller — checks flight status and enqueues material disruptions into
 * the persistent ordered event worker pipeline.
 */
export async function pollFlightStatus(app: FastifyInstance, tripId: string) {
  const legs = await app.db.select().from(flightLegs).where(eq(flightLegs.tripId, tripId));
  const useLiveFlight = process.env.USE_LIVE_FLIGHT_API === 'true';

  for (const leg of legs) {
    const currentDelay = leg.delayMinutes ?? 0;
    let newDelay = currentDelay;
    let newStatus = leg.status ?? 'SCHEDULED';
    let source = 'mock-poller';

    if (useLiveFlight) {
      const live = await fetchLiveFlight(leg.flightNumber);
      newDelay = live.flight.delayMinutes;
      newStatus = live.flight.currentStatus;
      source = live.source;
    } else if (process.env.POLLER_SIMULATE_DRIFT === 'true') {
      const delta = Math.floor(Math.random() * 11) - 5;
      newDelay = Math.max(0, currentDelay + delta);
    }

    const isMaterial =
      Math.abs(newDelay - currentDelay) >= 15 ||
      newStatus !== (leg.status ?? 'SCHEDULED') ||
      newDelay >= 15;

    if (newDelay !== currentDelay || newStatus !== (leg.status ?? 'SCHEDULED')) {
      await app.db
        .update(flightLegs)
        .set({ delayMinutes: newDelay, status: newStatus, updatedAt: Date.now() })
        .where(eq(flightLegs.id, leg.id));

      publishFlightStatusEvent(leg.id, newStatus, {
        flightNumber: leg.flightNumber,
        delayMinutes: newDelay,
        previousDelay: currentDelay,
        material: isMaterial,
        source,
      });
    }

    if (isMaterial) {
      const eventType =
        newStatus === 'CANCELLED'
          ? 'FLIGHT_CANCELLED'
          : newDelay > currentDelay || newDelay >= 15
          ? 'FLIGHT_DELAY_DETECTED'
          : 'FLIGHT_STATUS_CHANGED';

      await enqueueEvent(app.db, {
        tripId,
        type: eventType,
        data: {
          flightNumber: leg.flightNumber,
          legId: leg.id,
          previousDelay: currentDelay,
          newDelay,
          status: newStatus,
          source,
        },
        idempotencyKey: `poll-${leg.id}-${eventType}-${newDelay}-${newStatus}`,
      });

      app.eventWorker.trigger();
    }
  }
}
