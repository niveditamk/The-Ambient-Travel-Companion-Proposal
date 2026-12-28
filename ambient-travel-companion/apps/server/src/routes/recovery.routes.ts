import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  auditLog,
  hotelReservations,
  meetings,
  notifications,
  recoveryActions,
  recoveryPlans,
  toolExecutions,
  transportation,
  trips,
} from '../db/schema.js';
import { estimateRoute, getTrafficConditions } from '../services/traffic-mock.service.js';
import { fetchLiveDuffelOffers, fetchLiveRouteEstimate } from '../services/live-providers.service.js';
import { assertTripOwnership, authenticateRequest, isCustomerRole } from '../middleware/auth.js';

const calendarNegotiateSchema = z.object({
  tripId: z.string().min(1),
  meetingId: z.string().min(1),
  shiftMinutes: z.number().int().min(15).max(480).default(90),
  message: z.string().optional(),
});

const hotelModifySchema = z.object({
  tripId: z.string().min(1),
  hotelId: z.string().min(1),
  lateCheckInAllowed: z.boolean().default(true),
  lateCheckInCutoff: z.string().datetime().optional(),
  specialRequests: z.string().optional(),
});

const rideHailSchema = z.object({
  tripId: z.string().min(1),
  pickupLocation: z.string().min(1),
  dropoffLocation: z.string().min(1),
  provider: z.string().default('Uber Black'),
});

export async function recoveryRoutes(app: FastifyInstance) {
  app.get('/plans', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const query = request.query as { tripId?: string };
    if (query.tripId && !(await assertTripOwnership(app.db, user, query.tripId, reply, false))) return;
    if (!query.tripId && isCustomerRole(user.role)) {
      return reply.code(400).send({ success: false, error: 'tripId query parameter required for customer role.' });
    }
    const plans = query.tripId
      ? await app.db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, query.tripId)).orderBy(desc(recoveryPlans.createdAt))
      : await app.db.select().from(recoveryPlans).orderBy(desc(recoveryPlans.createdAt));
    return { success: true, data: plans };
  });

  app.get<{ Params: { tripId: string } }>('/alternatives/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, false))) return;
    const trip = await app.db.query.trips.findFirst({
      where: eq(trips.id, tripId),
      with: { flightLegs: true, meetings: true },
    });
    if (!trip) return reply.code(404).send({ success: false, error: 'Trip not found' });

    const primary = trip.flightLegs[0];
    const origin = primary?.departureAirport || 'SFO';
    const destination = trip.flightLegs[trip.flightLegs.length - 1]?.arrivalAirport || 'JFK';
    const baseDep = primary?.scheduledDeparture || Date.now() + 2 * 3600_000;
    const baseArr = primary?.scheduledArrival || baseDep + 5 * 3600_000;

    const result = await fetchLiveDuffelOffers({
      origin,
      destination,
      baseDepMs: baseDep,
      baseArrMs: baseArr,
    });

    return {
      success: true,
      data: {
        tripId,
        origin,
        destination,
        source: result.source,
        alternatives: result.alternatives,
      },
    };
  });

  app.post('/calendar-negotiate', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR']);
    if (!user) return;
    const data = calendarNegotiateSchema.parse(request.body);
    const [meeting] = await app.db.select().from(meetings).where(eq(meetings.id, data.meetingId)).limit(1);
    if (!meeting || meeting.tripId !== data.tripId) {
      return reply.code(404).send({ success: false, error: 'Meeting not found for this trip' });
    }
    const newStart = meeting.scheduledStart + data.shiftMinutes * 60_000;
    const newEnd = meeting.scheduledEnd + data.shiftMinutes * 60_000;
    const dryRun = process.env.DRY_RUN_MODE !== 'false';

    if (!dryRun) {
      await app.db
        .update(meetings)
        .set({ scheduledStart: newStart, scheduledEnd: newEnd, updatedAt: Date.now() })
        .where(eq(meetings.id, meeting.id));
    }

    const notifId = `notif-${nanoid(12)}`;
    await app.db.insert(notifications).values({
      id: notifId,
      tripId: data.tripId,
      type: 'ATTENDEE_MESSAGE',
      channel: 'EMAIL',
      recipient: `Attendees of ${meeting.title}`,
      subject: `Schedule Adjustment Proposal: ${meeting.title}`,
      body:
        data.message ||
        `Due to inbound flight delay, proposing to move "${meeting.title}" by ${data.shiftMinutes} minutes to ${new Date(newStart).toISOString()}.`,
      status: dryRun ? 'DRY_RUN_QUEUED' : 'SENT',
      sentAt: Date.now(),
    });

    await app.db.insert(toolExecutions).values({
      id: `texec-${nanoid(12)}`,
      toolName: 'calendar_negotiate',
      input: JSON.stringify(data),
      output: JSON.stringify({ dryRun, proposedStart: new Date(newStart).toISOString(), notificationId: notifId }),
      startedAt: Date.now(),
      completedAt: Date.now(),
      durationMs: 4,
      status: 'COMPLETED',
    });

    return reply.send({
      success: true,
      data: {
        meetingId: meeting.id,
        dryRun,
        appliedToCalendar: !dryRun,
        originalStart: new Date(meeting.scheduledStart).toISOString(),
        proposedStart: new Date(newStart).toISOString(),
        proposedEnd: new Date(newEnd).toISOString(),
        notificationId: notifId,
      },
    });
  });

  app.post('/hotel-modify', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR']);
    if (!user) return;
    const data = hotelModifySchema.parse(request.body);
    const [hotel] = await app.db
      .select()
      .from(hotelReservations)
      .where(eq(hotelReservations.id, data.hotelId))
      .limit(1);
    if (!hotel || hotel.tripId !== data.tripId) {
      return reply.code(404).send({ success: false, error: 'Hotel reservation not found for this trip' });
    }

    const dryRun = process.env.DRY_RUN_MODE !== 'false';
    const cutoff = data.lateCheckInCutoff
      ? new Date(data.lateCheckInCutoff).getTime()
      : hotel.checkIn + 8 * 3600_000;

    const [updated] = await app.db
      .update(hotelReservations)
      .set({
        lateCheckInAllowed: data.lateCheckInAllowed ? 1 : 0,
        lateCheckInCutoff: cutoff,
        specialRequests: data.specialRequests ?? `Late check-in requested (${dryRun ? 'dry-run' : 'live'})`,
        updatedAt: Date.now(),
      })
      .where(eq(hotelReservations.id, hotel.id))
      .returning();

    await app.db.insert(auditLog).values({
      id: `aud-${nanoid(12)}`,
      tripId: data.tripId,
      entityType: 'HOTEL_RESERVATION',
      entityId: hotel.id,
      action: 'HOTEL_LATE_CHECKIN_UPDATE',
      actorType: 'SYSTEM',
      before: JSON.stringify({ lateCheckInAllowed: hotel.lateCheckInAllowed }),
      after: JSON.stringify({ lateCheckInAllowed: updated?.lateCheckInAllowed, dryRun }),
    });

    return { success: true, data: { hotel: updated, dryRun } };
  });

  app.post('/ride-hail', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR']);
    if (!user) return;
    const data = rideHailSchema.parse(request.body);
    const routeInfo = await fetchLiveRouteEstimate(
      { lat: 40.6413, lon: -73.7781, name: data.pickupLocation },
      { lat: 40.7527, lon: -73.9772, name: data.dropoffLocation }
    );
    const traffic = getTrafficConditions(40.75, -73.97);
    const bestRoute = routeInfo.routes[0];
    const dryRun = process.env.DRY_RUN_MODE !== 'false';
    const id = `trans-${nanoid(12)}`;

    const [created] = await app.db
      .insert(transportation)
      .values({
        id,
        tripId: data.tripId,
        type: 'RIDE_HAILING',
        pickupLocation: data.pickupLocation,
        dropoffLocation: data.dropoffLocation,
        scheduledPickup: Date.now() + 30 * 60_000,
        provider: data.provider,
        eta: bestRoute?.durationMinutes ?? 45,
        estimatedFare: bestRoute ? Number((bestRoute.distanceKm * 2.5 + 15).toFixed(2)) : 65,
        status: dryRun ? 'DRY_RUN_BOOKED' : 'CONFIRMED',
        updatedAt: Date.now(),
      })
      .returning();

    return reply.code(201).send({
      success: true,
      data: {
        transportation: created,
        route: bestRoute,
        routeSource: routeInfo.source,
        traffic,
        dryRun,
      },
    });
  });

  app.get<{ Params: { tripId: string } }>('/actions/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, false))) return;
    const plans = await app.db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, tripId));
    const actions: unknown[] = [];
    for (const plan of plans) {
      const rows = await app.db.select().from(recoveryActions).where(eq(recoveryActions.recoveryPlanId, plan.id));
      actions.push(...rows);
    }
    return { success: true, data: actions };
  });
}
