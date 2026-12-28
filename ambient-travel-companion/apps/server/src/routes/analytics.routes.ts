import type { FastifyInstance } from 'fastify';
import { AnalyticsIntelligenceAgent } from '@atc/agents';
import { ADMIN_PORTAL_ROLES, authenticateRequest } from '../middleware/auth.js';
import {
  flightLegs,
  decisions,
  recoveryPlans,
  notifications,
  verificationResults,
  trips,
} from '../db/schema.js';

export async function analyticsRoutes(app: FastifyInstance) {
  // GET /api/analytics/overview - Live database + Agent 8 operational analytics (no hardcoded stats)
  app.get('/overview', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const [allTrips, allFlights, allDecisions, allRecoveryPlans, allNotifications, allVerifications] =
      await Promise.all([
        app.db.select().from(trips),
        app.db.select().from(flightLegs),
        app.db.select().from(decisions),
        app.db.select().from(recoveryPlans),
        app.db.select().from(notifications),
        app.db.select().from(verificationResults),
      ]);

    const agentSummary = await AnalyticsIntelligenceAgent.run({
      flights: allFlights.map((f) => ({
        airline: f.airline || 'Unknown',
        departureAirport: f.departureAirport,
        arrivalAirport: f.arrivalAirport,
        delayMinutes: Number(f.delayMinutes ?? 0),
        status: f.status || 'SCHEDULED',
      })),
      decisions: allDecisions.map((d) => ({
        action: d.action,
        pArriveByDeadline: d.pArriveByDeadline,
      })),
    });

    // Delay distribution buckets from real flightLegs rows
    const delayBuckets = [
      { label: '0-14m (On Time)', count: 0 },
      { label: '15-44m (Minor)', count: 0 },
      { label: '45-89m (Moderate)', count: 0 },
      { label: '90m+ (Severe)', count: 0 },
    ];
    for (const f of allFlights) {
      const d = Number(f.delayMinutes ?? 0);
      if (d < 15) delayBuckets[0]!.count += 1;
      else if (d < 45) delayBuckets[1]!.count += 1;
      else if (d < 90) delayBuckets[2]!.count += 1;
      else delayBuckets[3]!.count += 1;
    }

    // Airline delay aggregation
    const airlineMap = new Map<string, { airline: string; flights: number; delayedFlights: number; totalDelay: number }>();
    for (const f of allFlights) {
      const key = f.airline || 'Unknown';
      const entry = airlineMap.get(key) ?? { airline: key, flights: 0, delayedFlights: 0, totalDelay: 0 };
      const d = Number(f.delayMinutes ?? 0);
      entry.flights += 1;
      if (d >= 15 || f.status === 'CANCELLED') entry.delayedFlights += 1;
      entry.totalDelay += d;
      airlineMap.set(key, entry);
    }
    const airlineComparison = [...airlineMap.values()]
      .map((a) => ({
        airline: a.airline,
        flights: a.flights,
        delayedFlights: a.delayedFlights,
        avgDelayMinutes: Number((a.totalDelay / Math.max(1, a.flights)).toFixed(1)),
      }))
      .sort((a, b) => b.avgDelayMinutes - a.avgDelayMinutes);

    // Airport disruption hotspot aggregation
    const airportMap = new Map<string, { airport: string; departures: number; disrupted: number; totalDelay: number }>();
    for (const f of allFlights) {
      const entry = airportMap.get(f.departureAirport) ?? {
        airport: f.departureAirport,
        departures: 0,
        disrupted: 0,
        totalDelay: 0,
      };
      const d = Number(f.delayMinutes ?? 0);
      entry.departures += 1;
      if (d >= 15 || f.status === 'CANCELLED') entry.disrupted += 1;
      entry.totalDelay += d;
      airportMap.set(f.departureAirport, entry);
    }
    const airportDisruptions = [...airportMap.values()]
      .map((a) => ({
        airport: a.airport,
        departures: a.departures,
        disrupted: a.disrupted,
        avgDelayMinutes: Number((a.totalDelay / Math.max(1, a.departures)).toFixed(1)),
      }))
      .sort((a, b) => b.disrupted - a.disrupted || b.avgDelayMinutes - a.avgDelayMinutes);

    // Recovery & verifier operational telemetry
    const recoveryStats = {
      totalPlans: allRecoveryPlans.length,
      approved: allRecoveryPlans.filter((p) => p.status === 'APPROVED').length,
      executed: allRecoveryPlans.filter((p) => p.status === 'EXECUTED').length,
      rejected: allRecoveryPlans.filter((p) => p.status === 'REJECTED').length,
      proposed: allRecoveryPlans.filter((p) => p.status === 'PROPOSED').length,
    };

    const verifierStats = {
      totalChecks: allVerifications.length,
      passed: allVerifications.filter((v) => Number(v.passed) === 1).length,
      failed: allVerifications.filter((v) => Number(v.passed) === 0).length,
    };

    const notificationStats = {
      total: allNotifications.length,
      sent: allNotifications.filter((n) => n.status === 'SENT').length,
    };

    return {
      success: true,
      data: {
        dataOrigin: 'sqlite_live_database',
        generatedAt: Date.now(),
        totals: {
          trips: allTrips.length,
          flights: allFlights.length,
          decisions: allDecisions.length,
          notificationsSent: notificationStats.sent,
          notificationsTotal: notificationStats.total,
        },
        agentIntelligence: agentSummary,
        delayBuckets,
        airlineComparison,
        airportDisruptions,
        recoveryStats,
        verifierStats,
      },
    };
  });
}
