# ML Service Architecture & Evaluation Report

Implemented in `apps/ml-service/` (canonical Python 3.11 + FastAPI service).

## Components & Capabilities

- **Statistical Endpoints (`main.py`)**:
  - `POST /predict/arrival`: Log-normal arrival probability (`p10_minutes`, `p50_minutes`, `p90_minutes`, `p_arrive_by_deadline`).
  - `POST /predict/risk`: Delay risk multiplier (`[1.0, 2.0]`) and contributing factor list.
  - `POST /predict/connection`: Transfer probability (`p_make_next_leg`) and threshold recommendation (`REBOOK_IMMEDIATELY` / `PROCEED`).
- **Scikit-learn Temporal Benchmark Pipeline (`app/models/predictive_pipeline.py`)**:
  - Evaluated on a reproducible `synthetic_benchmark_dataset` (900 temporal train rows / 300 held-out test rows, disruption base rate `34.67%`).
- **DSPy 3.5 Composer & Composite Reward (`app/composers/dspy_composer.py`, `app/rewards/reward_functions.py`)**:
  - Enforces composite reward: `R = 0.5 * R_correct + 0.3 * R_tone + 0.2 * R_concise`.
- **CPU Dev LoRA vs CUDA GPU Fine-Tuning (`app/training/dev_trainer.py`, `app/training/training_pipeline.py`)**:
  - **Local CPU Hardware Verified (`torch 2.5.1+cpu`, `cuda: False`)**: Compact CausalLM + PEFT LoRA checkpoint training, save, reload, and generation (`test_dev_lora_training_and_inference`), plus live Ollama `gemma2:9b-instruct-q4_0` structured inference.
  - **GPU Production Fine-Tuning**: `google/gemma-2-9b-it` + 4-bit `bitsandbytes` QLoRA + `trl` `GRPOTrainer` requires a CUDA-capable GPU host.

## Measured Scikit-learn Holdout Benchmarks

| Model | Accuracy | Precision | Recall | F1 | ROC-AUC | Brier Score ↓ | ECE ↓ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `rule_based_baseline` | 0.6733 | 0.5536 | 0.2981 | 0.3875 | 0.6717 | 0.2106 | 0.0749 |
| `logistic_regression` *(Selected)* | 0.6833 | 0.5789 | 0.3173 | 0.4099 | **0.7149** | **0.1980** | 0.0257 |
| `random_forest` | **0.7000** | **0.6522** | 0.2885 | 0.4000 | 0.6950 | 0.2035 | **0.0227** |
| `gradient_boosting` | 0.6467 | 0.4833 | 0.2788 | 0.3537 | 0.6735 | 0.2120 | 0.0344 |

Delay Duration Regression (`GradientBoostingRegressor` vs `mean_baseline` on held-out split):
- `GradientBoostingRegressor`: **MAE = 19.698 min**, **RMSE = 27.964 min**
- `mean_baseline`: MAE = 25.134 min, RMSE = 33.286 min

Pytest Verification: `pytest tests --cov=app --cov-report=term-missing -v` -> **11 / 11 passed (`12.59s`), `67%` total `app` statement coverage (`predictive_pipeline.py`: 99%, `dspy_composer.py`: 98%, `dev_trainer.py`: 98%)**, `ruff check`: **0 errors**.
