# MISSING FOLDERS REPORT

Based on the project requirements (Tasks 2-8) and the existing repository state, the following folders need to be created or completed.

## Target Directory Structure

The project should have the following top-level folder structure:

```
packages/
  decision-engine/
  notifications/
  approvals/
  calendar/
  ride-hailing/
  recovery/
  integrations/
  testing/

ml-service/
  app/
    api/
    agents/
    composers/
    rewards/
    training/
    evaluation/
    schemas/
  tests/
  models/
  scripts/
  main.py
  requirements.txt

infrastructure/
  docker/
  monitoring/
  deployment/

docs/
  architecture/
  api/
  security/
  research/

tests/
  unit/
  integration/
  e2e/
  scenarios/
  performance/
```

## Currently Existing Folders (Reused)

### packages/ (already exists)
- `agents/` - 4 Google ADK agents implemented
- `db/` - Drizzle ORM with 19 schemas, 4 repositories
- `event-system/` - Event processor + decision ledger
- `shared/` - 35+ TypeScript interfaces, Zod schemas, utilities
- `mcp-servers/` - 9 MCP server categories
- `verifiers/` - All 14 independent verifiers

### apps/ (already exists)
- `server/` - Fastify backend with SSE, 5 route modules, 3 orchestrators
- `dashboard/` - React + Vite with 2 of 8+ pages implemented

## Missing Folders to Create

### 1. packages/decision-engine/
**Purpose**: Decision engine implementation per Phase 3
**Required Components**:
- Policy engine with NORMAL/WARNING/CRITICAL/CONNECTION policies
- Ordered per-trip event queue
- Event worker
- Append-only decision ledger (already partially in event-system)
- Configurable thresholds from project proposal

**Note**: Decision engine logic exists in `apps/server/src/orchestrators/`. May need to extract/move to `packages/decision-engine/`.

### 2. packages/notifications/
**Purpose**: Four-step notification workflow per Phase 4
**Required Components**:
- Notification composer (DSPy-based per Phase 7)
- Four-step workflow: calendar negotiation → ride-hailing → human approval → quorum tracking
- Notification history tracking
- Channel dispatch (SLACK/EMAIL/SMS/IN_APP)

**Note**: Notification schema exists in `packages/shared/src/schemas/notification.schema.ts`. Notification table exists in DB.

### 3. packages/approvals/
**Purpose**: Backend-enforced human approval and quorum tracking per Phase 4
**Required Components**:
- Approval tracking with 10-min response window
- APPROVED/REJECTED/EXPIRED status tracking
- Quorum counting for multi-approval scenarios
- Approval expiration handling

**Note**: Approval schema and table exist in DB. Approval routes exist in `apps/server/src/routes/orchestration.routes.ts`.

### 4. packages/calendar/
**Purpose**: Calendar negotiation per Phase 4
**Required Components**:
- Calendar event retrieval (MCP read)
- Calendar event creation/update (MCP write)
- Conflict detection
- Executive availability checking

**Note**: Calendar MCP servers exist in `packages/mcp-servers/src/servers/calendar-read.server.ts` and `calendar-write.server.ts`.

### 5. packages/ride-hailing/
**Purpose**: Ride-hailing integration per Phase 4
**Required Components**:
- Ride-hailing provider integration
- ETA estimation
- Fare estimation
- Provider fallback logic

**Note**: Ride-hailing MCP server exists in `packages/mcp-servers/src/servers/ride-hailing.server.ts`. Transportation schema/table exists in DB.

### 6. packages/recovery/
**Purpose**: Multi-leg recovery per Phase 5
**Required Components**:
- Multi-leg dependency tracking
- Duffel test-mode flight search
- Hotel modification workflow
- Downstream recomputation
- Recovery proposal generation

**Note**: Recovery schema and plans exist in DB. Recovery plans routes exist in orchestration routes.

### 7. packages/integrations/
**Purpose**: External service integrations
**Required Components**:
- Duffel API integration (test-mode)
- External booking system hooks
- Webhook handlers
- API gateway configuration

### 8. packages/testing/
**Purpose**: Test scenario infrastructure
**Required Components**:
- Scenario A-F test data
- Brier score computation
- Latency measurement tools
- Notification quality evaluation framework

### 9. ml-service/
**Purpose**: Python 3.11 + FastAPI ML service per Phase 7
**Required Subfolders**:
- `ml-service/app/api/` - REST endpoints
- `ml-service/app/agents/` - ML agent orchestration
- `ml-service/app/composers/` - DSPy notification composers
- `ml-service/app/rewards/` - Correctness/tone/concision rewards
- `ml-service/app/training/` - TRL GRPO pipeline
- `ml-service/app/evaluation/` - Baseline comparison
- `ml-service/app/schemas/` - Pydantic schemas
- `ml-service/tests/` - Unit/integration tests
- `ml-service/models/` - Trained model checkpoints
- `ml-service/scripts/` - Training/evaluation scripts
- `ml-service/main.py` - FastAPI entry point
- `ml-service/requirements.txt` - Dependencies

### 10. infrastructure/
**Purpose**: Docker, monitoring, deployment
**Required Subfolders**:
- `infrastructure/docker/` - Dockerfiles, docker-compose
- `infrastructure/monitoring/` - Prometheus, Grafana configs
- `infrastructure/deployment/` - Deployment scripts

### 11. docs/
**Purpose**: Architecture, API, security documentation
**Required Subfolders**:
- `docs/architecture/` - System architecture diagrams
- `docs/api/` - API reference documentation
- `docs/security/` - Security documentation
- `docs/research/` - Research references

### 12. tests/
**Purpose**: Test suites (unit, integration, e2e)
**Required Subfolders**:
- `tests/unit/` - Unit tests
- `tests/integration/` - Integration tests
- `tests/e2e/` - End-to-end tests
- `tests/scenarios/` - Scenario A-F tests
- `tests/performance/` - Performance benchmarks

## Summary

**Folders already exist (reuse)**: packages/{agents,db,event-system,shared,mcp-servers,verifiers}, apps/{server,dashboard}

**Folders needing creation**: packages/{decision-engine,notifications,approvals,calendar,ride-halling,recovery,integrations,testing}, ml-service/, infrastructure/, docs/, tests/

**Note**: Some of these folders may have partial implementations already in the server codebase that can be referenced rather than created from scratch.