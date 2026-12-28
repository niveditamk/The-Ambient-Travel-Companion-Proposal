import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { notifications, trips } from '../db/schema.js';
import { broadcastEvent } from '../sse/flight-events.js';
import { dispatchChannelHttp, getLiveProviderStatus } from '../services/live-providers.service.js';
import { assertTripOwnership, authenticateRequest, isCustomerRole } from '../middleware/auth.js';

const composeSchema = z.object({
  tripId: z.string().min(1),
  channel: z.enum(['SLACK', 'EMAIL', 'SMS', 'IN_APP']).default('IN_APP'),
  audience: z.enum(['traveller', 'meeting_attendees', 'recovery_proposal', 'heads_up']).default('traveller'),
  recipientOverride: z.string().optional(),
  delayMinutes: z.number().nonnegative().optional(),
  recoveryRecommendation: z.string().optional(),
});

const createNotificationSchema = z.object({
  tripId: z.string().min(1),
  type: z.enum(['TRAVELLER_ALERT', 'ATTENDEE_MESSAGE', 'PROVIDER_REQUEST']).default('TRAVELLER_ALERT'),
  channel: z.enum(['SLACK', 'EMAIL', 'SMS', 'IN_APP']).default('IN_APP'),
  recipient: z.string().min(1),
  subject: z.string().optional(),
  body: z.string().min(1),
});

const respondSchema = z.object({
  response: z.enum(['CONFIRM_LATE', 'ASK_LATER', 'ALL_GOOD']),
});

function computeReward(text: string, delayMinutes: number, arrivalIso: string, rec: string) {
  const normalized = text.toLowerCase();
  const facts = [
    normalized.includes(String(delayMinutes)),
    normalized.includes(arrivalIso.slice(0, 10).toLowerCase()) || normalized.includes('arrival'),
    normalized.includes(rec.split(' ')[0]?.toLowerCase() || 'monitor'),
  ];
  const correctness = facts.filter(Boolean).length / facts.length;
  const jargon = ['parrive', 'risk_multiplier', 'decision_ledger', 'p_make_next_leg'].filter((t) =>
    normalized.includes(t)
  ).length;
  const tone = Math.max(0, Math.min(1, 1 - jargon * 0.25));
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  const concise = wordCount <= 120 ? 1 : Math.max(0, 1 - (wordCount - 120) / 50);
  const combined = 0.5 * correctness + 0.3 * tone + 0.2 * concise;
  return {
    correctness: Number(correctness.toFixed(4)),
    tone: Number(tone.toFixed(4)),
    concise: Number(concise.toFixed(4)),
    combined: Number(combined.toFixed(4)),
    wordCount,
  };
}

export async function notificationRoutes(app: FastifyInstance) {
  app.get('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { tripId?: string; channel?: string };
    if (query.tripId && !(await assertTripOwnership(app.db, user, query.tripId, reply, false))) return;
    if (!query.tripId && isCustomerRole(user.role)) {
      return reply.code(400).send({ success: false, error: 'tripId query parameter required for customer role.' });
    }
    let rows = query.tripId
      ? await app.db
          .select()
          .from(notifications)
          .where(eq(notifications.tripId, query.tripId))
          .orderBy(desc(notifications.createdAt))
      : await app.db.select().from(notifications).orderBy(desc(notifications.createdAt));
    if (query.channel) {
      rows = rows.filter((r) => r.channel === query.channel);
    }
    return { success: true, data: rows };
  });

  app.get('/providers', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    return {
      success: true,
      data: getLiveProviderStatus(),
    };
  });

  app.post('/compose', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const data = composeSchema.parse(request.body);
    if (!(await assertTripOwnership(app.db, user, data.tripId, reply, true))) return;
    const trip = await app.db.query.trips.findFirst({
      where: eq(trips.id, data.tripId),
      with: { traveller: true, flightLegs: true, meetings: true },
    });
    if (!trip) return reply.code(404).send({ success: false, error: 'Trip not found' });

    const leg = trip.flightLegs[0];
    const meeting = trip.meetings[0];
    const delayMinutes = data.delayMinutes ?? leg?.delayMinutes ?? 0;
    const estArrival = leg
      ? new Date(leg.scheduledArrival + delayMinutes * 60_000).toISOString()
      : new Date().toISOString();
    const rec =
      data.recoveryRecommendation ||
      (delayMinutes >= 60 ? 'Approve proposed direct rebooking or meeting shift' : 'Continue monitoring arrival');
    const travellerName = trip.traveller
      ? `${trip.traveller.firstName} ${trip.traveller.lastName}`
      : 'Traveller';

    const mlBase = (process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
    let composedText: string | null = null;
    let generator: 'ollama-dspy' | 'deterministic-template' = 'deterministic-template';
    let mlError: string | null = null;

    try {
      const mlRes = await fetch(`${mlBase}/compose-notification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flight_delay: delayMinutes,
          estimated_arrival: estArrival,
          meeting_importance: (meeting?.importance as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL') || 'MEDIUM',
          connection_probability: 0.75,
          risk_score: delayMinutes > 60 ? 0.8 : 0.3,
          traveller_information: `${travellerName} on ${leg?.flightNumber || trip.title}`,
          recovery_recommendation: rec,
          audience: data.audience,
        }),
        signal: AbortSignal.timeout(2_000),
      });
      if (mlRes.ok) {
        const json = (await mlRes.json()) as { notification?: string };
        if (json.notification) {
          composedText = json.notification;
          generator = 'ollama-dspy';
        }
      } else {
        mlError = `ML service returned HTTP ${mlRes.status}`;
      }
    } catch (err) {
      mlError = err instanceof Error ? err.message : 'ML service unreachable';
    }

    if (!composedText) {
      const flightLabel = leg ? `${leg.flightNumber} (${leg.departureAirport}→${leg.arrivalAirport})` : trip.title;
      const mtgPart = meeting ? ` ahead of "${meeting.title}"` : '';
      composedText = `Travel Update for ${travellerName}: Flight ${flightLabel} currently has a ${delayMinutes}-minute delay with estimated arrival at ${estArrival.slice(11, 16)} UTC${mtgPart}. Recommended next step: ${rec}. Please review and confirm in the Approval Center within 10 minutes.`;
    }

    const recipient =
      data.recipientOverride?.trim() ||
      (data.channel === 'SMS'
        ? trip.traveller?.phone || '+14155550100'
        : data.audience === 'meeting_attendees'
        ? meeting?.title || 'Meeting Attendees'
        : trip.traveller?.email || travellerName);

    const subject = `ATC Disruption Update: ${trip.title}`;
    const dispatchResult = await dispatchChannelHttp({
      channel: data.channel,
      recipient,
      subject,
      body: composedText,
      tripId: data.tripId,
    });

    const reward = computeReward(composedText, delayMinutes, estArrival, rec);
    const id = `notif-${nanoid(12)}`;
    const now = Date.now();
    const persistedStatus =
      dispatchResult.delivered
        ? 'SENT'
        : dispatchResult.deliveryMode === 'DRY_RUN_SIMULATED'
        ? 'DRY_RUN_QUEUED'
        : 'PENDING_PROVIDER';

    const [saved] = await app.db
      .insert(notifications)
      .values({
        id,
        tripId: data.tripId,
        type: data.audience === 'meeting_attendees' ? 'ATTENDEE_MESSAGE' : 'TRAVELLER_ALERT',
        channel: data.channel,
        recipient,
        subject,
        body: composedText,
        status: persistedStatus,
        sentAt: now,
      })
      .returning();

    // Always broadcast SSE event so In-App listeners receive live updates
    broadcastEvent('notification-sent', {
      id,
      tripId: data.tripId,
      channel: data.channel,
      recipient,
      subject,
      body: composedText,
      status: persistedStatus,
      delivery: dispatchResult,
      sentAt: now,
    });

    return reply.code(201).send({
      success: true,
      data: {
        notification: saved,
        delivery: dispatchResult,
        generator,
        mlFallbackReason: mlError,
        reward,
      },
    });
  });

  app.post('/', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const data = createNotificationSchema.parse(request.body);
    if (!(await assertTripOwnership(app.db, user, data.tripId, reply, true))) return;
    const wordCount = data.body.trim().split(/\s+/).filter(Boolean).length;
    if (wordCount > 150) {
      return reply.code(422).send({
        success: false,
        error: `Notification exceeds 150-word concision cap (${wordCount} words).`,
      });
    }

    const dispatchResult = await dispatchChannelHttp({
      channel: data.channel,
      recipient: data.recipient,
      subject: data.subject ?? 'Travel Advisory',
      body: data.body,
      tripId: data.tripId,
    });

    const persistedStatus =
      dispatchResult.delivered
        ? 'SENT'
        : dispatchResult.deliveryMode === 'DRY_RUN_SIMULATED'
        ? 'DRY_RUN_QUEUED'
        : 'PENDING_PROVIDER';

    const id = `notif-${nanoid(12)}`;
    const now = Date.now();
    const [saved] = await app.db
      .insert(notifications)
      .values({
        id,
        tripId: data.tripId,
        type: data.type,
        channel: data.channel,
        recipient: data.recipient,
        subject: data.subject ?? 'Travel Advisory',
        body: data.body,
        status: persistedStatus,
        sentAt: now,
      })
      .returning();

    broadcastEvent('notification-sent', {
      id,
      tripId: data.tripId,
      channel: data.channel,
      recipient: data.recipient,
      subject: data.subject ?? 'Travel Advisory',
      body: data.body,
      status: persistedStatus,
      delivery: dispatchResult,
      sentAt: now,
    });

    return reply.code(201).send({
      success: true,
      data: saved,
      delivery: dispatchResult,
    });
  });

  app.post<{ Params: { id: string } }>('/:id/respond', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { id } = request.params;
    const [existing] = await app.db.select().from(notifications).where(eq(notifications.id, id)).limit(1);
    if (!existing) return reply.code(404).send({ success: false, error: 'Notification not found' });
    if (!(await assertTripOwnership(app.db, user, existing.tripId, reply, true))) return;
    const { response } = respondSchema.parse(request.body);
    const [updated] = await app.db
      .update(notifications)
      .set({ response, respondedAt: Date.now(), status: 'ACKNOWLEDGED' })
      .where(eq(notifications.id, id))
      .returning();
    if (!updated) return reply.code(404).send({ success: false, error: 'Notification not found' });
    return { success: true, data: updated };
  });
}
