"""Unit & FastAPI TestClient checks for the Scikit-learn predictive pipeline and endpoints."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402
from main import app  # noqa: E402


class TestMLPredictivePipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)

    def test_models_benchmark_endpoint(self) -> None:
        res = self.client.get("/analytics/models")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["data_origin"], "synthetic_benchmark_dataset")
        self.assertEqual(body["split_strategy"], "temporal_75_25_holdout")
        names = {m["model"] for m in body["classifiers"]}
        self.assertEqual(
            names,
            {"rule_based_baseline", "logistic_regression", "random_forest", "gradient_boosting"},
        )
        for m in body["classifiers"]:
            self.assertGreaterEqual(m["brier_score"], 0.0)
            self.assertLessEqual(m["brier_score"], 1.0)
            self.assertGreaterEqual(m["roc_auc"], 0.0)
            self.assertLessEqual(m["roc_auc"], 1.0)

    def test_predict_disruption_monotonicity(self) -> None:
        calm = self.client.post(
            "/predict/disruption",
            json={
                "airline": "DL",
                "origin": "SFO",
                "weather_severity": 0.05,
                "airport_congestion": 0.15,
                "historical_delay_rate": 0.08,
                "connection_buffer_min": 140,
            },
        )
        severe = self.client.post(
            "/predict/disruption",
            json={
                "airline": "UA",
                "origin": "ORD",
                "weather_severity": 0.92,
                "airport_congestion": 0.90,
                "historical_delay_rate": 0.45,
                "connection_buffer_min": 30,
            },
        )
        self.assertEqual(calm.status_code, 200)
        self.assertEqual(severe.status_code, 200)
        self.assertGreater(
            severe.json()["disruption_probability"],
            calm.json()["disruption_probability"],
        )
        self.assertGreater(
            severe.json()["expected_delay_minutes"],
            calm.json()["expected_delay_minutes"],
        )

    def test_arrival_risk_connection_endpoints(self) -> None:
        arr = self.client.post(
            "/predict/arrival",
            json={
                "estimated_arrival_minutes_from_now": 120,
                "deadline_minutes_from_now": 140,
                "delay_minutes": 90,
                "is_domestic": True,
            },
        )
        self.assertEqual(arr.status_code, 200)
        self.assertGreaterEqual(arr.json()["p_arrive_by_deadline"], 0.0)
        self.assertLessEqual(arr.json()["p_arrive_by_deadline"], 1.0)

        risk = self.client.post(
            "/predict/risk",
            json={"delay_minutes": 90, "weather_severity": 0.6, "airport_congestion": 0.5},
        )
        self.assertEqual(risk.status_code, 200)
        self.assertGreaterEqual(risk.json()["risk_multiplier"], 1.0)
        self.assertLessEqual(risk.json()["risk_multiplier"], 2.0)

        conn = self.client.post(
            "/predict/connection",
            json={"buffer_minutes": 35, "delay_minutes": 40, "terminal_transfer_minutes": 15, "boarding_cutoff_minutes": 15},
        )
        self.assertEqual(conn.status_code, 200)
        self.assertGreaterEqual(conn.json()["p_make_next_leg"], 0.0)
        self.assertLessEqual(conn.json()["p_make_next_leg"], 1.0)


if __name__ == "__main__":
    unittest.main()
