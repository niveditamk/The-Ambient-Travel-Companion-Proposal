# Ambient Travel Companion (ATC) — Source-Code-Only Academic Submission

Dual-portal agentic travel disruption management platform with independent **Customer Website** (`:5173`), **Admin Operations Portal** (`:5174`), **Fastify + Drizzle SQLite + Google ADK Backend** (`:3000`), and **Python FastAPI + Scikit-learn + DSPy + PyTorch/PEFT ML Service** (`:8000`).

Runs directly from source code in **Microsoft Visual Studio Code** without compiled `.exe` binaries.

---

## 1. Prerequisites

- **Node.js** `22 LTS` (or `>= 22.0.0`) and `npm`
- **Python** `3.11+` (`python` on PATH; Windows `py -3.11` also supported)
- **Microsoft Visual Studio Code** (recommended extensions listed in `.vscode/extensions.json`)
- **Optional (for live Gemma-2 9B inference):** Local Ollama (`http://localhost:11434`) with `gemma2:9b-instruct-q4_0` pulled (`ollama pull gemma2:9b-instruct-q4_0`)

---

## 2. Project Structure

```text
ATC-Project/
├── ATC-Customer-Website/   # Independent Traveller Website (React + Vite + Tailwind, :5173)
├── ATC-Admin-Website/      # Independent Staff Operations Portal (React + Vite + Tailwind, :5174)
├── ATC-Backend/
│   ├── server/             # Fastify REST/SSE API, Auth/RBAC, Orchestrators, Services
│   ├── packages/           # Shared schemas, DB layer, Agents (1–8), Event System, MCP, Verifiers (1–14)
│   ├── ml-service/         # Python FastAPI service: Scikit-learn, DSPy, PyTorch LoRA, Reward & Research Metrics
│   ├── migrations/         # Drizzle SQLite schema migrations
│   └── package.json
├── tests/                  # Integration, Scenarios A–F, Unit, and Playwright Dual-Website E2E tests
├── scripts/                # Cross-platform CLI (`atc-cli.js`) and PowerShell helpers
├── .vscode/                # VS Code settings, tasks, extensions, and F5 Run & Debug configs
├── package.json            # Root npm scripts (`setup`, `build`, `dev`, `test`, `stop`, ...)
├── .env.example            # Root environment configuration reference
└── README.md
```

---

## 3. Quick Start in Microsoft Visual Studio Code

1. Open the **`ATC-Project`** folder in Visual Studio Code (`File -> Open Folder... -> ATC-Project`).
2. Open the VS Code integrated terminal and run first-time setup:
   ```bash
   npm run setup
   ```
   `npm run setup` creates `.env` files from `.env.example`, installs npm dependencies across all projects, builds backend TypeScript packages, creates `ATC-Backend/ml-service/.venv`, installs Python ML requirements, initializes `ATC-Backend/database/atc.db` with sample data, and trains the local CPU `dev_lora` checkpoint (`ATC-Backend/ml-service/data/checkpoints/dev-default`).
3. Start all 4 services (`:8000`, `:3000`, `:5173`, `:5174`):
   ```bash
   npm run dev
   ```
   Or press **`F5`** in VS Code (**Run and Debug**) and choose one of:
   - **`Complete Project`** (launches Python ML Service, Backend, Customer Website, and Admin Website together)
   - **`Customer Website`** (`http://localhost:5173`)
   - **`Admin Website`** (`http://localhost:5174/login`)
   - **`Backend`** (`http://localhost:3000`)
   - **`Python ML Service`** (`http://localhost:8000`)

---

## 4. Available Root `npm` Commands

| Command | Description |
| :--- | :--- |
| `npm run setup` | Install Node & Python dependencies, build packages, initialize SQLite DB, and train CPU dev LoRA checkpoint |
| `npm run build` | Build backend packages, Customer Website, and Admin Website |
| `npm run dev` | Start ML Service (`8000`), Backend (`3000`), Customer (`5173`), and Admin (`5174`) |
| `npm run customer` | Start Customer Website dev server (`http://localhost:5173`) |
| `npm run admin` | Start Admin Website dev server (`http://localhost:5174`) |
| `npm run backend` | Start Fastify Backend server (`http://localhost:3000`) |
| `npm run ml` | Start Python FastAPI ML Service (`http://localhost:8000`) |
| `npm run test` | Run Customer, Admin, Backend (isolated `atc-test.db`), Python ML (`pytest`), and Playwright E2E tests |
| `npm run test:ml` | Run Python ML `pytest` suite with coverage |
| `npm run test:e2e` | Run Playwright dual-website browser E2E tests |
| `npm run train:ml` | Re-train the local CPU PyTorch/PEFT dev LoRA notification checkpoint |
| `npm run eval:ml` | Run Scikit-learn vs baseline predictive benchmarks and notification reward evaluation |
| `npm run stop` | Stop running ATC development servers on ports `8000`, `3000`, `5173`, `5174` |

---

## 5. AI & ML Reproducibility

- **Agents & Orchestration:** Time, Risk, Impact, Connection, Recovery Planning, Notification Negotiation, Analytics Intelligence, and Google ADK orchestration (`ATC-Backend/packages/agents`, `ATC-Backend/server/src/orchestrators`).
- **Predictive ML & Research Metrics:** Temporal 75/25 Scikit-learn benchmark pipeline, Brier/ECE calibration, CPR, CFS, PLG, and NRCD (`ATC-Backend/ml-service/app/models/predictive_pipeline.py`, `app/evaluation/research_metrics.py`).
- **DSPy & LoRA Notification Composer:** Supports live Ollama `gemma2:9b-instruct-q4_0` (`dspy-ollama-gemma`) and local CPU PyTorch/PEFT `dev_lora` (`dspy-dev-lora`). Full 4-bit QLoRA + TRL GRPO fine-tuning on `google/gemma-2-9b-it` is also implemented (`scripts/train_notification_model.py --method grpo_qlora`) for CUDA GPU environments.
