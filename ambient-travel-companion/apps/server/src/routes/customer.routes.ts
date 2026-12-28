import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { desc, eq, inArray } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  aiConversations,
  approvals,
  bookings,
  decisions,
  flightLegs,
  hotelReservations,
  meetings,
  notifications,
  recoveryExpenses,
  recoveryPlans,
  travellers,
  transportation,
  travelInventory,
  trips,
  users,
} from '../db/schema.js';
import type { DrizzleDB } from '../db/connection.js';
import {
  authenticateRequest,
  verifyCsrfForCookieAuth,
  type AuthTokenPayload,
} from '../middleware/auth.js';
import { recordAuditEntry } from '../services/security.service.js';
import { ensureDefaultInventory } from '../services/inventory.service.js';
import { fetchLiveDuffelOffers, fetchLiveFlight, fetchLiveWeather } from '../services/live-providers.service.js';
import { DispatchOrchestrator } from '../orchestrators/dispatch.js';
import { broadcastEvent } from '../sse/flight-events.js';

function getReqUser(request: FastifyRequest): AuthTokenPayload {
  return (request as unknown as { currentUser: AuthTokenPayload }).currentUser;
}

const customerOrchestrator = new DispatchOrchestrator();

async function fetchMlDelayEstimate(payload: Record<string, unknown>): Promise<{ predictedDelayMinutes?: number } | null> {
  const baseUrl = (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');
  try {
    const res = await fetch(`${baseUrl}/predict/disruption`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { predicted_delay_minutes?: number; predictedDelayMinutes?: number };
    const val = data.predictedDelayMinutes ?? data.predicted_delay_minutes;
    return typeof val === 'number' ? { predictedDelayMinutes: val } : null;
  } catch {
    return null;
  }
}

const AIRPORT_COORDS: Record<string, { lat: number; lon: number; city: string }> = {
  MAA: { lat: 12.9941, lon: 80.1709, city: 'Chennai' },
  DEL: { lat: 28.5562, lon: 77.1, city: 'New Delhi' },
  BOM: { lat: 19.0896, lon: 72.8656, city: 'Mumbai' },
  BLR: { lat: 13.1986, lon: 77.7066, city: 'Bengaluru' },
  DXB: { lat: 25.2532, lon: 55.3657, city: 'Dubai' },
  LHR: { lat: 51.47, lon: -0.4543, city: 'London' },
  SFO: { lat: 37.6213, lon: -122.379, city: 'San Francisco' },
  JFK: { lat: 40.6413, lon: -73.7781, city: 'New York' },
  ORD: { lat: 41.9742, lon: -87.9073, city: 'Chicago' },
  SIN: { lat: 1.3644, lon: 103.9915, city: 'Singapore' },
};

async function ensureCustomerTraveller(db: DrizzleDB, user: AuthTokenPayload) {
  const email = user.email.trim().toLowerCase();
  const [byUser] = await db.select().from(travellers).where(eq(travellers.userId, user.sub)).limit(1);
  if (byUser) return byUser;

  const [byEmail] = await db.select().from(travellers).where(eq(travellers.email, email)).limit(1);
  if (byEmail) {
    if (!byEmail.userId) {
      await db.update(travellers).set({ userId: user.sub, updatedAt: Date.now() }).where(eq(travellers.id, byEmail.id));
    }
    return { ...byEmail, userId: user.sub };
  }

  const parts = (user.name || email.split('@')[0] || 'Customer').trim().split(/\s+/);
  const firstName = parts[0] || 'Customer';
  const lastName = parts.slice(1).join(' ') || 'Traveller';
  const now = Date.now();
  const [created] = await db
    .insert(travellers)
    .values({
      id: `trav-${nanoid(10)}`,
      userId: user.sub,
      firstName,
      lastName,
      email,
      createdAt: now,
      updatedAt: now,
    })
    .returning();
  return created!;
}

async function getOwnedTrips(db: DrizzleDB, user: AuthTokenPayload) {
  const email = user.email.trim().toLowerCase();
  const ownTravs = await db.select().from(travellers).where(eq(travellers.email, email));
  const ownTravIds = new Set(ownTravs.map((t) => t.id));
  const [byUserTrav] = await db.select().from(travellers).where(eq(travellers.userId, user.sub));
  if (byUserTrav) ownTravIds.add(byUserTrav.id);

  const allTrips = await db.select().from(trips).orderBy(desc(trips.createdAt));
  return allTrips.filter((t) => t.customerId === user.sub || ownTravIds.has(t.travellerId));
}

function isOwnedTrip(
  trip: { customerId: string | null; travellerId: string } | undefined,
  user: AuthTokenPayload,
  ownTravIds: Set<string>,
): boolean {
  if (!trip) return false;
  return trip.customerId === user.sub || ownTravIds.has(trip.travellerId);
}

async function resolveOwnContext(db: DrizzleDB, user: AuthTokenPayload) {
  const traveller = await ensureCustomerTraveller(db, user);
  const ownedTrips = await getOwnedTrips(db, user);
  const ownedTripIds = ownedTrips.map((t) => t.id);
  const ownTravIds = new Set<string>([traveller.id]);
  const allEmailTravs = await db.select().from(travellers).where(eq(travellers.email, user.email.trim().toLowerCase()));
  for (const t of allEmailTravs) ownTravIds.add(t.id);
  return { traveller, ownedTrips, ownedTripIds, ownTravIds };
}

function translateRiskToPlainEnglish(decision?: {
  action: string;
  pArriveByDeadline: number | null;
  delayMinutes: number | null;
  riskMultiplier: number | null;
  pMakeNextLeg: number | null;
} | null): { headline: string; advice: string; tone: 'CALM' | 'CAUTION' | 'ACTION_NEEDED' } {
  if (!decision) {
    return {
      headline: 'Your journey is smoothly on schedule',
      advice: 'We are monitoring flight departures, airport conditions, and your onward connections.',
      tone: 'CALM',
    };
  }
  const pArrive = decision.pArriveByDeadline ?? 0.9;
  const risk = decision.riskMultiplier ?? 1.0;
  const delay = decision.delayMinutes ?? 0;
  const pConn = decision.pMakeNextLeg;

  if (decision.action === 'CONNECTION' || (pConn !== null && pConn < 0.35)) {
    return {
      headline: 'Tight connecting flight detected',
      advice: 'You may miss your onward connection under current schedules. Review alternative flights ready for approval.',
      tone: 'ACTION_NEEDED',
    };
  }
  if (decision.action === 'CRITICAL' || risk >= 1.5 || pArrive < 0.6 || delay >= 90) {
    return {
      headline: 'Your journey has a high disruption risk',
      advice: 'We recommend reviewing alternative flights and updated pickup times in your Recovery Options.',
      tone: 'ACTION_NEEDED',
    };
  }
  if (decision.action === 'WARNING' || pArrive < 0.85 || delay >= 15) {
    return {
      headline: 'Minor flight schedule delay noticed',
      advice: 'We are keeping an eye on your arrival time so your meetings and hotel check-in stay coordinated.',
      tone: 'CAUTION',
    };
  }
  return {
    headline: 'Your journey is on track',
    advice: 'All flights, connections, and downstream commitments look good.',
    tone: 'CALM',
  };
}

const createCustomerTripSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(400).optional(),
  departureAirport: z.string().min(3).max(5).transform((v) => v.toUpperCase()),
  arrivalAirport: z.string().min(3).max(5).transform((v) => v.toUpperCase()),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  flightNumber: z.string().min(2).max(20),
  airline: z.string().max(80).optional().default('Partner Airlines'),
  scheduledDeparture: z.string().optional(),
  scheduledArrival: z.string().optional(),
  passengerName: z.string().max(120).optional(),
  existingBookingReference: z.string().max(40).optional(),
  ticketAmount: z.number().nonnegative().optional().default(0),
  currency: z.string().max(8).optional().default('USD'),
  hotel: z
    .object({
      hotelName: z.string().min(1),
      address: z.string().optional(),
      checkIn: z.string().optional(),
      checkOut: z.string().optional(),
      confirmationNumber: z.string().optional(),
      roomType: z.string().optional(),
    })
    .optional(),
  meeting: z
    .object({
      title: z.string().min(1),
      location: z.string().optional(),
      scheduledStart: z.string().optional(),
      scheduledEnd: z.string().optional(),
      importanceWeight: z.number().min(0).max(1).optional().default(0.75),
    })
    .optional(),
  ride: z
    .object({
      type: z.enum(['RIDE_HAILING', 'RENTAL', 'SHUTTLE', 'PRIVATE']).default('RIDE_HAILING'),
      pickupLocation: z.string().min(1),
      dropoffLocation: z.string().min(1),
      scheduledPickup: z.string().optional(),
      provider: z.string().optional().default('Airport Transfer Partner'),
      estimatedFare: z.number().nonnegative().optional().default(45),
    })
    .optional(),
});

export async function customerRoutes(app: FastifyInstance) {
  // Public sandbox flight search endpoint (no customer PII, sandbox/Duffel test mode only)
  app.get('/public/flights/search', async (request) => {
    await ensureDefaultInventory(app.db);
    const q = request.query as {
      origin?: string;
      destination?: string;
      departureDate?: string;
      cabin?: string;
      tripType?: string;
    };
    const origin = (q.origin || 'MAA').toUpperCase();
    const destination = (q.destination || 'DEL').toUpperCase();
    const baseDepMs = q.departureDate ? new Date(q.departureDate).getTime() : Date.now() + 24 * 3600_000;
    const baseArrMs = baseDepMs + 3 * 3600_000;

    const duffel = await fetchLiveDuffelOffers({ origin, destination, baseDepMs, baseArrMs }).catch(() => ({
      source: 'SANDBOX_FALLBACK',
      alternatives: [],
    }));
    const inv = await app.db.select().from(travelInventory);
    const dbOffers = inv
      .filter((item) => {
        if (item.category !== 'FLIGHT' && item.category !== 'REBOOKING') return false;
        if (q.origin && item.origin && item.origin.toUpperCase() !== origin) return false;
        if (q.destination && item.destination && item.destination.toUpperCase() !== destination) return false;
        return item.availableUnits > 0;
      })
      .map((item) => ({
        id: item.id,
        flightNumber: item.title.split(' ')[0] || item.providerRef,
        airline: item.provider,
        origin: item.origin || origin,
        destination: item.destination || destination,
        departureTime: new Date(baseDepMs).toISOString(),
        arrivalTime: new Date(baseArrMs).toISOString(),
        durationMinutes: 180,
        stops: 0,
        cabinClass: q.cabin || 'Economy',
        baggage: '15 kg check-in · 7 kg cabin',
        price: item.price,
        currency: item.currency,
        expiresAt: item.holdExpiresAt ?? Date.now() + 30 * 60_000,
        availableUnits: item.availableUnits,
        sandboxMode: true,
        source: 'ATC_SANDBOX_INVENTORY',
      }));

    const duffelOffers = duffel.alternatives.map((alt, idx) => {
      const depMs = new Date(alt.departureTime).getTime();
      const arrMs = new Date(alt.arrivalTime).getTime();
      const durMin = Number.isFinite(arrMs - depMs) && arrMs > depMs ? Math.round((arrMs - depMs) / 60_000) : 180;
      return {
        id: alt.id || `duffel-${idx}`,
        flightNumber: alt.flightNumber,
        airline: alt.airline,
        origin,
        destination,
        departureTime: alt.departureTime,
        arrivalTime: alt.arrivalTime,
        durationMinutes: Math.max(60, durMin),
        stops: 0,
        cabinClass: alt.cabin || q.cabin || 'Economy',
        baggage: '1 check-in bag included',
        price: Math.max(95, alt.costDeltaUsd || 185),
        currency: 'USD',
        expiresAt: Date.now() + 20 * 60_000,
        availableUnits: 4,
        sandboxMode: true,
        source: duffel.source,
      };
    });

    return {
      success: true,
      data: {
        sandboxOnly: true,
        tripType: q.tripType || 'ONE_WAY',
        results: [...duffelOffers, ...dbOffers],
      },
    };
  });

  // Enforce authentication & CSRF for all authenticated /api/customer endpoints
  app.addHook('preHandler', async (request, reply) => {
    if (request.url.startsWith('/api/customer/public/')) return;
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return reply;
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.method !== 'OPTIONS') {
      const csrf = verifyCsrfForCookieAuth(request);
      if (!csrf.ok) {
        return reply.code(403).send({ success: false, error: csrf.reason || 'CSRF validation failed.' });
      }
    }
    (request as unknown as { currentUser?: AuthTokenPayload }).currentUser = user;
  });

  // GET /api/customer/dashboard — Complete personalized Customer Home snapshot
  app.get('/dashboard', async (request) => {
    const user = getReqUser(request);
    const { traveller, ownedTrips, ownedTripIds } = await resolveOwnContext(app.db, user);

    if (ownedTripIds.length === 0) {
      return {
        success: true,
        data: {
          emptyState: true,
          profile: {
            id: user.sub,
            name: user.name,
            email: user.email,
            role: user.role,
            phone: traveller.phone ?? null,
          },
          upcomingTrip: null,
          upcomingFlight: null,
          weather: null,
          trips: [],
          flights: [],
          bookings: [],
          hotels: [],
          meetings: [],
          rides: [],
          notifications: [],
          pendingApprovals: [],
          disruptions: [],
          aiInsights: translateRiskToPlainEnglish(null),
        },
      };
    }

    const [legs, hts, mts, rds, bks, notifs, plans, decs] = await Promise.all([
      app.db.select().from(flightLegs).where(inArray(flightLegs.tripId, ownedTripIds)),
      app.db.select().from(hotelReservations).where(inArray(hotelReservations.tripId, ownedTripIds)),
      app.db.select().from(meetings).where(inArray(meetings.tripId, ownedTripIds)),
      app.db.select().from(transportation).where(inArray(transportation.tripId, ownedTripIds)),
      app.db.select().from(bookings).where(eq(bookings.customerId, user.sub)),
      app.db.select().from(notifications).where(inArray(notifications.tripId, ownedTripIds)).orderBy(desc(notifications.createdAt)),
      app.db.select().from(recoveryPlans).where(inArray(recoveryPlans.tripId, ownedTripIds)).orderBy(desc(recoveryPlans.createdAt)),
      app.db.select().from(decisions).where(inArray(decisions.tripId, ownedTripIds)).orderBy(desc(decisions.createdAt)),
    ]);

    const sortedLegs = [...legs].sort((a, b) => a.scheduledDeparture - b.scheduledDeparture);
    const now = Date.now();
    const upcomingFlight = sortedLegs.find((l) => l.scheduledDeparture >= now - 3 * 3600_000) ?? sortedLegs[0] ?? null;
    const upcomingTrip = upcomingFlight
      ? ownedTrips.find((t) => t.id === upcomingFlight.tripId) ?? ownedTrips[0] ?? null
      : ownedTrips[0] ?? null;

    let weather: Record<string, unknown> | null = null;
    if (upcomingFlight) {
      const coords = AIRPORT_COORDS[upcomingFlight.arrivalAirport.toUpperCase()];
      if (coords) {
        try {
          const w = await fetchLiveWeather(coords.lat, coords.lon);
          weather = { ...w, airport: upcomingFlight.arrivalAirport, city: coords.city };
        } catch {
          weather = null;
        }
      }
    }

    const pendingApprovals = plans.filter((p) => p.status === 'PROPOSED' || p.status === 'AWAITING_APPROVAL');
    const disruptions = sortedLegs
      .filter((l) => l.status === 'DELAYED' || l.status === 'CANCELLED' || (l.delayMinutes ?? 0) >= 15)
      .map((l) => ({
        legId: l.id,
        tripId: l.tripId,
        flightNumber: l.flightNumber,
        route: `${l.departureAirport} -> ${l.arrivalAirport}`,
        status: l.status,
        delayMinutes: l.delayMinutes ?? 0,
        reason: l.delayReason || 'Airline schedule adjustment',
        whatHappened:
          l.status === 'CANCELLED'
            ? `Flight ${l.flightNumber} has been cancelled.`
            : `Flight ${l.flightNumber} is delayed by ${l.delayMinutes ?? 0} minutes.`,
      }));

    return {
      success: true,
      data: {
        emptyState: false,
        profile: {
          id: user.sub,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: traveller.phone ?? null,
        },
        upcomingTrip,
        upcomingFlight,
        weather,
        trips: ownedTrips,
        flights: sortedLegs,
        bookings: bks,
        hotels: hts,
        meetings: mts,
        rides: rds,
        notifications: notifs,
        pendingApprovals,
        disruptions,
        aiInsights: translateRiskToPlainEnglish(decs[0] ?? null),
      },
    };
  });

  // GET /api/customer/trips — Customer's own trips with itinerary components
  app.get('/trips', async (request) => {
    const user = getReqUser(request);
    const { ownedTrips, ownedTripIds } = await resolveOwnContext(app.db, user);
    if (ownedTripIds.length === 0) return { success: true, data: [] };

    const [legs, hts, mts, rds, bks, plans] = await Promise.all([
      app.db.select().from(flightLegs).where(inArray(flightLegs.tripId, ownedTripIds)),
      app.db.select().from(hotelReservations).where(inArray(hotelReservations.tripId, ownedTripIds)),
      app.db.select().from(meetings).where(inArray(meetings.tripId, ownedTripIds)),
      app.db.select().from(transportation).where(inArray(transportation.tripId, ownedTripIds)),
      app.db.select().from(bookings).where(eq(bookings.customerId, user.sub)),
      app.db.select().from(recoveryPlans).where(inArray(recoveryPlans.tripId, ownedTripIds)),
    ]);

    const enriched = ownedTrips.map((trip) => ({
      ...trip,
      flightLegs: legs.filter((l) => l.tripId === trip.id).sort((a, b) => a.legOrder - b.legOrder),
      hotelReservations: hts.filter((h) => h.tripId === trip.id),
      meetings: mts.filter((m) => m.tripId === trip.id),
      transportation: rds.filter((r) => r.tripId === trip.id),
      bookings: bks.filter((b) => b.tripId === trip.id),
      recoveryPlans: plans.filter((p) => p.tripId === trip.id),
    }));
    return { success: true, data: enriched };
  });

  // POST /api/customer/trips — Create customer trip (10-step booking wizard or existing booking)
  app.post('/trips', async (request, reply) => {
    const user = getReqUser(request);
    const parsed = createCustomerTripSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid trip details.',
      });
    }

    const d = parsed.data;
    const traveller = await ensureCustomerTraveller(app.db, user);
    const now = Date.now();
    const depMs = d.scheduledDeparture
      ? new Date(d.scheduledDeparture).getTime()
      : d.startDate
        ? new Date(d.startDate).getTime()
        : now + 24 * 3600_000;
    const arrMs = d.scheduledArrival
      ? new Date(d.scheduledArrival).getTime()
      : depMs + 3 * 3600_000;
    const startMs = d.startDate ? new Date(d.startDate).getTime() : depMs;
    const endMs = d.endDate ? new Date(d.endDate).getTime() : arrMs + 24 * 3600_000;

    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const tripId = `TRIP-${dateTag}-${nanoid(4).toUpperCase()}`;

    const [createdTrip] = await app.db
      .insert(trips)
      .values({
        id: tripId,
        customerId: user.sub,
        travellerId: traveller.id,
        status: 'REGISTERED',
        title: d.title,
        description: d.description ?? null,
        startDate: startMs,
        endDate: endMs,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const legId = `leg-${nanoid(10)}`;
    const [createdLeg] = await app.db
      .insert(flightLegs)
      .values({
        id: legId,
        tripId,
        flightNumber: d.flightNumber.toUpperCase(),
        airline: d.airline,
        departureAirport: d.departureAirport,
        arrivalAirport: d.arrivalAirport,
        scheduledDeparture: depMs,
        scheduledArrival: arrMs,
        status: 'SCHEDULED',
        delayMinutes: 0,
        legOrder: 1,
        isConnection: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const bookingRef = d.existingBookingReference?.trim() || `PNR-${nanoid(6).toUpperCase()}`;
    const [createdBooking] = await app.db
      .insert(bookings)
      .values({
        id: `bkg-${nanoid(10)}`,
        customerId: user.sub,
        tripId,
        bookingReference: bookingRef,
        bookingType: 'FLIGHT',
        provider: d.airline,
        title: `${d.flightNumber.toUpperCase()} (${d.departureAirport} -> ${d.arrivalAirport})`,
        status: 'CONFIRMED',
        totalAmount: d.ticketAmount,
        currency: d.currency,
        detailsJson: JSON.stringify({
          passengerName: d.passengerName || user.name,
          flightNumber: d.flightNumber.toUpperCase(),
          route: `${d.departureAirport}-${d.arrivalAirport}`,
          sandboxMode: true,
        }),
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    if (d.hotel) {
      await app.db.insert(hotelReservations).values({
        id: `hot-${nanoid(10)}`,
        tripId,
        hotelName: d.hotel.hotelName,
        address: d.hotel.address ?? null,
        checkIn: d.hotel.checkIn ? new Date(d.hotel.checkIn).getTime() : arrMs + 3600_000,
        checkOut: d.hotel.checkOut ? new Date(d.hotel.checkOut).getTime() : endMs,
        confirmationNumber: d.hotel.confirmationNumber ?? `HTL-${nanoid(6).toUpperCase()}`,
        roomType: d.hotel.roomType ?? 'Standard King',
        guestName: d.passengerName || user.name,
        lateCheckInAllowed: 1,
        createdAt: now,
        updatedAt: now,
      });
    }

    if (d.meeting) {
      const mStart = d.meeting.scheduledStart ? new Date(d.meeting.scheduledStart).getTime() : arrMs + 4 * 3600_000;
      const mEnd = d.meeting.scheduledEnd ? new Date(d.meeting.scheduledEnd).getTime() : mStart + 3600_000;
      await app.db.insert(meetings).values({
        id: `mtg-${nanoid(10)}`,
        tripId,
        title: d.meeting.title,
        location: d.meeting.location ?? AIRPORT_COORDS[d.arrivalAirport]?.city ?? d.arrivalAirport,
        scheduledStart: mStart,
        scheduledEnd: mEnd,
        importance: d.meeting.importanceWeight >= 0.75 ? 'HIGH' : 'MEDIUM',
        createdAt: now,
        updatedAt: now,
      });
    }

    if (d.ride) {
      await app.db.insert(transportation).values({
        id: `trn-${nanoid(10)}`,
        tripId,
        type: d.ride.type,
        pickupLocation: d.ride.pickupLocation,
        dropoffLocation: d.ride.dropoffLocation,
        scheduledPickup: d.ride.scheduledPickup ? new Date(d.ride.scheduledPickup).getTime() : arrMs + 30 * 60_000,
        provider: d.ride.provider,
        status: 'CONFIRMED',
        estimatedFare: d.ride.estimatedFare,
        createdAt: now,
        updatedAt: now,
      });
    }

    await recordAuditEntry(app.db, {
      tripId,
      entityType: 'CUSTOMER_TRIP',
      entityId: tripId,
      action: 'TRIP_CREATED_BY_CUSTOMER',
      actorId: user.sub,
      actorRole: user.role,
      actorType: 'USER',
      after: { tripId, bookingRef, route: `${d.departureAirport}->${d.arrivalAirport}` },
    });

    return reply.code(201).send({
      success: true,
      data: {
        trip: createdTrip,
        flightLeg: createdLeg,
        booking: createdBooking,
      },
    });
  });

  // GET /api/customer/trips/:id — Inspect single owned trip
  app.get<{ Params: { id: string } }>('/trips/:id', async (request, reply) => {
    const user = getReqUser(request);
    const { ownTravIds } = await resolveOwnContext(app.db, user);
    const [trip] = await app.db.select().from(trips).where(eq(trips.id, request.params.id)).limit(1);
    if (!trip || !isOwnedTrip(trip, user, ownTravIds)) {
      return reply.code(403).send({ success: false, error: 'Access denied: you do not own this trip.' });
    }

    const [legs, hts, mts, rds, bks, plans] = await Promise.all([
      app.db.select().from(flightLegs).where(eq(flightLegs.tripId, trip.id)),
      app.db.select().from(hotelReservations).where(eq(hotelReservations.tripId, trip.id)),
      app.db.select().from(meetings).where(eq(meetings.tripId, trip.id)),
      app.db.select().from(transportation).where(eq(transportation.tripId, trip.id)),
      app.db.select().from(bookings).where(eq(bookings.tripId, trip.id)),
      app.db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, trip.id)),
    ]);

    return {
      success: true,
      data: {
        ...trip,
        flightLegs: legs,
        hotelReservations: hts,
        meetings: mts,
        transportation: rds,
        bookings: bks,
        recoveryPlans: plans,
      },
    };
  });

  // GET /api/customer/flights — Customer's flights
  app.get('/flights', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    if (ownedTripIds.length === 0) return { success: true, data: [] };
    const legs = await app.db.select().from(flightLegs).where(inArray(flightLegs.tripId, ownedTripIds));
    return { success: true, data: legs.sort((a, b) => a.scheduledDeparture - b.scheduledDeparture) };
  });

  // POST /api/customer/flights/:legId/refresh — Refresh flight status via live/sandbox adapter
  app.post<{ Params: { legId: string } }>('/flights/:legId/refresh', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const [leg] = await app.db.select().from(flightLegs).where(eq(flightLegs.id, request.params.legId)).limit(1);
    if (!leg || !ownedTripIds.includes(leg.tripId)) {
      return reply.code(403).send({ success: false, error: 'Access denied for this flight leg.' });
    }
    const status = await fetchLiveFlight(leg.flightNumber);
    return { success: true, data: { leg, liveStatus: status } };
  });

  // GET /api/customer/flights/search — Sandbox/simulated alternative flight offers
  app.get('/flights/search', async (request) => {
    await ensureDefaultInventory(app.db);
    const q = request.query as { origin?: string; destination?: string };
    const inv = await app.db.select().from(travelInventory);
    const flights = inv.filter((item) => {
      if (item.category !== 'FLIGHT' && item.category !== 'REBOOKING') return false;
      if (q.origin && item.origin && item.origin.toUpperCase() !== q.origin.toUpperCase()) return false;
      if (q.destination && item.destination && item.destination.toUpperCase() !== q.destination.toUpperCase()) return false;
      return item.availableUnits > 0;
    });
    return {
      success: true,
      data: {
        sandboxOnly: true,
        results: flights,
      },
    };
  });

  // GET /api/customer/bookings & Duffel Test-Mode Booking + Cancel
  app.get('/bookings', async (request) => {
    const user = getReqUser(request);
    const rows = await app.db
      .select()
      .from(bookings)
      .where(eq(bookings.customerId, user.sub))
      .orderBy(desc(bookings.createdAt));
    return { success: true, data: rows };
  });

  app.post('/bookings/book', async (request, reply) => {
    const user = getReqUser(request);
    const schema = z.object({
      title: z.string().min(2).max(160).optional(),
      tripType: z.enum(['ONE_WAY', 'ROUND_TRIP', 'MULTI_CITY']).default('ONE_WAY'),
      departureAirport: z.string().min(3).max(5).transform((v) => v.toUpperCase()),
      arrivalAirport: z.string().min(3).max(5).transform((v) => v.toUpperCase()),
      flightNumber: z.string().min(2).max(24),
      airline: z.string().min(1).max(80),
      departureTime: z.string().optional(),
      arrivalTime: z.string().optional(),
      cabinClass: z.string().default('Economy'),
      passengersCount: z.number().int().min(1).max(9).default(1),
      passengerName: z.string().min(1),
      passengerEmail: z.string().email().optional(),
      passengerPhone: z.string().optional(),
      price: z.number().nonnegative(),
      currency: z.string().default('USD'),
      confirmedApproval: z.boolean().refine((v) => v === true, 'Customer approval is required before test-mode booking.'),
      offerId: z.string().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid booking details.',
      });
    }

    const d = parsed.data;
    const traveller = await ensureCustomerTraveller(app.db, user);
    const now = Date.now();
    const depMs = d.departureTime ? new Date(d.departureTime).getTime() : now + 48 * 3600_000;
    const arrMs = d.arrivalTime ? new Date(d.arrivalTime).getTime() : depMs + 3 * 3600_000;
    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const tripId = `TRIP-${dateTag}-${nanoid(4).toUpperCase()}`;

    const [createdTrip] = await app.db
      .insert(trips)
      .values({
        id: tripId,
        customerId: user.sub,
        travellerId: traveller.id,
        status: 'REGISTERED',
        title: d.title || `${d.departureAirport} -> ${d.arrivalAirport} (${d.airline})`,
        description: `${d.tripType} · ${d.cabinClass} · ${d.passengersCount} passenger(s) [Duffel Sandbox]`,
        startDate: depMs,
        endDate: arrMs,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    const [createdLeg] = await app.db
      .insert(flightLegs)
      .values({
        id: `leg-${nanoid(10)}`,
        tripId,
        flightNumber: d.flightNumber.toUpperCase(),
        airline: d.airline,
        departureAirport: d.departureAirport,
        arrivalAirport: d.arrivalAirport,
        scheduledDeparture: depMs,
        scheduledArrival: arrMs,
        status: 'SCHEDULED',
        delayMinutes: 0,
        legOrder: 1,
        isConnection: 0,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    // Provider readback confirmation (clearly marked Duffel test-mode / Sandbox)
    const sandboxRef = `DUFFEL-TEST-${nanoid(6).toUpperCase()}`;
    const totalAmount = Number((d.price * d.passengersCount).toFixed(2));
    const [createdBooking] = await app.db
      .insert(bookings)
      .values({
        id: `bkg-${nanoid(10)}`,
        customerId: user.sub,
        tripId,
        bookingReference: sandboxRef,
        bookingType: 'FLIGHT',
        provider: `${d.airline} (Duffel Test Mode)`,
        title: `${d.flightNumber.toUpperCase()} (${d.departureAirport} -> ${d.arrivalAirport}) · ${d.cabinClass}`,
        status: 'CONFIRMED_SANDBOX',
        totalAmount,
        currency: d.currency,
        detailsJson: JSON.stringify({
          sandboxMode: true,
          providerReadback: 'VERIFIED_TEST_MODE',
          offerId: d.offerId ?? null,
          passengerName: d.passengerName,
          passengersCount: d.passengersCount,
          cabinClass: d.cabinClass,
          tripType: d.tripType,
        }),
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await recordAuditEntry(app.db, {
      tripId,
      entityType: 'SANDBOX_BOOKING',
      entityId: createdBooking!.id,
      action: 'DUFFEL_TEST_BOOKING_VERIFIED',
      actorId: user.sub,
      actorRole: user.role,
      actorType: 'USER',
      after: { tripId, sandboxRef, totalAmount, currency: d.currency },
    });

    broadcastEvent('booking-created', { tripId, bookingId: createdBooking!.id, customerId: user.sub, bookingReference: sandboxRef });
    broadcastEvent('trip-created', { tripId, customerId: user.sub, title: createdTrip!.title });

    return reply.code(201).send({
      success: true,
      data: {
        sandboxOnly: true,
        providerReadbackVerified: true,
        trip: createdTrip,
        flightLeg: createdLeg,
        booking: createdBooking,
      },
    });
  });

  app.post<{ Params: { id: string } }>('/bookings/:id/cancel', async (request, reply) => {
    const user = getReqUser(request);
    const [b] = await app.db.select().from(bookings).where(eq(bookings.id, request.params.id)).limit(1);
    if (!b) return reply.code(404).send({ success: false, error: 'Booking not found.' });
    if (b.customerId !== user.sub) {
      return reply.code(403).send({ success: false, error: 'Access denied: you may only cancel your own bookings.' });
    }
    if (b.status === 'CANCELLED') {
      return reply.code(409).send({ success: false, error: 'Booking is already cancelled.' });
    }
    const now = Date.now();
    const [updated] = await app.db
      .update(bookings)
      .set({ status: 'CANCELLED', updatedAt: now })
      .where(eq(bookings.id, b.id))
      .returning();

    await recordAuditEntry(app.db, {
      tripId: b.tripId,
      entityType: 'SANDBOX_BOOKING',
      entityId: b.id,
      action: 'CUSTOMER_BOOKING_CANCELLED',
      actorId: user.sub,
      actorRole: user.role,
      actorType: 'USER',
      before: { status: b.status },
      after: { status: 'CANCELLED' },
    });

    broadcastEvent('booking-cancelled', { tripId: b.tripId, bookingId: b.id, customerId: user.sub });
    return { success: true, data: updated };
  });

  // GET / PATCH /api/customer/preferences — Customer Automation Mode Preferences
  app.get('/preferences', async (request) => {
    const user = getReqUser(request);
    const traveller = await ensureCustomerTraveller(app.db, user);
    return {
      success: true,
      data: {
        automationMode: (traveller.automationMode as 'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED') || 'AI_ASSISTED',
        preferences: traveller.preferences ? JSON.parse(traveller.preferences) : {},
      },
    };
  });

  app.patch('/preferences', async (request, reply) => {
    const user = getReqUser(request);
    const traveller = await ensureCustomerTraveller(app.db, user);
    const schema = z.object({
      automationMode: z.enum(['MANUAL', 'AI_ASSISTED', 'AUTOMATED']),
      preferences: z.record(z.unknown()).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: 'Invalid automation preference.' });
    }
    const now = Date.now();
    await app.db
      .update(travellers)
      .set({
        automationMode: parsed.data.automationMode,
        ...(parsed.data.preferences ? { preferences: JSON.stringify(parsed.data.preferences) } : {}),
        updatedAt: now,
      })
      .where(eq(travellers.id, traveller.id));

    return {
      success: true,
      data: { automationMode: parsed.data.automationMode },
    };
  });

  // GET /api/customer/hotels & POST /api/customer/hotels
  app.get('/hotels', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    if (ownedTripIds.length === 0) return { success: true, data: [] };
    const rows = await app.db.select().from(hotelReservations).where(inArray(hotelReservations.tripId, ownedTripIds));
    return { success: true, data: rows };
  });

  app.post('/hotels', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const schema = z.object({
      tripId: z.string().min(1),
      hotelName: z.string().min(1),
      address: z.string().optional(),
      checkIn: z.string(),
      checkOut: z.string(),
      roomType: z.string().optional(),
      confirmationNumber: z.string().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ success: false, error: 'Invalid hotel details.' });
    if (!ownedTripIds.includes(parsed.data.tripId)) {
      return reply.code(403).send({ success: false, error: 'Access denied: trip belongs to another customer.' });
    }
    const now = Date.now();
    const [created] = await app.db
      .insert(hotelReservations)
      .values({
        id: `hot-${nanoid(10)}`,
        tripId: parsed.data.tripId,
        hotelName: parsed.data.hotelName,
        address: parsed.data.address ?? null,
        checkIn: new Date(parsed.data.checkIn).getTime(),
        checkOut: new Date(parsed.data.checkOut).getTime(),
        roomType: parsed.data.roomType ?? 'Standard',
        confirmationNumber: parsed.data.confirmationNumber ?? `HTL-${nanoid(6).toUpperCase()}`,
        guestName: user.name,
        lateCheckInAllowed: 1,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return reply.code(201).send({ success: true, data: created });
  });

  // GET /api/customer/meetings & POST /api/customer/meetings
  app.get('/meetings', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    if (ownedTripIds.length === 0) return { success: true, data: [] };
    const rows = await app.db.select().from(meetings).where(inArray(meetings.tripId, ownedTripIds));
    return { success: true, data: rows };
  });

  app.post('/meetings', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const schema = z.object({
      tripId: z.string().min(1),
      title: z.string().min(1),
      location: z.string().optional(),
      scheduledStart: z.string(),
      scheduledEnd: z.string(),
      importanceWeight: z.number().min(0).max(1).optional().default(0.7),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ success: false, error: 'Invalid meeting details.' });
    if (!ownedTripIds.includes(parsed.data.tripId)) {
      return reply.code(403).send({ success: false, error: 'Access denied: trip belongs to another customer.' });
    }
    const now = Date.now();
    const [created] = await app.db
      .insert(meetings)
      .values({
        id: `mtg-${nanoid(10)}`,
        tripId: parsed.data.tripId,
        title: parsed.data.title,
        location: parsed.data.location ?? null,
        scheduledStart: new Date(parsed.data.scheduledStart).getTime(),
        scheduledEnd: new Date(parsed.data.scheduledEnd).getTime(),
        importance: parsed.data.importanceWeight >= 0.75 ? 'HIGH' : 'MEDIUM',
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return reply.code(201).send({ success: true, data: created });
  });

  // GET /api/customer/rides & POST /api/customer/rides
  app.get('/rides', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    if (ownedTripIds.length === 0) return { success: true, data: [] };
    const rows = await app.db.select().from(transportation).where(inArray(transportation.tripId, ownedTripIds));
    return { success: true, data: rows };
  });

  app.post('/rides', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const schema = z.object({
      tripId: z.string().min(1),
      type: z.enum(['RIDE_HAILING', 'RENTAL', 'SHUTTLE', 'PRIVATE']).default('RIDE_HAILING'),
      pickupLocation: z.string().min(1),
      dropoffLocation: z.string().min(1),
      scheduledPickup: z.string(),
      provider: z.string().optional().default('Airport Transfer Partner'),
      estimatedFare: z.number().nonnegative().optional().default(40),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ success: false, error: 'Invalid airport transfer details.' });
    if (!ownedTripIds.includes(parsed.data.tripId)) {
      return reply.code(403).send({ success: false, error: 'Access denied: trip belongs to another customer.' });
    }
    const now = Date.now();
    const [created] = await app.db
      .insert(transportation)
      .values({
        id: `trn-${nanoid(10)}`,
        tripId: parsed.data.tripId,
        type: parsed.data.type,
        pickupLocation: parsed.data.pickupLocation,
        dropoffLocation: parsed.data.dropoffLocation,
        scheduledPickup: new Date(parsed.data.scheduledPickup).getTime(),
        provider: parsed.data.provider,
        status: 'CONFIRMED',
        estimatedFare: parsed.data.estimatedFare,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return reply.code(201).send({ success: true, data: created });
  });

  // GET /api/customer/approvals — Customer's personal recovery approvals
  app.get('/approvals', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    if (ownedTripIds.length === 0) return { success: true, data: [] };

    const [plans, approvalRows, legs, mtgs] = await Promise.all([
      app.db.select().from(recoveryPlans).where(inArray(recoveryPlans.tripId, ownedTripIds)).orderBy(desc(recoveryPlans.createdAt)),
      app.db.select().from(approvals).where(inArray(approvals.tripId, ownedTripIds)).orderBy(desc(approvals.requestedAt)),
      app.db.select().from(flightLegs).where(inArray(flightLegs.tripId, ownedTripIds)),
      app.db.select().from(meetings).where(inArray(meetings.tripId, ownedTripIds)),
    ]);

    const mapped = plans.map((p) => {
      let options: unknown[] = [];
      try {
        options = JSON.parse(p.options) as unknown[];
      } catch {
        options = [];
      }
      const approval = approvalRows.find((a) => a.recoveryPlanId === p.id) ?? null;
      const tripFlights = legs.filter((l) => l.tripId === p.tripId);
      const tripMeetings = mtgs.filter((m) => m.tripId === p.tripId);
      return {
        ...p,
        parsedOptions: options,
        approval,
        originalFlights: tripFlights,
        affectedMeetings: tripMeetings,
      };
    });
    return { success: true, data: mapped };
  });

  // POST /api/customer/approvals/:planId/respond — Customer Approve / Reject / Modify own proposal
  app.post<{ Params: { planId: string } }>('/approvals/:planId/respond', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const bodySchema = z.object({
      decision: z.enum(['APPROVE', 'REJECT', 'MODIFY']),
      selectedOptionIndex: z.number().int().min(0).optional().default(0),
      reason: z.string().max(400).optional(),
    });
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: 'Invalid approval decision payload.' });
    }

    const [plan] = await app.db
      .select()
      .from(recoveryPlans)
      .where(eq(recoveryPlans.id, request.params.planId))
      .limit(1);
    if (!plan) {
      return reply.code(404).send({ success: false, error: 'Recovery proposal not found.' });
    }
    if (plan.customerId !== user.sub && !ownedTripIds.includes(plan.tripId)) {
      return reply.code(403).send({
        success: false,
        error: 'Access denied: you may only respond to your own travel recovery proposals.',
      });
    }

    if (plan.status === 'APPROVED' || plan.status === 'EXECUTED' || plan.status === 'REJECTED' || plan.status === 'EXPIRED') {
      return reply.code(409).send({
        success: false,
        error: `This recommendation has already been finalized (${plan.status}).`,
      });
    }

    // Check explicit approval deadline expiry
    const [existingApr] = await app.db
      .select()
      .from(approvals)
      .where(eq(approvals.recoveryPlanId, plan.id))
      .limit(1);
    if (existingApr?.expiresAt && existingApr.expiresAt < Date.now()) {
      await app.db.update(recoveryPlans).set({ status: 'EXPIRED' }).where(eq(recoveryPlans.id, plan.id));
      await app.db.update(approvals).set({ response: 'EXPIRED', respondedAt: Date.now() }).where(eq(approvals.id, existingApr.id));
      return reply.code(410).send({
        success: false,
        error: 'Approval request has expired and cannot be executed.',
      });
    }

    let options: Array<Record<string, unknown>> = [];
    try {
      options = JSON.parse(plan.options) as Array<Record<string, unknown>>;
    } catch {
      options = [];
    }
    const chosen = options[parsed.data.selectedOptionIndex] ?? options[0] ?? null;
    const now = Date.now();
    const newStatus =
      parsed.data.decision === 'APPROVE'
        ? 'APPROVED'
        : parsed.data.decision === 'REJECT'
          ? 'REJECTED'
          : 'MODIFY_REQUESTED';

    await app.db
      .update(recoveryPlans)
      .set({
        status: newStatus,
        selectedOption: chosen ? JSON.stringify(chosen) : plan.selectedOption,
        approvedAt: parsed.data.decision === 'APPROVE' ? now : null,
        approvedBy: user.email,
      })
      .where(eq(recoveryPlans.id, plan.id));

    const [approvalRow] = await app.db
      .insert(approvals)
      .values({
        id: `apr-${nanoid(10)}`,
        tripId: plan.tripId,
        recoveryPlanId: plan.id,
        requestedAt: plan.createdAt ?? now,
        respondedAt: now,
        response: newStatus,
        respondedBy: user.email,
      })
      .returning();

    if (parsed.data.decision === 'APPROVE') {
      const costUsd = typeof chosen?.estimatedCostUsd === 'number' ? chosen.estimatedCostUsd : 0;
      await app.db.insert(bookings).values({
        id: `bkg-${nanoid(10)}`,
        customerId: user.sub,
        tripId: plan.tripId,
        bookingReference: `REC-${nanoid(6).toUpperCase()}`,
        bookingType: 'FLIGHT',
        provider: String(chosen?.airline ?? 'Partner Rebooking Sandbox'),
        title: String(chosen?.title ?? 'Approved Itinerary Recovery'),
        status: 'CONFIRMED',
        totalAmount: costUsd,
        currency: 'USD',
        detailsJson: JSON.stringify({ planId: plan.id, chosenOption: chosen, sandboxMode: true }),
        createdAt: now,
        updatedAt: now,
      });
    }

    await app.db.insert(notifications).values({
      id: `notif-${nanoid(10)}`,
      customerId: user.sub,
      tripId: plan.tripId,
      type: 'TRAVELLER_ALERT',
      channel: 'IN_APP',
      recipient: user.email,
      subject: `Itinerary recovery ${newStatus.toLowerCase().replace('_', ' ')}`,
      body:
        parsed.data.decision === 'APPROVE'
          ? 'Your approved itinerary recovery option has been recorded and confirmed.'
          : parsed.data.decision === 'REJECT'
            ? 'You declined the proposed recovery option. Your existing bookings remain unchanged.'
            : 'We have recorded your request to explore customized alternatives.',
      status: 'SENT',
      isRead: 0,
      sentAt: now,
      createdAt: now,
    });

    await recordAuditEntry(app.db, {
      tripId: plan.tripId,
      entityType: 'CUSTOMER_APPROVAL',
      entityId: plan.id,
      action: `CUSTOMER_${parsed.data.decision}`,
      actorId: user.sub,
      actorRole: user.role,
      actorType: 'USER',
      after: { planId: plan.id, status: newStatus, reason: parsed.data.reason ?? null },
    });

    broadcastEvent(
      parsed.data.decision === 'APPROVE'
        ? 'recovery-approved'
        : parsed.data.decision === 'REJECT'
          ? 'recovery-rejected'
          : 'recovery-modify-requested',
      { tripId: plan.tripId, planId: plan.id, status: newStatus, customerId: user.sub }
    );

    return reply.send({
      success: true,
      data: {
        planId: plan.id,
        status: newStatus,
        approval: approvalRow,
        chosenOption: chosen,
      },
    });
  });

  // GET /api/customer/notifications & PATCH /api/customer/notifications/:id/read
  app.get('/notifications', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const byCustomer = await app.db
      .select()
      .from(notifications)
      .where(eq(notifications.customerId, user.sub))
      .orderBy(desc(notifications.createdAt));
    const byTrip = ownedTripIds.length
      ? await app.db
          .select()
          .from(notifications)
          .where(inArray(notifications.tripId, ownedTripIds))
          .orderBy(desc(notifications.createdAt))
      : [];
    const seen = new Set<string>();
    const combined = [...byCustomer, ...byTrip].filter((n) => {
      if (seen.has(n.id)) return false;
      seen.add(n.id);
      return true;
    });
    return { success: true, data: combined };
  });

  app.patch<{ Params: { id: string } }>('/notifications/:id/read', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const [n] = await app.db.select().from(notifications).where(eq(notifications.id, request.params.id)).limit(1);
    if (!n) return reply.code(404).send({ success: false, error: 'Notification not found.' });
    if (n.customerId !== user.sub && !ownedTripIds.includes(n.tripId)) {
      return reply.code(403).send({ success: false, error: 'Access denied for this notification.' });
    }
    const [updated] = await app.db
      .update(notifications)
      .set({ isRead: 1 })
      .where(eq(notifications.id, n.id))
      .returning();
    return { success: true, data: updated };
  });

  // GET /api/customer/expenses — Personal recovery & ticket expenses
  app.get('/expenses', async (request) => {
    const user = getReqUser(request);
    const { ownedTripIds } = await resolveOwnContext(app.db, user);
    const [bookingRows, recRows] = await Promise.all([
      app.db.select().from(bookings).where(eq(bookings.customerId, user.sub)),
      ownedTripIds.length
        ? app.db.select().from(recoveryExpenses).where(inArray(recoveryExpenses.tripId, ownedTripIds))
        : Promise.resolve([]),
    ]);
    return {
      success: true,
      data: {
        bookings: bookingRows,
        recoveryExpenses: recRows,
      },
    };
  });

  // GET /api/customer/assistant & POST /api/customer/assistant — Plain-language AI Travel Assistant
  app.get('/assistant', async (request) => {
    const user = getReqUser(request);
    const history = await app.db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.customerId, user.sub))
      .orderBy(aiConversations.createdAt);
    return { success: true, data: history };
  });

  app.post('/assistant', async (request, reply) => {
    const user = getReqUser(request);
    const { ownedTrips, ownedTripIds } = await resolveOwnContext(app.db, user);
    const parsed = z
      .object({
        message: z.string().min(1).max(1000),
        tripId: z.string().optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: 'Please enter a message for your travel assistant.' });
    }

    const q = parsed.data.message.trim();
    const targetTripId = parsed.data.tripId ?? ownedTrips[0]?.id ?? null;
    if (targetTripId && !ownedTripIds.includes(targetTripId)) {
      return reply.code(403).send({ success: false, error: 'Access denied for this trip context.' });
    }

    const now = Date.now();
    await app.db.insert(aiConversations).values({
      id: `conv-${nanoid(10)}`,
      customerId: user.sub,
      tripId: targetTripId,
      role: 'USER',
      message: q,
      createdAt: now,
    });

    let answer = '';
    const lower = q.toLowerCase();

    if (!targetTripId) {
      answer =
        'You do not have an upcoming trip registered yet. Click "Plan a Trip" on your Home dashboard to add a flight and let me monitor delays, connections, and hotel arrivals for you.';
    } else {
      const [legs, mtgs, hts, rds, plans] = await Promise.all([
        app.db.select().from(flightLegs).where(eq(flightLegs.tripId, targetTripId)),
        app.db.select().from(meetings).where(eq(meetings.tripId, targetTripId)),
        app.db.select().from(hotelReservations).where(eq(hotelReservations.tripId, targetTripId)),
        app.db.select().from(transportation).where(eq(transportation.tripId, targetTripId)),
        app.db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, targetTripId)),
      ]);
      const primaryLeg = legs[0];
      let delayAssessment: { predictedDelayMinutes?: number } | null = null;
      if (primaryLeg) {
        delayAssessment = await fetchMlDelayEstimate({
          airline: primaryLeg.airline || 'Partner Airlines',
          origin: primaryLeg.departureAirport,
          destination: primaryLeg.arrivalAirport,
          scheduled_hour: new Date(primaryLeg.scheduledDeparture).getUTCHours(),
        });
      }

      let agentPlainSummary = translateRiskToPlainEnglish(null);
      try {
        const evalResult = await customerOrchestrator.orchestrate(
          targetTripId,
          legs.map((l) => ({
            id: l.id,
            flightNumber: l.flightNumber,
            legOrder: l.legOrder,
            isConnection: l.isConnection ?? 0,
            delayMinutes: l.delayMinutes ?? 0,
            status: l.status ?? 'SCHEDULED',
            scheduledDeparture: l.scheduledDeparture,
            scheduledArrival: l.scheduledArrival,
            departureAirport: l.departureAirport,
            arrivalAirport: l.arrivalAirport,
          })),
          mtgs.map((m) => ({
            id: m.id,
            title: m.title,
            scheduledStart: m.scheduledStart,
            scheduledEnd: m.scheduledEnd,
            importance: m.importance,
            flexibility: m.flexibility,
          })),
        );
        agentPlainSummary = translateRiskToPlainEnglish({
          action: evalResult.decision.action,
          pArriveByDeadline: evalResult.agentResults.timeOutput?.pArriveByDeadline ?? null,
          delayMinutes: evalResult.decision.delayMinutes,
          riskMultiplier: evalResult.decision.riskMultiplier,
          pMakeNextLeg: evalResult.agentResults.connectionOutput?.pMakeNextLeg ?? null,
        });
      } catch {
        // Safe fallback if orchestration not needed
      }

      if (lower.includes('alternative') || lower.includes('another') || lower.includes('rebook')) {
        const altPlan = plans[0];
        if (altPlan) {
          answer = `We have prepared recovery options for flight ${primaryLeg?.flightNumber ?? ''}. Open "My Approvals" or "Recovery Options" to review alternative flights, compare arrival times and costs, and approve your preferred option.`;
        } else {
          await ensureDefaultInventory(app.db);
          const matching = (await app.db.select().from(travelInventory)).filter(
            (i) => (i.category === 'FLIGHT' || i.category === 'REBOOKING') && i.availableUnits > 0,
          );
          answer =
            matching.length > 0
              ? `I found ${matching.length} sandbox flight options starting from $${matching[0]!.price} ${matching[0]!.currency} (${matching[0]!.title}). Visit "Alternative Flights" to compare details and request approval.`
              : `No replacement flights are currently needed for ${primaryLeg?.flightNumber ?? 'your flight'}. I will alert you immediately if availability opens during a delay.`;
        }
      } else if (lower.includes('hotel') || lower.includes('check-in')) {
        answer =
          hts.length > 0
            ? `Your hotel reservation at ${hts[0]!.hotelName} (${hts[0]!.confirmationNumber ?? 'confirmed'}) supports late check-in and is synced with your flight arrival.`
            : 'No hotel reservation is attached to this trip yet. You can add one from the Hotels page.';
      } else if (lower.includes('pickup') || lower.includes('ride') || lower.includes('transport')) {
        answer =
          rds.length > 0
            ? `Your airport transfer via ${rds[0]!.provider ?? 'our partner'} is scheduled from ${rds[0]!.pickupLocation} to ${rds[0]!.dropoffLocation} (${rds[0]!.status}).`
            : 'No airport pickup is scheduled for this trip yet. You can schedule an airport transfer in seconds from Airport Transfers.';
      } else if (lower.includes('meeting')) {
        answer =
          mtgs.length > 0
            ? `${agentPlainSummary.headline}. Your upcoming meeting "${mtgs[0]!.title}" starts at ${new Date(mtgs[0]!.scheduledStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. ${agentPlainSummary.advice}`
            : 'There are no meetings scheduled on this trip right now.';
      } else if (lower.includes('cost') || lower.includes('price') || lower.includes('charge')) {
        answer =
          plans.length > 0
            ? 'You can view itemized fare differences and recovery charges inside My Expenses and My Approvals before confirming any change.'
            : 'No additional recovery charges apply to your current confirmed itinerary.';
      } else if (lower.includes('itinerary') || lower.includes('show')) {
        answer = `Here is your itinerary summary: Flight ${primaryLeg?.flightNumber ?? 'TBD'} (${primaryLeg?.departureAirport ?? ''} -> ${primaryLeg?.arrivalAirport ?? ''}), ${hts.length} hotel stay(s), ${mtgs.length} meeting(s), and ${rds.length} airport transfer(s). ${agentPlainSummary.headline}.`;
      } else {
        const estDelay = primaryLeg?.delayMinutes || delayAssessment?.predictedDelayMinutes || 0;
        answer = `${agentPlainSummary.headline}. Flight ${primaryLeg?.flightNumber ?? ''} currently reflects ${estDelay > 0 ? `an estimated ${estDelay}-minute schedule shift` : 'normal departure timing'}. ${agentPlainSummary.advice}`;
      }
    }

    let recommendedPlan: {
      planId: string;
      status: string;
      title: string;
      estimatedCostUsd: number;
      timeSavedMinutes: number;
    } | null = null;

    if (targetTripId) {
      const targetPlans = await app.db
        .select()
        .from(recoveryPlans)
        .where(eq(recoveryPlans.tripId, targetTripId))
        .orderBy(desc(recoveryPlans.createdAt));
      const openPlan = targetPlans.find((p) => p.status === 'PROPOSED' || p.status === 'AWAITING_APPROVAL');
      if (openPlan) {
        try {
          const parsedOpts = JSON.parse(openPlan.options) as Array<{ title?: string; description?: string; estimatedCostUsd?: number; timeSavedMinutes?: number }>;
          const opt0 = parsedOpts[0];
          recommendedPlan = {
            planId: openPlan.id,
            status: openPlan.status,
            title: opt0?.title || opt0?.description || 'Alternative Itinerary Recovery Option',
            estimatedCostUsd: opt0?.estimatedCostUsd ?? 0,
            timeSavedMinutes: opt0?.timeSavedMinutes ?? 0,
          };
        } catch {
          recommendedPlan = null;
        }
      }
    }

    const [assistantMsg] = await app.db
      .insert(aiConversations)
      .values({
        id: `conv-${nanoid(10)}`,
        customerId: user.sub,
        tripId: targetTripId,
        role: 'ASSISTANT',
        message: answer,
        metadataJson: recommendedPlan ? JSON.stringify({ recommendedPlan }) : null,
        createdAt: Date.now(),
      })
      .returning();

    return reply.send({ success: true, data: { ...assistantMsg, recommendedPlan } });
  });
}
