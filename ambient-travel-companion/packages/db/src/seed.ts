import { createDatabase } from './connection.js';
import { users } from './schema/users.js';
import { travellers, emergencyContacts } from './schema/travellers.js';
import { trips } from './schema/trips.js';
import { flightLegs } from './schema/flight-legs.js';
import { meetings, attendees } from './schema/meetings.js';
import { hotelReservations } from './schema/hotels.js';
import { transportation } from './schema/transportation.js';
import { nanoid } from 'nanoid';

function id() { return nanoid(21); }

async function seed() {
  const db = createDatabase();
  const now = Date.now();
  const hour = 3600000;

  // ── Users ──
  const userId1 = id();
  const userId2 = id();
  await db.insert(users).values([
    { id: userId1, email: 'admin@atc.dev', firstName: 'Admin', lastName: 'ATC', role: 'ADMIN' },
    { id: userId2, email: 'alex.johnson@corp.com', firstName: 'Alex', lastName: 'Johnson', role: 'TRAVELLER' },
  ]);

  // ── Travellers ──
  const travId1 = id();
  const travId2 = id();
  await db.insert(travellers).values([
    {
      id: travId1, userId: userId2,
      firstName: 'Alex', lastName: 'Johnson',
      email: 'alex.johnson@corp.com', phone: '+1-415-555-0142',
      preferences: JSON.stringify({ seatPreference: 'aisle', mealPreference: 'standard', preferredContactChannel: 'SLACK' }),
    },
    {
      id: travId2, userId: userId2,
      firstName: 'Sarah', lastName: 'Chen',
      email: 'sarah.chen@corp.com', phone: '+1-650-555-0198',
      preferences: JSON.stringify({ seatPreference: 'window', mealPreference: 'vegetarian', preferredContactChannel: 'EMAIL' }),
    },
  ]);

  await db.insert(emergencyContacts).values([
    { id: id(), travellerId: travId1, name: 'Maria Johnson', phone: '+1-415-555-0199', email: 'maria.j@email.com', relationship: 'Spouse' },
  ]);

  // ══════════════════════════════════════════════════════════════════════
  // TRIP 1: Scenario B — SFO→JFK, Board Meeting, 90-min delay
  // The golden test scenario from the specification
  // ══════════════════════════════════════════════════════════════════════
  const trip1Id = 'TRIP-20261120-0001';
  const trip1Departure = new Date('2026-11-20T09:00:00-08:00').getTime(); // 9 AM PST
  const trip1Arrival = new Date('2026-11-20T17:00:00-05:00').getTime();   // 5 PM EST (scheduled)
  const meetingStart = new Date('2026-11-20T15:30:00-05:00').getTime();   // 3:30 PM EST
  const meetingEnd = new Date('2026-11-20T17:00:00-05:00').getTime();     // 5:00 PM EST
  const hotelCheckin = new Date('2026-11-20T15:00:00-05:00').getTime();   // 3:00 PM EST
  const hotelCheckout = new Date('2026-11-21T11:00:00-05:00').getTime();  // 11:00 AM EST next day

  await db.insert(trips).values({
    id: trip1Id, travellerId: travId1, status: 'MONITORING',
    title: 'NYC Board Meeting — Q4 Strategy Review',
    description: 'Critical board presentation at Meridian Towers. CEO, CFO, and 3 board members attending. No buffer for delay.',
  });

  await db.insert(flightLegs).values({
    id: id(), tripId: trip1Id,
    flightNumber: 'AA100', airline: 'American Airlines',
    departureAirport: 'SFO', arrivalAirport: 'JFK',
    scheduledDeparture: trip1Departure, scheduledArrival: trip1Arrival,
    status: 'SCHEDULED', delayMinutes: 0,
    gate: 'B22', terminal: '2', equipment: 'Boeing 777-300ER',
    legOrder: 1, isConnection: 0,
  });

  const meeting1Id = id();
  await db.insert(meetings).values({
    id: meeting1Id, tripId: trip1Id,
    title: 'Q4 Board Strategy Review',
    description: 'Quarterly strategy presentation to the board of directors. Critical investor visibility.',
    location: 'Meridian Towers, 42nd Floor, Midtown Manhattan',
    scheduledStart: meetingStart, scheduledEnd: meetingEnd,
    importance: 'CRITICAL', flexibility: 'RIGID',
    tags: JSON.stringify(['board', 'investor', 'critical', 'quarterly']),
  });

  await db.insert(attendees).values([
    { id: id(), meetingId: meeting1Id, name: 'Robert Sterling', email: 'r.sterling@corp.com', role: 'Chair', title: 'CEO', isExecutive: 1 },
    { id: id(), meetingId: meeting1Id, name: 'Diana Marsh', email: 'd.marsh@corp.com', role: 'Presenter', title: 'CFO', isExecutive: 1 },
    { id: id(), meetingId: meeting1Id, name: 'James Worthington', email: 'j.worthington@board.com', role: 'Board Member', title: 'Independent Director', isExecutive: 1 },
    { id: id(), meetingId: meeting1Id, name: 'Patricia Liu', email: 'p.liu@board.com', role: 'Board Member', title: 'Independent Director', isExecutive: 1 },
    { id: id(), meetingId: meeting1Id, name: 'Alex Johnson', email: 'alex.johnson@corp.com', role: 'Presenter', title: 'VP Engineering', isExecutive: 0 },
  ]);

  await db.insert(hotelReservations).values({
    id: id(), tripId: trip1Id,
    hotelName: 'The Manhattan Grand', address: '455 Madison Avenue, Midtown Manhattan, NY 10022',
    checkIn: hotelCheckin, checkOut: hotelCheckout,
    confirmationNumber: 'MG-2026-88421',
    lateCheckInAllowed: 1, lateCheckInCutoff: new Date('2026-11-20T23:00:00-05:00').getTime(),
  });

  await db.insert(transportation).values({
    id: id(), tripId: trip1Id,
    type: 'RIDE_HAILING',
    pickupLocation: 'JFK International Airport, Terminal 4',
    dropoffLocation: 'Meridian Towers, Midtown Manhattan',
    scheduledPickup: trip1Arrival + 20 * 60000, // 20 min after arrival for clearance
    provider: 'Uber', status: 'PENDING',
    estimatedFare: 85.00,
  });

  // ══════════════════════════════════════════════════════════════════════
  // TRIP 2: Scenario A/C — LAX→ORD, Low-priority internal sync
  // ══════════════════════════════════════════════════════════════════════
  const trip2Id = 'TRIP-20261121-0002';
  await db.insert(trips).values({
    id: trip2Id, travellerId: travId2, status: 'REGISTERED',
    title: 'Chicago Team Offsite',
    description: 'Internal team sync and planning session. Low urgency.',
  });

  await db.insert(flightLegs).values({
    id: id(), tripId: trip2Id,
    flightNumber: 'UA200', airline: 'United Airlines',
    departureAirport: 'LAX', arrivalAirport: 'ORD',
    scheduledDeparture: now + 24 * hour, scheduledArrival: now + 28 * hour,
    status: 'SCHEDULED', delayMinutes: 0,
    legOrder: 1, isConnection: 0,
  });

  const meeting2Id = id();
  await db.insert(meetings).values({
    id: meeting2Id, tripId: trip2Id,
    title: 'Team Planning Sync',
    description: 'Internal quarterly planning discussion',
    location: 'Chicago Office, Room 4B',
    scheduledStart: now + 30 * hour, scheduledEnd: now + 31 * hour,
    importance: 'LOW', flexibility: 'FLEXIBLE',
    tags: JSON.stringify(['internal', 'team']),
  });

  await db.insert(attendees).values([
    { id: id(), meetingId: meeting2Id, name: 'Mike Torres', email: 'mike.t@corp.com', role: 'Lead', title: 'Engineering Manager', isExecutive: 0 },
    { id: id(), meetingId: meeting2Id, name: 'Sarah Chen', email: 'sarah.chen@corp.com', role: 'Participant', title: 'Senior Engineer', isExecutive: 0 },
  ]);

  // ══════════════════════════════════════════════════════════════════════
  // TRIP 3: Scenario E — Multi-leg SFO→DEN→JFK, Missed Connection Risk
  // ══════════════════════════════════════════════════════════════════════
  const trip3Id = 'TRIP-20261122-0003';
  await db.insert(trips).values({
    id: trip3Id, travellerId: travId1, status: 'REGISTERED',
    title: 'NYC Client Presentation via Denver',
    description: 'Multi-leg journey with tight connection in Denver. Client presentation in NYC.',
  });

  // Leg 1: SFO → DEN
  await db.insert(flightLegs).values({
    id: id(), tripId: trip3Id,
    flightNumber: 'UA550', airline: 'United Airlines',
    departureAirport: 'SFO', arrivalAirport: 'DEN',
    scheduledDeparture: now + 48 * hour, scheduledArrival: now + 51 * hour,
    status: 'SCHEDULED', delayMinutes: 0,
    legOrder: 1, isConnection: 0,
  });

  // Leg 2: DEN → JFK (connecting flight, tight 55-min window)
  await db.insert(flightLegs).values({
    id: id(), tripId: trip3Id,
    flightNumber: 'UA660', airline: 'United Airlines',
    departureAirport: 'DEN', arrivalAirport: 'JFK',
    scheduledDeparture: now + 52 * hour, scheduledArrival: now + 55.5 * hour,
    status: 'SCHEDULED', delayMinutes: 0,
    legOrder: 2, isConnection: 1,
  });

  const meeting3Id = id();
  await db.insert(meetings).values({
    id: meeting3Id, tripId: trip3Id,
    title: 'Enterprise Client Demo',
    description: 'Product demonstration for enterprise prospect',
    location: 'Client HQ, Financial District, NYC',
    scheduledStart: now + 58 * hour, scheduledEnd: now + 59 * hour,
    importance: 'HIGH', flexibility: 'SOMEWHAT_FLEXIBLE',
    tags: JSON.stringify(['client', 'sales', 'demo']),
  });

  await db.insert(attendees).values([
    { id: id(), meetingId: meeting3Id, name: 'Victoria Huang', email: 'v.huang@client.com', role: 'Decision Maker', title: 'CTO', isExecutive: 1 },
    { id: id(), meetingId: meeting3Id, name: 'Alex Johnson', email: 'alex.johnson@corp.com', role: 'Presenter', title: 'VP Engineering', isExecutive: 0 },
  ]);

  await db.insert(hotelReservations).values({
    id: id(), tripId: trip3Id,
    hotelName: 'Hilton Garden Inn Financial District',
    address: '8 Stone Street, Financial District, NY 10004',
    checkIn: now + 56 * hour, checkOut: now + 80 * hour,
    confirmationNumber: 'HGI-2026-55123',
    lateCheckInAllowed: 1, lateCheckInCutoff: now + 62 * hour,
  });

  console.log('✅ Database seeded successfully with 3 test scenarios:');
  console.log(`   Trip 1 (${trip1Id}): SFO→JFK, Board Meeting — Scenario B golden test`);
  console.log(`   Trip 2 (${trip2Id}): LAX→ORD, Low-priority sync — Scenario A/C`);
  console.log(`   Trip 3 (${trip3Id}): SFO→DEN→JFK, Missed connection — Scenario E`);
}

seed().catch((err) => {
  console.error('❌ Failed to seed database:', err);
  process.exit(1);
});
