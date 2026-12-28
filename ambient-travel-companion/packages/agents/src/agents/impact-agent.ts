import {
  ImpactAgentInputSchema,
  ImpactAgentOutputSchema,
  validateAgentInput,
  validateAgentOutput,
  type ValidatedImpactAgentInput,
  type ValidatedImpactAgentOutput,
} from '@atc/shared';

/**
 * Impact Agent - Meeting importance, attendee impact, meeting flexibility,
 * Impact score between 0 and 1
 *
 * The impact score quantifies how much a flight disruption affects the
 * associated meetings. Range: [0, 1], where:
 * - 0 = no impact (meeting can be easily rescheduled or is low importance)
 * - 0.5 = moderate impact (key attendees affected, some rescheduling needed)
 * - 1.0 = critical impact (executives/key attendees, non-reschedulable)
 */

const EXECUTIVE_WEIGHT = 2.0; // Executives count 2x in impact calculation
const CRITICAL_IMPORTANCE_WEIGHT = 1.5;
const HIGH_IMPORTANCE_WEIGHT = 1.2;
const MEDIUM_IMPORTANCE_WEIGHT = 1.0;
const LOW_IMPORTANCE_WEIGHT = 0.5;

const RIGID_FLEXIBILITY_PENALTY = 0.3; // Rigid meetings lose more flexibility credit
const FLEXIBLE_BONUS = 0.2; // Flexible meetings gain bonus
const SOMEWHAT_FLEXIBLE_NEUTRAL = 0.0;

/**
 * ImpactAgent - Computes impact score based on meeting importance, attendees, and flexibility
 */
export class ImpactAgent {
  /**
   * Compute the impact score based on meeting and attendee data
   */
  static async computeScore(input: ValidatedImpactAgentInput): Promise<ValidatedImpactAgentOutput> {
    const {
      meetingImportance,
      meetingFlexibility,
      attendeeList,
      meetingLeadTimeMinutes,
    } = input;

    // 1. Compute base meeting weight based on importance
    const importanceWeight = this.getImportanceWeight(meetingImportance);

    // 2. Compute attendee impact multipliers
    const weightedAttendees = attendeeList.map(attendee => {
      const executiveMultiplier = attendee.isExecutive ? EXECUTIVE_WEIGHT : 1.0;
      const importanceScore = attendee.importance; // 0 to 1

      // Impact multiplier combines executive weight and importance score
      const rawMultiplier = importanceScore * executiveMultiplier;

      // Flexibility adjustment
      const flexibilityAdjustment = this.getFlexibilityAdjustment(meetingFlexibility);

      // Final impact multiplier for this attendee
      const impactMultiplier = Math.min(1.0, rawMultiplier + flexibilityAdjustment);

      return {
        name: attendee.name,
        email: attendee.email,
        importance: attendee.importance,
        isExecutive: attendee.isExecutive,
        impactMultiplier: Math.round(impactMultiplier * 100) / 100, // 2 decimal places
      };
    });

    // 3. Compute overall meeting weight (0 to 1)
    let finalMeetingWeight: number;
    if (weightedAttendees.length > 0) {
      const maxImpact = weightedAttendees.reduce((max, a) => Math.max(max, a.impactMultiplier), 0);
      const baseMeetingWeight = Math.min(1.0, maxImpact);
      finalMeetingWeight = Math.min(1.0, baseMeetingWeight * importanceWeight);
    } else {
      // Fallback when attendee list is omitted: derive directly from importance, flexibility, and proximity
      const baseByImportance: Record<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL', number> = {
        CRITICAL: 0.95,
        HIGH: 0.80,
        MEDIUM: 0.55,
        LOW: 0.25,
      };
      let weight = baseByImportance[meetingImportance] ?? 0.4;
      if (meetingFlexibility === 'RIGID') weight = Math.min(1.0, weight + 0.1);
      else if (meetingFlexibility === 'FLEXIBLE') weight = Math.max(0, weight - 0.15);
      if (meetingLeadTimeMinutes > 0 && meetingLeadTimeMinutes < 180) {
        weight = Math.min(1.0, weight + 0.1);
      }
      finalMeetingWeight = Math.max(0, Math.min(1.0, weight));
    }

    // 4. Determine cancellation flexibility
    const cancellationFlexibility = this.getCancellationFlexibility(
      meetingFlexibility,
      finalMeetingWeight
    );

    // 5. Generate rationale
    const rationale = this.generateRationale(
      finalMeetingWeight,
      weightedAttendees,
      meetingImportance,
      meetingFlexibility
    );

    return {
      meetingWeight: Math.round(finalMeetingWeight * 100) / 100,
      attendeeList: weightedAttendees,
      cancellationFlexibility,
      rationale,
    };
  }

  /**
   * Get importance weight multiplier
   */
  private static getImportanceWeight(importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'): number {
    switch (importance) {
      case 'CRITICAL': return CRITICAL_IMPORTANCE_WEIGHT;
      case 'HIGH': return HIGH_IMPORTANCE_WEIGHT;
      case 'MEDIUM': return MEDIUM_IMPORTANCE_WEIGHT;
      case 'LOW': return LOW_IMPORTANCE_WEIGHT;
      default: return MEDIUM_IMPORTANCE_WEIGHT;
    }
  }

  /**
   * Get flexibility adjustment based on flexibility enum
   */
  private static getFlexibilityAdjustment(flexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE'): number {
    switch (flexibility) {
      case 'FLEXIBLE': return FLEXIBLE_BONUS;
      case 'SOMEWHAT_FLEXIBLE': return SOMEWHAT_FLEXIBLE_NEUTRAL;
      case 'RIGID': return -RIGID_FLEXIBILITY_PENALTY;
      default: return SOMEWHAT_FLEXIBLE_NEUTRAL;
    }
  }

  /**
   * Get cancellation flexibility string
   */
  private static getCancellationFlexibility(
    flexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE',
    meetingWeight: number
  ): string {
    // If meeting weight is very high, flexibility matters less (harder to cancel)
    const adjustedFlexibility = meetingWeight > 0.7
      ? 'LIMITED_CANCELLATION'
      : flexibility;

    switch (adjustedFlexibility) {
      case 'FLEXIBLE': return 'Full cancellation refund available';
      case 'SOMEWHAT_FLEXIBLE': return 'Partial refund or reschedule options';
      case 'RIGID':
      case 'LIMITED_CANCELLATION': return 'Non-refundable, reschedule only';
      default: return 'Reschedule options available';
    }
  }

  /**
   * Generate human-readable rationale
   */
  private static generateRationale(
    meetingWeight: number,
    attendeeList: Array<{
      name: string;
      email: string;
      importance: number;
      isExecutive: boolean;
      impactMultiplier: number;
    }>,
    meetingImportance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    meetingFlexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE'
  ): string {
    const parts: string[] = [];

    parts.push(
      `Meeting importance: ${meetingImportance} (weight factor: ${this.getImportanceWeight(meetingImportance)}x)`
    );

    parts.push(
      `Meeting flexibility: ${meetingFlexibility}`
    );

    // Top impact attendees
    const execAttendees = attendeeList.filter(a => a.isExecutive);
    if (execAttendees.length > 0) {
      const execNames = execAttendees.map(a => a.name).join(', ');
      parts.push(`Executive attendees: ${execNames}`);
    }

    const highImpactAttendees = attendeeList.filter(a => a.impactMultiplier > 0.7);
    if (highImpactAttendees.length > 0) {
      const highNames = highImpactAttendees.map(a => `${a.name} (impact ${a.impactMultiplier})`).join(', ');
      parts.push(`High-impact attendees: ${highNames}`);
    }

    parts.push(
      `Overall meeting weight: ${(meetingWeight * 100).toFixed(1)}%`
    );

    const flexibilityDesc = this.getCancellationFlexibility(
      meetingFlexibility,
      meetingWeight
    );
    parts.push(`Cancellation: ${flexibilityDesc}`);

    return parts.join('. ');
  }

  /**
   * Main entry point for the Impact Agent
   */
  static async run(input: unknown): Promise<ValidatedImpactAgentOutput> {
    const validatedInput = validateAgentInput(ImpactAgentInputSchema, input);
    const output = await this.computeScore(validatedInput);
    return validateAgentOutput(ImpactAgentOutputSchema, output);
  }
}
