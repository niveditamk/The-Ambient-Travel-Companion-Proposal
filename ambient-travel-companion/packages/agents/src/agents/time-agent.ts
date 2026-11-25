import {
  TimeAgentInputSchema,
  TimeAgentOutputSchema,
  validateAgentInput,
  validateAgentOutput,
  type ValidatedTimeAgentInput,
  type ValidatedTimeAgentOutput,
} from '@atc/shared';

/**
 * Time Agent - Log-normal arrival prediction
 * 
 * Predicts arrival time distribution using a log-normal distribution.
 * Computes P(arrive on time), P10, P50, P90 estimates.
 *
 * The log-normal distribution is appropriate because:
 * - Arrival times are positive-valued
 * - Flight times often have right-skewed distributions
 * - Small delays can have compounding effects
 */

const LOGNORMAL_MU = 0; // base mu for standard normal
const LOGNORMAL_SIGMA = 0.25; // sigma representing typical variability (25%)

export class TimeAgent {
  /**
   * Compute arrival probability predictions using log-normal distribution
   */
  static async computePredictions(input: ValidatedTimeAgentInput): Promise<ValidatedTimeAgentOutput> {
    const {
      estimatedArrival,
      remainingFlightMinutes,
      terminalClearanceMinutes,
      rideWaitMinutes,
      trafficMinutes,
      meetingDeadline,
      isDomestic,
    } = input;

    // Base flight time in minutes (estimated arrival - scheduled departure logic)
    // We derive the base arrival distribution from the estimated arrival time
    const baseMinutes = remainingFlightMinutes;

    // Apply adjustments for terminal clearance and ground transport
    const totalGroundMinutes = terminalClearanceMinutes + rideWaitMinutes;

    // Effective arrival time accounting for ground transport
    const effectiveArrivalMinutes = baseMinutes + totalGroundMinutes;

    // Traffic adjustment - traffic minutes add variance and shift
    const trafficVarianceFactor = 1 + (trafficMinutes / 60) * 0.1; // 10% variance per hour of traffic
    const adjustedSigma = LOGNORMAL_SIGMA * trafficVarianceFactor;
    const adjustedMu = Math.log(effectiveArrivalMinutes) + (adjustedSigma ** 2) / 2;

    // Log-normal: if X ~ LogNormal(mu, sigma), then ln(X) ~ Normal(mu, sigma^2)
    // Median of log-normal is e^mu
    const medianArrivalMinutes = Math.exp(adjustedMu);

    // Mean of log-normal is e^(mu + sigma^2/2)
    const meanArrivalMinutes = Math.exp(adjustedMu + (adjustedSigma ** 2) / 2);

    // P10, P50, P90 for the log-normal distribution
    // For standard normal z-scores: z10 = -1.2816, z50 = 0, z90 = 1.2816
    const z10 = -1.28155;
    const z50 = 0;
    const z90 = 1.28155;

    const p10Minutes = Math.exp(adjustedMu + z10 * adjustedSigma);
    const p50Minutes = Math.exp(adjustedMu + z50 * adjustedSigma); // = median
    const p90Minutes = Math.exp(adjustedMu + z90 * adjustedSigma);

    // Convert to absolute times
    const now = Date.now();
    const estimatedArrivalMs = estimatedArrival ? new Date(estimatedArrival).getTime() : now;
    const deadlineMs = meetingDeadline ? new Date(meetingDeadline).getTime() : Infinity;

    // Calculate probabilities
    // P(arrive by deadline) = P(log-normal <= deadline_minutes)
    // In log-space: (ln(deadline) - mu) / sigma
    const deadlineMinutes = (deadlineMs - now) / 60000;
    const pArriveByDeadline = isDomestic
      ? this.computeLogNormalCDF(deadlineMinutes, adjustedMu, adjustedSigma)
      : this.computeLogNormalCDF(deadlineMinutes * 1.15, adjustedMu, adjustedSigma); // 15% international buffer

    // P(arrive on time) - defined as arriving before the meeting deadline with some buffer
    const onTimeThreshold = Math.max(0, deadlineMinutes - 15); // 15 min buffer
    const pArriveOnTime = this.computeLogNormalCDF(onTimeThreshold, adjustedMu, adjustedSigma);

    // Rationale
    const rationale = this.generateRationale(
      effectiveArrivalMinutes,
      pArriveOnTime,
      pArriveByDeadline,
      adjustedSigma,
      isDomestic
    );

    // Format datetime outputs
    const medianArrival = new Date(estimatedArrivalMs + medianArrivalMinutes * 60000).toISOString();
    const p10Arrival = new Date(estimatedArrivalMs + p10Minutes * 60000).toISOString();
    const p90Arrival = new Date(estimatedArrivalMs + p90Minutes * 60000).toISOString();

    return {
      pArriveByDeadline: Math.min(Math.max(pArriveByDeadline, 0), 1),
      medianArrival,
      p10Arrival,
      p90Arrival,
      confidence: 1 - Math.min(adjustedSigma * 2, 1),
      rationale,
    };
  }

  /**
   * Compute CDF ( cumulative distribution function ) for log-normal distribution
   */
  private static computeLogNormalCDF(x: number, mu: number, sigma: number): number {
    if (x <= 0) return 0;
    // Using the error function approximation
    // P(X <= x) = 0.5 * erfc(-(ln(x) - mu) / (sigma * sqrt(2)))
    const z = (Math.log(x) - mu) / sigma;
    // Approximation of erfc using standard normal CDF
    return 0.5 * (1 + this.erf(z / Math.sqrt(2)));
  }

  /**
   * Error function approximation (Abramowitz and Stegun 7.1.26)
   */
  private static erf(x: number): number {
    // Abramowitz-Stegun approximation
    const sign = x < 0 ? -1 : 1;
    const absX = Math.abs(x);
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;

    // Save the sign of x
    const t = 1 / (1 + p * absX);
    const erfVal = sign * (1 - (t * (a1 + t * (a2 + t * (a3 + t * (a4 + t * a5)))) * Math.exp(-x * x)));
    return erfVal;
  }

  /**
   * Generate human-readable rationale for the time agent predictions
   */
  private static generateRationale(
    effectiveArrivalMinutes: number,
    pArriveOnTime: number,
    pArriveByDeadline: number,
    sigma: number,
    isDomestic: boolean
  ): string {
    const parts: string[] = [];

    parts.push(
      `Effective arrival estimate: ~${Math.round(effectiveArrivalMinutes)} minutes ${
        isDomestic ? 'domestic' : 'international'
      } flight`
    );

    parts.push(
      `P(arrive on time): ${(pArriveOnTime * 100).toFixed(1)}%`
    );

    parts.push(
      `P(arrive by deadline): ${(pArriveByDeadline * 100).toFixed(1)}%`
    );

    if (sigma > 0.3) {
      parts.push(
        `High variance (sigma=${sigma.toFixed(2)}) indicates significant uncertainty due to traffic/ground conditions`
      );
    }

    return parts.join('. ');
  }

  /**
   * Main entry point for the Time Agent
   */
  static async run(input: unknown): Promise<ValidatedTimeAgentOutput> {
    const validatedInput = validateAgentInput(TimeAgentInputSchema, input);
    const output = await this.computePredictions(validatedInput);
    return validateAgentOutput(TimeAgentOutputSchema, output);
  }
}
