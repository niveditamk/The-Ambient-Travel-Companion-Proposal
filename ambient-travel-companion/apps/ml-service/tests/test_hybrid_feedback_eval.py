"""Pytest coverage for continuous feedback evaluation & productivity computation."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from main import app  # noqa: E402

client = TestClient(app)


def test_feedback_evaluation_excludes_unverified_feedback() -> None:
    res = client.post(
        "/feedback/evaluate",
        json={
            "items": [
                {"predicted_probability": 0.9, "actual_outcome": 1, "validated": False, "quality_score": 0.9},
                {"predicted_probability": 0.2, "actual_outcome": 0, "validated": True, "quality_score": 0.4},
            ],
            "baseline_processing_ms": 1800000,
            "automated_processing_ms": 4000,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["eligible_for_model_update"] is False
    assert body["validated_count"] == 0
    assert body["excluded_unverified_count"] == 2


def test_feedback_evaluation_computes_metrics_and_productivity() -> None:
    res = client.post(
        "/feedback/evaluate",
        json={
            "items": [
                {"predicted_probability": 0.92, "actual_outcome": 1, "validated": True, "quality_score": 0.9, "human_accepted": True},
                {"predicted_probability": 0.15, "actual_outcome": 0, "validated": True, "quality_score": 0.85, "human_accepted": True},
                {"predicted_probability": 0.80, "actual_outcome": 1, "validated": False, "quality_score": 0.9, "human_accepted": False},
            ],
            "baseline_processing_ms": 1800000,
            "automated_processing_ms": 9000,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["eligible_for_model_update"] is True
    assert body["validated_count"] == 2
    assert body["excluded_unverified_count"] == 1
    assert 0.0 <= body["brier_score"] <= 0.05
    assert body["acceptance_rate"] == 1.0
    assert body["productivity"]["time_saved_ms"] == 1791000.0
    assert body["productivity"]["lead_time_reduction_pct"] > 99.0
    assert body["productivity"]["productivity_improvement_pct"] > 0.0
