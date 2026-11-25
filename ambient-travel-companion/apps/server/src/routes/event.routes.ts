/**
 * Event & Poller Routes — Flight monitoring and event ingestion
 *
 * POST /events               — Ingest an external event (webhook ingress)
 * GET  /events?tripId=...    — List events for a trip
 * POST /poller/start/:tripId — Start monitoring a trip
 * POST /poller/stop/:tripId  — Stop monitoring a trip
 * GET  /poller/status        — Get all active pollers
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { events, flightLegs, trips } from '../db/schema.js';
import { nanoid } from 'nanoid';
import { publishFlightStatusEvent, broadcastEvent } from '../sse/flight-events.js';
import { fetchLiveFlight } from '../services/live-providers.service.js';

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

// In-memory poller state
const activePollers = new Map<string, NodeJS.Timeout>();

export async function eventRoutes(app: FastifyInstance) {
  // POST /events — Webhook ingress / event creation
  app.post('/', async (request, reply) => {
    const data = eventSchema.parse(request.body);

    // Idempotency check
    if (data.idempotencyKey) {
      const existing = await app.db
        .select()
        .from(events)
        .where(eq(events.idempotencyKey, data.idempotencyKey));
      if (existing.length > 0) {
        return reply.code(200).send({
          success: true,
          data: existing[0],
          message: 'Event already processed (idempotent)',
          duplicate: true,
        });
      }
    }

    const eventId = `evt-${nanoid(12)}`;
    const [result] = await app.db
      .insert(events)
      .values({
        id: eventId,
        tripId: data.tripId,
        type: data.type,
        data: JSON.stringify(data.data),
        processed: 0,
        idempotencyKey: data.idempotencyKey ?? null,
      })
      .returning();

    // Broadcast via SSE
    broadcastEvent('new-event', { id: eventId, ...data });

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Event ingested',
    });
  });

  // GET /events?tripId=... — List events
  app.get('/', async (request, _reply) => {
    const query = request.query as { tripId?: string };
    if (!query.tripId) {
      return { success: true, data: await app.db.select().from(events) };
    }
    const result = await app.db.select().from(events).where(eq(events.tripId, query.tripId));
    return { success: true, data: result };
  });

  // POST /poller/start/:tripId — Start flight monitoring
  app.post<{ Params: { tripId: string } }>('/poller/start/:tripId', async (request, reply) => {
    const { tripId } = request.params;

    if (activePollers.has(tripId)) {
      return reply.code(200).send({ success: true, message: 'Poller already active', tripId });
    }

    // Verify trip exists
    const trip = await app.db.select().from(trips).where(eq(trips.id, tripId));
    if (trip.length === 0) {
      return reply.code(404).send({ success: false, error: 'Trip not found' });
    }

    // Update trip status to MONITORING
    await app.db.update(trips).set({ status: 'MONITORING', updatedAt: Date.now() }).where(eq(trips.id, tripId));

    // Start polling every 2 minutes (120000ms) — using mock data
    const intervalMs = parseInt(process.env['POLL_INTERVAL_MS'] ?? '120000', 10);
    const timer = setInterval(async () => {
      try {
        await pollFlightStatus(app, tripId);
      } catch (err) {
        console.error(`[Poller] Error for ${tripId}:`, err);
      }
    }, intervalMs);

    activePollers.set(tripId, timer);

    // Also run immediately
    pollFlightStatus(app, tripId).catch(console.error);

    return reply.code(200).send({
      success: true,
      message: `Poller started for ${tripId}, interval ${intervalMs}ms`,
      tripId,
    });
  });

  // POST /poller/stop/:tripId — Stop flight monitoring
  app.post<{ Params: { tripId: string } }>('/poller/stop/:tripId', async (request, reply) => {
    const { tripId } = request.params;
    const timer = activePollers.get(tripId);
    if (timer) {
      clearInterval(timer);
      activePollers.delete(tripId);
    }

    return reply.send({ success: true, message: `Poller stopped for ${tripId}`, tripId });
  });

  // GET /poller/status — Active pollers
  app.get('/poller/status', async () => ({
    success: true,
    data: {
      activePollers: Array.from(activePollers.keys()),
      count: activePollers.size,
    },
  }));
}

/**
 * Mock flight status poller — simulates checking flight status.
 * In production, this would call AeroAPI or similar.
 */
async function pollFlightStatus(app: FastifyInstance, tripId: string) {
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
    } else {
      const delta = Math.floor(Math.random() * 11) - 5;
      newDelay = Math.max(0, currentDelay + delta);
    }

    const isMaterial = Math.abs(newDelay - currentDelay) >= 15 || newStatus !== (leg.status ?? 'SCHEDULED');

    if (isMaterial || newDelay !== currentDelay) {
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

      if (isMaterial) {
        const eventType = newDelay > currentDelay ? 'FLIGHT_DELAY_DETECTED' : 'FLIGHT_STATUS_CHANGED';
        await app.db.insert(events).values({
          id: `evt-${nanoid(12)}`,
          tripId,
          type: eventType,
          data: JSON.stringify({
            flightNumber: leg.flightNumber,
            legId: leg.id,
            previousDelay: currentDelay,
            newDelay,
            source,
          }),
          processed: 0,
          idempotencyKey: `poll-${leg.id}-${Date.now()}`,
        });
      }
    }
  }
}
