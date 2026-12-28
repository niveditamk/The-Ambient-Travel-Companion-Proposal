import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import {
  commitmentModifications,
  constraintValidations,
  cprEvaluations,
  flightLegs,
  hotelReservations,
  itineraryBaselines,
  itineraryCommitments,
  meetings,
  nrcdEvaluations,
  proactiveInventoryTimelines,
  recoveryExpenses,
  transportation,
  trips,
} from '../db/schema.js';
import { recordAuditEntry } from './security.service.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Shared Domain Types
// ═══════════════════════════════════════════════════════════════════════════════

export type CommitmentType = 'FLIGHT' | 'HOTEL' | 'MEETING' | 'TRANSPORT' | 'OTHER';
export type CommitmentStatus = 'ORIGINAL' | 'PRESERVED' | 'MODIFIED' | 'CANCELLED' | 'ADDED';

export interface CommitmentItem {
  id: string;
  commitmentType: CommitmentType;
  externalRefId: string;
  title: string;
  startAt: number;
  endAt: number;
  location?: string | null;
  origin?: string | null;
  destination?: string | null;
  costUsd: number;
  currency: string;
  disrupted?: boolean;
  status?: CommitmentStatus;
  metadata?: Record<string, unknown>;
}

export interface RecoveredCommitmentState {
  commitmentId: string;
  externalRefId?: string;
  status: 'PRESERVED' | 'MODIFIED' | 'CANCELLED';
  startAt?: number;
  endAt?: number;
  location?: string | null;
  origin?: string | null;
  destination?: string | null;
  costUsd?: number;
  reason?: string;
  metadata?: Record<string, unknown>;
}

export interface ItineraryConstraintsSpec {
  budgetCapUsd: number;
  defaultMctMinutes?: number;
  groundTransferMinutes?: number;
  hotelOperatingHours?: {
    lateCheckInAllowed: boolean;
    checkInCutoffAt: number;
  };
  bookingRestrictions?: {
    minLeadMinutes?: number;
    allowNonTransferable?: boolean;
    maxStops?: number;
  };
  travellerPreferences?: {
    preferredCabin?: string;
    avoidRedEye?: boolean;
    preferredAirlines?: string[];
    maxGroundWaitMinutes?: number;
  };
}

export interface CandidateItineraryForValidation {
  legs: Array<{
    id: string;
    flightNumber: string;
    airline?: string;
    departureAirport: string;
    arrivalAirport: string;
    departureAt: number;
    arrivalAt: number;
    cabin?: string;
    nonTransferable?: boolean;
    leadMinutesBeforeDeparture?: number;
  }>;
  hotels: Array<{
    id: string;
    hotelName: string;
    checkIn: number;
    checkOut: number;
    lateCheckInAllowed: boolean;
    lateCheckInCutoff?: number | null;
  }>;
  meetings: Array<{
    id: string;
    title: string;
    scheduledStart: number;
    scheduledEnd: number;
    flexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE' | string;
    location?: string | null;
  }>;
  groundTransferMinutes?: number;
  totalRecoveryCostUsd: number;
  humanCorrectionRequired?: boolean;
}

export interface ConstraintViolation {
  category:
    | 'MIN_CONNECTION_TIME'
    | 'AIRPORT_TRANSFER'
    | 'FLIGHT_TIMING'
    | 'HOTEL_OPERATING_HOURS'
    | 'MEETING_SCHEDULE'
    | 'BUDGET_CAP'
    | 'BOOKING_RESTRICTIONS'
    | 'TRAVELLER_PREFERENCES'
    | 'ITINERARY_DEPENDENCY';
  severity: 'HARD' | 'SOFT';
  message: string;
  details: Record<string, unknown>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. COMMITMENT PRESERVATION RATE (CPR)
// ═══════════════════════════════════════════════════════════════════════════════

export function computeCprFormula(unaffectedRetained: number, totalUnaffected: number): number {
  if (!Number.isFinite(unaffectedRetained) || !Number.isFinite(totalUnaffected)) {
    throw new Error('Invalid CPR counts: values must be finite numbers');
  }
  if (!Number.isInteger(unaffectedRetained) || !Number.isInteger(totalUnaffected)) {
    throw new Error('Invalid CPR counts: values must be integers');
  }
  if (unaffectedRetained < 0 || totalUnaffected < 0) {
    throw new Error('Invalid CPR counts: counts cannot be negative');
  }
  if (unaffectedRetained > totalUnaffected) {
    throw new Error(
      `Invalid CPR counts: unaffectedRetained (${unaffectedRetained}) cannot exceed totalUnaffected (${totalUnaffected})`,
    );
  }
  if (totalUnaffected === 0) return 100;
  const pct = Number(((unaffectedRetained / totalUnaffected) * 100).toFixed(2));
  return Math.min(100, Math.max(0, pct));
}

export async function freezeItineraryBaseline(
  db: DrizzleDB,
  input: {
    tripId: string;
    commitments?: CommitmentItem[];
    createdBy?: string;
  },
) {
  let commitments: CommitmentItem[] = input.commitments ? [...input.commitments] : [];

  if (commitments.length === 0) {
    const [legs, hotels, mtgs, trans] = await Promise.all([
      db.select().from(flightLegs).where(eq(flightLegs.tripId, input.tripId)),
      db.select().from(hotelReservations).where(eq(hotelReservations.tripId, input.tripId)),
      db.select().from(meetings).where(eq(meetings.tripId, input.tripId)),
      db.select().from(transportation).where(eq(transportation.tripId, input.tripId)),
    ]);

    commitments = [
      ...legs.map((l) => ({
        id: `cmt-flt-${l.id}`,
        commitmentType: 'FLIGHT' as const,
        externalRefId: l.id,
        title: `${l.flightNumber} (${l.departureAirport} → ${l.arrivalAirport})`,
        startAt: l.scheduledDeparture,
        endAt: l.scheduledArrival,
        origin: l.departureAirport,
        destination: l.arrivalAirport,
        costUsd: 450,
        currency: 'USD',
        metadata: { flightNumber: l.flightNumber, airline: l.airline, legOrder: l.legOrder },
      })),
      ...hotels.map((h) => ({
        id: `cmt-htl-${h.id}`,
        commitmentType: 'HOTEL' as const,
        externalRefId: h.id,
        title: h.hotelName,
        startAt: h.checkIn,
        endAt: h.checkOut,
        location: h.address,
        costUsd: 280,
        currency: 'USD',
        metadata: { lateCheckInAllowed: h.lateCheckInAllowed === 1, lateCheckInCutoff: h.lateCheckInCutoff },
      })),
      ...mtgs.map((m) => ({
        id: `cmt-mtg-${m.id}`,
        commitmentType: 'MEETING' as const,
        externalRefId: m.id,
        title: m.title,
        startAt: m.scheduledStart,
        endAt: m.scheduledEnd,
        location: m.location,
        costUsd: 0,
        currency: 'USD',
        metadata: { importance: m.importance, flexibility: m.flexibility },
      })),
      ...trans.map((t) => ({
        id: `cmt-trn-${t.id}`,
        commitmentType: 'TRANSPORT' as const,
        externalRefId: t.id,
        title: `${t.type}: ${t.pickupLocation} → ${t.dropoffLocation}`,
        startAt: t.scheduledPickup,
        endAt: t.scheduledPickup + 45 * 60_000,
        origin: t.pickupLocation,
        destination: t.dropoffLocation,
        costUsd: t.estimatedFare ?? 65,
        currency: 'USD',
      })),
    ];
  }

  const existingBaselines = await db
    .select()
    .from(itineraryBaselines)
    .where(eq(itineraryBaselines.tripId, input.tripId))
    .orderBy(desc(itineraryBaselines.version));

  const version = existingBaselines.length + 1;
  const baselineId = `base-${nanoid(12)}`;
  const totalCost = commitments.reduce((s, c) => s + (c.costUsd || 0), 0);
  const serialized = JSON.stringify(commitments);
  const checksum = crypto.createHash('sha256').update(serialized).digest('hex');

  const [baseline] = await db
    .insert(itineraryBaselines)
    .values({
      id: baselineId,
      tripId: input.tripId,
      version,
      commitmentsJson: serialized,
      totalOriginalCostUsd: Number(totalCost.toFixed(2)),
      currency: 'USD',
      checksumSha256: checksum,
      createdBy: input.createdBy || 'SYSTEM',
      frozenAt: Date.now(),
    })
    .returning();

  for (const c of commitments) {
    const logicalId = c.id || `cmt-${nanoid(10)}`;
    const uniqueRowId = `${baselineId}::${logicalId}`;
    const mergedMeta = {
      ...(c.metadata ?? {}),
      logicalCommitmentId: logicalId,
      origin: c.origin ?? c.metadata?.origin ?? null,
      destination: c.destination ?? c.metadata?.destination ?? null,
    };
    await db.insert(itineraryCommitments).values({
      id: uniqueRowId,
      baselineId,
      tripId: input.tripId,
      commitmentType: c.commitmentType,
      externalRefId: c.externalRefId,
      title: c.title,
      startAt: c.startAt,
      endAt: c.endAt,
      location: c.location ?? null,
      costUsd: c.costUsd ?? 0,
      currency: c.currency || 'USD',
      disrupted: c.disrupted ? 1 : 0,
      unaffected: c.disrupted ? 0 : 1,
      status: 'ORIGINAL',
      metadataJson: JSON.stringify(mergedMeta),
      createdAt: Date.now(),
    });
  }

  await recordAuditEntry(db, {
    tripId: input.tripId,
    entityType: 'ITINERARY_BASELINE',
    entityId: baselineId,
    action: 'BASELINE_FROZEN',
    actorId: input.createdBy || 'SYSTEM',
    actorType: 'SYSTEM',
    after: { version, commitmentsCount: commitments.length, checksum },
  });

  return { baseline: baseline!, commitments };
}

export async function evaluateCommitmentPreservation(
  db: DrizzleDB,
  input: {
    tripId: string;
    baselineId: string;
    systemName: string;
    experimentRunId?: string;
    disruptedCommitmentIds: string[];
    disruptionEventIds?: string[];
    recoveredStates: RecoveredCommitmentState[];
    actorId?: string;
  },
) {
  const originalRows = await db
    .select()
    .from(itineraryCommitments)
    .where(eq(itineraryCommitments.baselineId, input.baselineId));

  if (originalRows.length === 0) {
    throw new Error(`No commitments found for baseline ${input.baselineId}`);
  }

  const disruptedSet = new Set(input.disruptedCommitmentIds);
  const stateByCommitment = new Map<string, RecoveredCommitmentState>();
  for (const s of input.recoveredStates) {
    stateByCommitment.set(s.commitmentId, s);
  }

  let unaffectedCount = 0;
  let unaffectedRetained = 0;
  let unnecessaryChanges = 0;
  const diffs: Array<{
    commitmentId: string;
    title: string;
    type: string;
    disrupted: boolean;
    originalStatus: string;
    recoveredStatus: string;
    unnecessaryChange: boolean;
    reason: string;
  }> = [];

  for (const orig of originalRows) {
    let origMeta: Record<string, unknown> = {};
    try {
      if (orig.metadataJson) origMeta = JSON.parse(orig.metadataJson);
    } catch {
      origMeta = {};
    }
    const logicalId = typeof origMeta.logicalCommitmentId === 'string' ? origMeta.logicalCommitmentId : orig.id;
    const isDisrupted =
      disruptedSet.has(orig.id) || disruptedSet.has(orig.externalRefId) || disruptedSet.has(logicalId);
    const rec =
      stateByCommitment.get(orig.id) ||
      stateByCommitment.get(orig.externalRefId) ||
      stateByCommitment.get(logicalId);

    const missingRecord = !rec;
    const origOrigin = typeof origMeta.origin === 'string' ? origMeta.origin : null;
    const origDestination = typeof origMeta.destination === 'string' ? origMeta.destination : null;

    const identityChanged = Boolean(rec?.externalRefId && rec.externalRefId !== orig.externalRefId);
    const timeChanged = Boolean(
      (rec?.startAt !== undefined && rec.startAt !== orig.startAt) ||
        (rec?.endAt !== undefined && rec.endAt !== orig.endAt),
    );
    const locationChanged = Boolean(
      (rec?.origin !== undefined && rec.origin !== origOrigin) ||
        (rec?.destination !== undefined && rec.destination !== origDestination) ||
        (rec?.location !== undefined && rec.location !== orig.location),
    );
    const costChanged = Boolean(
      rec?.costUsd !== undefined && Math.abs(rec.costUsd - (orig.costUsd ?? 0)) > 0.01,
    );
    const detailKeys = [
      'flightNumber',
      'airline',
      'cabin',
      'lateCheckInAllowed',
      'lateCheckInCutoff',
      'flexibility',
      'providerRef',
    ] as const;
    const detailsChanged = Boolean(
      rec?.metadata &&
        detailKeys.some(
          (k) => rec.metadata![k] !== undefined && rec.metadata![k] !== origMeta[k],
        ),
    );

    const fieldModified = identityChanged || timeChanged || locationChanged || costChanged || detailsChanged;
    const recoveredStatus = missingRecord
      ? 'MISSING'
      : rec.status === 'PRESERVED' && fieldModified
      ? 'MODIFIED'
      : rec.status;
    const wasChanged = missingRecord || recoveredStatus !== 'PRESERVED' || fieldModified;
    const unnecessary = !isDisrupted && wasChanged;

    if (!isDisrupted) {
      unaffectedCount += 1;
      if (!unnecessary) {
        unaffectedRetained += 1;
      } else {
        unnecessaryChanges += 1;
      }
    }

    const reason =
      rec?.reason ||
      (missingRecord
        ? 'Missing commitment record in recovered itinerary; cannot assume preservation'
        : isDisrupted
        ? 'Modified due to direct disruption impact'
        : unnecessary
        ? 'Unnecessary modification detected on unaffected commitment'
        : 'Unaffected original commitment preserved intact');

    if (wasChanged || isDisrupted) {
      await db.insert(commitmentModifications).values({
        id: `cmod-${nanoid(12)}`,
        tripId: input.tripId,
        baselineId: input.baselineId,
        commitmentId: orig.id,
        disruptionEventId: input.disruptionEventIds?.[0] || `evt-${nanoid(8)}`,
        previousStateJson: JSON.stringify({
          startAt: orig.startAt,
          endAt: orig.endAt,
          location: orig.location,
          status: orig.status,
        }),
        newStateJson: JSON.stringify(rec ?? { status: 'PRESERVED' }),
        modificationType: unnecessary ? 'UNNECESSARY_CHANGE' : recoveredStatus,
        reason,
        necessary: unnecessary ? 0 : 1,
        unnecessaryChangeDetected: unnecessary ? 1 : 0,
        actorId: input.actorId || input.systemName,
        createdAt: Date.now(),
      });
    }

    await db
      .update(itineraryCommitments)
      .set({
        disrupted: isDisrupted ? 1 : 0,
        unaffected: isDisrupted ? 0 : 1,
        status: recoveredStatus,
      })
      .where(eq(itineraryCommitments.id, orig.id));

    diffs.push({
      commitmentId: orig.id,
      title: orig.title,
      type: orig.commitmentType,
      disrupted: isDisrupted,
      originalStatus: orig.status,
      recoveredStatus,
      unnecessaryChange: unnecessary,
      reason,
    });
  }

  const cprPercent = computeCprFormula(unaffectedRetained, unaffectedCount);
  const evalId = `cpr-${nanoid(12)}`;
  const [row] = await db
    .insert(cprEvaluations)
    .values({
      id: evalId,
      tripId: input.tripId,
      baselineId: input.baselineId,
      experimentRunId: input.experimentRunId ?? null,
      systemName: input.systemName,
      disruptionCount: Math.max(1, input.disruptionEventIds?.length ?? 1),
      totalOriginalCommitments: originalRows.length,
      disruptedCommitments: originalRows.length - unaffectedCount,
      totalUnaffectedCommitments: unaffectedCount,
      unaffectedRetained,
      unnecessaryChanges,
      cprPercent,
      comparisonDiffJson: JSON.stringify(diffs),
      evaluatedAt: Date.now(),
    })
    .returning();

  return { evaluation: row!, diffs };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. CONSTRAINT FEASIBILITY SCORE (CFS)
// ═══════════════════════════════════════════════════════════════════════════════

const AIRPORT_MCT_MINUTES: Record<string, number> = {
  JFK: 45,
  EWR: 50,
  ORD: 45,
  SFO: 40,
  DEN: 35,
  ATL: 40,
  LAX: 45,
  DFW: 40,
  MIA: 50,
  LHR: 60,
  FRA: 50,
  CDG: 60,
  SIN: 45,
  NRT: 60,
  DEL: 65,
};

const US_AIRPORTS = new Set([
  'JFK', 'EWR', 'ORD', 'SFO', 'DEN', 'ATL', 'LAX', 'DFW', 'MIA', 'BOS', 'SEA', 'IAD', 'PHX', 'MSP', 'DTW',
]);

export function computeCfsFormula(feasibleWithoutHumanCorrectionCount: number, totalEvaluated: number): number {
  if (!Number.isFinite(feasibleWithoutHumanCorrectionCount) || !Number.isFinite(totalEvaluated)) {
    throw new Error('Invalid CFS counts: values must be finite numbers');
  }
  if (!Number.isInteger(feasibleWithoutHumanCorrectionCount) || !Number.isInteger(totalEvaluated)) {
    throw new Error('Invalid CFS counts: values must be integers');
  }
  if (feasibleWithoutHumanCorrectionCount < 0 || totalEvaluated < 0) {
    throw new Error('Invalid CFS counts: counts cannot be negative');
  }
  if (feasibleWithoutHumanCorrectionCount > totalEvaluated) {
    throw new Error(
      `Invalid CFS counts: feasibleWithoutHumanCorrectionCount (${feasibleWithoutHumanCorrectionCount}) cannot exceed totalEvaluated (${totalEvaluated})`,
    );
  }
  if (totalEvaluated === 0) return 0;
  const pct = Number(((feasibleWithoutHumanCorrectionCount / totalEvaluated) * 100).toFixed(2));
  return Math.min(100, Math.max(0, pct));
}

export function validateCandidateConstraintsPure(
  itinerary: CandidateItineraryForValidation,
  constraints: ItineraryConstraintsSpec,
): {
  feasible: boolean;
  hardViolations: ConstraintViolation[];
  softViolations: ConstraintViolation[];
  checks: Array<{ rule: string; passed: boolean; severity: 'HARD' | 'SOFT'; detail: string }>;
} {
  const hardViolations: ConstraintViolation[] = [];
  const softViolations: ConstraintViolation[] = [];
  const checks: Array<{ rule: string; passed: boolean; severity: 'HARD' | 'SOFT'; detail: string }> = [];

  // 1 & 3 & 9: Flight timing, connection MCT, and itinerary leg continuity
  const legs = [...itinerary.legs];
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i]!;
    const validOrder = leg.arrivalAt > leg.departureAt;
    checks.push({
      rule: `FLIGHT_TIMING:${leg.flightNumber}`,
      passed: validOrder,
      severity: 'HARD',
      detail: validOrder
        ? `${leg.flightNumber} departure precedes arrival`
        : `${leg.flightNumber} arrival (${leg.arrivalAt}) is not after departure (${leg.departureAt})`,
    });
    if (!validOrder) {
      hardViolations.push({
        category: 'FLIGHT_TIMING',
        severity: 'HARD',
        message: `Invalid flight timing on ${leg.flightNumber}: arrival before departure.`,
        details: { legId: leg.id, departureAt: leg.departureAt, arrivalAt: leg.arrivalAt },
      });
    }

    if (i > 0) {
      const prev = legs[i - 1]!;
      const continuous = prev.arrivalAirport === leg.departureAirport;
      checks.push({
        rule: `ITINERARY_DEPENDENCY:${prev.flightNumber}->${leg.flightNumber}`,
        passed: continuous,
        severity: 'HARD',
        detail: continuous
          ? `Airport continuity ${prev.arrivalAirport} -> ${leg.departureAirport} satisfied`
          : `Broken airport continuity: arrives ${prev.arrivalAirport} but next departs ${leg.departureAirport}`,
      });
      if (!continuous) {
        hardViolations.push({
          category: 'ITINERARY_DEPENDENCY',
          severity: 'HARD',
          message: `Broken airport continuity between ${prev.flightNumber} (${prev.arrivalAirport}) and ${leg.flightNumber} (${leg.departureAirport}).`,
          details: { prevAirport: prev.arrivalAirport, nextAirport: leg.departureAirport },
        });
      }

      const layoverMin = (leg.departureAt - prev.arrivalAt) / 60_000;
      const baseMct = AIRPORT_MCT_MINUTES[prev.arrivalAirport] ?? constraints.defaultMctMinutes ?? 40;
      const isIntl = !US_AIRPORTS.has(prev.departureAirport) || !US_AIRPORTS.has(leg.arrivalAirport);
      const requiredMct = baseMct + (isIntl ? 20 : 0);
      const mctPassed = layoverMin >= requiredMct;

      checks.push({
        rule: `MIN_CONNECTION_TIME:${prev.arrivalAirport}`,
        passed: mctPassed,
        severity: 'HARD',
        detail: `Layover ${layoverMin.toFixed(1)}m vs required MCT ${requiredMct}m at ${prev.arrivalAirport}`,
      });
      if (!mctPassed) {
        hardViolations.push({
          category: 'MIN_CONNECTION_TIME',
          severity: 'HARD',
          message: `Connection time ${layoverMin.toFixed(1)}m at ${prev.arrivalAirport} is below minimum ${requiredMct}m.`,
          details: { airport: prev.arrivalAirport, layoverMin, requiredMct },
        });
      }
    }

    // 7: Booking restrictions
    if (constraints.bookingRestrictions?.allowNonTransferable === false && leg.nonTransferable) {
      hardViolations.push({
        category: 'BOOKING_RESTRICTIONS',
        severity: 'HARD',
        message: `Leg ${leg.flightNumber} is non-transferable, violating booking restriction.`,
        details: { legId: leg.id },
      });
      checks.push({
        rule: `BOOKING_RESTRICTION_TRANSFERABLE:${leg.flightNumber}`,
        passed: false,
        severity: 'HARD',
        detail: 'Non-transferable fare disallowed by policy',
      });
    }
    if (
      constraints.bookingRestrictions?.minLeadMinutes !== undefined &&
      leg.leadMinutesBeforeDeparture !== undefined &&
      leg.leadMinutesBeforeDeparture < constraints.bookingRestrictions.minLeadMinutes
    ) {
      hardViolations.push({
        category: 'BOOKING_RESTRICTIONS',
        severity: 'HARD',
        message: `Lead time ${leg.leadMinutesBeforeDeparture}m < minimum ${constraints.bookingRestrictions.minLeadMinutes}m.`,
        details: { leadMin: leg.leadMinutesBeforeDeparture },
      });
      checks.push({
        rule: `BOOKING_RESTRICTION_LEAD:${leg.flightNumber}`,
        passed: false,
        severity: 'HARD',
        detail: 'Insufficient booking lead time before departure',
      });
    }
  }

  // Max stops restriction
  if (constraints.bookingRestrictions?.maxStops !== undefined) {
    const stops = Math.max(0, legs.length - 1);
    const stopsOk = stops <= constraints.bookingRestrictions.maxStops;
    checks.push({
      rule: 'MAX_STOPS_RESTRICTION',
      passed: stopsOk,
      severity: 'HARD',
      detail: `Stops=${stops}, max=${constraints.bookingRestrictions.maxStops}`,
    });
    if (!stopsOk) {
      hardViolations.push({
        category: 'BOOKING_RESTRICTIONS',
        severity: 'HARD',
        message: `Itinerary has ${stops} stops, exceeding max allowed ${constraints.bookingRestrictions.maxStops}.`,
        details: { stops, maxStops: constraints.bookingRestrictions.maxStops },
      });
    }
  }

  // 2 & 5: Airport transfer feasibility & meeting schedules
  const finalArrival = legs.length > 0 ? legs[legs.length - 1]!.arrivalAt : 0;
  const transferMin = itinerary.groundTransferMinutes ?? constraints.groundTransferMinutes ?? 35;
  const transferFeasible = transferMin > 0 && transferMin <= (constraints.travellerPreferences?.maxGroundWaitMinutes ?? 180);
  checks.push({
    rule: 'AIRPORT_TRANSFER_FEASIBILITY',
    passed: transferFeasible,
    severity: 'HARD',
    detail: `Ground transfer ${transferMin}m`,
  });
  if (!transferFeasible) {
    hardViolations.push({
      category: 'AIRPORT_TRANSFER',
      severity: 'HARD',
      message: `Ground transfer duration (${transferMin}m) is infeasible.`,
      details: { transferMin },
    });
  }

  for (const mtg of itinerary.meetings) {
    if (finalArrival > 0) {
      const arrivalAtVenue = finalArrival + transferMin * 60_000;
      const onTime = arrivalAtVenue <= mtg.scheduledStart;
      const isRigid = mtg.flexibility === 'RIGID';
      checks.push({
        rule: `MEETING_SCHEDULE:${mtg.title}`,
        passed: onTime,
        severity: isRigid ? 'HARD' : 'SOFT',
        detail: onTime
          ? `Arrives before ${mtg.title}`
          : `Arrives ${Math.round((arrivalAtVenue - mtg.scheduledStart) / 60_000)}m after ${mtg.title} (${mtg.flexibility})`,
      });
      if (!onTime) {
        const violation: ConstraintViolation = {
          category: 'MEETING_SCHEDULE',
          severity: isRigid ? 'HARD' : 'SOFT',
          message: `Arrival misses ${mtg.flexibility} meeting "${mtg.title}".`,
          details: { meetingId: mtg.id, flexibility: mtg.flexibility, arrivalAtVenue, scheduledStart: mtg.scheduledStart },
        };
        if (isRigid) hardViolations.push(violation);
        else softViolations.push(violation);
      }
    }
  }

  // 4: Hotel operating hours & check-in cutoff (accounting for airport-to-hotel transfer)
  for (const hotel of itinerary.hotels) {
    const orderOk = hotel.checkOut > hotel.checkIn;
    const cutoff =
      hotel.lateCheckInCutoff ??
      constraints.hotelOperatingHours?.checkInCutoffAt ??
      hotel.checkIn + 6 * 3600_000;
    const lateAllowed = hotel.lateCheckInAllowed || (constraints.hotelOperatingHours?.lateCheckInAllowed ?? false);
    const hotelArrival = finalArrival > 0 ? finalArrival + transferMin * 60_000 : 0;
    const arrivalWithinHours = finalArrival === 0 || lateAllowed || hotelArrival <= cutoff;

    checks.push({
      rule: `HOTEL_OPERATING_HOURS:${hotel.hotelName}`,
      passed: orderOk && arrivalWithinHours,
      severity: 'HARD',
      detail: arrivalWithinHours
        ? `Check-in covered (lateAllowed=${lateAllowed})`
        : `Estimated hotel arrival ${new Date(hotelArrival).toISOString()} exceeds front-desk cutoff ${new Date(cutoff).toISOString()} with late check-in disallowed`,
    });
    if (!orderOk || !arrivalWithinHours) {
      hardViolations.push({
        category: 'HOTEL_OPERATING_HOURS',
        severity: 'HARD',
        message: `Hotel "${hotel.hotelName}" operating hours / late check-in conflict detected.`,
        details: { hotelId: hotel.id, finalArrival, hotelArrival, cutoff, lateAllowed },
      });
    }
  }

  // 6: Budget cap (validate finite non-negative cost and cap)
  const costValid =
    Number.isFinite(itinerary.totalRecoveryCostUsd) &&
    itinerary.totalRecoveryCostUsd >= 0 &&
    Number.isFinite(constraints.budgetCapUsd) &&
    constraints.budgetCapUsd >= 0;
  const withinBudget = costValid && itinerary.totalRecoveryCostUsd <= constraints.budgetCapUsd;
  checks.push({
    rule: 'BUDGET_CAP',
    passed: withinBudget,
    severity: 'HARD',
    detail: `Recovery cost $${itinerary.totalRecoveryCostUsd.toFixed(2)} vs cap $${constraints.budgetCapUsd.toFixed(2)}`,
  });
  if (!withinBudget) {
    hardViolations.push({
      category: 'BUDGET_CAP',
      severity: 'HARD',
      message: costValid
        ? `Recovery cost $${itinerary.totalRecoveryCostUsd.toFixed(2)} exceeds budget cap $${constraints.budgetCapUsd.toFixed(2)}.`
        : 'Invalid negative or non-finite recovery cost or budget cap.',
      details: { totalCost: itinerary.totalRecoveryCostUsd, budgetCap: constraints.budgetCapUsd },
    });
  }

  // 8: Traveller soft preferences
  const prefs = constraints.travellerPreferences;
  if (prefs?.preferredCabin && legs.length > 0) {
    const cabinMatch = legs.every(
      (l) => !l.cabin || l.cabin.toLowerCase().includes(prefs.preferredCabin!.toLowerCase()),
    );
    checks.push({
      rule: 'TRAVELLER_PREF_CABIN',
      passed: cabinMatch,
      severity: 'SOFT',
      detail: `Preferred cabin=${prefs.preferredCabin}`,
    });
    if (!cabinMatch) {
      softViolations.push({
        category: 'TRAVELLER_PREFERENCES',
        severity: 'SOFT',
        message: `Selected cabin differs from traveller preference (${prefs.preferredCabin}).`,
        details: { preferredCabin: prefs.preferredCabin },
      });
    }
  }
  if (prefs?.avoidRedEye && legs.length > 0) {
    const hasRedEye = legs.some((l) => {
      const hr = new Date(l.departureAt).getUTCHours();
      return hr >= 0 && hr <= 4;
    });
    checks.push({
      rule: 'TRAVELLER_PREF_NO_REDEYE',
      passed: !hasRedEye,
      severity: 'SOFT',
      detail: hasRedEye ? 'Red-eye departure detected' : 'No red-eye departure',
    });
    if (hasRedEye) {
      softViolations.push({
        category: 'TRAVELLER_PREFERENCES',
        severity: 'SOFT',
        message: 'Selected recovery flight is a red-eye departure.',
        details: {},
      });
    }
  }

  return {
    feasible: hardViolations.length === 0,
    hardViolations,
    softViolations,
    checks,
  };
}

export async function evaluateConstraintFeasibility(
  db: DrizzleDB,
  input: {
    tripId: string;
    recoveryPlanId?: string;
    experimentRunId?: string;
    systemName: string;
    itinerary: CandidateItineraryForValidation;
    constraints: ItineraryConstraintsSpec;
  },
) {
  const result = validateCandidateConstraintsPure(input.itinerary, input.constraints);
  const humanCorrectionRequired = Boolean(input.itinerary.humanCorrectionRequired || !result.feasible);
  const cfsContribution = result.feasible && !humanCorrectionRequired ? 1 : 0;

  const id = `cfs-${nanoid(12)}`;
  const [row] = await db
    .insert(constraintValidations)
    .values({
      id,
      tripId: input.tripId,
      recoveryPlanId: input.recoveryPlanId ?? null,
      experimentRunId: input.experimentRunId ?? null,
      systemName: input.systemName,
      feasible: result.feasible ? 1 : 0,
      humanCorrectionRequired: humanCorrectionRequired ? 1 : 0,
      hardViolationsCount: result.hardViolations.length,
      softViolationsCount: result.softViolations.length,
      totalConstraintsChecked: result.checks.length,
      cfsContribution,
      violationsJson: JSON.stringify([...result.hardViolations, ...result.softViolations]),
      checksJson: JSON.stringify(result.checks),
      evidenceJson: JSON.stringify({
        budgetCapUsd: input.constraints.budgetCapUsd,
        totalRecoveryCostUsd: input.itinerary.totalRecoveryCostUsd,
        legsChecked: input.itinerary.legs.length,
        hotelsChecked: input.itinerary.hotels.length,
        meetingsChecked: input.itinerary.meetings.length,
      }),
      evaluatedAt: Date.now(),
    })
    .returning();

  return { validation: row!, ...result, cfsContribution };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. PROACTIVE LEAD-TIME GAIN (PLG)
// ═══════════════════════════════════════════════════════════════════════════════

export interface ProactiveTimelineInput {
  tripId: string;
  experimentRunId?: string;
  systemName: string;
  scenarioType: string;
  earlyWarningSignalAt?: number | null;
  aiDetectedAt?: number | null;
  inventorySearchedAt?: number | null;
  availabilityVerifiedAt?: number | null;
  inventoryHoldAt?: number | null;
  inventoryConfirmedAt?: number | null;
  officialDisruptionAt: number;
  revalidatedBeforeExecAt?: number | null;
  providerConfirmationRef?: string | null;
  holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED';
  evidenceSource?: 'INVENTORY_SIMULATOR' | 'PROVIDER_SANDBOX' | 'LIVE_PROVIDER' | 'ASSUMED_OFFSET';
  reactiveBaselineMinutes?: number;
  isTestScenario?: boolean;
}

export function computePlgPure(input: ProactiveTimelineInput): {
  eligibleForPlg: boolean;
  plgMinutes: number | null;
  ineligibleReason: string | null;
} {
  if (input.evidenceSource === 'ASSUMED_OFFSET') {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Predefined timestamp offsets are not valid confirmation evidence.',
    };
  }
  if (!input.earlyWarningSignalAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'No valid early-warning signal existed prior to disruption announcement.',
    };
  }
  if (input.earlyWarningSignalAt >= input.officialDisruptionAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Signal arrived at or after official disruption announcement (reactive only).',
    };
  }
  if (input.holdState !== 'CONFIRMED') {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: `Inventory state is ${input.holdState}; only CONFIRMED viable inventory qualifies for PLG.`,
    };
  }
  if (!input.inventoryConfirmedAt || !input.providerConfirmationRef?.trim()) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Missing inventory confirmation timestamp or genuine provider/simulator confirmation reference.',
    };
  }
  if (!input.inventorySearchedAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Missing inventory search timestamp prior to confirmation.',
    };
  }

  // Validate strict chronological ordering across all recorded stages
  if (input.aiDetectedAt != null && input.aiDetectedAt < input.earlyWarningSignalAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: AI detection precedes early-warning signal.',
    };
  }
  const searchFloor = input.aiDetectedAt ?? input.earlyWarningSignalAt;
  if (input.inventorySearchedAt < searchFloor) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: inventory search precedes early-warning/AI detection.',
    };
  }
  if (input.availabilityVerifiedAt != null && input.availabilityVerifiedAt < input.inventorySearchedAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: availability verification precedes inventory search.',
    };
  }
  const holdFloor = input.availabilityVerifiedAt ?? input.inventorySearchedAt;
  if (input.inventoryHoldAt != null && input.inventoryHoldAt < holdFloor) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: inventory hold precedes search/verification.',
    };
  }
  const confirmFloor = input.inventoryHoldAt ?? input.availabilityVerifiedAt ?? input.inventorySearchedAt;
  if (input.inventoryConfirmedAt < confirmFloor) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: confirmation precedes search, verification, or hold.',
    };
  }
  if (input.inventoryConfirmedAt < input.earlyWarningSignalAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: confirmation precedes early-warning signal.',
    };
  }
  if (input.inventoryConfirmedAt >= input.officialDisruptionAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Confirmation occurred at or after official disruption announcement (reactive, not proactive).',
    };
  }
  if (input.revalidatedBeforeExecAt != null && input.revalidatedBeforeExecAt < input.inventoryConfirmedAt) {
    return {
      eligibleForPlg: false,
      plgMinutes: null,
      ineligibleReason: 'Invalid timeline: execution revalidation precedes inventory confirmation.',
    };
  }

  const gainMin = Number(((input.officialDisruptionAt - input.inventoryConfirmedAt) / 60_000).toFixed(2));
  return {
    eligibleForPlg: true,
    plgMinutes: gainMin,
    ineligibleReason: null,
  };
}

export interface SimulatedInventorySlot {
  id: string;
  availableUnits: number;
  available: boolean;
  depletesAtMs?: number;
  providerRef: string;
}

export interface SimulatedHold {
  holdId: string;
  itemId: string;
  heldAt: number;
  expiresAt: number;
  status: 'HELD' | 'CONFIRMED' | 'EXPIRED' | 'RELEASED';
}

/**
 * Stateful time-ordered inventory simulator with stock depletion,
 * distinguishing searches, temporary holds, and confirmed bookings.
 */
export class InventorySimulator {
  private readonly items = new Map<string, SimulatedInventorySlot>();
  private readonly holds = new Map<string, SimulatedHold>();
  private readonly events: Array<{ at: number; stage: string; itemId: string; detail: string }> = [];
  private seq = 0;

  constructor(slots: SimulatedInventorySlot[]) {
    for (const s of slots) {
      this.items.set(s.id, { ...s });
    }
  }

  private expireHoldsAt(atMs: number) {
    for (const hold of this.holds.values()) {
      if (hold.status === 'HELD' && hold.expiresAt <= atMs) {
        hold.status = 'EXPIRED';
        const item = this.items.get(hold.itemId);
        if (item) {
          item.availableUnits += 1;
          item.available = item.availableUnits > 0;
        }
        this.events.push({ at: atMs, stage: 'HOLD_EXPIRED', itemId: hold.itemId, detail: `Hold ${hold.holdId} expired` });
      }
    }
    for (const item of this.items.values()) {
      if (item.depletesAtMs !== undefined && atMs >= item.depletesAtMs && item.availableUnits > 0) {
        item.availableUnits = 0;
        item.available = false;
        this.events.push({ at: atMs, stage: 'INVENTORY_DEPLETED', itemId: item.id, detail: 'Depleted by external market demand' });
      }
    }
  }

  search(atMs: number, itemIds?: string[]): { searchedAt: number; availableIds: string[] } {
    this.expireHoldsAt(atMs);
    const availableIds: string[] = [];
    for (const item of this.items.values()) {
      if (itemIds && !itemIds.includes(item.id)) continue;
      if (item.available && item.availableUnits > 0) {
        availableIds.push(item.id);
      }
    }
    this.events.push({ at: atMs, stage: 'SEARCHED', itemId: availableIds.join(',') || 'NONE', detail: `Found ${availableIds.length} available options` });
    return { searchedAt: atMs, availableIds };
  }

  verifyAvailability(atMs: number, itemId: string): { verified: boolean; verifiedAt: number; remainingUnits: number } {
    this.expireHoldsAt(atMs);
    const item = this.items.get(itemId);
    const verified = Boolean(item && item.available && item.availableUnits > 0);
    this.events.push({
      at: atMs,
      stage: 'AVAILABILITY_VERIFIED',
      itemId,
      detail: verified ? `${item!.availableUnits} units available` : 'Unavailable or depleted',
    });
    return { verified, verifiedAt: atMs, remainingUnits: item?.availableUnits ?? 0 };
  }

  hold(atMs: number, itemId: string, ttlMs = 10 * 60_000): { ok: boolean; hold?: SimulatedHold; reason?: string } {
    this.expireHoldsAt(atMs);
    const item = this.items.get(itemId);
    if (!item || !item.available || item.availableUnits <= 0) {
      return { ok: false, reason: `Item ${itemId} unavailable at ${atMs}` };
    }
    item.availableUnits -= 1;
    item.available = item.availableUnits > 0;
    this.seq += 1;
    const hold: SimulatedHold = {
      holdId: `HOLD-${this.seq}-${itemId}`,
      itemId,
      heldAt: atMs,
      expiresAt: atMs + ttlMs,
      status: 'HELD',
    };
    this.holds.set(hold.holdId, hold);
    this.events.push({ at: atMs, stage: 'HELD', itemId, detail: `Held unit (${item.availableUnits} left)` });
    return { ok: true, hold };
  }

  confirm(
    atMs: number,
    holdId: string,
  ): { ok: boolean; confirmedAt?: number; providerConfirmationRef?: string; reason?: string } {
    this.expireHoldsAt(atMs);
    const hold = this.holds.get(holdId);
    if (!hold) return { ok: false, reason: 'Hold not found' };
    if (hold.status !== 'HELD') return { ok: false, reason: `Hold is ${hold.status}, cannot confirm` };
    const item = this.items.get(hold.itemId);
    if (!item) return { ok: false, reason: 'Inventory item not found' };
    hold.status = 'CONFIRMED';
    this.seq += 1;
    const ref = `SIM-CONF-${item.providerRef}-${this.seq}`;
    this.events.push({ at: atMs, stage: 'CONFIRMED', itemId: hold.itemId, detail: `Confirmed ref=${ref}` });
    return { ok: true, confirmedAt: atMs, providerConfirmationRef: ref };
  }

  getAuditEvents() {
    return [...this.events];
  }
}

export async function recordProactiveTimeline(db: DrizzleDB, input: ProactiveTimelineInput) {
  const calc = computePlgPure(input);
  const timelineEvents = [
    input.earlyWarningSignalAt ? { stage: 'EARLY_WARNING_SIGNAL', at: input.earlyWarningSignalAt } : null,
    input.aiDetectedAt ? { stage: 'AI_DETECTION', at: input.aiDetectedAt } : null,
    input.inventorySearchedAt ? { stage: 'INVENTORY_SEARCHED', at: input.inventorySearchedAt } : null,
    input.availabilityVerifiedAt ? { stage: 'AVAILABILITY_VERIFIED', at: input.availabilityVerifiedAt } : null,
    input.inventoryHoldAt ? { stage: 'INVENTORY_HELD', at: input.inventoryHoldAt } : null,
    input.inventoryConfirmedAt ? { stage: 'INVENTORY_CONFIRMED', at: input.inventoryConfirmedAt } : null,
    { stage: 'OFFICIAL_DISRUPTION_ANNOUNCED', at: input.officialDisruptionAt },
    input.revalidatedBeforeExecAt ? { stage: 'REVALIDATED_BEFORE_EXECUTION', at: input.revalidatedBeforeExecAt } : null,
  ].filter(Boolean);

  const id = `plg-${nanoid(12)}`;
  const [row] = await db
    .insert(proactiveInventoryTimelines)
    .values({
      id,
      tripId: input.tripId,
      experimentRunId: input.experimentRunId ?? null,
      systemName: input.systemName,
      scenarioType: input.scenarioType,
      eligibleForPlg: calc.eligibleForPlg ? 1 : 0,
      ineligibleReason: calc.ineligibleReason,
      earlyWarningSignalAt: input.earlyWarningSignalAt ?? null,
      aiDetectedAt: input.aiDetectedAt ?? null,
      inventorySearchedAt: input.inventorySearchedAt ?? null,
      availabilityVerifiedAt: input.availabilityVerifiedAt ?? null,
      inventoryHoldAt: input.inventoryHoldAt ?? null,
      inventoryConfirmedAt: input.inventoryConfirmedAt ?? null,
      officialDisruptionAt: input.officialDisruptionAt,
      revalidatedBeforeExecAt: input.revalidatedBeforeExecAt ?? null,
      providerConfirmationRef: input.providerConfirmationRef ?? null,
      holdState: input.holdState,
      plgMinutes: calc.plgMinutes,
      reactiveBaselineMinutes: input.reactiveBaselineMinutes ?? 0,
      timelineEventsJson: JSON.stringify(timelineEvents),
      isTestScenario: input.isTestScenario === false ? 0 : 1,
      recordedAt: Date.now(),
    })
    .returning();

  return { timeline: row!, ...calc };
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. NET RECOVERY COST DELTA (NRCD)
// ═══════════════════════════════════════════════════════════════════════════════

export const EXCHANGE_RATES_TO_USD: Record<string, number> = {
  USD: 1.0,
  EUR: 1.08,
  GBP: 1.27,
  CAD: 0.73,
  AUD: 0.66,
  SGD: 0.75,
  AED: 0.2723,
  INR: 0.012,
  JPY: 0.0067,
};

export function normalizeCurrencyToUsd(amount: number, currency: string): { normalizedUsd: number; rate: number } {
  const code = (currency || 'USD').trim().toUpperCase();
  const rate = EXCHANGE_RATES_TO_USD[code];
  if (!rate) {
    throw new Error(`Unsupported currency code: ${code}`);
  }
  return {
    normalizedUsd: Number((amount * rate).toFixed(2)),
    rate,
  };
}

export function computeNrcdFormula(
  atcTotalCostUsd: number,
  reactiveManualCostUsd: number,
): { netRecoveryCostDeltaUsd: number; costSavingsPct: number | null } {
  const delta = Number((atcTotalCostUsd - reactiveManualCostUsd).toFixed(2));
  if (reactiveManualCostUsd <= 0) {
    return { netRecoveryCostDeltaUsd: delta, costSavingsPct: null };
  }
  const savingsPct = Number((((reactiveManualCostUsd - atcTotalCostUsd) / reactiveManualCostUsd) * 100).toFixed(2));
  return { netRecoveryCostDeltaUsd: delta, costSavingsPct: savingsPct };
}

export type ExpenseCategory =
  | 'FLIGHT_FARE_DIFF'
  | 'REBOOKING_FEE'
  | 'CANCELLATION_PENALTY'
  | 'HOTEL_MODIFICATION'
  | 'ADDITIONAL_ACCOMMODATION'
  | 'TRANSPORT_EXPENSE'
  | 'OTHER_PENALTY';

export async function recordRecoveryExpenseIdempotent(
  db: DrizzleDB,
  input: {
    tripId: string;
    recoveryEventId: string;
    experimentRunId?: string;
    systemName: string;
    category: ExpenseCategory;
    originalAmount: number;
    originalCurrency: string;
    costType: 'ESTIMATED' | 'SIMULATED' | 'CONFIRMED';
    providerRef?: string;
    idempotencyKey: string;
    description: string;
  },
) {
  if (!Number.isFinite(input.originalAmount) || input.originalAmount < 0) {
    throw new Error('Recovery expense amount must be a non-negative finite number');
  }
  const existing = await db
    .select()
    .from(recoveryExpenses)
    .where(eq(recoveryExpenses.idempotencyKey, input.idempotencyKey))
    .limit(1);

  if (existing.length > 0) {
    return { duplicate: true, expense: existing[0]! };
  }

  const { normalizedUsd, rate } = normalizeCurrencyToUsd(input.originalAmount, input.originalCurrency);
  const id = `exp-${nanoid(12)}`;
  const [created] = await db
    .insert(recoveryExpenses)
    .values({
      id,
      tripId: input.tripId,
      recoveryEventId: input.recoveryEventId,
      experimentRunId: input.experimentRunId ?? null,
      systemName: input.systemName,
      category: input.category,
      originalAmount: input.originalAmount,
      originalCurrency: input.originalCurrency.toUpperCase(),
      normalizedUsd,
      exchangeRateToUsd: rate,
      costType: input.costType,
      providerRef: input.providerRef ?? null,
      idempotencyKey: input.idempotencyKey,
      description: input.description,
      createdAt: Date.now(),
    })
    .returning();

  return { duplicate: false, expense: created! };
}

export async function evaluateNrcdForEvent(
  db: DrizzleDB,
  input: {
    tripId: string;
    recoveryEventId: string;
    experimentRunId?: string;
    reactiveManualCostUsd: number;
    singlePromptCostUsd?: number | null;
    ruleBasedCostUsd?: number | null;
    hasMissingCostData?: boolean;
  },
) {
  const expenses = await db
    .select()
    .from(recoveryExpenses)
    .where(eq(recoveryExpenses.recoveryEventId, input.recoveryEventId));

  const atcExpenses = expenses.filter((e) => e.systemName === 'PROPOSED_ATC');
  const atcTotalCostUsd = Number(atcExpenses.reduce((s, e) => s + e.normalizedUsd, 0).toFixed(2));
  const { netRecoveryCostDeltaUsd, costSavingsPct } = computeNrcdFormula(
    atcTotalCostUsd,
    input.reactiveManualCostUsd,
  );

  const byCategory: Record<string, number> = {};
  for (const e of atcExpenses) {
    byCategory[e.category] = Number(((byCategory[e.category] || 0) + e.normalizedUsd).toFixed(2));
  }

  const id = `nrcd-${nanoid(12)}`;
  const [row] = await db
    .insert(nrcdEvaluations)
    .values({
      id,
      tripId: input.tripId,
      recoveryEventId: input.recoveryEventId,
      experimentRunId: input.experimentRunId ?? null,
      atcTotalCostUsd,
      reactiveManualCostUsd: input.reactiveManualCostUsd,
      singlePromptCostUsd: input.singlePromptCostUsd ?? null,
      ruleBasedCostUsd: input.ruleBasedCostUsd ?? null,
      netRecoveryCostDeltaUsd,
      costSavingsPct,
      hasMissingCostData: input.hasMissingCostData || atcExpenses.length === 0 ? 1 : 0,
      breakdownJson: JSON.stringify({
        byCategory,
        expenseCount: atcExpenses.length,
        confirmedUsd: Number(
          atcExpenses.filter((e) => e.costType === 'CONFIRMED').reduce((s, e) => s + e.normalizedUsd, 0).toFixed(2),
        ),
        simulatedUsd: Number(
          atcExpenses.filter((e) => e.costType === 'SIMULATED').reduce((s, e) => s + e.normalizedUsd, 0).toFixed(2),
        ),
        estimatedUsd: Number(
          atcExpenses.filter((e) => e.costType === 'ESTIMATED').reduce((s, e) => s + e.normalizedUsd, 0).toFixed(2),
        ),
      }),
      evaluatedAt: Date.now(),
    })
    .returning();

  return { evaluation: row!, expenses: atcExpenses };
}
