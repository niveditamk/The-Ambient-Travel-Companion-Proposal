import { and, desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import { executionRecords, inventoryHistory, travelInventory, trips } from '../db/schema.js';
import { fetchLiveDuffelOffers } from './live-providers.service.js';
import { recordAuditEntry } from './security.service.js';

export type InventoryCategory =
  | 'FLIGHT'
  | 'HOTEL'
  | 'GROUND_TRANSPORT'
  | 'REBOOKING'
  | 'RECOVERY_SERVICE';

export interface InventorySearchFilters {
  tripId?: string;
  category?: InventoryCategory;
  onlyAvailable?: boolean;
}

const STALE_INVENTORY_MS = 10 * 60_000;

/**
 * Seed clear sandbox/test inventory options when the inventory catalog is empty.
 * Never claims live airline/hotel availability unless live provider integration returns it.
 */
export async function ensureDefaultInventory(db: DrizzleDB): Promise<void> {
  const seedIds = [
    'inv-flt-aa174',
    'inv-rebook-dl402',
    'inv-hotel-peninsula',
    'inv-ground-uberblk',
    'inv-svc-fasttrack',
  ];
  const existing = await db.select().from(travelInventory).limit(10);
  const now = Date.now();
  if (existing.length > 0) {
    // Refresh built-in sandbox seed holds only if stale across sessions (> 60s old),
    // preserving intra-test depletions and explicit expiration tests.
    const seedUnits: Record<string, number> = {
      'inv-flt-aa174': 4,
      'inv-rebook-dl402': 2,
      'inv-hotel-peninsula': 3,
      'inv-ground-uberblk': 6,
      'inv-svc-fasttrack': 5,
    };
    for (const row of existing) {
      const needsRefresh =
        row.availabilityStatus === 'HOLD_EXPIRED' ||
        row.availabilityStatus === 'UNAVAILABLE' ||
        row.availableUnits <= 0 ||
        Boolean(row.holdExpiresAt && row.holdExpiresAt < now);
      if (seedIds.includes(row.id) && row.lastVerifiedAt < now - 60_000 && needsRefresh) {
        const isLimited = row.id === 'inv-rebook-dl402';
        await db
          .update(travelInventory)
          .set({
            availabilityStatus: isLimited ? 'LIMITED' : 'AVAILABLE',
            availableUnits: Math.max(seedUnits[row.id] ?? 3, row.availableUnits),
            departureAt: row.id === 'inv-hotel-peninsula' ? now + 6 * 3600_000 : now + 3 * 3600_000,
            arrivalAt: row.id === 'inv-hotel-peninsula' ? now + 30 * 3600_000 : now + 8 * 3600_000,
            holdExpiresAt: now + 45 * 60_000,
            lastVerifiedAt: now,
            updatedAt: now,
          })
          .where(eq(travelInventory.id, row.id));
      }
    }
    return;
  }

  const seedItems = [
    {
      id: 'inv-flt-aa174',
      tripId: null,
      category: 'FLIGHT',
      provider: 'Duffel Test Sandbox',
      providerRef: 'DUFFEL-SBX-AA174',
      title: 'AA 174 Direct Recovery Flight (SFO → JFK)',
      description: 'Non-stop business recovery seat via Duffel sandbox inventory',
      origin: 'SFO',
      destination: 'JFK',
      departureAt: now + 3 * 3600_000,
      arrivalAt: now + 8.2 * 3600_000,
      availabilityStatus: 'AVAILABLE',
      availableUnits: 4,
      price: 420,
      currency: 'USD',
      bookingRestrictionsJson: JSON.stringify({ cabin: 'Business', requiresApprovalOverUsd: 250, minLeadMin: 45 }),
      cancellationPolicy: 'Free change up to 2h prior; refundable credit within 24h',
      holdExpiresAt: now + 30 * 60_000,
      lastVerifiedAt: now,
      isTestInventory: 1,
      metadataJson: JSON.stringify({ flightNumber: 'AA 174', pArriveOnTime: 0.92, source: 'sandbox' }),
      updatedAt: now,
    },
    {
      id: 'inv-rebook-dl402',
      tripId: null,
      category: 'REBOOKING',
      provider: 'Duffel Test Sandbox',
      providerRef: 'DUFFEL-SBX-DL402',
      title: 'DL 402 Same-Day Protected Rebooking (SFO → JFK)',
      description: 'Protected carrier rebooking option with moderate cost delta',
      origin: 'SFO',
      destination: 'JFK',
      departureAt: now + 4 * 3600_000,
      arrivalAt: now + 9.5 * 3600_000,
      availabilityStatus: 'LIMITED',
      availableUnits: 2,
      price: 210,
      currency: 'USD',
      bookingRestrictionsJson: JSON.stringify({ cabin: 'Economy Plus', nonTransferable: true }),
      cancellationPolicy: '$50 change fee after confirmation',
      holdExpiresAt: now + 20 * 60_000,
      lastVerifiedAt: now,
      isTestInventory: 1,
      metadataJson: JSON.stringify({ flightNumber: 'DL 402', pArriveOnTime: 0.78, source: 'sandbox' }),
      updatedAt: now,
    },
    {
      id: 'inv-hotel-peninsula',
      tripId: null,
      category: 'HOTEL',
      provider: 'HotelSandbox GDS',
      providerRef: 'HTL-SBX-PEN-441',
      title: 'The Peninsula NY — Late Arrival Room Protection',
      description: 'Guaranteed room hold & late check-in extension until 02:00 local',
      origin: 'NYC',
      destination: 'NYC',
      departureAt: now + 6 * 3600_000,
      arrivalAt: now + 30 * 3600_000,
      availabilityStatus: 'AVAILABLE',
      availableUnits: 3,
      price: 85,
      currency: 'USD',
      bookingRestrictionsJson: JSON.stringify({ maxCheckInHour: 2, idRequired: true }),
      cancellationPolicy: 'Free cancellation up to 18:00 check-in day',
      holdExpiresAt: now + 45 * 60_000,
      lastVerifiedAt: now,
      isTestInventory: 1,
      metadataJson: JSON.stringify({ hotelName: 'The Peninsula New York', lateHoldHours: 6, source: 'sandbox' }),
      updatedAt: now,
    },
    {
      id: 'inv-ground-uberblk',
      tripId: null,
      category: 'GROUND_TRANSPORT',
      provider: 'Uber Enterprise Sandbox',
      providerRef: 'UBR-SBX-JFK-901',
      title: 'Priority Airport Transfer (JFK Terminal → Midtown)',
      description: 'Pre-staged executive transfer synchronized with updated flight ETA',
      origin: 'JFK Terminal 4',
      destination: '100 Park Avenue, NYC',
      departureAt: now + 5 * 3600_000,
      arrivalAt: now + 5.8 * 3600_000,
      availabilityStatus: 'AVAILABLE',
      availableUnits: 6,
      price: 72,
      currency: 'USD',
      bookingRestrictionsJson: JSON.stringify({ maxWaitMinutes: 25, luggageLimit: 3 }),
      cancellationPolicy: 'Free cancellation up to 15 min before pickup',
      holdExpiresAt: now + 40 * 60_000,
      lastVerifiedAt: now,
      isTestInventory: 1,
      metadataJson: JSON.stringify({ vehicleClass: 'Uber Black', etaMinutes: 8, source: 'sandbox' }),
      updatedAt: now,
    },
    {
      id: 'inv-svc-fasttrack',
      tripId: null,
      category: 'RECOVERY_SERVICE',
      provider: 'Hub Concierge Sandbox',
      providerRef: 'SVC-SBX-TARMAC-07',
      title: 'Expedited Terminal Connection Escort & Lounge Pass',
      description: 'Low-cost terminal fast-track & meeting-link coordination service',
      origin: 'DEN',
      destination: 'DEN',
      departureAt: now + 2 * 3600_000,
      arrivalAt: now + 3 * 3600_000,
      availabilityStatus: 'AVAILABLE',
      availableUnits: 5,
      price: 45,
      currency: 'USD',
      bookingRestrictionsJson: JSON.stringify({ minimumConnectionBufferMin: 20 }),
      cancellationPolicy: 'Full refund if connection is missed',
      holdExpiresAt: now + 35 * 60_000,
      lastVerifiedAt: now,
      isTestInventory: 1,
      metadataJson: JSON.stringify({ serviceType: 'FAST_TRACK_ESCORT', source: 'sandbox' }),
      updatedAt: now,
    },
  ];

  for (const item of seedItems) {
    await db.insert(travelInventory).values(item);
    await db.insert(inventoryHistory).values({
      id: `invh-${nanoid(12)}`,
      inventoryId: item.id,
      changeType: 'CREATED',
      previousStatus: null,
      newStatus: item.availabilityStatus,
      previousPrice: null,
      newPrice: item.price,
      reason: 'Seeded clearly labelled sandbox recovery inventory',
      actorId: 'SYSTEM',
    });
  }
}

export async function searchInventory(db: DrizzleDB, filters: InventorySearchFilters = {}) {
  const start = Date.now();
  await ensureDefaultInventory(db);

  // Sync live/sandbox Duffel flight offers for trip if requested
  if (filters.tripId) {
    const trip = await db.query.trips.findFirst({
      where: eq(trips.id, filters.tripId),
      with: { flightLegs: true },
    });
    if (trip && trip.flightLegs.length > 0) {
      const leg = trip.flightLegs[0]!;
      const offers = await fetchLiveDuffelOffers({
        origin: leg.departureAirport,
        destination: trip.flightLegs[trip.flightLegs.length - 1]!.arrivalAirport,
        baseDepMs: leg.scheduledDeparture,
        baseArrMs: leg.scheduledArrival,
      });
      for (const offer of offers.alternatives) {
        const invId = `inv-${filters.tripId}-${offer.id}`.slice(0, 64);
        const existing = await db.select().from(travelInventory).where(eq(travelInventory.id, invId)).limit(1);
        if (existing.length === 0) {
          const now = Date.now();
          await db.insert(travelInventory).values({
            id: invId,
            tripId: filters.tripId,
            category: 'FLIGHT',
            provider: offer.provider,
            providerRef: `${offers.source.toUpperCase()}-${offer.id}`,
            title: `${offer.flightNumber} · ${offer.route}`,
            description: offer.rationale,
            origin: leg.departureAirport,
            destination: trip.flightLegs[trip.flightLegs.length - 1]!.arrivalAirport,
            departureAt: Date.parse(offer.departureTime) || leg.scheduledDeparture,
            arrivalAt: Date.parse(offer.arrivalTime) || leg.scheduledArrival,
            availabilityStatus: 'AVAILABLE',
            availableUnits: 2,
            price: Math.max(0, offer.costDeltaUsd),
            currency: 'USD',
            bookingRestrictionsJson: JSON.stringify({ cabin: offer.cabin, dryRun: offer.dryRun }),
            cancellationPolicy: 'Carrier recovery tariff rules apply',
            holdExpiresAt: now + 20 * 60_000,
            lastVerifiedAt: now,
            isTestInventory: offers.source === 'duffel-live-http' ? 0 : 1,
            metadataJson: JSON.stringify({ pArriveOnTime: offer.pArriveOnTime, source: offers.source }),
            updatedAt: now,
          });
        }
      }
    }
  }

  let rows = await db.select().from(travelInventory).orderBy(desc(travelInventory.lastVerifiedAt));
  if (filters.category) {
    rows = rows.filter((r) => r.category === filters.category);
  }
  if (filters.tripId) {
    rows = rows.filter((r) => !r.tripId || r.tripId === filters.tripId);
  }

  const now = Date.now();
  const enriched = [];
  for (const row of rows) {
    let status = row.availabilityStatus;
    if (row.holdExpiresAt && row.holdExpiresAt < now && status === 'AVAILABLE') {
      status = 'HOLD_EXPIRED';
      await db
        .update(travelInventory)
        .set({ availabilityStatus: 'HOLD_EXPIRED', updatedAt: now })
        .where(eq(travelInventory.id, row.id));
      await db.insert(inventoryHistory).values({
        id: `invh-${nanoid(12)}`,
        inventoryId: row.id,
        changeType: 'EXPIRED',
        previousStatus: row.availabilityStatus,
        newStatus: 'HOLD_EXPIRED',
        previousPrice: row.price,
        newPrice: row.price,
        reason: 'Inventory hold window elapsed before booking',
        actorId: 'SYSTEM',
      });
    }
    const stale = now - row.lastVerifiedAt > STALE_INVENTORY_MS;
    if (filters.onlyAvailable && (status !== 'AVAILABLE' && status !== 'LIMITED' || row.availableUnits <= 0)) {
      continue;
    }
    enriched.push({
      ...row,
      availabilityStatus: status,
      stale,
      inventoryLabel: row.isTestInventory === 1 ? 'TEST_SANDBOX_INVENTORY' : 'LIVE_PROVIDER_INVENTORY',
    });
  }

  // Deterministic comparison ranking (available first, lowest price, freshest verification)
  const ranked = [...enriched].sort((a, b) => {
    const aAvail = a.availabilityStatus === 'AVAILABLE' || a.availabilityStatus === 'LIMITED' ? 0 : 1;
    const bAvail = b.availabilityStatus === 'AVAILABLE' || b.availabilityStatus === 'LIMITED' ? 0 : 1;
    if (aAvail !== bAvail) return aAvail - bAvail;
    return a.price - b.price;
  });

  return {
    items: ranked,
    comparisonTimeMs: Math.max(1, Date.now() - start),
    availableCount: ranked.filter((i) => i.availabilityStatus === 'AVAILABLE' || i.availabilityStatus === 'LIMITED').length,
    expiredCount: ranked.filter((i) => i.availabilityStatus === 'HOLD_EXPIRED').length,
  };
}

/** Revalidate a specific inventory item immediately prior to execution. */
export async function revalidateInventoryItem(
  db: DrizzleDB,
  inventoryId: string,
  actorId = 'SYSTEM',
): Promise<{
  valid: boolean;
  reason: string;
  item?: typeof travelInventory.$inferSelect;
}> {
  const [item] = await db.select().from(travelInventory).where(eq(travelInventory.id, inventoryId)).limit(1);
  if (!item) {
    return { valid: false, reason: `Inventory item ${inventoryId} not found` };
  }

  const now = Date.now();
  if (item.holdExpiresAt && item.holdExpiresAt < now) {
    if (item.availabilityStatus !== 'HOLD_EXPIRED') {
      await db
        .update(travelInventory)
        .set({ availabilityStatus: 'HOLD_EXPIRED', updatedAt: now })
        .where(eq(travelInventory.id, item.id));
      await db.insert(inventoryHistory).values({
        id: `invh-${nanoid(12)}`,
        inventoryId: item.id,
        changeType: 'EXPIRED',
        previousStatus: item.availabilityStatus,
        newStatus: 'HOLD_EXPIRED',
        previousPrice: item.price,
        newPrice: item.price,
        reason: 'Pre-execution revalidation detected expired hold',
        actorId,
      });
    }
    return { valid: false, reason: `Inventory hold expired at ${new Date(item.holdExpiresAt).toISOString()}`, item };
  }

  if (item.availabilityStatus === 'UNAVAILABLE' || item.availabilityStatus === 'BOOKED' || item.availableUnits <= 0) {
    return { valid: false, reason: `Inventory unavailable (status=${item.availabilityStatus}, units=${item.availableUnits})`, item };
  }

  const [updated] = await db
    .update(travelInventory)
    .set({ lastVerifiedAt: now, updatedAt: now })
    .where(eq(travelInventory.id, item.id))
    .returning();

  await db.insert(inventoryHistory).values({
    id: `invh-${nanoid(12)}`,
    inventoryId: item.id,
    changeType: 'REVALIDATED',
    previousStatus: item.availabilityStatus,
    newStatus: item.availabilityStatus,
    previousPrice: item.price,
    newPrice: item.price,
    reason: 'Pre-execution availability & pricing revalidation succeeded',
    actorId,
  });

  return { valid: true, reason: 'Inventory verified available', item: updated! };
}

/** Reserve/book inventory idempotently after revalidation, preventing duplicate bookings. */
export async function reserveInventoryIdempotently(
  db: DrizzleDB,
  params: {
    inventoryId: string;
    tripId: string;
    workflowInstanceId: string;
    idempotencyKey: string;
    actorId: string;
  },
): Promise<{ ok: boolean; duplicate?: boolean; reason: string; item?: typeof travelInventory.$inferSelect }> {
  const existingExec = await db
    .select()
    .from(executionRecords)
    .where(and(eq(executionRecords.idempotencyKey, params.idempotencyKey)))
    .limit(1);

  if (existingExec.length > 0 && existingExec[0]!.status !== 'FAILED') {
    return {
      ok: false,
      duplicate: true,
      reason: `Duplicate booking prevented for idempotencyKey=${params.idempotencyKey}`,
    };
  }

  const check = await revalidateInventoryItem(db, params.inventoryId, params.actorId);
  if (!check.valid || !check.item) {
    return { ok: false, reason: check.reason, item: check.item };
  }

  const now = Date.now();
  const remaining = Math.max(0, check.item.availableUnits - 1);
  const newStatus = remaining === 0 ? 'BOOKED' : check.item.availabilityStatus;

  // Atomic conditional decrement prevents concurrent overbooking of the last unit
  const updatedRows = await db
    .update(travelInventory)
    .set({
      availableUnits: remaining,
      availabilityStatus: newStatus,
      lastVerifiedAt: now,
      updatedAt: now,
    })
    .where(and(eq(travelInventory.id, check.item.id), eq(travelInventory.availableUnits, check.item.availableUnits)))
    .returning();

  const updated = updatedRows[0];
  if (!updated) {
    return { ok: false, reason: 'Concurrent inventory modification detected; please revalidate and retry.' };
  }

  await db.insert(inventoryHistory).values({
    id: `invh-${nanoid(12)}`,
    inventoryId: check.item.id,
    changeType: 'BOOKED',
    previousStatus: check.item.availabilityStatus,
    newStatus,
    previousPrice: check.item.price,
    newPrice: check.item.price,
    reason: `Booked for workflow ${params.workflowInstanceId} (trip ${params.tripId})`,
    actorId: params.actorId,
  });

  await recordAuditEntry(db, {
    tripId: params.tripId,
    workflowInstanceId: params.workflowInstanceId,
    entityType: 'TRAVEL_INVENTORY',
    entityId: check.item.id,
    action: 'INVENTORY_RESERVED',
    actorId: params.actorId,
    actorType: 'SYSTEM',
    before: { availableUnits: check.item.availableUnits, status: check.item.availabilityStatus },
    after: { availableUnits: remaining, status: newStatus, idempotencyKey: params.idempotencyKey },
  });

  return { ok: true, reason: 'Inventory reserved after revalidation', item: updated! };
}

export async function getInventoryHistory(db: DrizzleDB, inventoryId?: string) {
  if (inventoryId) {
    return db
      .select()
      .from(inventoryHistory)
      .where(eq(inventoryHistory.inventoryId, inventoryId))
      .orderBy(desc(inventoryHistory.createdAt))
      .limit(100);
  }
  return db.select().from(inventoryHistory).orderBy(desc(inventoryHistory.createdAt)).limit(100);
}
