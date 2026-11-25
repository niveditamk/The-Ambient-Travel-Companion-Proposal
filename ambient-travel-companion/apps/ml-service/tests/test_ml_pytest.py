"""Comprehensive pytest suite for FastAPI ML service, Scikit-learn pipeline, DSPy composer, rewards, and CPU dev LoRA training."""
import sys
from pathlib import Path
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from main import app, TRAINING_DATA_DIR  # noqa: E402
from app.evaluation.model_evaluation import ModelEvaluator  # noqa: E402


client = TestClient(app)


def test_scikit_learn_benchmarks_and_prediction() -> None:
    res = client.get("/analytics/models")
    assert res.status_code == 200
    data = res.json()
    assert data["data_origin"] == "synthetic_benchmark_dataset"
    assert data["split_strategy"] == "temporal_75_25_holdout"
    models = {row["model"]: row for row in data["classifiers"]}
    assert {"rule_based_baseline", "logistic_regression", "random_forest", "gradient_boosting"}.issubset(models.keys())
    assert models["logistic_regression"]["brier_score"] < models["rule_based_baseline"]["brier_score"]

    calm = client.post(
        "/predict/disruption",
        json={"airline": "DL", "origin": "SFO", "weather_severity": 0.05, "airport_congestion": 0.1, "connection_buffer_min": 120},
    ).json()
    severe = client.post(
        "/predict/disruption",
        json={"airline": "UA", "origin": "ORD", "weather_severity": 0.95, "airport_congestion": 0.9, "connection_buffer_min": 25},
    ).json()
    assert severe["disruption_probability"] > calm["disruption_probability"]


def test_dspy_dev_lora_composition_and_rewards() -> None:
    res = client.post(
        "/compose-notification",
        json={
            "flight_delay": 95,
            "estimated_arrival": "14:35 UTC",
            "meeting_importance": "CRITICAL",
            "connection_probability": 0.22,
            "risk_score": 0.85,
            "traveller_information": "Alex Mercer (UA405 SFO->JFK)",
            "recovery_recommendation": "Approve direct rebooking on DL123",
            "audience": "recovery_proposal",
            "inference_mode": "dev_lora",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["model"] == "atc-dev-gpt2-lora"
    assert body["generator"] == "dspy-dev-lora"
    assert "95" in body["notification"]
    assert "14:35 UTC" in body["notification"]
    assert body["reward"]["combined"] >= 0.7


def test_dev_lora_training_and_inference(tmp_path: Path) -> None:
    from app.training.dev_trainer import generate_with_dev_lora, train_dev_lora_model

    ckpt = tmp_path / "lora_test_run"
    summary = train_dev_lora_model(
        dataset_path=TRAINING_DATA_DIR / "notifications_dev.jsonl",
        checkpoint_dir=ckpt,
        epochs=2,
    )
    assert summary["method"] == "dev_lora"
    assert summary["trainable_params"] > 0
    assert (ckpt / "lora_adapter" / "adapter_model.safetensors").exists() or (ckpt / "lora_adapter" / "adapter_config.json").exists()

    output = generate_with_dev_lora(ckpt, "Compose a calm travel alert for flight UA405", max_new_tokens=12)
    assert len(output) > 10

    pred = client.post("/predict", json={"prompt": "Flight UA405 delay 95m", "max_tokens": 16, "mode": "dev_lora"})
    assert pred.status_code == 200
    assert pred.json()["inference"] == "cpu_dev_lora"


def test_evaluation_endpoint_and_evaluator() -> None:
    evaluator = ModelEvaluator()
    cmp = evaluator.baseline_comparison([0.9, 0.1, 0.85, 0.15], [0.5, 0.5, 0.5, 0.5], [1, 0, 1, 0])
    assert cmp["improvement_percent"] > 50

    eval_res = client.post(
        "/evaluate",
        json={
            "predictions": [0.92, 0.88, 0.18, 0.25],
            "targets": [1, 1, 0, 0],
            "baseline_predictions": [0.5, 0.5, 0.5, 0.5],
        },
    )
    assert eval_res.status_code == 200
    assert eval_res.json()["brier_improvement_percent"] > 50
