import { z } from 'zod';

export const NotificationNegotiationInputSchema = z.object({
  tripId: z.string().min(1),
  travellerName: z.string().min(1),
  flightNumber: z.string().min(1),
  route: z.string().min(1),
  delayMinutes: z.number().nonnegative(),
  estimatedArrivalIso: z.string().min(1),
  audience: z.enum(['traveller', 'meeting_attendees', 'recovery_proposal', 'heads_up']),
  meetingTitle: z.string().optional(),
  meetingFlexibility: z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']).default('SOMEWHAT_FLEXIBLE'),
  recommendedAction: z.string().min(1),
});

export const NotificationNegotiationOutputSchema = z.object({
  tripId: z.string(),
  subject: z.string(),
  body: z.string(),
  wordCount: z.number().int().nonnegative(),
  proposeMeetingShiftMinutes: z.number().int().nonnegative().nullable(),
  rewardScore: z.object({
    correctness: z.number().min(0).max(1),
    tone: z.number().min(0).max(1),
    concise: z.number().min(0).max(1),
    combined: z.number().min(0).max(1),
  }),
});

export type NotificationNegotiationInput = z.infer<typeof NotificationNegotiationInputSchema>;
export type NotificationNegotiationOutput = z.infer<typeof NotificationNegotiationOutputSchema>;

/** Agent 7: Drafts <=120-word plain-language communications and calendar shift proposals with reward scoring. */
export class NotificationNegotiationAgent {
  static async run(rawInput: NotificationNegotiationInput): Promise<NotificationNegotiationOutput> {
    const input = NotificationNegotiationInputSchema.parse(rawInput);

    const arrivalShort = input.estimatedArrivalIso.slice(11, 16) || input.estimatedArrivalIso;
    const shiftMin =
      input.meetingTitle && input.delayMinutes >= 45 && input.meetingFlexibility !== 'RIGID'
        ? Math.min(180, Math.ceil((input.delayMinutes + 15) / 15) * 15)
        : null;

    let subject: string;
    let body: string;

    if (input.audience === 'meeting_attendees') {
      subject = `Schedule Advisory: ${input.meetingTitle || input.route}`;
      body = shiftMin
        ? `Hello team, ${input.travellerName}'s flight ${input.flightNumber} (${input.route}) has a ${input.delayMinutes}-minute delay, estimating arrival at ${arrivalShort} UTC. We propose shifting "${input.meetingTitle}" by ${shiftMin} minutes. Recommended action: ${input.recommendedAction}. Please confirm availability.`
        : `Hello team, ${input.travellerName}'s flight ${input.flightNumber} (${input.route}) is delayed ${input.delayMinutes} minutes with arrival at ${arrivalShort} UTC ahead of "${input.meetingTitle || 'scheduled meeting'}". Recommended step: ${input.recommendedAction}.`;
    } else if (input.audience === 'recovery_proposal') {
      subject = `Approval Needed: Recovery Plan for ${input.flightNumber}`;
      body = `Executive Alert for ${input.travellerName}: Flight ${input.flightNumber} (${input.route}) is delayed ${input.delayMinutes} minutes (arrival ${arrivalShort} UTC). Next step: ${input.recommendedAction}. Please approve or reject in the Approval Center within 10 minutes.`;
    } else {
      subject = `Flight Update: ${input.flightNumber} (+${input.delayMinutes}m)`;
      body = `Hi ${input.travellerName}, flight ${input.flightNumber} (${input.route}) is currently delayed ${input.delayMinutes} minutes with expected arrival at ${arrivalShort} UTC. Recommended action: ${input.recommendedAction}. We will keep monitoring automatically.`;
    }

    const words = body.trim().split(/\s+/).filter(Boolean);
    const lower = body.toLowerCase();
    const facts = [
      lower.includes(String(input.delayMinutes)),
      lower.includes(arrivalShort.toLowerCase()),
      lower.includes(input.flightNumber.toLowerCase()),
    ];
    const correctness = facts.filter(Boolean).length / facts.length;
    const jargon = ['parrive', 'risk_multiplier', 'decision_ledger', 'p_make_next_leg'].filter((t) =>
      lower.includes(t)
    ).length;
    const tone = Math.max(0, Math.min(1, 1 - jargon * 0.25));
    const concise = words.length <= 120 ? 1 : Math.max(0, 1 - (words.length - 120) / 50);
    const combined = Number((0.5 * correctness + 0.3 * tone + 0.2 * concise).toFixed(4));

    return NotificationNegotiationOutputSchema.parse({
      tripId: input.tripId,
      subject,
      body,
      wordCount: words.length,
      proposeMeetingShiftMinutes: shiftMin,
      rewardScore: {
        correctness: Number(correctness.toFixed(4)),
        tone: Number(tone.toFixed(4)),
        concise: Number(concise.toFixed(4)),
        combined,
      },
    });
  }
}
