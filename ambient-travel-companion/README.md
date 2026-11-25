# Ambient Travel Companion (ATC)

Enterprise Agentic AI Travel Disruption Management Platform combining multi-agent orchestration (Google ADK for TypeScript), deterministic decision policies, human-in-the-loop RBAC quorum approvals, event-driven processing, 14 independent verifiers, and Python FastAPI / Scikit-learn / DSPy / PEFT ML services.

## Repository Layout

- `apps/server/` — Fastify REST & SSE backend, Drizzle ORM SQLite database, RBAC auth, OpenAPI (`/documentation`), and proxy routes.
- `apps/dashboard/` — React 19 + Vite + Tailwind CSS enterprise dashboard with live SSE streams, browser GPS tracking, and analytics charts.
- `apps/ml-service/` — Python 3.11 FastAPI microservice (Log-Normal statistical predictors, Scikit-learn temporal benchmarks, DSPy 3.5 composer, CPU `dev_lora` trainer, and GPU `google/gemma-2-9b-it` QLoRA/GRPO trainer).
- `apps/desktop/` — Windows desktop launcher (`launch-atc.ps1`, `Program.cs`, `build-exe.ps1`).
- `packages/` — Workspace packages: `shared`, `db`, `agents`, `decision-engine`, `event-system`, `mcp-servers`, `notification-engine`, `verifiers`, `approvals`, `calendar`, `recovery`, `ride-hailing`, `integrations`.
- `tests/` — Vitest unit/integration/E2E suites, canonical Scenarios A–F E2E tests, React Testing Library component tests, and Playwright browser specs.
- `docs/` — Separated architecture, API, setup, deployment, testing, and evaluation documentation.

## Quick Start

```powershell
# 1. Build packages, server, and dashboard
npm run build

# 2. Launch Full Stack (Fastify API + Dashboard + Python ML Service)
powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1
```

- **Dashboard UI**: `http://127.0.0.1:3001` (or next free port such as `3002`)
- **OpenAPI / Swagger Docs**: `http://127.0.0.1:<port>/documentation`
- **Tests & Quality**: `npm test`, `npm run test:coverage`, `npm run test:e2e`, `npm run test:ml`, `npm run lint`, `npm run lint:py`
