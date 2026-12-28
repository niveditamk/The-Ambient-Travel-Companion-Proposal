import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { flightLegs } from '../db/schema.js';
import { nanoid } from 'nanoid';
import { assertTripOwnership, authenticateRequest, isCustomerRole } from '../middleware/auth.js';

const createFlightLegSchema = z.object({
  tripId: z.string().min(1, 'Trip ID required'),
  flightNumber: z.string().min(1, 'Flight number required'),
  airline: z.string().optional(),
  departureAirport: z.string().length(3, 'IATA code required'),
  arrivalAirport: z.string().length(3, 'IATA code required'),
  scheduledDeparture: z.string().datetime('Valid ISO-8601 datetime required'),
  scheduledArrival: z.string().datetime('Valid ISO-8601 datetime required'),
  status: z
    .enum(['SCHEDULED', 'BOARDING', 'DEPARTED', 'ENROUTE', 'LANDED', 'CANCELLED', 'DIVERTED'])
    .default('SCHEDULED'),
  gate: z.string().optional(),
  terminal: z.string().optional(),
  equipment: z.string().optional(),
  legOrder: z.number().int().min(0),
  isConnection: z.boolean().default(false),
});

const updateDelaySchema = z.object({
  delayMinutes: z.number().int().min(0),
  delayReason: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum([
    'SCHEDULED',
    'BOARDING',
    'DEPARTED',
    'ENROUTE',
    'LANDED',
    'CANCELLED',
    'DIVERTED',
  ]),
});

export async function flightLegRoutes(app: FastifyInstance) {
  // POST /flight-legs - Create a new flight leg
  app.post('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const data = createFlightLegSchema.parse(request.body);
    if (!(await assertTripOwnership(app.db, user, data.tripId, reply, true))) return;
    const id = `fl-${nanoid(12)}`;

    const [result] = await app.db
      .insert(flightLegs)
      .values({
        id,
        tripId: data.tripId,
        flightNumber: data.flightNumber,
        airline: data.airline ?? null,
        departureAirport: data.departureAirport,
        arrivalAirport: data.arrivalAirport,
        scheduledDeparture: new Date(data.scheduledDeparture).getTime(),
        scheduledArrival: new Date(data.scheduledArrival).getTime(),
        status: data.status,
        delayMinutes: 0,
        gate: data.gate ?? null,
        terminal: data.terminal ?? null,
        equipment: data.equipment ?? null,
        legOrder: data.legOrder,
        isConnection: data.isConnection ? 1 : 0,
        updatedAt: Date.now(),
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Flight leg created',
    });
  });

  // GET /flight-legs?tripId=... - Get flight legs for a trip
  app.get('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { tripId?: string };
    if (!query.tripId) {
      if (isCustomerRole(user.role)) {
        return reply.code(400).send({ success: false, error: 'tripId query parameter required for customer role.' });
      }
      return { success: true, data: await app.db.select().from(flightLegs) };
    }
    if (!(await assertTripOwnership(app.db, user, query.tripId, reply, false))) return;
    const result = await app.db
      .select()
      .from(flightLegs)
      .where(eq(flightLegs.tripId, query.tripId));

    return { success: true, data: result };
  });

  // GET /flight-legs/:id - Get specific flight leg
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    const result = await app.db
      .select()
      .from(flightLegs)
      .where(eq(flightLegs.id, id));

    if (result.length === 0) {
      return reply.code(404).send({ success: false, error: 'Flight leg not found' });
    }
    if (!(await assertTripOwnership(app.db, user, result[0]!.tripId, reply, false))) return;

    return { success: true, data: result[0] };
  });

  // PATCH /flight-legs/:id/status - Update flight leg status
  app.patch<{ Params: { id: string } }>(
    '/:id/status',
    async (request, reply) => {
      const user = await authenticateRequest(app.db, request, reply);
      if (!user) return;
      const { id } = request.params;
      const { status } = updateStatusSchema.parse(request.body);
      const [existing] = await app.db.select().from(flightLegs).where(eq(flightLegs.id, id)).limit(1);
      if (!existing) {
        return reply.code(404).send({ success: false, error: 'Flight leg not found' });
      }
      if (!(await assertTripOwnership(app.db, user, existing.tripId, reply, true))) return;

      const [result] = await app.db
        .update(flightLegs)
        .set({ status, updatedAt: Date.now() })
        .where(eq(flightLegs.id, id))
        .returning();

      return {
        success: true,
        data: { id: result!.id, status: result!.status },
        message: 'Flight leg status updated',
      };
    },
  );

  // PATCH /flight-legs/:id/delay - Update flight leg delay
  app.patch<{ Params: { id: string } }>(
    '/:id/delay',
    async (request, reply) => {
      const user = await authenticateRequest(app.db, request, reply);
      if (!user) return;
      const { id } = request.params;
      const { delayMinutes, delayReason } = updateDelaySchema.parse(request.body);
      const [existing] = await app.db.select().from(flightLegs).where(eq(flightLegs.id, id)).limit(1);
      if (!existing) {
        return reply.code(404).send({ success: false, error: 'Flight leg not found' });
      }
      if (!(await assertTripOwnership(app.db, user, existing.tripId, reply, true))) return;

      const [result] = await app.db
        .update(flightLegs)
        .set({
          delayMinutes,
          delayReason: delayReason ?? null,
          updatedAt: Date.now(),
        })
        .where(eq(flightLegs.id, id))
        .returning();

      if (!result) {
        return reply.code(404).send({ success: false, error: 'Flight leg not found' });
      }

      return {
        success: true,
        data: {
          id: result.id,
          delayMinutes: result.delayMinutes,
          delayReason: result.delayReason,
        },
        message: 'Flight leg delay updated',
      };
    },
  );
}
