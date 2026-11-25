"""
Scikit-learn Predictive Analytics Pipeline for Flight Disruption & Delay Forecasting.

Clearly distinguishes synthetic benchmark training data from live operational DB records:
`data_origin = "synthetic_benchmark_dataset"` is explicitly attached to all benchmark outputs.
Uses a strict temporal train/test split (first 75% ordered by timestamp vs last 25%)
to prevent future data leakage.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, GradientBoostingRegressor, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    f1_score,
    mean_absolute_error,
    precision_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

AIRLINE_CODES = ["UA", "DL", "AA", "BA", "LH", "SQ"]
AIRPORT_CODES = ["SFO", "JFK", "ORD", "LHR", "FRA", "SIN", "ATL", "LAX"]

FEATURE_COLUMNS = [
    "airline_idx",
    "origin_idx",
    "day_of_week",
    "scheduled_hour",
    "weather_severity",
    "airport_congestion",
    "historical_delay_rate",
    "connection_buffer_min",
]


def _expected_calibration_error(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 5) -> float:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    if n == 0:
        return 0.0
    for i in range(n_bins):
        mask = (y_prob >= bins[i]) & (y_prob <= bins[i + 1] if i == n_bins - 1 else y_prob < bins[i + 1])
        if np.any(mask):
            bin_acc = float(np.mean(y_true[mask]))
            bin_conf = float(np.mean(y_prob[mask]))
            ece += (np.sum(mask) / n) * abs(bin_acc - bin_conf)
    return float(ece)


def generate_synthetic_flight_dataset(n_samples: int = 1200, seed: int = 42) -> pd.DataFrame:
    """
    Generate a reproducible time-ordered synthetic flight disruption benchmark dataset.
    Labeled explicitly as synthetic data (never claimed to be real BTS/FAA observations).
    """
    rng = np.random.default_rng(seed)
    timestamps = pd.date_range("2026-01-01", periods=n_samples, freq="2h")

    airline_idx = rng.integers(0, len(AIRLINE_CODES), size=n_samples)
    origin_idx = rng.integers(0, len(AIRPORT_CODES), size=n_samples)
    day_of_week = timestamps.dayofweek.to_numpy()
    scheduled_hour = timestamps.hour.to_numpy()
    weather_severity = rng.beta(1.8, 4.5, size=n_samples)
    airport_congestion = np.clip(
        0.25 + 0.35 * ((scheduled_hour >= 15) & (scheduled_hour <= 21)) + rng.normal(0, 0.12, size=n_samples),
        0.05,
        1.0,
    )
    historical_delay_rate = np.clip(0.12 + 0.04 * (airline_idx % 3) + rng.normal(0, 0.05, size=n_samples), 0.02, 0.65)
    connection_buffer_min = rng.integers(25, 180, size=n_samples)

    # Underlying delay-generating process with nonlinear interaction + noise
    logit = (
        -2.6
        + 3.1 * weather_severity
        + 1.9 * airport_congestion
        + 2.4 * historical_delay_rate
        + 0.45 * ((day_of_week == 4) | (day_of_week == 0))
        + 0.8 * (weather_severity * airport_congestion)
        - 0.008 * (connection_buffer_min - 60)
    )
    true_prob = 1.0 / (1.0 + np.exp(-logit))
    disrupted = (rng.uniform(0, 1, size=n_samples) < true_prob).astype(int)

    expected_delay = (
        8.0
        + 75.0 * weather_severity
        + 32.0 * airport_congestion
        + 40.0 * historical_delay_rate
        + disrupted * rng.gamma(shape=2.4, scale=18.0, size=n_samples)
        + rng.normal(0, 6.0, size=n_samples)
    )
    delay_minutes = np.clip(np.round(expected_delay, 1), 0.0, 360.0)

    return pd.DataFrame(
        {
            "timestamp": timestamps,
            "airline": [AIRLINE_CODES[i] for i in airline_idx],
            "origin": [AIRPORT_CODES[i] for i in origin_idx],
            "airline_idx": airline_idx,
            "origin_idx": origin_idx,
            "day_of_week": day_of_week,
            "scheduled_hour": scheduled_hour,
            "weather_severity": np.round(weather_severity, 4),
            "airport_congestion": np.round(airport_congestion, 4),
            "historical_delay_rate": np.round(historical_delay_rate, 4),
            "connection_buffer_min": connection_buffer_min,
            "delay_minutes": delay_minutes,
            "disrupted": disrupted,
        }
    )


@dataclass
class TrainedArtifacts:
    classifiers: Dict[str, Any]
    regressor: GradientBoostingRegressor
    best_classifier_name: str
    metrics_report: Dict[str, Any]


class PredictiveMLPipeline:
    """Temporal-split Scikit-learn classifier + regressor suite with baseline comparisons."""

    def __init__(self, n_samples: int = 1200, seed: int = 42) -> None:
        self.n_samples = n_samples
        self.seed = seed
        self.artifacts: TrainedArtifacts = self.train_and_evaluate(n_samples=n_samples, seed=seed)

    def train_and_evaluate(self, n_samples: int = 1200, seed: int = 42) -> TrainedArtifacts:
        df = generate_synthetic_flight_dataset(n_samples=n_samples, seed=seed)
        split_idx = int(len(df) * 0.75)
        train_df = df.iloc[:split_idx]
        test_df = df.iloc[split_idx:]

        X_train = train_df[FEATURE_COLUMNS].to_numpy()
        y_train_cls = train_df["disrupted"].to_numpy()
        y_train_reg = train_df["delay_minutes"].to_numpy()

        X_test = test_df[FEATURE_COLUMNS].to_numpy()
        y_test_cls = test_df["disrupted"].to_numpy()
        y_test_reg = test_df["delay_minutes"].to_numpy()

        models: Dict[str, Any] = {
            "logistic_regression": Pipeline(
                [("scaler", StandardScaler()), ("clf", LogisticRegression(max_iter=500, random_state=seed))]
            ),
            "random_forest": RandomForestClassifier(
                n_estimators=80, max_depth=6, random_state=seed
            ),
            "gradient_boosting": GradientBoostingClassifier(
                n_estimators=80, learning_rate=0.08, max_depth=3, random_state=seed
            ),
        }

        classifier_results: List[Dict[str, Any]] = []

        # Rule-based heuristic baseline
        baseline_probs = np.clip(
            0.15
            + 0.45 * test_df["weather_severity"].to_numpy()
            + 0.25 * test_df["airport_congestion"].to_numpy(),
            0.05,
            0.95,
        )
        baseline_preds = (
            (test_df["weather_severity"].to_numpy() >= 0.45)
            | (test_df["airport_congestion"].to_numpy() >= 0.75)
        ).astype(int)
        classifier_results.append(self._score_classifier("rule_based_baseline", y_test_cls, baseline_preds, baseline_probs))

        for name, model in models.items():
            model.fit(X_train, y_train_cls)
            probs = model.predict_proba(X_test)[:, 1]
            preds = (probs >= 0.5).astype(int)
            classifier_results.append(self._score_classifier(name, y_test_cls, preds, probs))

        # Automatically choose non-baseline classifier with lowest Brier score
        ml_only = [m for m in classifier_results if m["model"] != "rule_based_baseline"]
        best_model = min(ml_only, key=lambda m: m["brier_score"])

        # Regression for continuous expected delay (min) vs naive mean baseline
        regressor = GradientBoostingRegressor(n_estimators=80, learning_rate=0.08, max_depth=3, random_state=seed)
        regressor.fit(X_train, y_train_reg)
        reg_preds = np.clip(regressor.predict(X_test), 0.0, 360.0)
        mean_baseline = np.full_like(y_test_reg, fill_value=float(np.mean(y_train_reg)))

        report = {
            "data_origin": "synthetic_benchmark_dataset",
            "split_strategy": "temporal_75_25_holdout",
            "train_rows": int(len(train_df)),
            "test_rows": int(len(test_df)),
            "disruption_base_rate_test": round(float(np.mean(y_test_cls)), 4),
            "selected_best_classifier": best_model["model"],
            "classifiers": classifier_results,
            "regression": {
                "gradient_boosting_regressor": {
                    "mae_minutes": round(float(mean_absolute_error(y_test_reg, reg_preds)), 3),
                    "rmse_minutes": round(float(root_mean_squared_error(y_test_reg, reg_preds)), 3),
                },
                "mean_baseline": {
                    "mae_minutes": round(float(mean_absolute_error(y_test_reg, mean_baseline)), 3),
                    "rmse_minutes": round(float(root_mean_squared_error(y_test_reg, mean_baseline)), 3),
                },
            },
            "feature_columns": FEATURE_COLUMNS,
        }

        trained = TrainedArtifacts(
            classifiers=models,
            regressor=regressor,
            best_classifier_name=best_model["model"],
            metrics_report=report,
        )
        self.artifacts = trained
        return trained

    @staticmethod
    def _score_classifier(
        name: str, y_true: np.ndarray, y_pred: np.ndarray, y_prob: np.ndarray
    ) -> Dict[str, Any]:
        roc = float(roc_auc_score(y_true, y_prob)) if len(np.unique(y_true)) > 1 else 0.5
        return {
            "model": name,
            "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
            "precision": round(float(precision_score(y_true, y_pred, zero_division=0)), 4),
            "recall": round(float(recall_score(y_true, y_pred, zero_division=0)), 4),
            "f1": round(float(f1_score(y_true, y_pred, zero_division=0)), 4),
            "roc_auc": round(roc, 4),
            "brier_score": round(float(brier_score_loss(y_true, y_prob)), 4),
            "ece": round(_expected_calibration_error(y_true, y_prob), 4),
        }

    def predict_disruption(
        self,
        *,
        airline: str = "UA",
        origin: str = "SFO",
        day_of_week: int = 2,
        scheduled_hour: int = 16,
        weather_severity: float = 0.25,
        airport_congestion: float = 0.4,
        historical_delay_rate: float = 0.18,
        connection_buffer_min: float = 60.0,
    ) -> Dict[str, Any]:
        airline_idx = AIRLINE_CODES.index(airline.upper()) if airline.upper() in AIRLINE_CODES else 0
        origin_idx = AIRPORT_CODES.index(origin.upper()) if origin.upper() in AIRPORT_CODES else 0

        vec = np.array(
            [
                [
                    airline_idx,
                    origin_idx,
                    int(max(0, min(6, day_of_week))),
                    int(max(0, min(23, scheduled_hour))),
                    float(max(0.0, min(1.0, weather_severity))),
                    float(max(0.0, min(1.0, airport_congestion))),
                    float(max(0.0, min(1.0, historical_delay_rate))),
                    float(max(0.0, min(480.0, connection_buffer_min))),
                ]
            ]
        )

        best_name = self.artifacts.best_classifier_name
        best_model = self.artifacts.classifiers[best_name]
        prob = float(best_model.predict_proba(vec)[0, 1])
        expected_delay = float(max(0.0, self.artifacts.regressor.predict(vec)[0]))

        per_model = {
            name: round(float(clf.predict_proba(vec)[0, 1]), 4)
            for name, clf in self.artifacts.classifiers.items()
        }

        risk_tier = "HIGH" if prob >= 0.65 else ("MODERATE" if prob >= 0.35 else "LOW")
        return {
            "disruption_probability": round(prob, 4),
            "expected_delay_minutes": round(expected_delay, 1),
            "risk_tier": risk_tier,
            "selected_model": best_name,
            "per_model_probabilities": per_model,
            "model_source": "scikit_learn_trained_on_synthetic_benchmark",
            "data_origin": "synthetic_benchmark_dataset",
        }
