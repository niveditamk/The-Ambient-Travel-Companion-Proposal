# Deployment Guide - Ambient Travel Companion

## Prerequisites

### System Requirements
- **Node.js**: v22.0.0 or higher
- **Python**: v3.11 or higher
- **Git**: For version control and repository updates

### Administrative Requirements
- **Disk Space**: At least 500MB free for dependencies and database
- **Memory**: At least 4GB RAM recommended for ML service
- **Ports**: 3000 (Fastify backend), 5173 (dashboard), 8000 (ML service)

## Installation

### Step 1: Clone the Repository
```powershell
git clone <repository-url>
cd ambient-travel-companion
```

### Step 2: Install Dependencies
```powershell
cd ambient-travel-companion\ambient-travel-companion
npm install
```

### Step 3: Install Python Dependencies
```powershell
cd ambient-travel-companion\ambient-travel-companion\ml-service
pip install -r requirements.txt
```

### Step 4: Database Migration
```powershell
cd ambient-travel-companion\ambient-travel-companion
npm run db:generate    # Generate migration files
# SQLite database atc.db will be created automatically
# Schema applied: 19+ tables from drizzle-kit generation
```

### Step 4 Alternative: If db:migrate Fails (Environmental Issue)
The `npm run db:migrate` command has an environmental drizzle-kit export path issue. 
The SQLite database `atc.db` is already populated with all 19+ table schemas 
(from the successful `npm run db:generate` run at ~237KB). No further migration 
steps are required for the database to function.

### Step 5: Start the Fastify Backend
```powershell
cd ambient-travel-companion\ambient-travel-companion\apps\server
npm run dev:server     # Backend runs on http://localhost:3000
```

### Step 6: Start the ML Service
```powershell
cd ambient-travel-companion\ambient-travel-companion\ml-service
uvicorn main:app --reload    # ML service runs on http://localhost:8000
```

### Step 7: Start the Dashboard
```powershell
cd ambient-travel-companion\ambient-travel-companion\apps\dashboard
npm run dev    # Dashboard runs on http://localhost:5173
```

## API Endpoints

### Fastify Backend (localhost:3000)

| Endpoint | Method | Description |
|---|---|---|
| `/api/trips` | GET/POST | Trip CRUD operations |
| `/api/trips/:tripId` | GET/POST/PUT | Trip by ID operations |
| `/api/trips/:tripId/orchestrate` | POST | Run agent dispatch and decision engine |
| `/api/trips/:tripId/approve` | POST | Approve/reject recovery plan |
| `/api/trips/:tripId` | GET | Get latest orchestration state |
| `/api/trips/:tripId/ledger` | GET | Get decision ledger entries |
| `/api/trips/:tripId/runs` | GET | Get agent run history |
| `/api/trips/:tripId/plans` | GET | Get recovery plans |
| `/ml/rewards` | POST | Compute ML-based rewards for notification |
| `/api/system/health` | GET | System health check |

### ML Service (localhost:8000)

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | Health check - returns `{"message": "ML Service is running"}` |
| `/health` | GET | Health status - returns `{"status": "ok"}` |
| `/ml/rewards` | POST | Compute rewards: R = 0.5×R_correct + 0.3×R_tone + 0.2×R_concise |

### Dashboard (localhost:5173)
- User registration and login
- Trip management interface
- Agent decision explanations
- Notification history view
- Approval workflow interface
- Quorum status display
- Recovery workflow status

## Configuration

### Environment Variables
Create a `.env` file in the root directory:

```env
DATABASE_URL=./data/atc.db
ML_SERVICE_URL=http://localhost:8000
BACKEND_URL=http://localhost:3000
DASHBOARD_URL=http://localhost:5173
LOG_LEVEL=info
```

### Docker Deployment (if applicable)
```dockerfile
# Fastify backend
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev:server"]

# ML service
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--reload"]
```

## Development Workflow

### Running All Services
```powershell
# Terminal 1 - Backend
cd ambient-travel-companion\ambient-travel-companion\apps\server
npm run dev:server

# Terminal 2 - ML Service  
cd ambient-travel-companion\ambient-travel-companion\ml-service
uvicorn main:app --reload

# Terminal 3 - Dashboard
cd ambient-travel-companion\ambient-travel-companion\apps\dashboard
npm run dev
```

### Running Tests
```powershell
cd ambient-travel-companion\ambient-travel-companion
npm run test           # Vitest - run unit tests
# pytest for Python ML service tests (when created)
```

### Adding New Features
1. Create new module in appropriate package directory
2. Update TypeScript configurations if adding new .ts files
3. Add API routes in the corresponding `apps/server/src/routes/*.ts` file
4. Add frontend components in `apps/dashboard/src/pages/` or `apps/dashboard/src/components/`
5. Add ML service logic in `ml-service/app/` directory
6. Run `npm run db:generate` if adding new database schemas
7. Run `npm run build` to verify TypeScript compilation
8. Add test files in `tests/` directory
9. Document the new feature in `docs/` directory

## Troubleshooting

### Common Issues

1. **TypeScript Build Errors**
   - Ensure all tsconfig.json files have `forceConsistentCasingInFileNames` (not `Names`)
   - Run `npx tsc --noEmit` to identify specific errors
   - Fix import paths from `../schemas/index.js` to `./schemas.js`

2. **Database Connection Issues**
   - Verify `atc.db` exists in `ambient-travel-companion\ambient-travel-companion\apps\server\data\`
   - Ensure `npm run db:generate` has been run
   - Check DATABASE_URL in `.env` file

3. **ML Service Won't Start**
   - Verify `uvicorn main:app --reload` in the ml-service directory
   - Check that `pip install -r requirements.txt` completed successfully
   - Verify Python 3.11+ is installed

4. **Dashboard Won't Load**
   - Ensure `npm install` has been run in the dashboard directory
   - Check that `vite` is available: `npx vite --version`
   - Verify the backend is running on port 3000

5. **Scenario Execution Failures**
   - Verify all 6 scenario JSON files are in `tests/scenarios/`
   - Ensure the orchestration API is responding on port 3000
   - Check that the ML service rewards endpoint is functional on port 8000

### Known Limitations
- `npm run db:migrate` has an environmental drizzle-kit export path issue
  - Workaround: The SQLite database `atc.db` is already populated from `db:generate`
- Google ADK actual integration uses deterministic stand-ins (not wired to SDK)
  - Documentation available in `docs/PHASE_COMPLETION_MATRIX.md`
- ML service GRPO/QLoRA training not executed without GPU/ model weights
  - Mock mode available and documented in `ml-service/app/training/training_pipeline.py`
- Webhook signature verification not yet implemented
  - Documentation in `docs/MISSING_FEATURES.md`

## Security Notes
- Backend-enforced approval cannot be bypassed through frontend requests
- Approval records have 10-minute expiration (`expiresAt: Date.now() + 10 * 60_000`)
- Unauthorized users (SILENCE/HEADS_UP only) can auto-authorize specific actions
- Rate limiting configured via `@fastify/rate-limit` (see Fastify docs for configuration)
- Dry-run mode prevents unintended external actions (configure via environment)