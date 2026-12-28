import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import {
  trips,
  travellers,
  events,
  decisions,
} from '../db/schema.js';
import { nanoid } from 'nanoid';
import { broadcastEvent } from '../sse/flight-events.js';
import { fetchLiveRouteEstimate, fetchLiveWeather } from '../services/live-providers.service.js';
import { assertTripOwnership, authenticateRequest, isCustomerRole } from '../middleware/auth.js';

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyMeters: z.number().nonnegative().optional(),
  speedKmh: z.number().nonnegative().optional(),
  heading: z.number().min(0).max(360).optional(),
  source: z.enum(['BROWSER_GPS', 'MANUAL', 'DEVICE_TELEMETRY']).default('BROWSER_GPS'),
});

const latestTripLocations = new Map<string, {
  tripId: string;
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
  speedKmh?: number;
  heading?: number;
  source: string;
  updatedAt: number;
  weather?: unknown;
  routeToDestination?: unknown;
}>();

const createTripSchema = z.object({
  travellerId: z.string().min(1, 'Traveller ID required'),
  title: z.string().min(1, 'Trip title required'),
  description: z.string().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum([
    'REGISTERED',
    'MONITORING',
    'DISRUPTED',
    'RECOVERING',
    'COMPLETED',
    'CANCELLED',
  ]),
});

export async function tripRoutes(app: FastifyInstance) {
  // POST /trips - Create a new trip
  app.post('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR', 'CUSTOMER', 'TRAVELLER']);
    if (!user) return;
    const data = createTripSchema.parse(request.body);
    const [owner] = await app.db.select().from(travellers).where(eq(travellers.id, data.travellerId)).limit(1);
    if (isCustomerRole(user.role)) {
      const matchesUser = Boolean(owner?.userId && owner.userId === user.sub);
      const matchesEmail = Boolean(owner?.email && owner.email.trim().toLowerCase() === user.email.trim().toLowerCase());
      if (!owner || (!matchesUser && !matchesEmail)) {
        return reply.code(403).send({
          success: false,
          error: 'Customers can only create trips for their own profile.',
        });
      }
    }
    const now = Date.now();
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const id = `TRIP-${dateStr}-${nanoid(4).toUpperCase()}`;

    const [result] = await app.db
      .insert(trips)
      .values({
        id,
        customerId: owner?.userId ?? (isCustomerRole(user.role) ? user.sub : null),
        travellerId: data.travellerId,
        title: data.title,
        description: data.description ?? null,
        startDate: data.startDate ? new Date(data.startDate).getTime() : null,
        endDate: data.endDate ? new Date(data.endDate).getTime() : null,
        status: 'REGISTERED',
        updatedAt: now,
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Trip created successfully',
    });
  });

  // GET /trips - List all trips (scoped to owned trips for TRAVELLER role)
  app.get('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { travellerId?: string; status?: string };
    let result;

    if (query.travellerId) {
      result = await app.db
        .select()
        .from(trips)
        .where(eq(trips.travellerId, query.travellerId));
    } else if (query.status) {
      result = await app.db
        .select()
        .from(trips)
        .where(eq(trips.status, query.status));
    } else {
      result = await app.db.select().from(trips);
    }

    if (isCustomerRole(user.role)) {
      const ownTravs = await app.db
        .select({ id: travellers.id })
        .from(travellers)
        .where(eq(travellers.email, user.email.toLowerCase()));
      const ownIds = new Set(ownTravs.map((t) => t.id));
      result = result.filter((t) => t.customerId === user.sub || ownIds.has(t.travellerId));
    }

    return { success: true, data: result };
  });

  // GET /trips/:id - Get trip by ID with all relations
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    if (!(await assertTripOwnership(app.db, user, id, reply, false))) return;

    const trip = await app.db.query.trips.findFirst({
      where: eq(trips.id, id),
      with: {
        traveller: true,
        flightLegs: true,
        meetings: { with: { attendees: true } },
        hotelReservations: true,
        transportation: true,
      },
    });

    if (!trip) {
      return reply.code(404).send({ success: false, error: 'Trip not found' });
    }

    return { success: true, data: trip };
  });

  // PATCH /trips/:id/status - Update trip status
  app.patch<{ Params: { id: string } }>(
    '/:id/status',
    async (request, reply) => {
      const user = await authenticateRequest(app.db, request, reply);
      if (!user) return;
      const { id } = request.params;
      if (!(await assertTripOwnership(app.db, user, id, reply, true))) return;
      const { status } = updateStatusSchema.parse(request.body);

      const [result] = await app.db
        .update(trips)
        .set({ status, updatedAt: Date.now() })
        .where(eq(trips.id, id))
        .returning();

      if (!result) {
        return reply.code(404).send({ success: false, error: 'Trip not found' });
      }

      return {
        success: true,
        data: { id: result.id, status: result.status },
        message: 'Trip status updated',
      };
    },
  );

  // GET /trips/:id/events - Get events for a trip
  app.get<{ Params: { id: string } }>('/:id/events', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    if (!(await assertTripOwnership(app.db, user, id, reply, false))) return;
    const result = await app.db
      .select()
      .from(events)
      .where(eq(events.tripId, id));

    return { success: true, data: result };
  });

  // GET /trips/:id/decisions - Get decisions for a trip
  app.get<{ Params: { id: string } }>('/:id/decisions', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    if (!(await assertTripOwnership(app.db, user, id, reply, false))) return;
    const result = await app.db
      .select()
      .from(decisions)
      .where(eq(decisions.tripId, id));

    return { success: true, data: result };
  });

  // POST /trips/:id/location - Update live traveller GPS coordinates, enrich weather/ETA, broadcast SSE
  app.post<{ Params: { id: string } }>('/:id/location', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    if (!(await assertTripOwnership(app.db, user, id, reply, true))) return;
    const data = locationSchema.parse(request.body);
    const trip = await app.db.query.trips.findFirst({
      where: eq(trips.id, id),
      with: { meetings: true },
    });
    if (!trip) return reply.code(404).send({ success: false, error: 'Trip not found' });

    const [weatherRes, routeRes] = await Promise.all([
      fetchLiveWeather(data.latitude, data.longitude),
      fetchLiveRouteEstimate(
        { lat: data.latitude, lon: data.longitude, name: 'Live GPS Position' },
        { lat: 40.7527, lon: -73.9772, name: trip.meetings[0]?.location || 'Meeting Destination' }
      ),
    ]);

    const now = Date.now();
    const record = {
      tripId: id,
      latitude: data.latitude,
      longitude: data.longitude,
      accuracyMeters: data.accuracyMeters,
      speedKmh: data.speedKmh,
      heading: data.heading,
      source: data.source,
      updatedAt: now,
      weather: weatherRes,
      routeToDestination: {
        source: routeRes.source,
        route: routeRes.routes[0] ?? null,
      },
    };
    latestTripLocations.set(id, record);

    await app.db.insert(events).values({
      id: `evt-${nanoid(12)}`,
      tripId: id,
      type: 'TRAVELLER_LOCATION_UPDATED',
      data: JSON.stringify(record),
      processed: 1,
      createdAt: now,
    });

    broadcastEvent('location-update', record);
    return reply.code(200).send({ success: true, data: record });
  });

  // GET /trips/:id/location - Get latest live traveller GPS coordinates
  app.get<{ Params: { id: string } }>('/:id/location', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    if (!(await assertTripOwnership(app.db, user, id, reply, false))) return;
    const cached = latestTripLocations.get(id);
    if (cached) return { success: true, data: cached };

    const rows = await app.db
      .select()
      .from(events)
      .where(eq(events.tripId, id))
      .orderBy(desc(events.createdAt));
    const latestLoc = rows.find((r) => r.type === 'TRAVELLER_LOCATION_UPDATED');
    if (!latestLoc) {
      return reply.code(200).send({ success: true, data: null });
    }
    try {
      return { success: true, data: JSON.parse(latestLoc.data || 'null') };
    } catch {
      return { success: true, data: null };
    }
  });
}
