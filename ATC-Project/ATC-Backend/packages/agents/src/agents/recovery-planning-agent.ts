import { z } from 'zod';

export const RecoveryPlanningInputSchema = z.object({
  tripId: z.string().min(1),
  origin: z.string().length(3),
  destination: z.string().length(3),
  delayMinutes: z.number().nonnegative(),
  pArriveByDeadline: z.number().min(0).max(1),
  meetingWeight: z.number().min(0).max(1),
  hasConnectionRisk: z.boolean().default(false),
  hasHotelReservation: z.boolean().default(false),
  candidateFlights: z
    .array(
      z.object({
        id: z.string(),
        flightNumber: z.string(),
        airline: z.string(),
        costDeltaUsd: z.number(),
        pArriveOnTime: z.number().min(0).max(1),
        estimatedTimeSavedMin: z.number(),
      })
    )
    .default([]),
});

export const RecoveryOptionSchema = z.object({
  id: z.string(),
  type: z.enum(['REBOOK_FLIGHT', 'RESCHEDULE_MEETING', 'VIP_GROUND_AND_HOTEL', 'VIP_TARMAC_TRANSFER']),
  description: z.string(),
  costDeltaUsd: z.number(),
  projectedPArrive: z.number().min(0).max(1),
  utilityScore: z.number().min(0).max(1),
  requiresHumanApproval: z.boolean(),
});

export const RecoveryPlanningOutputSchema = z.object({
  tripId: z.string(),
  recommendedOptionId: z.string(),
  options: z.array(RecoveryOptionSchema).min(1),
  estimatedRecoveryCostUsd: z.number(),
  requiresQuorum: z.number().int().min(1),
  rationale: z.string(),
});

export type RecoveryPlanningInput = z.infer<typeof RecoveryPlanningInputSchema>;
export type RecoveryPlanningOutput = z.infer<typeof RecoveryPlanningOutputSchema>;

/** Agent 6: Evaluates flight alternatives, calendar shifts, hotel late check-in, and ground transport trade-offs. */
export class RecoveryPlanningAgent {
  static async run(rawInput: RecoveryPlanningInput): Promise<RecoveryPlanningOutput> {
    const input = RecoveryPlanningInputSchema.parse(rawInput);

    const options: z.infer<typeof RecoveryOptionSchema>[] = [];
    const bestAlt = [...input.candidateFlights].sort((a, b) => b.pArriveOnTime - a.pArriveOnTime)[0];

    if (bestAlt) {
      const costPenalty = Math.min(0.25, Math.max(0, bestAlt.costDeltaUsd / 2000));
      const utility = Math.max(0, Math.min(1, bestAlt.pArriveOnTime * 0.85 + 0.15 - costPenalty));
      options.push({
        id: `opt-${bestAlt.id}`,
        type: 'REBOOK_FLIGHT',
        description: `Rebook onto ${bestAlt.flightNumber} (${bestAlt.airline}, ${input.origin}→${input.destination})`,
        costDeltaUsd: bestAlt.costDeltaUsd,
        projectedPArrive: Number(bestAlt.pArriveOnTime.toFixed(4)),
        utilityScore: Number(utility.toFixed(4)),
        requiresHumanApproval: true,
      });
    } else {
      options.push({
        id: 'opt-rebook-direct',
        type: 'REBOOK_FLIGHT',
        description: `Rebook earliest direct flight ${input.origin}→${input.destination}`,
        costDeltaUsd: 420,
        projectedPArrive: Number(Math.min(0.95, input.pArriveByDeadline + 0.35).toFixed(4)),
        utilityScore: 0.84,
        requiresHumanApproval: true,
      });
    }

    if (input.hasConnectionRisk) {
      options.push({
        id: 'opt-tarmac-transfer',
        type: 'VIP_TARMAC_TRANSFER',
        description: 'Dispatch expedited tarmac transfer to protect tight hub connection',
        costDeltaUsd: 290,
        projectedPArrive: Number(Math.min(0.85, input.pArriveByDeadline + 0.2).toFixed(4)),
        utilityScore: 0.68,
        requiresHumanApproval: true,
      });
    }

    options.push({
      id: 'opt-reschedule-meeting',
      type: 'RESCHEDULE_MEETING',
      description: `Propose +${Math.max(60, input.delayMinutes)}m meeting shift & send attendee update`,
      costDeltaUsd: 0,
      projectedPArrive: Number(Math.min(0.92, input.pArriveByDeadline + 0.3).toFixed(4)),
      utilityScore: Number((0.88 - input.meetingWeight * 0.35).toFixed(4)),
      requiresHumanApproval: true,
    });

    if (input.hasHotelReservation || input.delayMinutes >= 90) {
      options.push({
        id: 'opt-vip-ground',
        type: 'VIP_GROUND_AND_HOTEL',
        description: 'Confirm hotel late check-in and pre-stage priority airport ride-hail',
        costDeltaUsd: 145,
        projectedPArrive: Number(Math.min(0.82, input.pArriveByDeadline + 0.12).toFixed(4)),
        utilityScore: 0.62,
        requiresHumanApproval: true,
      });
    }

    const sorted = [...options].sort((a, b) => b.utilityScore - a.utilityScore);
    const best = sorted[0]!;
    const quorum = input.meetingWeight >= 0.9 && best.costDeltaUsd > 500 ? 2 : 1;

    return RecoveryPlanningOutputSchema.parse({
      tripId: input.tripId,
      recommendedOptionId: best.id,
      options: sorted,
      estimatedRecoveryCostUsd: best.costDeltaUsd,
      requiresQuorum: quorum,
      rationale: `Selected ${best.type} (utility=${best.utilityScore}, P(arrive)=${Math.round(best.projectedPArrive * 100)}%, delta=$${best.costDeltaUsd}) for ${input.delayMinutes}m delay.`,
    });
  }
}
