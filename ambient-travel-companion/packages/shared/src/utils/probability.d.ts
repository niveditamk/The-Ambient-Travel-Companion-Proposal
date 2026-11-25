/**
 * Probability and statistical utilities for arrival time and delay estimation.
 * Implements log-normal distribution functions for skewed arrival times.
 */
export interface ArrivalDistributionResult {
    pArriveByDeadline: number;
    medianMinutes: number;
    p10Minutes: number;
    p90Minutes: number;
}
/**
 * Error function approximation using Abramowitz and Stegun formula 7.1.26.
 * Maximum error: 1.5 x 10^-7.
 */
export declare function erf(x: number): number;
/**
 * Standard Normal Cumulative Distribution Function (CDF).
 * Phi(z) = 0.5 * (1 + erf((x - mean) / (stdDev * sqrt(2))))
 */
export declare function normalCDF(x: number, mean?: number, stdDev?: number): number;
/**
 * Log-Normal Cumulative Distribution Function (CDF).
 * For X ~ LogNormal(mu, sigma), returns P(X <= x).
 */
export declare function logNormalCDF(x: number, mu: number, sigma: number): number;
/**
 * Log-Normal Quantile function (inverse CDF) using Newton's method for refinement.
 * Finds x such that logNormalCDF(x, mu, sigma) = p.
 */
export declare function logNormalQuantile(p: number, mu: number, sigma: number): number;
/**
 * Computes arrival distribution metrics given mean, variance, and meeting deadline.
 * Converts mean and variance into log-normal mu and sigma parameters, then
 * computes P(arrive by deadline), median (P50), P10, and P90 arrival minutes.
 */
export declare function computeArrivalDistribution(meanMinutes: number, varianceMinutes: number, deadlineMinutes: number): ArrivalDistributionResult;
//# sourceMappingURL=probability.d.ts.map