# ML Service Architecture

Implemented in `apps/ml-service/` (Python 3.11 + FastAPI):

- **Statistical Endpoints (`main.py`)**:
  - `POST /predict/arrival` — Log-normal survival analysis (`p10`, `p50`, `p90`, `p_arrive_by_deadline`).
  - `POST /predict/risk` — Calibrated delay risk multiplier (`[1.0, 2.0]`) and risk factor attribution.
  - `POST /predict/connection` — Connection transfer probability (`p_make_next_leg`) & threshold recommendation.
- **Scikit-learn Temporal Benchmark Pipeline (`app/models/predictive_pipeline.py`)**:
  - Trained on a reproducible time-ordered `synthetic_benchmark_dataset` (900 train / 300 temporal test rows) comparing `rule_based_baseline`, `LogisticRegression`, `RandomForestClassifier`, and `GradientBoostingClassifier` across Accuracy, Precision, Recall, F1, ROC-AUC, Brier Score, and ECE, plus `GradientBoostingRegressor` vs mean baseline (MAE/RMSE).
  - Exposed via `GET /analytics/models`, `POST /analytics/retrain`, `POST /predict/disruption`, and proxied by Fastify `/api/ml/*`.
- **DSPy 3.5 Composer & LoRA Training (`app/composers/dspy_composer.py`, `app/training/dev_trainer.py`)**:
  - **CPU Development Path (`method="dev_lora"`, `inference_mode="dev_lora"`)**: Uses Hugging Face `GPT2LMHeadModel` + `peft` `LoraConfig` + DSPy 3.5 `Engine` (`complete(Request) -> Response`) for genuine offline/CPU training, checkpoint persistence, reload, and reward-scored generation without needing an 18 GB GPU.
  - **GPU Production Path (`method="grpo_qlora"`, `inference_mode="ollama"`)**: Retains `google/gemma-2-9b-it` + 4-bit `BitsAndBytesConfig` + `trl` `GRPOTrainer` and Ollama `gemma2:9b-instruct-q4_0` integration for CUDA hosts.
