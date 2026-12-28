import type { FastifyInstance } from 'fastify';
import { desc, eq } from 'drizzle-orm';
import { verificationResults } from '../db/schema.js';
import { runTripVerifications } from '../services/verification.service.js';
import { assertTripOwnership, authenticateRequest } from '../middleware/auth.js';

export async function verificationRoutes(app: FastifyInstance) {
  app.get<{ Params: { tripId: string } }>('/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, false))) return;
    const rows = await app.db
      .select()
      .from(verificationResults)
      .where(eq(verificationResults.tripId, tripId))
      .orderBy(desc(verificationResults.createdAt));
    return { success: true, data: rows };
  });

  app.post<{ Params: { tripId: string } }>('/run/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, true))) return;
    const result = await runTripVerifications(app.db, tripId);
    if (!result) return reply.code(404).send({ success: false, error: 'Trip not found' });

    return {
      success: true,
      data: result,
    };
  });
}
