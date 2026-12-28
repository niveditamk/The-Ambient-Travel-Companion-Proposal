"""Real Gemma/Ollama inference and DSPy composition service.

Missing Ollama/Gemma, DSPy, or a GPU training stack is reported explicitly
instead of substituting a mock model.
"""
from __future__ import annotations

import json
import math
import os
import re
import time
import uuid
from pathlib import Path
from typing import Any, Literal

import httpx
import numpy as np
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator
from app.models.predictive_pipeline import PredictiveMLPipeline

ml_pipeline = PredictiveMLPipeline()

class DisruptionPredictionRequest(BaseModel):
    airline: str = Field(default="UA", min_length=2, max_length=3)
    origin: str = Field(default="SFO", min_length=3, max_length=3)
    day_of_week: int = Field(default=2, ge=0, le=6)
    scheduled_hour: int = Field(default=16, ge=0, le=23)
    weather_severity: float = Field(default=0.25, ge=0.0, le=1.0)
    airport_congestion: float = Field(default=0.4, ge=0.0, le=1.0)
    historical_delay_rate: float = Field(default=0.18, ge=0.0, le=1.0)
    connection_buffer_min: float = Field(default=60.0, ge=0.0, le=480.0)

class RetrainRequest(BaseModel):
    n_samples: int = Field(default=1200, ge=200, le=10000)
    seed: int = Field(default=42, ge=0, le=99999)

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434").rstrip("/")
GEMMA_MODEL = os.getenv("GEMMA_MODEL", "gemma2:9b-instruct-q4_0")
MODEL_TIMEOUT = float(os.getenv("GEMMA_TIMEOUT_SECONDS", "60"))
SERVICE_ROOT = Path(__file__).resolve().parent
TRAINING_DATA_DIR = Path(os.getenv("TRAINING_DATA_DIR", str(SERVICE_ROOT / "data" / "training"))).resolve()
CHECKPOINT_DIR = Path(os.getenv("CHECKPOINT_DIR", str(SERVICE_ROOT / "data" / "checkpoints"))).resolve()

app = FastAPI(title="Ambient Travel Companion ML Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000").split(","), allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class NotificationRequest(BaseModel):
    flight_delay: int = Field(ge=0)
    estimated_arrival: str = Field(min_length=1)
    meeting_importance: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]
    connection_probability: float = Field(ge=0, le=1)
    risk_score: float = Field(ge=0, le=1)
    traveller_information: str = Field(min_length=1)
    recovery_recommendation: str = Field(min_length=1)
    audience: Literal["traveller", "meeting_attendees", "recovery_proposal", "heads_up"] = "traveller"
    inference_mode: Literal["auto", "ollama", "dev_lora"] = "auto"

class PredictionRequest(BaseModel):
    prompt: str = Field(min_length=1)
    max_tokens: int = Field(default=256, ge=1, le=1024)
    temperature: float = Field(default=0.3, ge=0, le=2)
    mode: Literal["auto", "ollama", "dev_lora"] = "auto"

class EvaluationRequest(BaseModel):
    predictions: list[float]
    targets: list[int]
    baseline_predictions: list[float] | None = None
    notifications: list[NotificationRequest] = []
    generated_notifications: list[str] = []

    @field_validator("predictions", "targets")
    @classmethod
    def not_empty(cls, value: list[Any]) -> list[Any]:
        if not value:
            raise ValueError("at least one value is required")
        return value

class TrainingRequest(BaseModel):
    dataset_path: str = Field(min_length=1, description="JSON or JSONL file below TRAINING_DATA_DIR")
    epochs: int = Field(default=1, ge=1, le=10)
    learning_rate: float = Field(default=2e-5, ge=1e-7, le=1e-2)
    batch_size: int = Field(default=1, ge=1, le=8)
    method: Literal["grpo_qlora", "dev_lora"] = "dev_lora"

class ModelState:
    def __init__(self) -> None:
        self.server_available = False
        self.model_available = False
        self.inference_ready = False
        self.configured_model = GEMMA_MODEL
        self.active_model = GEMMA_MODEL
        self.error: str | None = "Model has not been checked"
        self.last_checked: float | None = None

    async def refresh(self, verify_inference: bool = False) -> dict[str, Any]:
        self.last_checked = time.time()
        self.server_available = self.model_available = self.inference_ready = False
        self.active_model = self.configured_model
        try:
            async with httpx.AsyncClient(timeout=MODEL_TIMEOUT) as client:
                response = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
                response.raise_for_status()
                names = [item.get("name", "") for item in response.json().get("models", [])]
                self.server_available = True
                if self.configured_model in names:
                    self.active_model = self.configured_model
                else:
                    installed_gemma = next((n for n in names if "gemma" in n.lower()), None)
                    if installed_gemma:
                        self.active_model = installed_gemma
                self.model_available = self.active_model in names
                if not self.model_available:
                    self.error = f"Gemma model '{self.configured_model}' is not installed. Available models: {', '.join(names) or 'none'}"
                    return self.as_dict()
                if verify_inference:
                    result = await client.post(f"{OLLAMA_BASE_URL}/api/generate", json={"model": self.active_model, "prompt": "Reply with READY.", "stream": False, "options": {"num_predict": 8, "temperature": 0}})
                    result.raise_for_status()
                    if not result.json().get("response", "").strip():
                        raise RuntimeError("Ollama returned an empty inference response")
                self.inference_ready = True
                self.error = None
        except (httpx.HTTPError, RuntimeError) as exc:
            self.error = str(exc)
        return self.as_dict()

    def as_dict(self) -> dict[str, Any]:
        return {
            "model": self.active_model,
            "configured_model": self.configured_model,
            "ollama_base_url": OLLAMA_BASE_URL,
            "server_available": self.server_available,
            "model_available": self.model_available,
            "inference_ready": self.inference_ready,
            "error": self.error,
            "last_checked": self.last_checked,
        }

model_state = ModelState()
training_jobs: dict[str, dict[str, Any]] = {}

def factual_score(text: str, request: NotificationRequest) -> float:
    """Evaluate generated text against factual inputs, never its type."""
    normalized = text.lower()
    facts = [
        bool(re.search(rf"\b{request.flight_delay}\b", normalized)),
        request.estimated_arrival.lower() in normalized,
        request.recovery_recommendation.lower() in normalized,
        ("connection" in normalized and (f"{request.connection_probability:.0%}" in normalized or f"{request.connection_probability * 100:.0f}" in normalized)),
    ]
    return sum(facts) / len(facts)

def tone_score(text: str) -> float:
    words = text.lower()
    jargon = sum(term in words for term in ("parrive", "risk_multiplier", "decision_ledger", "p_make_next_leg"))
    helpful = any(phrase in words for phrase in ("we recommend", "next step", "please", "you can"))
    return max(0.0, min(1.0, 1.0 - jargon * 0.2 + (0.05 if helpful else 0)))

def concise_score(text: str) -> float:
    words = len(text.split())
    return 1.0 if words <= 150 else max(0.0, 1 - (words - 150) / 50)

def reward(text: str, request: NotificationRequest) -> dict[str, float]:
    correct, tone, concise = factual_score(text, request), tone_score(text), concise_score(text)
    return {"correctness": round(correct, 4), "tone": round(tone, 4), "concise": round(concise, 4), "combined": round(0.5 * correct + 0.3 * tone + 0.2 * concise, 4)}

def compose_prompt(request: NotificationRequest) -> str:
    audience = {"traveller": "the traveller", "meeting_attendees": "meeting attendees", "recovery_proposal": "the approving executive", "heads_up": "the traveller as a concise heads-up"}[request.audience]
    return (f"Write one factual, calm travel-disruption notification for {audience}. Use all facts exactly: flight delay {request.flight_delay} minutes; estimated arrival {request.estimated_arrival}; meeting importance {request.meeting_importance}; connection probability {request.connection_probability:.0%}; risk score {request.risk_score:.0%}; traveller details {request.traveller_information}; recommended recovery {request.recovery_recommendation}. Keep it under 120 words; do not invent bookings or confirmations.")

async def generate(prompt: str, max_tokens: int, temperature: float) -> str:
    await model_state.refresh()
    if not model_state.inference_ready:
        raise HTTPException(status_code=503, detail={"message": "Gemma inference is unavailable", "model_status": model_state.as_dict()})
    try:
        async with httpx.AsyncClient(timeout=MODEL_TIMEOUT) as client:
            response = await client.post(f"{OLLAMA_BASE_URL}/api/generate", json={"model": model_state.active_model, "prompt": prompt, "stream": False, "options": {"num_predict": max_tokens, "temperature": temperature}})
            response.raise_for_status()
            text = response.json().get("response", "").strip()
            if not text:
                raise RuntimeError("Ollama returned empty text")
            return text
    except (httpx.HTTPError, RuntimeError) as exc:
        await model_state.refresh()
        raise HTTPException(status_code=502, detail=f"Gemma inference failed: {exc}") from exc

async def dspy_compose(request: NotificationRequest, use_dev: bool = False) -> tuple[str, str]:
    """Use DSPy with Ollama-hosted Gemma or the CPU PyTorch/PEFT dev LoRA model."""
    try:
        import dspy
        from app.composers.dspy_composer import DSPyNotificationComposer, LocalPyTorchDevLM
    except ImportError as exc:
        raise HTTPException(status_code=503, detail=f"DSPy or composer dependencies missing: {exc}") from exc
    try:
        if use_dev:
            lm = LocalPyTorchDevLM(
                checkpoint_dir=CHECKPOINT_DIR / "dev-default",
                dataset_path=TRAINING_DATA_DIR / "notifications_dev.jsonl",
            )
            generator_label = "dspy-dev-lora"
        else:
            ollama_v1_base = OLLAMA_BASE_URL if OLLAMA_BASE_URL.endswith("/v1") else f"{OLLAMA_BASE_URL}/v1"
            lm = dspy.LM(
                f"ollama_chat/{model_state.active_model}",
                api_base=ollama_v1_base,
                api_key="ollama",
                temperature=0.3,
                max_tokens=256,
            )
            generator_label = "dspy-ollama-gemma"
        with dspy.context(lm=lm):
            composer = DSPyNotificationComposer()
            result = composer(travel_context=compose_prompt(request), audience=request.audience)
        text = str(result.notification_text).strip()
        if not text:
            raise RuntimeError("DSPy returned empty text")
        return text, generator_label
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"DSPy composition failed: {exc}") from exc

@app.on_event("startup")
async def startup() -> None:
    await model_state.refresh(verify_inference=True)

@app.get("/health")
async def health() -> dict[str, Any]:
    await model_state.refresh()
    return {"status": "healthy" if model_state.server_available else "degraded", "model": model_state.as_dict()}

@app.get("/model/status")
async def model_status() -> dict[str, Any]:
    await model_state.refresh()
    return model_state.as_dict()

@app.post("/model/load")
async def model_load() -> dict[str, Any]:
    status = await model_state.refresh(verify_inference=True)
    if not status["inference_ready"]:
        raise HTTPException(status_code=503, detail={"message": "Gemma could not be loaded", "model_status": status})
    return status

class ArrivalPredictionRequest(BaseModel):
    estimated_arrival_minutes_from_now: float = Field(gt=0)
    deadline_minutes_from_now: float = Field(gt=0)
    delay_minutes: int = Field(default=0, ge=0)
    is_domestic: bool = True
    traffic_minutes: float = Field(default=15.0, ge=0)
    ride_wait_minutes: float = Field(default=10.0, ge=0)


class RiskPredictionRequest(BaseModel):
    delay_minutes: int = Field(default=0, ge=0)
    weather_severity: float = Field(default=0.0, ge=0, le=1)
    congestion_score: float = Field(default=0.2, ge=0, le=1)
    hour_of_day: int = Field(default=12, ge=0, le=23)


class ConnectionPredictionRequest(BaseModel):
    buffer_minutes: float
    delay_minutes: int = Field(default=0, ge=0)
    terminal_transfer_minutes: float = Field(default=10.0, ge=0)
    boarding_cutoff_minutes: float = Field(default=15.0, ge=0)
    requires_immigration: bool = False


def _normal_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _lognormal_cdf(x: float, mu: float, sigma: float) -> float:
    if x <= 0:
        return 0.0
    return _normal_cdf((math.log(x) - mu) / max(sigma, 1e-6))


@app.post("/predict/arrival")
async def predict_arrival(request: ArrivalPredictionRequest) -> dict[str, Any]:
    terminal_min = 15.0 if request.is_domestic else 40.0
    total_expected = max(
        1.0,
        request.estimated_arrival_minutes_from_now + terminal_min + request.traffic_minutes + request.ride_wait_minutes,
    )
    sigma = 0.15 + request.delay_minutes * 0.002
    mu = math.log(total_expected)
    p_arrive = min(1.0, max(0.0, _lognormal_cdf(request.deadline_minutes_from_now, mu, sigma)))
    return {
        "model": "lognormal-arrival-v1",
        "p_arrive_by_deadline": round(p_arrive, 4),
        "p10_minutes": round(math.exp(mu - 1.2816 * sigma), 2),
        "p50_minutes": round(math.exp(mu), 2),
        "p90_minutes": round(math.exp(mu + 1.2816 * sigma), 2),
        "mu": round(mu, 4),
        "sigma": round(sigma, 4),
    }


@app.post("/predict/risk")
async def predict_risk(request: RiskPredictionRequest) -> dict[str, Any]:
    multiplier = 1.0
    factors: list[str] = []
    if request.delay_minutes > 120:
        multiplier += 0.40
        factors.append("severe_delay")
    elif request.delay_minutes > 60:
        multiplier += 0.25
        factors.append("significant_delay")
    elif request.delay_minutes > 30:
        multiplier += 0.10
        factors.append("moderate_delay")
    if request.weather_severity > 0.5:
        multiplier += round(0.25 * request.weather_severity, 4)
        factors.append("weather_impact")
    if request.congestion_score > 0.5:
        multiplier += round(0.15 * request.congestion_score, 4)
        factors.append("airport_congestion")
    if request.hour_of_day >= 18 or request.hour_of_day <= 5:
        multiplier += 0.15
        factors.append("late_operations")
    multiplier = round(min(2.0, max(1.0, multiplier)), 4)
    return {
        "model": "risk-calibration-v1",
        "risk_multiplier": multiplier,
        "factors": factors or ["no_elevated_risk"],
    }


@app.post("/predict/connection")
async def predict_connection(request: ConnectionPredictionRequest) -> dict[str, Any]:
    required = request.terminal_transfer_minutes + request.boarding_cutoff_minutes + (25.0 if request.requires_immigration else 0.0)
    sigma = 0.20 + request.delay_minutes * 0.003
    mu = math.log(max(1.0, required))
    p_make = 0.0 if request.buffer_minutes <= 0 else min(1.0, max(0.0, _lognormal_cdf(request.buffer_minutes, mu, sigma)))
    return {
        "model": "lognormal-connection-v1",
        "p_make_next_leg": round(p_make, 4),
        "required_buffer_minutes": round(required, 1),
        "recommendation": "REBOOK_IMMEDIATELY" if p_make < 0.30 else "PREPARE_ALTERNATIVES" if p_make < 0.60 else "PROCEED_AS_PLANNED",
    }


@app.post("/rewards")
async def compute_rewards(request: NotificationRequest, notification_text: str) -> dict[str, float]:
    return reward(notification_text, request)


@app.get("/analytics/models")
async def get_model_analytics() -> dict[str, Any]:
    return ml_pipeline.artifacts.metrics_report


@app.post("/analytics/retrain")
async def retrain_predictive_models(request: RetrainRequest) -> dict[str, Any]:
    trained = ml_pipeline.train_and_evaluate(n_samples=request.n_samples, seed=request.seed)
    return trained.metrics_report


@app.post("/predict/disruption")
async def predict_disruption(request: DisruptionPredictionRequest) -> dict[str, Any]:
    return ml_pipeline.predict_disruption(
        airline=request.airline,
        origin=request.origin,
        day_of_week=request.day_of_week,
        scheduled_hour=request.scheduled_hour,
        weather_severity=request.weather_severity,
        airport_congestion=request.airport_congestion,
        historical_delay_rate=request.historical_delay_rate,
        connection_buffer_min=request.connection_buffer_min,
    )


@app.post("/predict")
async def predict(request: PredictionRequest) -> dict[str, Any]:
    if request.mode in ("auto", "ollama"):
        await model_state.refresh()
        if model_state.inference_ready:
            return {"model": model_state.active_model, "text": await generate(request.prompt, request.max_tokens, request.temperature), "inference": "ollama"}
        if request.mode == "ollama":
            raise HTTPException(status_code=503, detail={"message": "Gemma/Ollama inference is unavailable", "model_status": model_state.as_dict()})

    from app.training.dev_trainer import DEV_VOCAB_MODEL_ID, generate_with_dev_lora, train_dev_lora_model

    dev_ckpt = CHECKPOINT_DIR / "dev-default"
    if not (dev_ckpt / "lora_adapter").exists():
        train_dev_lora_model(TRAINING_DATA_DIR / "notifications_dev.jsonl", dev_ckpt, epochs=1)
    generated = generate_with_dev_lora(dev_ckpt, request.prompt, max_new_tokens=request.max_tokens)
    return {"model": DEV_VOCAB_MODEL_ID, "text": generated, "inference": "cpu_dev_lora"}


@app.post("/compose-notification")
async def compose_notification(request: NotificationRequest) -> dict[str, Any]:
    if request.inference_mode in ("auto", "ollama"):
        await model_state.refresh(verify_inference=True)
        if model_state.inference_ready:
            text, gen = await dspy_compose(request, use_dev=False)
            return {"model": model_state.active_model, "generator": gen, "notification": text, "reward": reward(text, request)}
        if request.inference_mode == "ollama":
            raise HTTPException(status_code=503, detail={"message": "Gemma is not ready for DSPy composition", "model_status": model_state.as_dict()})

    text, gen = await dspy_compose(request, use_dev=True)
    return {"model": "atc-dev-gpt2-lora", "generator": gen, "notification": text, "reward": reward(text, request)}

@app.post("/evaluate")
async def evaluate(request: EvaluationRequest) -> dict[str, Any]:
    if len(request.predictions) != len(request.targets):
        raise HTTPException(status_code=422, detail="predictions and targets must have equal length")
    if any(value < 0 or value > 1 for value in request.predictions) or any(value not in (0, 1) for value in request.targets):
        raise HTTPException(status_code=422, detail="predictions must be in [0,1] and targets must be binary")
    predictions, targets = np.array(request.predictions), np.array(request.targets)
    brier = float(np.mean((predictions - targets) ** 2))
    bins, ece = np.linspace(0, 1, 11), 0.0
    for lower, upper in zip(bins[:-1], bins[1:]):
        indices = (predictions >= lower) & ((predictions < upper) if upper < 1 else (predictions <= upper))
        if np.any(indices):
            ece += float(np.mean(indices)) * abs(float(np.mean(predictions[indices])) - float(np.mean(targets[indices])))
    result: dict[str, Any] = {"brier_score": round(brier, 6), "calibration_error": round(ece, 6), "samples": len(request.targets)}
    if request.baseline_predictions is not None:
        if len(request.baseline_predictions) != len(request.targets):
            raise HTTPException(status_code=422, detail="baseline_predictions and targets must have equal length")
        baseline = float(np.mean((np.array(request.baseline_predictions) - targets) ** 2))
        result.update(baseline_brier_score=round(baseline, 6), brier_improvement_percent=round((baseline - brier) / baseline * 100, 2) if baseline else None)
    if request.notifications or request.generated_notifications:
        if len(request.notifications) != len(request.generated_notifications):
            raise HTTPException(status_code=422, detail="notifications and generated_notifications must have equal length")
        scores = [reward(text, facts) for facts, text in zip(request.notifications, request.generated_notifications)]
        result["notification_reward"] = round(float(np.mean([score["combined"] for score in scores])), 4)
    return result

def resolve_dataset(path_value: str) -> Path:
    candidate = (TRAINING_DATA_DIR / path_value).resolve()
    if TRAINING_DATA_DIR not in candidate.parents or not candidate.is_file():
        raise ValueError(f"Dataset must be an existing file below {TRAINING_DATA_DIR}")
    return candidate

def run_real_training(job_id: str, request: TrainingRequest) -> None:
    job = training_jobs[job_id]
    job.update(status="RUNNING", started_at=time.time())
    try:
        dataset_path = resolve_dataset(request.dataset_path)
        if request.method == "dev_lora":
            from app.training.dev_trainer import train_dev_lora_model

            output_dir = CHECKPOINT_DIR / job_id
            result = train_dev_lora_model(
                dataset_path=dataset_path,
                checkpoint_dir=output_dir,
                epochs=request.epochs,
                learning_rate=max(1e-4, request.learning_rate),
            )
            job.update(status="COMPLETED", **result)
            return

        import torch

        if not torch.cuda.is_available():
            raise RuntimeError("QLoRA + GRPO on google/gemma-2-9b-it requires a CUDA GPU. Use method='dev_lora' for CPU LoRA training.")
        from datasets import Dataset
        from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
        from trl import GRPOConfig, GRPOTrainer
        raw = [json.loads(line) for line in dataset_path.read_text(encoding="utf-8").splitlines() if line.strip()] if dataset_path.suffix == ".jsonl" else json.loads(dataset_path.read_text(encoding="utf-8"))
        if not isinstance(raw, list) or not raw or not all(isinstance(row, dict) and row.get("prompt") for row in raw):
            raise ValueError("Training dataset must be a non-empty JSON/JSONL list with a prompt field")
        tokenizer = AutoTokenizer.from_pretrained("google/gemma-2-9b-it")
        tokenizer.pad_token = tokenizer.eos_token
        quantization = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16)
        model = AutoModelForCausalLM.from_pretrained("google/gemma-2-9b-it", quantization_config=quantization, device_map="auto")
        model = get_peft_model(prepare_model_for_kbit_training(model), LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules=["q_proj", "k_proj", "v_proj", "o_proj"], task_type="CAUSAL_LM"))
        dataset = Dataset.from_list(raw)
        output_dir = CHECKPOINT_DIR / job_id
        output_dir.mkdir(parents=True, exist_ok=True)
        def grpo_reward(completions: list[Any], **columns: Any) -> list[float]:
            """GRPO reward: 0.5 factual + 0.3 tone + 0.2 concise.

            Training rows may provide flight_delay, estimated_arrival and
            recovery_recommendation; missing facts score zero rather than being
            invented. This is the same component weighting exposed by /evaluate.
            """
            scores: list[float] = []
            for index, completion in enumerate(completions):
                text = str(completion[0].get("content", "") if isinstance(completion, list) and completion and isinstance(completion[0], dict) else completion).strip()
                lower = text.lower()
                delay = (columns.get("flight_delay") or columns.get("delay_minutes") or [None] * len(completions))[index]
                arrival = (columns.get("estimated_arrival") or [None] * len(completions))[index]
                recommendation = (columns.get("recovery_recommendation") or [None] * len(completions))[index]
                factual_checks = [
                    delay is not None and bool(re.search(rf"\b{delay}\b", lower)),
                    arrival is not None and str(arrival).lower() in lower,
                    recommendation is not None and str(recommendation).lower() in lower,
                ]
                correctness = sum(factual_checks) / len(factual_checks)
                scores.append(0.5 * correctness + 0.3 * tone_score(text) + 0.2 * concise_score(text))
            return scores
        trainer = GRPOTrainer(model=model, reward_funcs=grpo_reward, args=GRPOConfig(output_dir=str(output_dir), num_train_epochs=request.epochs, per_device_train_batch_size=request.batch_size, learning_rate=request.learning_rate, logging_steps=1, save_strategy="epoch", report_to=[]), train_dataset=dataset, processing_class=tokenizer)
        outcome = trainer.train()
        trainer.save_model(str(output_dir))
        tokenizer.save_pretrained(str(output_dir))
        job.update(status="COMPLETED", completed_at=time.time(), checkpoint=str(output_dir), metrics=outcome.metrics)
    except Exception as exc:
        job.update(status="FAILED", completed_at=time.time(), error=str(exc))

@app.post("/train")
async def train(request: TrainingRequest, background_tasks: BackgroundTasks) -> dict[str, Any]:
    try:
        resolve_dataset(request.dataset_path)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    job_id = f"train-{uuid.uuid4().hex[:12]}"
    model_name = "atc-dev-gpt2-lora" if request.method == "dev_lora" else "google/gemma-2-9b-it"
    training_jobs[job_id] = {"id": job_id, "status": "QUEUED", "method": request.method, "model": model_name, "created_at": time.time()}
    background_tasks.add_task(run_real_training, job_id, request)
    return training_jobs[job_id]

class FeedbackEvaluationItem(BaseModel):
    predicted_probability: float = Field(ge=0.0, le=1.0)
    actual_outcome: int = Field(ge=0, le=1)
    validated: bool = False
    quality_score: float = Field(default=0.8, ge=0.0, le=1.0)
    human_accepted: bool = True


class FeedbackBatchEvaluationRequest(BaseModel):
    items: list[FeedbackEvaluationItem] = Field(min_length=1)
    baseline_processing_ms: float = Field(default=1800000.0, gt=0)
    automated_processing_ms: float = Field(default=5000.0, gt=0)


@app.post("/feedback/evaluate")
async def evaluate_feedback_batch(request: FeedbackBatchEvaluationRequest) -> dict[str, Any]:
    validated_items = [item for item in request.items if item.validated and item.quality_score >= 0.6]
    excluded_count = len(request.items) - len(validated_items)
    if not validated_items:
        return {
            "eligible_for_model_update": False,
            "validated_count": 0,
            "excluded_unverified_count": excluded_count,
            "reason": "No validated high-quality feedback records available; unverified feedback excluded.",
        }

    preds = np.array([item.predicted_probability for item in validated_items])
    targets = np.array([item.actual_outcome for item in validated_items])
    brier = float(np.mean((preds - targets) ** 2))
    acceptance_rate = float(np.mean([1.0 if item.human_accepted else 0.0 for item in validated_items]))
    false_positives = sum(1 for item in validated_items if item.predicted_probability >= 0.5 and item.actual_outcome == 0)
    false_negatives = sum(1 for item in validated_items if item.predicted_probability < 0.5 and item.actual_outcome == 1)

    time_saved_ms = request.baseline_processing_ms - request.automated_processing_ms
    lead_time_reduction_pct = (time_saved_ms / request.baseline_processing_ms) * 100.0
    baseline_output = 3600000.0 / request.baseline_processing_ms
    automated_output = 3600000.0 / max(1000.0, request.automated_processing_ms)
    productivity_improvement_pct = ((automated_output - baseline_output) / baseline_output) * 100.0

    return {
        "eligible_for_model_update": True,
        "validated_count": len(validated_items),
        "excluded_unverified_count": excluded_count,
        "brier_score": round(brier, 6),
        "acceptance_rate": round(acceptance_rate, 4),
        "false_positive_rate": round(false_positives / len(validated_items), 4),
        "false_negative_rate": round(false_negatives / len(validated_items), 4),
        "productivity": {
            "time_saved_ms": round(time_saved_ms, 2),
            "lead_time_reduction_pct": round(lead_time_reduction_pct, 2),
            "productivity_improvement_pct": round(productivity_improvement_pct, 2),
        },
    }


class FeedbackSample(BaseModel):
    confidence: float = Field(ge=0.0, le=1.0)
    ratingNorm: float = Field(default=0.8, ge=0.0, le=1.0)
    accepted: int = Field(ge=0, le=1)


class FeedbackRetrainRequest(BaseModel):
    version_tag: str = Field(min_length=1)
    feedback_samples: list[FeedbackSample] = Field(min_length=1)
    evaluation_records: list[FeedbackSample] = Field(default_factory=list)
    seed: int = Field(default=42, ge=0, le=99999)


@app.post("/feedback/retrain")
async def retrain_from_validated_feedback(request: FeedbackRetrainRequest) -> dict[str, Any]:
    import hashlib
    import pickle
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import accuracy_score, brier_score_loss, roc_auc_score
    from app.models.predictive_pipeline import _expected_calibration_error

    # Combine validated feedback + historical evaluation samples with deterministic temporal order
    combined = list(request.evaluation_records) + list(request.feedback_samples)
    if len(combined) < 8:
        # Supplement with deterministic calibration samples from predictive_pipeline synthetic corpus if tiny
        from app.models.predictive_pipeline import generate_synthetic_flight_dataset

        df = generate_synthetic_flight_dataset(n_samples=60, seed=request.seed)
        for _, row in df.iterrows():
            prob = float(max(0.05, min(0.95, 0.25 + 0.5 * row["weather_severity"] + 0.25 * row["airport_congestion"])))
            combined.append(
                FeedbackSample(
                    confidence=prob,
                    ratingNorm=float(1.0 - row["weather_severity"]),
                    accepted=int(row["disrupted"]),
                )
            )

    split_idx = max(2, int(len(combined) * 0.75))
    train_rows = combined[:split_idx]
    heldout_rows = combined[split_idx:]
    if not heldout_rows:
        heldout_rows = combined[-2:]
        train_rows = combined[:-2]

    X_train = np.array([[r.confidence, r.ratingNorm] for r in train_rows], dtype=float)
    y_train = np.array([r.accepted for r in train_rows], dtype=int)
    X_test = np.array([[r.confidence, r.ratingNorm] for r in heldout_rows], dtype=float)
    y_test = np.array([r.accepted for r in heldout_rows], dtype=int)

    baseline_probs = np.clip(X_test[:, 0], 0.0, 1.0)
    baseline_brier = float(brier_score_loss(y_test, baseline_probs))
    baseline_ece = float(_expected_calibration_error(y_test, baseline_probs))

    if len(np.unique(y_train)) < 2:
        # Ensure logistic regression receives both classes cleanly by mirroring boundary sample
        X_train = np.vstack([X_train, [[0.1, 0.1], [0.9, 0.9]]])
        y_train = np.append(y_train, [0, 1])

    clf = LogisticRegression(random_state=request.seed, max_iter=500)
    clf.fit(X_train, y_train)
    cand_probs = np.clip(clf.predict_proba(X_test)[:, 1], 0.0, 1.0)
    cand_preds = (cand_probs >= 0.5).astype(int)

    brier = float(brier_score_loss(y_test, cand_probs))
    ece = float(_expected_calibration_error(y_test, cand_probs))
    acc = float(accuracy_score(y_test, cand_preds))
    roc = float(roc_auc_score(y_test, cand_probs)) if len(np.unique(y_test)) > 1 else 0.5

    ckpt_dir = CHECKPOINT_DIR / "calibrator"
    ckpt_dir.mkdir(parents=True, exist_ok=True)
    safe_tag = re.sub(r"[^a-zA-Z0-9._-]", "_", request.version_tag)
    ckpt_path = ckpt_dir / f"{safe_tag}.pkl"
    ckpt_bytes = pickle.dumps({"version": request.version_tag, "model": clf, "seed": request.seed})
    ckpt_path.write_bytes(ckpt_bytes)
    ckpt_sha = hashlib.sha256(ckpt_bytes).hexdigest()

    return {
        "version_tag": request.version_tag,
        "train_samples": len(train_rows),
        "heldout_samples": len(heldout_rows),
        "brier_score": round(brier, 4),
        "calibration_error": round(ece, 4),
        "baseline_brier_score": round(baseline_brier, 4),
        "baseline_ece": round(baseline_ece, 4),
        "brier_improvement_pct": round(((baseline_brier - brier) / baseline_brier) * 100.0, 2) if baseline_brier > 0 else 0.0,
        "accuracy": round(acc, 4),
        "roc_auc": round(roc, 4),
        "improved_over_baseline": brier < baseline_brier,
        "checkpoint_path": str(ckpt_path),
        "checkpoint_sha256": ckpt_sha,
    }


class ResearchTrialInput(BaseModel):
    system_name: Literal["SINGLE_PROMPT_LLM", "STATIC_RULE_BASED", "PROPOSED_ATC"]
    unaffected_retained: int = Field(ge=0)
    total_unaffected: int = Field(ge=0)
    cfs_feasible: bool
    human_correction_required: bool = False
    official_disruption_ms: int
    inventory_confirmed_ms: int | None = None
    early_warning_ms: int | None = None
    hold_state: Literal["NONE", "SEARCHED", "HELD", "CONFIRMED", "FAILED"] = "NONE"
    provider_ref: str | None = None
    total_recovery_cost_usd: float = Field(ge=0)
    reactive_manual_cost_usd: float = Field(ge=0)


class ResearchBenchmarkEvalRequest(BaseModel):
    trials: list[ResearchTrialInput] = Field(min_length=1)


@app.post("/research/evaluate-metrics")
async def evaluate_research_metrics(request: ResearchBenchmarkEvalRequest) -> dict[str, Any]:
    from app.evaluation.research_metrics import (
        compute_cfs,
        compute_cpr,
        compute_nrcd,
        compute_plg_minutes,
        summarize_distribution,
    )

    by_system: dict[str, dict[str, Any]] = {}
    for system_name in ("SINGLE_PROMPT_LLM", "STATIC_RULE_BASED", "PROPOSED_ATC"):
        rows = [t for t in request.trials if t.system_name == system_name]
        if not rows:
            continue
        cprs = [compute_cpr(r.unaffected_retained, r.total_unaffected) for r in rows]
        feasible_no_corr = sum(1 for r in rows if r.cfs_feasible and not r.human_correction_required)
        cfs_pct = compute_cfs(feasible_no_corr, len(rows))
        plg_results = [
            compute_plg_minutes(
                r.official_disruption_ms,
                r.inventory_confirmed_ms,
                r.early_warning_ms,
                r.hold_state,
                r.provider_ref,
            )
            for r in rows
        ]
        eligible_plgs = [float(p["plg_minutes"]) for p in plg_results if p["eligible"] and p["plg_minutes"] is not None]
        nrcds = [compute_nrcd(r.total_recovery_cost_usd, r.reactive_manual_cost_usd) for r in rows]
        deltas = [float(n["net_recovery_cost_delta_usd"]) for n in nrcds if n["net_recovery_cost_delta_usd"] is not None]
        savings = [float(n["cost_savings_pct"]) for n in nrcds if n["cost_savings_pct"] is not None]
        by_system[system_name] = {
            "trials": len(rows),
            "cpr": summarize_distribution(cprs),
            "cfs_percent": cfs_pct,
            "plg": {**summarize_distribution(eligible_plgs), "eligible_count": len(eligible_plgs)},
            "nrcd_delta_usd": summarize_distribution(deltas),
            "cost_savings_pct": summarize_distribution(savings),
        }

    return {"systems": by_system, "total_trials": len(request.trials)}


@app.get("/training/status")
async def training_status() -> dict[str, Any]:
    return {"jobs": list(training_jobs.values())}

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=os.getenv("ML_SERVICE_HOST", "0.0.0.0"), port=int(os.getenv("ML_SERVICE_PORT", "8000")))
