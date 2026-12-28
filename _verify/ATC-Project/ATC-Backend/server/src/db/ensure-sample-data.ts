import { eq } from 'drizzle-orm';
import type { DrizzleDB } from './connection.js';
import {
  attendees,
  flightLegs,
  hotelReservations,
  meetings,
  transportation,
  travellers,
  trips,
  users,
} from './schema.js';

export const SAMPLE_TRIP_ID = 'TRIP-20261120-0001';

/**
 * Idempotently seeds the canonical sample trip (`TRIP-20261120-0001`) and its
 * traveller, flight leg, board meeting, hotel, and ground transport so fresh
 * databases and isolated test runs work without manual DB preparation.
 */
export async function ensureSampleTripData(db: DrizzleDB): Promise<boolean> {
  const existingTrip = await db
    .select({ id: trips.id })
    .from(trips)
    .where(eq(trips.id, SAMPLE_TRIP_ID))
    .limit(1);

  if (existingTrip.length > 0) {
    return false;
  }

  const now = Date.now();
  const sampleTravellerId = 'trav-sample-alex-01';
  const existingTrav = await db
    .select({ id: travellers.id })
    .from(travellers)
    .where(eq(travellers.id, sampleTravellerId))
    .limit(1);

  if (existingTrav.length === 0) {
    const customerUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, 'customer@acme.com'))
      .limit(1);

    await db.insert(travellers).values({
      id: sampleTravellerId,
      userId: customerUser[0]?.id ?? null,
      firstName: 'Alex',
      lastName: 'Johnson',
      email: 'alex.johnson@corp.com',
      phone: '+1-415-555-0142',
      automationMode: 'AI_ASSISTED',
      preferences: JSON.stringify({
        seatPreference: 'aisle',
        mealPreference: 'standard',
        preferredContactChannel: 'SLACK',
      }),
      createdAt: now,
      updatedAt: now,
    });
  }

  const tripDeparture = new Date('2026-11-20T09:00:00-08:00').getTime();
  const tripArrival = new Date('2026-11-20T17:00:00-05:00').getTime();
  const meetingStart = new Date('2026-11-20T15:30:00-05:00').getTime();
  const meetingEnd = new Date('2026-11-20T17:00:00-05:00').getTime();
  const hotelCheckin = new Date('2026-11-20T15:00:00-05:00').getTime();
  const hotelCheckout = new Date('2026-11-21T11:00:00-05:00').getTime();

  await db.insert(trips).values({
    id: SAMPLE_TRIP_ID,
    travellerId: sampleTravellerId,
    status: 'MONITORING',
    title: 'NYC Board Meeting — Q4 Strategy Review',
    description:
      'Critical board presentation at Meridian Towers. CEO, CFO, and 3 board members attending. No buffer for delay.',
    startDate: tripDeparture,
    endDate: hotelCheckout,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(flightLegs).values({
    id: 'fl-sample-aa100-01',
    tripId: SAMPLE_TRIP_ID,
    flightNumber: 'AA100',
    airline: 'American Airlines',
    departureAirport: 'SFO',
    arrivalAirport: 'JFK',
    scheduledDeparture: tripDeparture,
    scheduledArrival: tripArrival,
    status: 'SCHEDULED',
    delayMinutes: 0,
    gate: 'B22',
    terminal: '2',
    equipment: 'Boeing 777-300ER',
    legOrder: 1,
    isConnection: 0,
    createdAt: now,
  });

  const meetingId = 'mtg-sample-board-01';
  await db.insert(meetings).values({
    id: meetingId,
    tripId: SAMPLE_TRIP_ID,
    title: 'Q4 Board Strategy Review',
    description: 'Quarterly strategy presentation to the board of directors. Critical investor visibility.',
    location: 'Meridian Towers, 42nd Floor, Midtown Manhattan',
    scheduledStart: meetingStart,
    scheduledEnd: meetingEnd,
    importance: 'CRITICAL',
    flexibility: 'RIGID',
    tags: JSON.stringify(['board', 'investor', 'critical', 'quarterly']),
    createdAt: now,
  });

  await db.insert(attendees).values([
    {
      id: 'att-sample-01',
      meetingId,
      name: 'Robert Sterling',
      email: 'r.sterling@corp.com',
      role: 'Chair',
      title: 'CEO',
      isExecutive: 1,
    },
    {
      id: 'att-sample-02',
      meetingId,
      name: 'Diana Marsh',
      email: 'd.marsh@corp.com',
      role: 'Presenter',
      title: 'CFO',
      isExecutive: 1,
    },
  ]);

  await db.insert(hotelReservations).values({
    id: 'htl-sample-01',
    tripId: SAMPLE_TRIP_ID,
    hotelName: 'The Manhattan Grand',
    address: '455 Madison Avenue, Midtown Manhattan, NY 10022',
    checkIn: hotelCheckin,
    checkOut: hotelCheckout,
    confirmationNumber: 'MG-2026-88421',
    lateCheckInAllowed: 1,
    lateCheckInCutoff: new Date('2026-11-20T23:00:00-05:00').getTime(),
    createdAt: now,
  });

  await db.insert(transportation).values({
    id: 'trn-sample-01',
    tripId: SAMPLE_TRIP_ID,
    type: 'RIDE_HAILING',
    pickupLocation: 'JFK International Airport, Terminal 4',
    dropoffLocation: 'Meridian Towers, Midtown Manhattan',
    scheduledPickup: tripArrival + 20 * 60000,
    provider: 'Uber',
    status: 'PENDING',
    estimatedFare: 85.0,
    createdAt: now,
  });

  return true;
}
