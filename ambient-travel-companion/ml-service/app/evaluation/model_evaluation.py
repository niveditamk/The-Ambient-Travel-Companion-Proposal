"""Model Evaluation and Baseline Comparison.

Evaluates trained models against baselines and computes performance metrics
including Brier score for probability calibration assessment.
"""

import numpy as np
from typing import Dict, List, Any, Optional
from scipy import stats


class ModelEvaluator:
    """Evaluates ML model performance against baselines."""
    
    def __init__(self, model, tokenizer, test_data: Optional[List[Dict]] = None):
        self.model = model
        self.tokenizer = tokenizer
        self.test_data = test_data or []
    
    def compute_brier_score(self, predictions: List[float], targets: List[float]) -> float:
        """
        Compute Brier score for probability calibration.
        
        Brier score = (1/n) * sum((p_i - t_i)^2)
        where p_i is the predicted probability and t_i is the target (0 or 1).
        Lower is better (perfect = 0).
        """
        if len(predictions) != len(targets):
            raise ValueError("Predictions and targets must have the same length")
        
        n = len(predictions)
        brier = np.mean((np.array(predictions) - np.array(targets)) ** 2)
        return round(float(brier), 4)
    
    def calibration_error(self, predictions: List[float], targets: List[float], n_bins: int = 10) -> float:
        """
        Expected calibration error (ECE) - measures how well predicted
        probabilities match actual frequencies.
        """
        if not predictions:
            return 1.0
        
        bins = np.linspace(0.0, 1.0, n_bins + 1)
        bin_counts = np.zeros(n_bins)
        bin_accuracies = np.zeros(n_bins)
        bin_confidences = np.zeros(n_bins)
        
        for pred, target in zip(predictions, targets):
            bin_idx = min(int(pred * n_bins), n_bins - 1)
            bin_counts[bin_idx] += 1
            bin_accuracies[bin_idx] += target
            bin_confidences[bin_idx] += pred
        
        ece = 0.0
        total = len(predictions)
        for i in range(n_bins):
            if bin_counts[i] > 0:
                accuracy = bin_accuracies[i] / bin_counts[i]
                confidence = bin_confidences[i] / bin_counts[i]
                ece += (bin_counts[i] / total) * abs(confidence - accuracy)
        
        return round(float(ece), 4)
    
    def baseline_comparison(
        self, model_predictions: List[float], baseline_predictions: List[float],
        targets: List[float]
    ) -> Dict[str, float]:
        """
        Compare model predictions against a baseline (e.g., constant probability,
        random, or previous model version).
        
        Returns dict with improvement metrics.
        """
        model_brier = self.compute_brier_score(model_predictions, targets)
        baseline_brier = self.compute_brier_score(baseline_predictions, targets)
        
        # Improvement percentage
        if baseline_brier > 0:
            improvement = (baseline_brier - model_brier) / baseline_brier * 100
        else:
            improvement = 0.0
        
        return {
            "model_brier": model_brier,
            "baseline_brier": baseline_brier,
            "improvement_percent": round(improvement, 2),
            "model_wins": model_brier < baseline_brier,
        }
    
    def evaluate(self, predictions: List[float], targets: List[float]) -> Dict[str, float]:
        """Run full evaluation suite."""
        return {
            "brier_score": self.compute_brier_score(predictions, targets),
            "calibration_error": self.calibration_error(predictions, targets),
        }


def mock_evaluation(num_samples: int = 100) -> Dict[str, float]:
    """
    Generate mock evaluation results for when model is unavailable.
    
    Returns realistic evaluation metrics for a basic notification system.
    """
    np.random.seed(42)
    
    # Simulated predictions (probabilities) and targets (actual outcomes)
    predictions = np.random.beta(2, 5, num_samples).tolist()  # biased toward lower probabilities
    # Targets: 1 if delay > 15min, 0 otherwise
    delays = np.random.exponential(20, num_samples).tolist()
    targets = [1 if d > 15 else 0 for d in delays]
    
    # Baseline: always predict 0.3 (average delay probability)
    baseline_preds = [0.3] * num_samples
    
    evaluator = ModelEvaluator()
    
    model_metrics = evaluator.compute_brier_score(predictions, targets)
    baseline_metrics = evaluator.compute_brier_score(baseline_preds, targets)
    improvement = (baseline_metrics - model_metrics) / baseline_metrics * 100 if baseline_metrics > 0 else 0
    
    return {
        "brier_score": round(model_metrics, 4),
        "baseline_brier": round(baseline_metrics, 4),
        "improvement_percent": round(improvement, 2),
        "total_samples": num_samples,
        "model_better": model_metrics < baseline_metrics,
    }