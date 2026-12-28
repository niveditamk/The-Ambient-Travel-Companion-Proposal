"""Evaluation metrics over supplied, observed test data."""
from __future__ import annotations

from typing import Sequence

import numpy as np


class ModelEvaluator:
    def compute_brier_score(self, predictions: Sequence[float], targets: Sequence[int]) -> float:
        if not predictions or len(predictions) != len(targets):
            raise ValueError("predictions and targets must be non-empty and equal length")
        return float(np.mean((np.asarray(predictions) - np.asarray(targets)) ** 2))

    def calibration_error(self, predictions: Sequence[float], targets: Sequence[int], bins: int = 10) -> float:
        if not predictions or len(predictions) != len(targets):
            raise ValueError("predictions and targets must be non-empty and equal length")
        predicted, actual = np.asarray(predictions), np.asarray(targets)
        edges, error = np.linspace(0, 1, bins + 1), 0.0
        for lower, upper in zip(edges[:-1], edges[1:]):
            mask = (predicted >= lower) & ((predicted < upper) if upper < 1 else (predicted <= upper))
            if np.any(mask):
                error += float(np.mean(mask)) * abs(float(np.mean(predicted[mask])) - float(np.mean(actual[mask])))
        return error

    def baseline_comparison(self, predictions: Sequence[float], baseline: Sequence[float], targets: Sequence[int]) -> dict[str, float]:
        model_brier = self.compute_brier_score(predictions, targets)
        baseline_brier = self.compute_brier_score(baseline, targets)
        return {
            "model_brier": model_brier,
            "baseline_brier": baseline_brier,
            "improvement_percent": ((baseline_brier - model_brier) / baseline_brier * 100) if baseline_brier else 0.0,
        }
