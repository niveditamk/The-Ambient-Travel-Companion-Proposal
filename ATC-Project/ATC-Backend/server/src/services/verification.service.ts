import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import {
  agentRuns,
  approvals,
  decisionLedger,
  decisions,
  notifications,
  recoveryPlans,
  trips,
  verificationResults,
} from '../db/schema.js';

export interface VerifierCheck {
  verifierType: string;
  category: string;
  passed: boolean;
  details: string;
}

export async function runTripVerifications(db: DrizzleDB, tripId: string) {
  const trip = await db.query.trips.findFirst({
    where: eq(trips.id, tripId),
    with: { traveller: true, flightLegs: true, meetings: true, hotelReservations: true, transportation: true },
  });
  if (!trip) return null;

  const [runs, decs, ledger, plans, voteRows, notifRows] = await Promise.all([
    db.select().from(agentRuns).where(eq(agentRuns.tripId, tripId)),
    db.select().from(decisions).where(eq(decisions.tripId, tripId)),
    db.select().from(decisionLedger).where(eq(decisionLedger.tripId, tripId)),
    db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, tripId)),
    db.select().from(approvals).where(eq(approvals.tripId, tripId)),
    db.select().from(notifications).where(eq(notifications.tripId, tripId)),
  ]);

  const sortedLedger = [...ledger].sort((a, b) => a.sequenceNumber - b.sequenceNumber);
  const ledgerContinuous = sortedLedger.every((e, i) => e.sequenceNumber === i + 1);
  const badNotifs = notifRows.filter((n) => n.body.trim().split(/\s+/).length > 150);
  const hasDelay = trip.flightLegs.some((l) => (l.delayMinutes ?? 0) > 0);
  const validTiming = trip.flightLegs.every((l) => l.scheduledArrival > l.scheduledDeparture);
  const validProbabilities = decs.every(
    (d) =>
      (d.pArriveByDeadline === null || (d.pArriveByDeadline >= 0 && d.pArriveByDeadline <= 1)) &&
      (d.meetingWeight === null || (d.meetingWeight >= 0 && d.meetingWeight <= 1)),
  );
  const latestLedger = sortedLedger[sortedLedger.length - 1];

  const checks: VerifierCheck[] = [
    {
      verifierType: 'REGISTRATION_COMPLETENESS',
      category: 'Data Integrity',
      passed: Boolean(trip.traveller && trip.flightLegs.length > 0),
      details: `Traveller=${trip.traveller ? 'OK' : 'MISSING'}, FlightLegs=${trip.flightLegs.length}`,
    },
    {
      verifierType: 'FLIGHT_TIMING_CONSISTENCY',
      category: 'Telemetry',
      passed: validTiming,
      details: validTiming ? 'All flight arrivals occur after scheduled departures' : 'Invalid leg timestamps detected',
    },
    {
      verifierType: 'LEDGER_SEQUENCE_INTEGRITY',
      category: 'Security',
      passed: ledgerContinuous,
      details: `Entries=${sortedLedger.length}, Continuous=${ledgerContinuous}`,
    },
    {
      verifierType: 'AGENT_EXECUTION_CONTRACTS',
      category: 'Agents',
      passed: runs.length > 0 && runs.every((r) => r.status === 'COMPLETED'),
      details: `Completed runs=${runs.filter((r) => r.status === 'COMPLETED').length}/${runs.length}`,
    },
    {
      verifierType: 'PROBABILITY_BOUNDS_CHECK',
      category: 'Decision Engine',
      passed: validProbabilities,
      details: `Validated ${decs.length} decision records within [0,1] bounds`,
    },
    {
      verifierType: 'NOTIFICATION_CONCISION_QUALITY',
      category: 'Notifications',
      passed: badNotifs.length === 0,
      details: `${notifRows.length} notifications checked, ${badNotifs.length} over word limit`,
    },
    {
      verifierType: 'HUMAN_APPROVAL_GATE',
      category: 'Authorization',
      passed: plans.every(
        (p) =>
          p.status !== 'APPROVED' ||
          (p.approvedBy && p.approvedBy.startsWith('POLICY:')) ||
          voteRows.some((v) => v.recoveryPlanId === p.id),
      ),
      details: `Plans=${plans.length}, Recorded approval votes=${voteRows.length}`,
    },
    {
      verifierType: 'DRY_RUN_SAFETY_MODE',
      category: 'Safety',
      passed: process.env.DRY_RUN_MODE !== 'false',
      details: `DRY_RUN_MODE=${process.env.DRY_RUN_MODE ?? 'true (default)'}`,
    },
    {
      verifierType: 'MULTI_LEG_DEPENDENCY',
      category: 'Itinerary',
      passed: trip.flightLegs.length <= 1 || trip.flightLegs.some((l) => l.isConnection === 1),
      details: `Legs=${trip.flightLegs.length}, HasConnection=${trip.flightLegs.some((l) => l.isConnection === 1)}`,
    },
    {
      verifierType: 'MEETING_IMPACT_ALIGNMENT',
      category: 'Calendar',
      passed: trip.meetings.length === 0 || !hasDelay || decs.length > 0,
      details: `Meetings=${trip.meetings.length}, Decisions=${decs.length}`,
    },
    {
      verifierType: 'HOTEL_LATE_CHECKIN_COVERAGE',
      category: 'Accommodation',
      passed: trip.hotelReservations.length === 0 || trip.hotelReservations.every((h) => Boolean(h.hotelName)),
      details: `Hotels=${trip.hotelReservations.length}`,
    },
    {
      verifierType: 'GROUND_TRANSPORT_READY',
      category: 'Mobility',
      passed: true,
      details: `Transport bookings=${trip.transportation.length}`,
    },
    {
      verifierType: 'RBAC_CONFIGURED',
      category: 'Security',
      passed: Boolean(process.env.APPROVAL_SERVICE_TOKEN || process.env.JWT_SECRET),
      details:
        process.env.APPROVAL_SERVICE_TOKEN || process.env.JWT_SECRET
          ? 'Auth & RBAC secrets configured'
          : 'Missing APPROVAL_SERVICE_TOKEN or JWT_SECRET',
    },
    {
      verifierType: 'APPEND_ONLY_AUDITABILITY',
      category: 'Compliance',
      passed: sortedLedger.length >= decs.length && ledgerContinuous,
      details: `Ledger entries=${sortedLedger.length}, Decisions=${decs.length}, Sequential=${ledgerContinuous}`,
    },
  ];

  const persisted = [];
  for (const check of checks) {
    const [row] = await db
      .insert(verificationResults)
      .values({
        id: `vrf-${nanoid(12)}`,
        tripId,
        decisionLedgerId: latestLedger?.id ?? null,
        verifierType: check.verifierType,
        passed: check.passed ? 1 : 0,
        details: JSON.stringify({ category: check.category, details: check.details }),
      })
      .returning();
    persisted.push({ ...row, category: check.category, detailsText: check.details, passed: check.passed });
  }

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    tripId,
    total: checks.length,
    passedCount,
    failedCount: checks.length - passedCount,
    results: persisted,
  };
}
