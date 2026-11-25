# Deployment Guide

## 1. Local Production Bundle (Windows / Node + Python)
1. Build workspaces: `npm run build`
2. Run DB push/seed: `npm run db:migrate && npm run db:seed`
3. Start ML Service (`apps/ml-service`): `.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000`
4. Start API + Dashboard server (`apps/server`): `PORT=3002 HOST=127.0.0.1 DASHBOARD_DIST_DIR=../dashboard/dist node dist/index.js`
   Or run the unified PowerShell launcher: `powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1`.

## 2. Containerized Stack (`deployment/docker/compose.yml`)
- Services defined in `deployment/docker/compose.yml`:
  - `server` (`deployment/docker/Dockerfile.server`): builds `@atc/shared`, `@atc/agents`, and Fastify server.
  - `ml-service` (`deployment/docker/Dockerfile.ml`): Python 3.11 + FastAPI Uvicorn server.
  - `dashboard` (`deployment/docker/Dockerfile.dashboard`): Vite static bundle served via Nginx (`nginx.conf`) proxying `/api/*`.
- Note: Set production `JWT_SECRET`, `WEBHOOK_SECRET`, `APPROVAL_SERVICE_TOKEN`, and vendor keys via runtime secret manager before switching `DRY_RUN_MODE=false`.
