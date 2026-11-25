/**
 * Database seed script — creates the 3 canonical test scenarios.
 *
 * Scenario A/B: SFO→JFK, AA100 with 90-min delay, CRITICAL board meeting
 * Scenario C:   LAX→ORD, UA200 on-time, LOW importance meeting
 * Scenario E:   SFO→DEN→JFK multi-leg with connection risk
 */
import { createDatabase } from './db/connection.js';
import {
  travellers,
  emergencyContacts,
  trips,
  flightLegs,
  meetings,
  attendees,
  hotelReservations,
  transportation,
} from './db/schema.js';
import { nanoid } from 'nanoid';

const db = createDatabase();

async function seed() {
  console.log('🌱 Seeding ATC database...');

  // ── Travellers ──────────────────────────────────────────────────────────────
  const [traveller1] = await db.insert(travellers).values({
    id: 'trav-seed-001',
    firstName: 'Sarah',
    lastName: 'Chen',
    email: 'sarah.chen@acme.com',
    phone: '+14155550100',
    preferences: JSON.stringify({
      seatPreference: 'aisle',
      preferredContactChannel: 'SLACK',
      loyaltyPrograms: { AA: 'EXP123456', UA: 'MP789012' },
    }),
    updatedAt: Date.now(),
  }).returning();
  console.log(`  ✓ Traveller: ${traveller1!.firstName} ${traveller1!.lastName}`);

  const [traveller2] = await db.insert(travellers).values({
    id: 'trav-seed-002',
    firstName: 'Marcus',
    lastName: 'Williams',
    email: 'marcus.w@startup.io',
    phone: '+13105550200',
    preferences: JSON.stringify({
      seatPreference: 'window',
      preferredContactChannel: 'EMAIL',
    }),
    updatedAt: Date.now(),
  }).returning();
  console.log(`  ✓ Traveller: ${traveller2!.firstName} ${traveller2!.lastName}`);

  // Emergency contacts
  await db.insert(emergencyContacts).values({
    id: `ec-${nanoid(8)}`,
    travellerId: 'trav-seed-001',
    name: 'David Chen',
    phone: '+14155550101',
    email: 'david.chen@gmail.com',
    relationship: 'Spouse',
  });

  // ── Trip 1: Scenario B — SFO→JFK Board Meeting (90-min delay) ──────────────
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(8, 0, 0, 0);

  const [trip1] = await db.insert(trips).values({
    id: 'TRIP-20261120-0001',
    travellerId: 'trav-seed-001',
    title: 'SFO → JFK Q4 Board Meeting',
    description: 'Critical quarterly board review in Manhattan',
    status: 'MONITORING',
    startDate: tomorrow.getTime(),
    endDate: tomorrow.getTime() + 2 * 86400000,
    updatedAt: Date.now(),
  }).returning();
  console.log(`  ✓ Trip 1: ${trip1!.title} [${trip1!.status}]`);

  // Flight: AA100 SFO→JFK with 90-minute delay (Scenario B)
  const dep1 = new Date(tomorrow);
  dep1.setHours(8, 0, 0, 0);
  const arr1 = new Date(tomorrow);
  arr1.setHours(16, 30, 0, 0);

  await db.insert(flightLegs).values({
    id: 'fl-aa100-seed',
    tripId: 'TRIP-20261120-0001',
    flightNumber: 'AA100',
    airline: 'American Airlines',
    departureAirport: 'SFO',
    arrivalAirport: 'JFK',
    scheduledDeparture: dep1.getTime(),
    scheduledArrival: arr1.getTime(),
    status: 'ENROUTE',
    delayMinutes: 90,
    delayReason: 'Air traffic control delays at JFK',
    gate: 'B22',
    terminal: 'T2',
    equipment: 'Boeing 777-300ER',
    legOrder: 0,
    isConnection: 0,
    updatedAt: Date.now(),
  });

  // Meeting: CRITICAL board meeting at 6pm
  const mtgStart1 = new Date(tomorrow);
  mtgStart1.setHours(18, 0, 0, 0);
  const mtgEnd1 = new Date(tomorrow);
  mtgEnd1.setHours(20, 0, 0, 0);

  await db.insert(meetings).values({
    id: 'mtg-board-seed',
    tripId: 'TRIP-20261120-0001',
    title: 'Q4 Board Meeting',
    description: 'Quarterly board review with investors. Sarah presenting AI strategy update.',
    location: '100 Park Avenue, 15th Floor, NYC',
    scheduledStart: mtgStart1.getTime(),
    scheduledEnd: mtgEnd1.getTime(),
    importance: 'CRITICAL',
    flexibility: 'RIGID',
    tags: JSON.stringify(['board', 'investor', 'strategy']),
    updatedAt: Date.now(),
  }).returning();
  await db.insert(attendees).values([
    { id: `att-${nanoid(8)}`, meetingId: 'mtg-board-seed', name: 'James Morrison', email: 'jmorrison@acme.com', role: 'Chair', title: 'CEO', isExecutive: 1 },
    { id: `att-${nanoid(8)}`, meetingId: 'mtg-board-seed', name: 'Patricia Liu', email: 'pliu@vc-fund.com', role: 'Board Member', title: 'Managing Partner', isExecutive: 1 },
    { id: `att-${nanoid(8)}`, meetingId: 'mtg-board-seed', name: 'Robert Kim', email: 'rkim@acme.com', role: 'Presenter', title: 'CFO', isExecutive: 1 },
  ]);

  // Hotel for Trip 1
  const checkIn1 = new Date(tomorrow);
  checkIn1.setHours(15, 0, 0, 0);
  const checkOut1 = new Date(tomorrow);
  checkOut1.setDate(checkOut1.getDate() + 2);
  checkOut1.setHours(11, 0, 0, 0);

  await db.insert(hotelReservations).values({
    id: `hotel-${nanoid(8)}`,
    tripId: 'TRIP-20261120-0001',
    hotelName: 'The Peninsula New York',
    address: '700 Fifth Avenue, New York, NY 10019',
    checkIn: checkIn1.getTime(),
    checkOut: checkOut1.getTime(),
    confirmationNumber: 'PEN-2026-98765',
    lateCheckInAllowed: 1,
    lateCheckInCutoff: new Date(tomorrow).setHours(23, 0, 0, 0),
    roomType: 'Grand Suite',
    guestName: 'Sarah Chen',
    updatedAt: Date.now(),
  });

  // Transportation for Trip 1
  await db.insert(transportation).values({
    id: `trans-${nanoid(8)}`,
    tripId: 'TRIP-20261120-0001',
    type: 'RIDE_HAILING',
    pickupLocation: 'JFK Terminal 4',
    dropoffLocation: '100 Park Avenue, NYC',
    scheduledPickup: arr1.getTime() + 30 * 60000,
    provider: 'Uber Black',
    status: 'CONFIRMED',
    updatedAt: Date.now(),
  });

  // ── Trip 2: Scenario C — LAX→ORD Low Priority (on-time) ────────────────────
  const [trip2] = await db.insert(trips).values({
    id: 'TRIP-20261120-0002',
    travellerId: 'trav-seed-002',
    title: 'LAX → ORD Team Offsite',
    description: 'Flexible team offsite in Chicago',
    status: 'MONITORING',
    startDate: tomorrow.getTime(),
    endDate: tomorrow.getTime() + 3 * 86400000,
    updatedAt: Date.now(),
  }).returning();
  console.log(`  ✓ Trip 2: ${trip2!.title} [${trip2!.status}]`);

  const dep2 = new Date(tomorrow);
  dep2.setHours(10, 0, 0, 0);
  const arr2 = new Date(tomorrow);
  arr2.setHours(16, 15, 0, 0);

  await db.insert(flightLegs).values({
    id: 'fl-ua200-seed',
    tripId: 'TRIP-20261120-0002',
    flightNumber: 'UA200',
    airline: 'United Airlines',
    departureAirport: 'LAX',
    arrivalAirport: 'ORD',
    scheduledDeparture: dep2.getTime(),
    scheduledArrival: arr2.getTime(),
    status: 'SCHEDULED',
    delayMinutes: 0,
    gate: 'A15',
    terminal: 'T7',
    equipment: 'Boeing 737 MAX 9',
    legOrder: 0,
    isConnection: 0,
    updatedAt: Date.now(),
  });

  const mtgStart2 = new Date(tomorrow);
  mtgStart2.setHours(19, 0, 0, 0);
  const mtgEnd2 = new Date(tomorrow);
  mtgEnd2.setHours(20, 30, 0, 0);

  await db.insert(meetings).values({
    id: 'mtg-offsite-seed',
    tripId: 'TRIP-20261120-0002',
    title: 'Team Offsite Dinner',
    description: 'Casual team dinner at Chicago pizzeria',
    location: 'Lou Malnatis, Chicago',
    scheduledStart: mtgStart2.getTime(),
    scheduledEnd: mtgEnd2.getTime(),
    importance: 'LOW',
    flexibility: 'FLEXIBLE',
    tags: JSON.stringify(['team', 'social']),
    updatedAt: Date.now(),
  });

  // ── Trip 3: Scenario E — SFO→DEN→JFK Multi-leg Connection ─────────────────
  const [trip3] = await db.insert(trips).values({
    id: 'TRIP-20261120-0003',
    travellerId: 'trav-seed-001',
    title: 'SFO → DEN → JFK Connection',
    description: 'Multi-leg trip with tight Denver connection',
    status: 'MONITORING',
    startDate: tomorrow.getTime(),
    endDate: tomorrow.getTime() + 86400000,
    updatedAt: Date.now(),
  }).returning();
  console.log(`  ✓ Trip 3: ${trip3!.title} [${trip3!.status}]`);

  const dep3a = new Date(tomorrow);
  dep3a.setHours(7, 0, 0, 0);
  const arr3a = new Date(tomorrow);
  arr3a.setHours(10, 30, 0, 0);

  await db.insert(flightLegs).values({
    id: 'fl-ua550-seed',
    tripId: 'TRIP-20261120-0003',
    flightNumber: 'UA550',
    airline: 'United Airlines',
    departureAirport: 'SFO',
    arrivalAirport: 'DEN',
    scheduledDeparture: dep3a.getTime(),
    scheduledArrival: arr3a.getTime(),
    status: 'ENROUTE',
    delayMinutes: 45,
    delayReason: 'Weather system over Rocky Mountains',
    gate: 'C10',
    terminal: 'T3',
    legOrder: 0,
    isConnection: 0,
    updatedAt: Date.now(),
  });

  const dep3b = new Date(tomorrow);
  dep3b.setHours(11, 15, 0, 0);
  const arr3b = new Date(tomorrow);
  arr3b.setHours(17, 0, 0, 0);

  await db.insert(flightLegs).values({
    id: 'fl-ua660-seed',
    tripId: 'TRIP-20261120-0003',
    flightNumber: 'UA660',
    airline: 'United Airlines',
    departureAirport: 'DEN',
    arrivalAirport: 'JFK',
    scheduledDeparture: dep3b.getTime(),
    scheduledArrival: arr3b.getTime(),
    status: 'SCHEDULED',
    delayMinutes: 0,
    gate: 'B40',
    terminal: 'T1',
    legOrder: 1,
    isConnection: 1,
    updatedAt: Date.now(),
  });

  const mtgStart3 = new Date(tomorrow);
  mtgStart3.setHours(19, 0, 0, 0);
  const mtgEnd3 = new Date(tomorrow);
  mtgEnd3.setHours(20, 0, 0, 0);

  await db.insert(meetings).values({
    id: 'mtg-client-seed',
    tripId: 'TRIP-20261120-0003',
    title: 'Client Demo',
    description: 'Product demo for Enterprise client',
    location: '200 Park Avenue, NYC',
    scheduledStart: mtgStart3.getTime(),
    scheduledEnd: mtgEnd3.getTime(),
    importance: 'HIGH',
    flexibility: 'SOMEWHAT_FLEXIBLE',
    tags: JSON.stringify(['client', 'demo', 'enterprise']),
    updatedAt: Date.now(),
  });

  await db.insert(attendees).values([
    { id: `att-${nanoid(8)}`, meetingId: 'mtg-client-seed', name: 'Aisha Patel', email: 'aisha@enterprise.com', role: 'Decision Maker', title: 'VP Engineering', isExecutive: 1 },
    { id: `att-${nanoid(8)}`, meetingId: 'mtg-client-seed', name: 'Tom Blake', email: 'tblake@acme.com', role: 'Sales Lead', title: 'Account Executive', isExecutive: 0 },
  ]);

  console.log('\n✅ Seed complete: 2 travellers, 3 trips, 4 flights, 3 meetings, 5 attendees, 1 hotel, 1 transport');
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});
