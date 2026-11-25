import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { travellers, emergencyContacts } from '../db/schema.js';
import { nanoid } from 'nanoid';

const travellerSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  email: z.string().email('Valid email required'),
  phone: z.string().optional(),
  preferences: z.object({
    seatPreference: z.enum(['window', 'aisle', 'middle']).optional(),
    mealPreference: z.string().optional(),
    loyaltyPrograms: z.record(z.string()).optional(),
    specialAssistance: z.string().optional(),
    preferredContactChannel: z.enum(['SLACK', 'EMAIL', 'SMS', 'IN_APP']).optional(),
  }).optional(),
});

const emergencyContactSchema = z.object({
  name: z.string().min(1, 'Name required'),
  phone: z.string().min(1, 'Phone required'),
  email: z.string().email().optional(),
  relationship: z.string().optional(),
});

export async function travellerRoutes(app: FastifyInstance) {
  // POST /travellers - Register a new traveller
  app.post('/', async (request, reply) => {
    const data = travellerSchema.parse(request.body);
    const id = `trav-${nanoid(12)}`;

    const [result] = await app.db
      .insert(travellers)
      .values({
        id,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone ?? null,
        preferences: data.preferences ? JSON.stringify(data.preferences) : null,
        updatedAt: Date.now(),
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Traveller registered successfully',
    });
  });

  // GET /travellers - List all travellers
  app.get('/', async (_request, _reply) => {
    const result = await app.db.select().from(travellers);
    return { success: true, data: result };
  });

  // GET /travellers/:id - Get traveller by ID
  app.get<{ Params: { id: string } }>('/:id', async (request, reply) => {
    const { id } = request.params;
    const result = await app.db.select().from(travellers).where(eq(travellers.id, id));

    if (result.length === 0) {
      return reply.code(404).send({ success: false, error: 'Traveller not found' });
    }

    return { success: true, data: result[0] };
  });

  // GET /travellers/:id/contacts - Get traveller with emergency contacts
  app.get<{ Params: { id: string } }>('/:id/contacts', async (request, reply) => {
    const { id } = request.params;
    const traveller = await app.db.select().from(travellers).where(eq(travellers.id, id));

    if (traveller.length === 0) {
      return reply.code(404).send({ success: false, error: 'Traveller not found' });
    }

    const contacts = await app.db
      .select()
      .from(emergencyContacts)
      .where(eq(emergencyContacts.travellerId, id));

    return {
      success: true,
      data: { ...traveller[0], emergencyContacts: contacts },
    };
  });

  // POST /travellers/:id/contacts - Add emergency contact
  app.post<{ Params: { id: string } }>('/:id/contacts', async (request, reply) => {
    const { id } = request.params;
    const data = emergencyContactSchema.parse(request.body);

    const traveller = await app.db.select().from(travellers).where(eq(travellers.id, id));
    if (traveller.length === 0) {
      return reply.code(404).send({ success: false, error: 'Traveller not found' });
    }

    const [result] = await app.db
      .insert(emergencyContacts)
      .values({
        id: `ec-${nanoid(12)}`,
        travellerId: id,
        name: data.name,
        phone: data.phone,
        email: data.email ?? null,
        relationship: data.relationship ?? null,
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: result,
      message: 'Emergency contact added',
    });
  });
}
