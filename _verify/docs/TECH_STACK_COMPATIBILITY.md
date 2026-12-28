# Technology Stack Compatibility & Verification Report

Generated after verifying local runtimes, dependencies, and execution behavior in `ambient-travel-companion`.

## 1. Runtime & Build Environment

| Component | Target Stack | Observed Environment / Package | Status | Notes |
| --- | --- | --- | --- | --- |
| Node.js | Node.js 22 LTS | Node `v24.18.1`, npm `11.16.0` | Compatible (Newer LTS/Current) | Workspace packages and Vitest run cleanly on Windows. |
| TypeScript Backend | Fastify + Zod + Drizzle ORM + SQLite (`@libsql/client`) | Fastify + Zod + Drizzle + SQLite verified in `apps/server` | Compatible | Uses `@libsql/client` SQLite file (`apps/server/data/atc.db`), PostgreSQL-portable schema structure in `apps/server/src/db/schema.ts`. Note `@atc/shared` and `@atc/agents` must be built before server/dashboard (`tsc`). |
| Frontend | React + Vite + TypeScript + Tailwind CSS + Charts | React 18 + Vite + Tailwind CSS + native SVG/Tailwind data bars | Compatible (`recharts` absent) | `recharts` is not in `apps/dashboard/package.json`; charts use native HTML/SVG components fed by live SQLite `/api/analytics/overview` and `/api/ml/models`. |
| Agentic Framework | Google ADK for TypeScript | `@google/adk` v2.5.0 integrated in `packages/agents/src/adk/root-agent.ts` | Compatible (Deterministic + ADK Tools) | Agents 1–4 run via ADK `FunctionTool` wrappers + deterministic TypeScript logic; Agents 6–8 (`RecoveryPlanningAgent`, `NotificationNegotiationAgent`, `AnalyticsIntelligenceAgent`) implemented with Zod schemas and contracts. |
| Python Runtime | Python 3.11 | Python `3.11.9` in `apps/ml-service/.venv` | Compatible | FastAPI + Uvicorn + Pydantic v2 + HTTPX verified. |
| ML Libraries | Scikit-learn, Pandas, NumPy, SciPy | Verified installed (`find_spec == True`) in `.venv` | Compatible & Verified | Powers `apps/ml-service/app/models/predictive_pipeline.py` (Logistic Regression, Random Forest, Gradient Boosting Classifier/Regressor, Brier/ROC-AUC/ECE). |
| Deep Learning / Fine-Tuning Stack | PyTorch, Transformers, PEFT, TRL | Verified installed (`find_spec == True`) in `.venv` | Installed (GPU/Weights Bound) | Training pipeline (`apps/ml-service/app/training/grpo_trainer.py`) exists; local QLoRA/GRPO on 9B weights requires a CUDA GPU (unavailable in CPU-only local mode). |
| Prompt / LLM Framework | DSPy + Gemma-2 9B IT | `dspy` **not installed** (`find_spec == False`); local Ollama (`11434`) returns `403` / unavailable | Blocked / Unavailable Locally | `/compose-notification` and `/model/status` explicitly report missing DSPy/Ollama state (`HTTP 503`) rather than fabricating Gemma inference. Deterministic TypeScript agent composer handles operational messaging. |
| Testing | Vitest + Pytest | `vitest` installed & passing; `pytest` **not installed** (`find_spec == False`) | Partially Available | TypeScript unit/integration/E2E suite runs via `npx vitest run`; Python ML tests run via stdlib `python -m unittest`. |
| Containers & Desktop `.exe` | Docker Compose + Windows `.exe` | Docker daemon/config returns exit `125` in sandbox; unsigned `.exe` blocked by Windows App Control | Host-Restricted | `apps/desktop/launch-atc.ps1` reliably launches server (`3001`/`3002` port fallback), FastAPI (`8000`), and dashboard UI via trusted `node.exe` and `.venv/Scripts/python.exe`. |

## 2. Gemma-2 9B IT Hardware & Inference Feasibility

- **Model**: `google/gemma-2-9b-it` (or Ollama `gemma2:9b-instruct-q4_0`).
- **Hardware Requirement**: ~18 GB VRAM in FP16, or ~6–8 GB RAM/VRAM in 4-bit GGUF quantization (`q4_0`) plus license acceptance on Hugging Face.
- **CPU Fallback & Honesty Guarantee**: The system **does not silently swap Gemma-2 9B IT for a fake stub**. Predictive analytics (`/predict/arrival`, `/predict/risk`, `/predict/connection`, `/predict/disruption`) run deterministically on CPU via log-normal statistics and Scikit-learn models, while LLM-dependent endpoints (`/predict`, `/compose-notification`) verify Ollama connectivity first and return explicit `503` diagnostics when unavailable.
