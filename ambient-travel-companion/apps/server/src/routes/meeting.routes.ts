import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { meetings, attendees } from '../db/schema.js';
import { nanoid } from 'nanoid';
import { assertTripOwnership, authenticateRequest, isCustomerRole } from '../middleware/auth.js';

const createMeetingSchema = z.object({
  tripId: z.string().min(1, 'Trip ID required'),
  title: z.string().min(1, 'Meeting title required'),
  description: z.string().optional(),
  location: z.string().optional(),
  scheduledStart: z.string().datetime('Valid ISO-8601 datetime required'),
  scheduledEnd: z.string().datetime('Valid ISO-8601 datetime required'),
  importance: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  flexibility: z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']).default('SOMEWHAT_FLEXIBLE'),
  tags: z.array(z.string()).optional(),
});

const addAttendeeSchema = z.object({
  name: z.string().min(1, 'Name required'),
  email: z.string().email('Valid email required'),
  role: z.string().optional(),
  title: z.string().optional(),
  isExecutive: z.boolean().default(false),
});

export async function meetingRoutes(app: FastifyInstance) {
  // POST /meetings - Create a new meeting
  app.post('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const data = createMeetingSchema.parse(request.body);
    if (!(await assertTripOwnership(app.db, user, data.tripId, reply, true))) return;
    const id = `mtg-${nanoid(12)}`;

    const [result] = await app.db
      .insert(meetings)
      .values({
        id,
        tripId: data.tripId,
        title: data.title,
        description: data.description ?? null,
        location: data.location ?? null,
        scheduledStart: new Date(data.scheduledStart).getTime(),
        scheduledEnd: new Date(data.scheduledEnd).getTime(),
        importance: data.importance,
        flexibility: data.flexibility,
        tags: data.tags ? JSON.stringify(data.tags) : null,
        updatedAt: Date.now(),
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Meeting created',
    });
  });

  // GET /meetings?tripId=... - Get meetings for a trip
  app.get('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { tripId?: string };
    if (!query.tripId) {
      if (isCustomerRole(user.role)) {
        return reply.code(400).send({ success: false, error: 'tripId query parameter required for customer role.' });
      }
      return { success: true, data: await app.db.select().from(meetings) };
    }
    if (!(await assertTripOwnership(app.db, user, query.tripId, reply, false))) return;

    const result = await app.db
      .select()
      .from(meetings)
      .where(eq(meetings.tripId, query.tripId));

    return { success: true, data: result };
  });

  // GET /meetings/:id - Get meeting with attendees
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;

    const meeting = await app.db.query.meetings.findFirst({
      where: eq(meetings.id, id),
      with: { attendees: true },
    });

    if (!meeting) {
      return reply.code(404).send({ success: false, error: 'Meeting not found' });
    }
    if (!(await assertTripOwnership(app.db, user, meeting.tripId, reply, false))) return;

    return { success: true, data: meeting };
  });

  // POST /meetings/:id/attendees - Add attendee to meeting
  app.post<{ Params: { id: string } }>('/:id/attendees', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    const data = addAttendeeSchema.parse(request.body);

    // Verify meeting exists
    const meeting = await app.db
      .select()
      .from(meetings)
      .where(eq(meetings.id, id));

    if (meeting.length === 0) {
      return reply.code(404).send({ success: false, error: 'Meeting not found' });
    }
    if (!(await assertTripOwnership(app.db, user, meeting[0]!.tripId, reply, true))) return;

    const [result] = await app.db
      .insert(attendees)
      .values({
        id: `att-${nanoid(12)}`,
        meetingId: id,
        name: data.name,
        email: data.email,
        role: data.role ?? null,
        title: data.title ?? null,
        isExecutive: data.isExecutive ? 1 : 0,
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Attendee added',
    });
  });
}
