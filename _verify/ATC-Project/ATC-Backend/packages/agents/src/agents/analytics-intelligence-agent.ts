import { z } from 'zod';

export const AnalyticsIntelligenceInputSchema = z.object({
  flights: z.array(
    z.object({
      airline: z.string(),
      departureAirport: z.string(),
      arrivalAirport: z.string(),
      delayMinutes: z.number().nonnegative(),
      status: z.string(),
    })
  ),
  decisions: z
    .array(
      z.object({
        action: z.string(),
        pArriveByDeadline: z.number().min(0).max(1).nullable().optional(),
      })
    )
    .default([]),
});

export const AnalyticsIntelligenceOutputSchema = z.object({
  totalFlights: z.number().int().nonnegative(),
  disruptedFlights: z.number().int().nonnegative(),
  disruptionRate: z.number().min(0).max(1),
  averageDelayMinutes: z.number().nonnegative(),
  p95DelayMinutes: z.number().nonnegative(),
  topDelayedAirline: z.string().nullable(),
  topDisruptedAirport: z.string().nullable(),
  policyBreakdown: z.record(z.number().int().nonnegative()),
  insights: z.array(z.string()),
});

export type AnalyticsIntelligenceInput = z.infer<typeof AnalyticsIntelligenceInputSchema>;
export type AnalyticsIntelligenceOutput = z.infer<typeof AnalyticsIntelligenceOutputSchema>;

/** Agent 8: Aggregates flight disruptions, airline/airport hotspots, and decision policy telemetry. */
export class AnalyticsIntelligenceAgent {
  static async run(rawInput: AnalyticsIntelligenceInput): Promise<AnalyticsIntelligenceOutput> {
    const input = AnalyticsIntelligenceInputSchema.parse(rawInput);

    const total = input.flights.length;
    const delayed = input.flights.filter((f) => f.delayMinutes >= 15 || f.status === 'CANCELLED');
    const delaysSorted = input.flights.map((f) => f.delayMinutes).sort((a, b) => a - b);
    const avgDelay =
      total > 0 ? delaysSorted.reduce((s, d) => s + d, 0) / total : 0;
    const p95Delay =
      total > 0 ? delaysSorted[Math.min(total - 1, Math.floor(0.95 * (total - 1)))]! : 0;

    const airlineStats = new Map<string, { sum: number; count: number }>();
    const airportStats = new Map<string, number>();

    for (const f of input.flights) {
      const a = airlineStats.get(f.airline) ?? { sum: 0, count: 0 };
      a.sum += f.delayMinutes;
      a.count += 1;
      airlineStats.set(f.airline, a);

      if (f.delayMinutes >= 15 || f.status === 'CANCELLED') {
        airportStats.set(f.departureAirport, (airportStats.get(f.departureAirport) ?? 0) + 1);
      }
    }

    const topAirline =
      [...airlineStats.entries()].sort((x, y) => y[1].sum / y[1].count - x[1].sum / x[1].count)[0]?.[0] ?? null;
    const topAirport =
      [...airportStats.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null;

    const policyBreakdown: Record<string, number> = {};
    for (const d of input.decisions) {
      policyBreakdown[d.action] = (policyBreakdown[d.action] ?? 0) + 1;
    }

    const disruptionRate = total > 0 ? delayed.length / total : 0;
    const insights: string[] = [];
    if (total === 0) {
      insights.push('No flight records available yet for disruption trend analysis.');
    } else {
      insights.push(
        `Disruption rate is ${(disruptionRate * 100).toFixed(1)}% across ${total} tracked leg(s), average delay ${avgDelay.toFixed(1)}m (p95 ${p95Delay}m).`
      );
      if (topAirline) insights.push(`Highest mean delay carrier: ${topAirline}.`);
      if (topAirport) insights.push(`Primary departure disruption hub: ${topAirport}.`);
    }

    return AnalyticsIntelligenceOutputSchema.parse({
      totalFlights: total,
      disruptedFlights: delayed.length,
      disruptionRate: Number(disruptionRate.toFixed(4)),
      averageDelayMinutes: Number(avgDelay.toFixed(2)),
      p95DelayMinutes: Number(p95Delay.toFixed(2)),
      topDelayedAirline: topAirline,
      topDisruptedAirport: topAirport,
      policyBreakdown,
      insights,
    });
  }
}
