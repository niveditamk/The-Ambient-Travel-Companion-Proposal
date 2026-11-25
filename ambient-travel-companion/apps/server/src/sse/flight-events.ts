/**
 * Flight Events SSE - Server-Sent Events for real-time flight status updates
 *
 * Subscribers receive real-time flight status changes,
 * agent execution updates, and orchestration decisions.
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { DrizzleDB } from '../db/connection.js';
import { nanoid } from 'nanoid';

interface SSEClient {
  id: string;
  reply: FastifyReply;
  alive: boolean;
}

const clients = new Set<SSEClient>();
const flightStatusMap = new Map<string, string>();

/**
 * Initialize SSE route for the Fastify server
 */
export function initSSE(server: FastifyInstance, _db: DrizzleDB) {
  const handleStream = async (request: any, reply: FastifyReply) => {
    const clientId = `sse-${nanoid(8)}`;

    // Set SSE headers
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const client: SSEClient = { id: clientId, reply, alive: true };
    clients.add(client);

    // Send initial status
    const initialStatus = getInitialStatus();
    if (initialStatus) {
      sendSSE(reply, 'initial-status', initialStatus);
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

  clients.forEach((client) => {
    if (client.alive) {
      sendSSE(client.reply, 'flight-status-update', eventData);
    }
  });
}

/**
 * Broadcast a general event to all SSE clients
 */
export function broadcastEvent(event: string, data: unknown) {
  clients.forEach((client) => {
    if (client.alive) {
      sendSSE(client.reply, event, data);
    }
  });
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
