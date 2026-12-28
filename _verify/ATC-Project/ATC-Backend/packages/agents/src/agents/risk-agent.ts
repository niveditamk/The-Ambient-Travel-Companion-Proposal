import {
  RiskAgentInputSchema,
  RiskAgentOutputSchema,
  validateAgentInput,
  validateAgentOutput,
  type ValidatedRiskAgentInput,
  type ValidatedRiskAgentOutput,
} from '@atc/shared';

/**
 * Risk Agent - Weather analysis, delay trend analysis, airport congestion,
 * Risk multiplier between 1.0 and 2.0
 *
 * The risk multiplier quantifies how various risk factors combine to increase
 * the probability of arrival delay. Range: [1.0, 2.0], where:
 * - 1.0 = minimal risk (normal conditions)
 * - 1.5 = moderate risk (some adverse conditions)
 * - 2.0 = high risk (severe adverse conditions)
 */

const WEATHER_SEVERITY: Record<string, number> = {
  'clear': 1.0,
  'partly-cloudy': 1.1,
  'cloudy': 1.2,
  'rain': 1.4,
  'drizzle': 1.5,
  'storm': 1.8,
  'snow': 2.0,
  'fog': 1.6,
  'ice': 2.0,
  'tornado': 2.0,
  'hurricane': 2.0,
};

const DELAY_TREND_MULTIPLIERS: Record<string, number> = {
  'improving': 0.9,
  'stable': 1.0,
  'worsening': 1.3,
  'rapidly-worsening': 1.6,
};

const CONGESTION_MULTIPLIERS: Record<string, number> = {
  'low': 1.0,
  'medium': 1.2,
  'high': 1.5,
  'extreme': 1.8,
};

const AIRLINE_RELIABILITY: Record<string, number> = {
  'AA': 1.0,
  'UA': 1.05,
  'DL': 1.02,
  'WN': 1.03,
  'B6': 1.1,
  'AS': 1.01,
};

/**
 * RiskAgent - Analyzes risk factors and computes a delay multiplier
 */
export class RiskAgent {
  /**
   * Compute the risk multiplier based on input factors
   */
  static async computeMultiplier(input: ValidatedRiskAgentInput): Promise<ValidatedRiskAgentOutput> {
    const {
      weatherConditions,
      delayTrend,
      airportCongestion,
      currentDelayMinutes,
    } = input;

    // Parse weather severity
    const weatherSeverity = this.getWeatherSeverity(weatherConditions);

    // Parse delay trend multiplier
    const delayTrendMult = this.getDelayTrendMultiplier(delayTrend);

    // Parse congestion multiplier
    const congestionMult = this.getCongestionMultiplier(airportCongestion);

    // Base risk from current delay
    const delayFactor = this.getDelayFactor(currentDelayMinutes);

    // Airline reliability factor
    const airlineFactor = 1.0; // Would be extracted from flight data

    // Combined risk multiplier using weighted geometric mean
    // Weights: weather 40%, delay trend 25%, congestion 25%, current delay 10%
    const weights = [0.4, 0.25, 0.25, 0.1];
    const factors = [weatherSeverity, delayTrendMult, congestionMult, delayFactor];
    const weightedProduct = factors.reduce((product, factor, i) => {
      const f = factor as number;
      return product * Math.pow(f, weights[i]);
    }, 1.0);

    // Apply bounds [1.0, 2.0]
    let multiplier = Math.max(1.0, Math.min(2.0, weightedProduct));

    // Adjust for extreme current delays - if already significantly delayed, 
    // the multiplier approaches 2.0 faster
    if (currentDelayMinutes > 120) {
      multiplier = Math.min(2.0, multiplier + 0.1);
    }
    if (currentDelayMinutes > 180) {
      multiplier = 2.0;
    }

    // Risk factors description
    const riskFactors = this.identifyRiskFactors(
      weatherSeverity,
      delayTrendMult,
      congestionMult,
      delayFactor
    );

    const confidence = this.computeConfidence(currentDelayMinutes, weatherSeverity);

    return {
      delayMultiplier: multiplier,
      riskFactors,
      confidence,
      rationale: this.generateRationale(
        weatherSeverity,
        delayTrendMult,
        congestionMult,
        delayFactor,
        multiplier
      ),
    };
  }

  /**
   * Get weather severity based on conditions string
   */
  private static getWeatherSeverity(conditions: string): number {
    const lower = conditions.toLowerCase();
    for (const [key, value] of Object.entries(WEATHER_SEVERITY)) {
      if (lower.includes(key)) {
        return value;
      }
    }
    // Default to moderate if unrecognized
    return 1.2;
  }

  /**
   * Get delay trend multiplier
   */
  private static getDelayTrendMultiplier(trend: string): number {
    const lower = trend.toLowerCase();
    for (const [key, value] of Object.entries(DELAY_TREND_MULTIPLIERS)) {
      if (lower.includes(key)) {
        return value;
      }
    }
    return 1.0; // default stable
  }

  /**
   * Get congestion multiplier
   */
  private static getCongestionMultiplier(congestion: string): number {
    const lower = congestion.toLowerCase();
    for (const [key, value] of Object.entries(CONGESTION_MULTIPLIERS)) {
      if (lower.includes(key)) {
        return value;
      }
    }
    return 1.0; // default low
  }

  /**
   * Get delay factor based on current delay minutes
   */
  private static getDelayFactor(delayMinutes: number): number {
    if (delayMinutes <= 15) return 1.0;
    if (delayMinutes <= 30) return 1.1;
    if (delayMinutes <= 60) return 1.2;
    if (delayMinutes <= 120) return 1.4;
    if (delayMinutes <= 180) return 1.6;
    return 1.8;
  }

  /**
   * Identify which risk factors are contributing
   */
  private static identifyRiskFactors(
    weatherSeverity: number,
    delayTrendMult: number,
    congestionMult: number,
    delayFactor: number
  ): Array<{ factor: string; severity: number; description: string }> {
    const factors: Array<{ factor: string; severity: number; description: string }> = [];

    if (weatherSeverity > 1.3) {
      factors.push({
        factor: 'weather',
        severity: weatherSeverity,
        description: this.getWeatherDescription(weatherSeverity),
      });
    }

    if (delayTrendMult > 1.1) {
      factors.push({
        factor: 'delay trend',
        severity: delayTrendMult,
        description: `Delay trend is ${this.getDelayTrendDescription(delayTrendMult)}`,
      });
    }

    if (congestionMult > 1.1) {
      factors.push({
        factor: 'airport congestion',
        severity: congestionMult,
        description: `Airport congestion level: ${this.getCongestionDescription(congestionMult)}`,
      });
    }

    if (delayFactor > 1.1) {
      factors.push({
        factor: 'current delay',
        severity: delayFactor,
        description: `Current delay of ${Math.round(delayFactor * 10 - 10)} minutes contributes to risk`,
      });
    }

    return factors;
  }

  /**
   * Get weather description based on severity
   */
  private static getWeatherDescription(severity: number): string {
    if (severity >= 2.0) return 'Severe weather - storm, snow, or ice';
    if (severity >= 1.8) return 'Significant weather - thunderstorm';
    if (severity >= 1.5) return 'Adverse weather - rain or drizzle';
    if (severity >= 1.3) return 'Moderate weather - clouds';
    return 'Mild weather conditions';
  }

  /**
   * Get delay trend description
   */
  private static getDelayTrendDescription(multiplier: number): string {
    if (multiplier >= 1.6) return 'rapidly worsening';
    if (multiplier >= 1.3) return 'worsening';
    if (multiplier > 1.0) return 'slowly worsening';
    return 'stable';
  }

  /**
   * Get congestion description
   */
  private static getCongestionDescription(multiplier: number): string {
    if (multiplier >= 1.5) return 'extreme';
    if (multiplier >= 1.2) return 'high';
    if (multiplier > 1.0) return 'medium';
    return 'low';
  }

  /**
   * Compute confidence based on available data
   */
  private static computeConfidence(delayMinutes: number, weatherSeverity: number): number {
    // More confidence when we have current delay data vs. predicted only
    let confidence = 0.7; // base confidence

    if (delayMinutes > 0) {
      confidence += 0.15; // current delay data increases confidence
    }

    if (weatherSeverity > 1.5) {
      confidence -= 0.1; // severe weather reduces confidence in prediction
    }

    return Math.min(confidence, 0.95);
  }

  /**
   * Generate human-readable rationale
   */
  private static generateRationale(
    weatherSeverity: number,
    delayTrendMult: number,
    congestionMult: number,
    delayFactor: number,
    multiplier: number
  ): string {
    const parts: string[] = [];

    parts.push(
      `Weather: ${this.getWeatherDescription(weatherSeverity)} (severity ${weatherSeverity.toFixed(1)})`
    );

    parts.push(
      `Delay trend: ${this.getDelayTrendDescription(delayTrendMult)}`
    );

    parts.push(
      `Congestion: ${this.getCongestionDescription(congestionMult)}`
    );

    parts.push(
      `Current delay factor: ${delayFactor.toFixed(1)}x`
    );

    parts.push(
      `Overall risk multiplier: ${multiplier.toFixed(2)}x (range [1.0, 2.0])`
    );

    return parts.join('. ');
  }

  /**
   * Main entry point for the Risk Agent
   */
  static async run(input: unknown): Promise<ValidatedRiskAgentOutput> {
    const validatedInput = validateAgentInput(RiskAgentInputSchema, input);
    const output = await this.computeMultiplier(validatedInput);
    return validateAgentOutput(RiskAgentOutputSchema, output);
  }
}
