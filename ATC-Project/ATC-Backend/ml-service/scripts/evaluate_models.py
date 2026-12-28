"""Standalone CLI evaluation script: compares ML models vs baseline & checks reward scoring."""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.models.predictive_pipeline import PredictiveMLPipeline  # noqa: E402
from main import NotificationRequest, reward  # noqa: E402


def main() -> None:
    pipeline = PredictiveMLPipeline()
    sample_req = NotificationRequest(
        flight_delay=95,
        estimated_arrival="14:35 UTC",
        meeting_importance="CRITICAL",
        connection_probability=0.22,
        risk_score=0.81,
        traveller_information="SFO->JFK UA405",
        recovery_recommendation="Approve direct rebooking on DL123",
        audience="recovery_proposal",
    )
    sample_text = (
        "Flight delay 95 minutes, arrival at 14:35 UTC. Connection likelihood 22%. "
        "We recommend you approve direct rebooking on DL123."
    )
    report = {
        "predictive_benchmarks": pipeline.artifacts.metrics_report,
        "notification_reward_sample": reward(sample_text, sample_req),
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
