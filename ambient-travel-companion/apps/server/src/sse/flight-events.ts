/**
 * Flight Events SSE - Server-Sent Events for real-time flight status updates
 *
 * Subscribers receive real-time flight status changes,
 * agent execution updates, and orchestration decisions.
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { DrizzleDB } from '../db/connection.js';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { flightLegs, travellers, trips } from '../db/schema.js';
import { isCustomerRole, verifyActiveSession } from '../middleware/auth.js';

interface SSEClient {
  id: string;
  userId: string;
  email: string;
  role: string;
  reply: FastifyReply;
  alive: boolean;
}

const clients = new Set<SSEClient>();
const flightStatusMap = new Map<string, string>();
let sseDbRef: DrizzleDB | null = null;

async function isTripOwnedByClient(client: SSEClient, tripId?: string | null): Promise<boolean> {
  if (!isCustomerRole(client.role)) return true;
  if (!tripId || !sseDbRef) return false;
  const [trip] = await sseDbRef.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) return false;
  if (trip.customerId && trip.customerId === client.userId) return true;
  const [trav] = await sseDbRef.select().from(travellers).where(eq(travellers.id, trip.travellerId)).limit(1);
  if (!trav) return false;
  return (
    (Boolean(trav.userId) && trav.userId === client.userId) ||
    trav.email.trim().toLowerCase() === client.email.trim().toLowerCase()
  );
}

/**
 * Initialize SSE route for the Fastify server with session + ownership enforcement.
 */
export function initSSE(server: FastifyInstance, db: DrizzleDB) {
  sseDbRef = db;

  const handleStream = async (request: any, reply: FastifyReply) => {
    const sessionUser = await verifyActiveSession(request, db);
    if (!sessionUser) {
      return reply.code(401).send({ success: false, error: 'Authentication required for real-time stream.' });
    }

    const clientId = `sse-${nanoid(8)}`;

    // Set SSE headers
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const client: SSEClient = {
      id: clientId,
      userId: sessionUser.sub,
      email: sessionUser.email,
      role: sessionUser.role,
      reply,
      alive: true,
    };
    clients.add(client);

    // Send initial status only for non-customer (admin/operations) subscribers
    if (!isCustomerRole(sessionUser.role)) {
      const initialStatus = getInitialStatus();
      if (initialStatus) {
        sendSSE(reply, 'initial-status', initialStatus);
      }
    }

    // Send heartbeat every 30s
    const heartbeat = setInterval(() => {
      if (!client.alive) {
        clearInterval(heartbeat);
        return;
      }
      sendSSE(reply, 'heartbeat', { timestamp: Date.now() });
    }, 30000);

    // Handle disconnection
    request.raw.on('close', () => {
      client.alive = false;
      clients.delete(client);
      clearInterval(heartbeat);
    });

    // Don't call reply.send() — we're streaming
    return reply;
  };

  server.get('/sse/flight-status', handleStream);
  server.get('/api/sse/flight-status', handleStream);
}

function sendSSE(reply: FastifyReply, event: string, data: unknown) {
  try {
    reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Client disconnected
  }
}

/**
 * Publish a flight status event to all SSE clients
 */
export function publishFlightStatusEvent(
  legId: string,
  status: string,
  data?: Record<string, unknown>,
) {
  flightStatusMap.set(legId, status);

  const eventData = { legId, status, timestamp: Date.now(), ...data };

  void (async () => {
    let tripId = typeof data?.tripId === 'string' ? data.tripId : null;
    if (!tripId && sseDbRef && legId) {
      try {
        const [leg] = await sseDbRef.select({ tripId: flightLegs.tripId }).from(flightLegs).where(eq(flightLegs.id, legId)).limit(1);
        tripId = leg?.tripId ?? null;
      } catch {
        tripId = null;
      }
    }
    for (const client of clients) {
      if (!client.alive) continue;
      if (await isTripOwnedByClient(client, tripId)) {
        sendSSE(client.reply, 'flight-status-update', eventData);
      }
    }
  })();
}

/**
 * Broadcast a general event to authorized SSE clients (scoped per customer trip ownership)
 */
export function broadcastEvent(event: string, data: unknown) {
  const tripId =
    data && typeof data === 'object' && 'tripId' in data && typeof (data as { tripId?: unknown }).tripId === 'string'
      ? (data as { tripId: string }).tripId
      : null;

  void (async () => {
    for (const client of clients) {
      if (!client.alive) continue;
      if (await isTripOwnedByClient(client, tripId)) {
        sendSSE(client.reply, event, data);
      }
    }
  })();
}

function getInitialStatus(): Record<string, unknown> | null {
  if (flightStatusMap.size === 0) return null;

  const legs = Array.from(flightStatusMap.entries()).map(([legId, status]) => ({
    legId,
    status,
  }));

  return { legs };
}

/** Active SSE client count (for health checks) */
export function getSSEClientCount(): number {
  return clients.size;
}
