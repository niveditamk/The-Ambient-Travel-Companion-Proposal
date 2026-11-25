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
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x);

  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const t = 1.0 / (1.0 + p * absX);
  const poly = ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t;
  const erfVal = 1.0 - poly * Math.exp(-absX * absX);

  return sign * erfVal;
}

/**
 * Standard Normal Cumulative Distribution Function (CDF).
 * Phi(z) = 0.5 * (1 + erf((x - mean) / (stdDev * sqrt(2))))
 */
export function normalCDF(x: number, mean = 0, stdDev = 1): number {
  if (stdDev <= 0) {
    throw new Error('Standard deviation must be strictly positive');
  }
  const z = (x - mean) / stdDev;
  return 0.5 * (1.0 + erf(z / Math.SQRT2));
}

/**
 * Log-Normal Cumulative Distribution Function (CDF).
 * For X ~ LogNormal(mu, sigma), returns P(X <= x).
 */
export function logNormalCDF(x: number, mu: number, sigma: number): number {
  if (x <= 0) {
    return 0;
  }
  if (sigma <= 0) {
    throw new Error('Sigma must be strictly positive');
  }
  const z = (Math.log(x) - mu) / sigma;
  return 0.5 * (1.0 + erf(z / Math.SQRT2));
}

/**
 * Standard normal quantile function (inverse CDF) initial approximation
 * using Abramowitz & Stegun formula 26.2.23.
 */
function standardNormalQuantileApprox(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  if (p === 0.5) return 0;

  const q = p < 0.5 ? p : 1.0 - p;
  const t = Math.sqrt(-2.0 * Math.log(q));

  const c0 = 2.515517;
  const c1 = 0.802853;
  const c2 = 0.010328;
  const d1 = 1.432788;
  const d2 = 0.189269;
  const d3 = 0.001308;

  const numerator = (c2 * t + c1) * t + c0;
  const denominator = ((d3 * t + d2) * t + d1) * t + 1.0;
  const z = t - numerator / denominator;

  return p < 0.5 ? -z : z;
}

/**
 * Log-Normal Quantile function (inverse CDF) using Newton's method for refinement.
 * Finds x such that logNormalCDF(x, mu, sigma) = p.
 */
export function logNormalQuantile(p: number, mu: number, sigma: number): number {
  if (p <= 0) return 0;
  if (p >= 1) return Infinity;
  if (sigma <= 0) {
    throw new Error('Sigma must be strictly positive');
  }

  // Fast path for median
  if (p === 0.5) {
    return Math.exp(mu);
  }

  // Initial estimate using standard normal quantile approximation
  const z0 = standardNormalQuantileApprox(p);
  let x = Math.exp(mu + sigma * z0);

  // Refine using Newton-Raphson iteration
  const maxIterations = 20;
  const tolerance = 1e-9;

  for (let i = 0; i < maxIterations; i++) {
    const cdf = logNormalCDF(x, mu, sigma);
    const diff = cdf - p;

    if (Math.abs(diff) < tolerance) {
      break;
    }

    // Log-normal PDF: f(x) = 1 / (x * sigma * sqrt(2*pi)) * exp(-(ln(x) - mu)^2 / (2*sigma^2))
    const zScore = (Math.log(x) - mu) / sigma;
    const pdf = (1.0 / (x * sigma * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * zScore * zScore);

    if (pdf === 0 || !Number.isFinite(pdf)) {
      break;
    }

    const nextX = x - diff / pdf;
    if (nextX <= 0 || !Number.isFinite(nextX)) {
      // If Newton's step overshoots, break and return current x
      break;
    }
    x = nextX;
  }

  return x;
}

/**
 * Computes arrival distribution metrics given mean, variance, and meeting deadline.
 * Converts mean and variance into log-normal mu and sigma parameters, then
 * computes P(arrive by deadline), median (P50), P10, and P90 arrival minutes.
 */
export function computeArrivalDistribution(
  meanMinutes: number,
  varianceMinutes: number,
  deadlineMinutes: number,
): ArrivalDistributionResult {
  const safeMean = Math.max(meanMinutes, 0.001);
  const safeVariance = Math.max(varianceMinutes, 0.0001);

  // sigma^2 = ln(1 + Var / Mean^2)
  const sigmaSquared = Math.log(1.0 + safeVariance / (safeMean * safeMean));
  const sigma = Math.sqrt(sigmaSquared);

  // mu = ln(Mean) - sigma^2 / 2
  const mu = Math.log(safeMean) - sigmaSquared / 2.0;

  const medianMinutes = Math.exp(mu);
  const p10Minutes = logNormalQuantile(0.1, mu, sigma);
  const p90Minutes = logNormalQuantile(0.9, mu, sigma);

  const rawP = logNormalCDF(deadlineMinutes, mu, sigma);
  const pArriveByDeadline = Math.min(Math.max(rawP, 0), 1);

  return {
    pArriveByDeadline,
    medianMinutes,
    p10Minutes,
    p90Minutes,
  };
}
