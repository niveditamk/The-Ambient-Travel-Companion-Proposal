import {
  ConnectionAgentInputSchema,
  ConnectionAgentOutputSchema,
  validateAgentInput,
  validateAgentOutput,
  type ValidatedConnectionAgentInput,
  type ValidatedConnectionAgentOutput,
} from '@atc/shared';

/**
 * Connection Agent - Minimum connection time, connecting flight feasibility,
 * P(make next leg), missed connection detection
 *
 * The connection probability quantifies the likelihood of making a connecting
 * flight. Range: [0, 1], where:
 * - > 0.70 = likely to make connection
 * - 0.40 - 0.70 = marginal connection
 * - < 0.40 = likely to miss connection
 *
 * P(make next leg) is the primary output, representing the probability
 * that the passenger will successfully connect to their next flight.
 */

const MINIMUM_CONNECTION_TIMES: Record<string, number> = {
  'domestic-short': 30,   // 30 min domestic minimum
  'domestic-standard': 45, // 45 min standard domestic
  'domestic-long': 60,     // 60 min long domestic
  'international-short': 60,   // 60 min international minimum
  'international-standard': 90, // 90 min standard international
  'international-long': 120,   // 120 min long international
};

const TRANSFER_PENALTIES: Record<string, number> = {
  'none': 1.0,
  'walk': 0.95,
  'train': 0.90,
  'shuttle': 0.85,
  'bus': 0.80,
};

const BOARDING_CUTOFF_FACTOR = 0.15; // Boarding cutoff is ~15% before departure
const IMMIGRATION_FACTOR = 0.25; // Additional time for international immigration

/**
 * ConnectionAgent - Computes connection feasibility and probability
 */
export class ConnectionAgent {
  /**
   * Compute connection probability and risk assessment
   */
  static async computeConnection(input: ValidatedConnectionAgentInput): Promise<ValidatedConnectionAgentOutput> {
    const {
      arrivalDistribution,
      airportMinConnectionTime,
      terminalTransferMinutes,
      boardingCutoffMinutes,
      nextDepartureTime,
      requiresImmigration,
    } = input;

    // 1. Determine the minimum connection time requirement
    const connectionType = requiresImmigration ? 'international' : 'domestic';
    const baseMinConnection = this.getBaseMinConnectionTime(connectionType, airportMinConnectionTime);

    // 2. Compute total transfer time
    const totalTransferTime = terminalTransferMinutes;

    // 3. Compute boardding cutoff relative to next departure
    // Boarding typically starts 30-45 minutes before departure
    const boardingStartMinutes = boardingCutoffMinutes || 
      Math.max(30, Math.round((new Date(nextDepartureTime).getTime() - new Date().getTime()) / 60000) * 0.8);

    // 4. Compute the effective available time
    const availableTime = Math.max(0, boardingStartMinutes - totalTransferTime);

    // 5. Compute P(make next leg) using a logistic-like function
    // The probability decreases as the gap between available time and minimum required narrows
    const timeBuffer = availableTime - baseMinConnection;

    // Logistic function: P = 1 / (1 + e^(-k * buffer))
    // k controls the steepness of the transition
    const k = 0.1; // transition steepness per minute
    const pMakeNextLeg = 1 / (1 + Math.exp(-k * timeBuffer));

    // 6. Apply penalties for immigration and transfer mode
    let immigrationPenalty = 1.0;
    if (requiresImmigration) {
      immigrationPenalty = 1 - IMMIGRATION_FACTOR; // 25% penalty for immigration
    }

    // 7. Adjust probability based on adjustments
    const adjustedP = Math.min(1.0, pMakeNextLeg / immigrationPenalty);

    // 8. Determine connection risk level
    const connectionRisk = this.getConnectionRisk(adjustedP);

    // 9. Compute required buffer minutes
    const requiredBufferMinutes = this.computeRequiredBuffer(
      availableTime,
      baseMinConnection,
      requiresImmigration
    );

    // 10. Generate recommendation
    const recommendation = this.getRecommendation(adjustedP, connectionRisk);

    // 11. Generate rationale
    const rationale = this.generateRationale(
      adjustedP,
      baseMinConnection,
      availableTime,
      totalTransferTime,
      connectionRisk,
      recommendation
    );

    return {
      pMakeNextLeg: Math.round(adjustedP * 100) / 100, // 2 decimal places
      connectionRisk,
      requiredBufferMinutes,
      recommendation,
      rationale,
    };
  }

  /**
   * Get base minimum connection time based on type and airport setting
   */
  private static getBaseMinConnectionTime(
    connectionType: 'international' | 'domestic',
    airportMinConnectionTime?: number
  ): number {
    if (airportMinConnectionTime && airportMinConnectionTime > 0) {
      return airportMinConnectionTime;
    }

    const key = connectionType === 'international'
      ? 'international-standard' : 'domestic-standard';

    return MINIMUM_CONNECTION_TIMES[key] || 45;
  }

  /**
   * Get connection risk level
   */
  private static getConnectionRisk(
    pMakeNextLeg: number,
  ): ValidatedConnectionAgentOutput['connectionRisk'] {
    if (pMakeNextLeg >= 0.70) return 'LOW';
    if (pMakeNextLeg >= 0.40) return 'MARGINAL';
    return 'HIGH';
  }

  /**
   * Compute required buffer minutes
   */
  private static computeRequiredBuffer(
    availableTime: number,
    baseMinConnection: number,
    requiresImmigration: boolean
  ): number {
    const minimumBuffer = baseMinConnection - availableTime;
    if (minimumBuffer <= 0) return 0;

    let buffer = minimumBuffer;

    // Add immigration buffer
    if (requiresImmigration) {
      buffer += 30; // 30 min immigration buffer
    }

    // Add some safety margin
    buffer += 15;

    return Math.max(0, buffer);
  }

  /**
   * Get connection recommendation
   */
  private static getRecommendation(
    pMakeNextLeg: number,
    connectionRisk: string
  ): string {
    if (pMakeNextLeg >= 0.70) {
      return 'Proceed with connection - risk low';
    }
    if (pMakeNextLeg >= 0.40) {
      return 'Monitor closely; consider alternative flights if delay exceeds 30 min';
    }
    return 'Recommended: rebook on later flight to avoid missed connection';
  }

  /**
   * Generate human-readable rationale
   */
  private static generateRationale(
    pMakeNextLeg: number,
    baseMinConnection: number,
    availableTime: number,
    transferTime: number,
    connectionRisk: string,
    recommendation: string
  ): string {
    const parts: string[] = [];

    parts.push(
      `Connection probability: P(make next leg) = ${(pMakeNextLeg * 100).toFixed(1)}%`
    );

    parts.push(
      `Minimum connection time: ${baseMinConnection} minutes`
    );

    parts.push(
      `Available time after transfer: ${Math.round(availableTime)} minutes`
    );

    parts.push(
      `Transfer time: ${Math.round(transferTime)} minutes`
    );

    parts.push(
      `Risk level: ${connectionRisk}`
    );

    parts.push(
      `Recommendation: ${recommendation}`
    );

    return parts.join('. ');
  }

  /**
   * Main entry point for the Connection Agent
   */
  static async run(input: unknown): Promise<ValidatedConnectionAgentOutput> {
    const validatedInput = validateAgentInput(ConnectionAgentInputSchema, input);
    const output = await this.computeConnection(validatedInput);
    return validateAgentOutput(ConnectionAgentOutputSchema, output);
  }
}
