import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { hotelReservations } from '../db/schema.js';
import { nanoid } from 'nanoid';
import { assertTripOwnership, authenticateRequest, isCustomerRole } from '../middleware/auth.js';

const createHotelSchema = z.object({
  tripId: z.string().min(1, 'Trip ID required'),
  hotelName: z.string().min(1, 'Hotel name required'),
  address: z.string().optional(),
  checkIn: z.string().datetime('Valid ISO-8601 datetime required'),
  checkOut: z.string().datetime('Valid ISO-8601 datetime required'),
  confirmationNumber: z.string().optional(),
  lateCheckInAllowed: z.boolean().default(false),
  lateCheckInCutoff: z.string().datetime().optional(),
  roomType: z.string().optional(),
  guestName: z.string().optional(),
  specialRequests: z.string().optional(),
});

export async function hotelRoutes(app: FastifyInstance) {
  // POST /hotels - Create a new hotel reservation
  app.post('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const data = createHotelSchema.parse(request.body);
    if (!(await assertTripOwnership(app.db, user, data.tripId, reply, true))) return;
    const id = `hotel-${nanoid(12)}`;

    const [result] = await app.db
      .insert(hotelReservations)
      .values({
        id,
        tripId: data.tripId,
        hotelName: data.hotelName,
        address: data.address ?? null,
        checkIn: new Date(data.checkIn).getTime(),
        checkOut: new Date(data.checkOut).getTime(),
        confirmationNumber: data.confirmationNumber ?? null,
        lateCheckInAllowed: data.lateCheckInAllowed ? 1 : 0,
        lateCheckInCutoff: data.lateCheckInCutoff
          ? new Date(data.lateCheckInCutoff).getTime()
          : null,
        roomType: data.roomType ?? null,
        guestName: data.guestName ?? null,
        specialRequests: data.specialRequests ?? null,
        updatedAt: Date.now(),
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Hotel reservation created',
    });
  });

  // GET /hotels?tripId=... - Get hotel reservations for a trip
  app.get('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { tripId?: string };
    if (!query.tripId) {
      if (isCustomerRole(user.role)) {
        return reply.code(400).send({ success: false, error: 'tripId query parameter required for customer role.' });
      }
      return { success: true, data: await app.db.select().from(hotelReservations) };
    }
    if (!(await assertTripOwnership(app.db, user, query.tripId, reply, false))) return;

    const result = await app.db
      .select()
      .from(hotelReservations)
      .where(eq(hotelReservations.tripId, query.tripId));

    return { success: true, data: result };
  });

  // GET /hotels/:id - Get specific hotel reservation
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    const result = await app.db
      .select()
      .from(hotelReservations)
      .where(eq(hotelReservations.id, id));

    if (result.length === 0) {
      return reply.code(404).send({ success: false, error: 'Hotel reservation not found' });
    }
    if (!(await assertTripOwnership(app.db, user, result[0]!.tripId, reply, false))) return;

    return { success: true, data: result[0] };
  });

  // PATCH /hotels/:id - Update hotel reservation
  app.patch<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    const [existing] = await app.db.select().from(hotelReservations).where(eq(hotelReservations.id, id)).limit(1);
    if (!existing) {
      return reply.code(404).send({ success: false, error: 'Hotel reservation not found' });
    }
    if (!(await assertTripOwnership(app.db, user, existing.tripId, reply, true))) return;
    const body = request.body as Record<string, unknown>;

    const updateData: Record<string, unknown> = { updatedAt: Date.now() };
    if (typeof body['lateCheckInAllowed'] === 'boolean') {
      updateData['lateCheckInAllowed'] = body['lateCheckInAllowed'] ? 1 : 0;
    }
    if (typeof body['lateCheckInCutoff'] === 'string') {
      updateData['lateCheckInCutoff'] = new Date(body['lateCheckInCutoff'] as string).getTime();
    }
    if (typeof body['specialRequests'] === 'string') {
      updateData['specialRequests'] = body['specialRequests'];
    }

    const [result] = await app.db
      .update(hotelReservations)
      .set(updateData)
      .where(eq(hotelReservations.id, id))
      .returning();

    if (!result) {
      return reply.code(404).send({ success: false, error: 'Hotel reservation not found' });
    }

    return { success: true, data: result, message: 'Hotel reservation updated' };
  });
}
