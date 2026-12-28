/**
 * Evaluation Utilities
 * Shared utilities for computing evaluation metrics from scenario executions.
 */

// Brier score: (1/n) * Σ(p_i - t_i)^2
export function computeBrierScore(predictions: number[], targets: number[]): number {
  if (predictions.length !== targets.length) {
    throw new Error('Predictions and targets must have the same length');
  }
  
  if (predictions.length === 0) {
    return 1.0;
  }
  
  const n = predictions.length;
  const scores = predictions.map((p, i) => Math.pow(p - targets[i], 2));
  return scores.reduce((sum, s) => sum + s, 0) / n;
}

// Expected Calibration Error
export function computeCalibrationError(
  predictions: number[],
  targets: number[],
  nBins: number = 10
): number {
  if (predictions.length !== targets.length) {
    throw new Error('Predictions and targets must have the same length');
  }
  
  if (predictions.length === 0) {
    return 1.0;
  }
  
  const n = predictions.length;
  const binWidth = 1.0 / nBins;
  
  // Assign predictions to bins
  const binIndices = predictions.map(p => Math.min(Math.floor(p / binWidth), nBins - 1));
  
  // Calculate calibration error per bin
  let totalCalibrationError = 0;
  let validBins = 0;
  
  for (let i = 0; i < nBins; i++) {
    const binIndicesForB = binIndices.filter(idx => idx === i);
    if (binIndicesForB.length > 0) {
      const avgPrediction = predictions.filter((_, idx) => binIndices[idx] === i).reduce(
        (sum, p) => sum + p, 0
      ) / binIndicesForB.length;
      const avgTarget = targets.filter((_, idx) => binIndices[idx] === i).reduce(
        (sum, t) => sum + t, 0
      ) / binIndicesForB.length;
      totalCalibrationError += Math.abs(avgPrediction - avgTarget);
      validBins++;
    }
  }
  
  return validBins > 0 ? totalCalibrationError / validBins : 1.0;
}

// Decision accuracy: percentage of correct policy selections
export function computeDecisionAccuracy(results: { policyCorrect: boolean }[]): number {
  const correct = results.filter(r => r.policyCorrect).length;
  return correct / results.length;
}