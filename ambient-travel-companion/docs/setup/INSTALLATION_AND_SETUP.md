# Installation & Environment Setup

## 1. Prerequisites
- **Node.js**: v22 LTS+ (`node -v`) and npm 11+
- **Python**: 3.11 (`apps/ml-service/.venv` already pre-configured on Windows)

## 2. Install & Build

```powershell
cd ambient-travel-companion

# Node monorepo install & build
npm install
npm run build --workspace=@atc/shared
npm run build --workspace=@atc/agents
npm run build --workspace=@atc/server
npm run build --workspace=@atc/dashboard

# Database schema push & seed
npm run db:migrate
npm run db:seed

# Python ML Service setup
cd apps/ml-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt pytest pytest-cov ruff
```

## 3. Environment Variables (`.env`)
Copy `.env.example` to `apps/server/.env`. Defaults keep `DRY_RUN_MODE=true` so tests and demos never charge real vendor accounts. Set vendor keys (`AEROAPI_KEY`, `OPENWEATHERMAP_KEY`, `DUFFEL_TOKEN`, `TOMTOM_KEY`, `TWILIO_*`, `SLACK_*`, `RESEND_API_KEY`) and feature flags (`USE_LIVE_*_API=true`, `DRY_RUN_MODE=false`) to enable outbound vendor HTTP calls.
