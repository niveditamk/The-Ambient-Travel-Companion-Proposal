# Dual-Website Monorepo System Architecture

Ambient Travel Companion separates the customer booking/travel concierge experience from enterprise airline operations into two independent Vite React web applications backed by one shared Node.js/Fastify server and Python ML engine:

1. **Customer Website (`apps/customer-portal`, port `5173`)** — Commercial airline interface for passengers (`TRAVELLER` / `CUSTOMER`), including public flight search (`http://localhost:5173/`).
2. **Administrator Website (`apps/admin-portal`, port `5174`)** — Enterprise operations, multi-agent telemetry, approval quorum, verifiers, and ML evaluation interface for internal staff (`ADMIN` / `APPROVER` / `OPERATOR` / `VIEWER`).
3. **Common Backend API (`apps/server`, port `3000`)** — Fastify API server with SQLite + Drizzle ORM (`@atc/db`), Google ADK root/subagent orchestration (`@atc/agents`), persistent event queue (`@atc/event-system`), Duffel test-mode / sandbox provider adapters, and real-time Server-Sent Events (`/sse`).
4. **Python AI/ML Service (`apps/ml-service`, port `8000`)** — FastAPI + Scikit-learn + DSPy + PyTorch/TRL service providing arrival probability, risk multiplier, connection probability, and continuous checkpoint retraining.
5. **Windows Desktop Launchers (`apps/desktop`)** — Dual standalone executables (`ATC-Customer.exe` and `ATC-Admin.exe`) serving the respective production React `dist/` bundle via the Fastify backend.
