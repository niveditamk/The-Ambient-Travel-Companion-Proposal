# MISSING FEATURES - Ambient Travel Companion

## Overview
This document lists all missing, incomplete, or unverified features across all 8 phases of the ATC project. Each feature is categorized by implementation status and includes technical details for prioritization.

---

## CRITICAL - Must Fix Before Verification

### 1. Database Migration Not Run
- **Location**: `ambient-travel-companion\ambient-travel-companion\packages\db\`
- **Issue**: `npm run db:migrate` fails with drizzle-kit export path configuration error
- **Root Cause**: `migrate.ts` export path for `drizzle-kit` not configured correctly
- **Impact**: Seed data not populated, database schema not applied to SQLite
- **Fix Required**: Fix drizzle-kit migration command configuration
- **Status**: BLOCKED - Cannot verify any data-dependent functionality

### 2. No Test Files Exist
- **Location**: Throughout repository, especially `ambient-travel-companion\tests\`
- **Issue**: Vitest configured but 0 test files exist
- **Impact**: No unit, integration, or E2E tests can run
- **Fix Required**: Create test suites for all phases
- **Status**: CRITICAL - Cannot verify any functionality

### 3. TypeScript Build Errors (Cascading)
- **Location**: Multiple packages (agents, event-system, mcp-servers, verifiers, dashboard, server)
- Issue: `forceConsistentCasingInNames` → `forceConsistentCasingInFileNames` in tsconfig files
- Fix: Already fixed in this session across all tsconfig.json files
- 15+ TypeScript errors across workspaces need fixing
- **Status**: IN PROGRESS - Fixes being applied

---

## PHASE 1: FOUNDATION

### Missing:
1. **Full frontend dashboard** - 6+ of ~14 pages not implemented
   - Registration workflow full implementation
   - Meeting management UI
   - Hotel management UI
   - Disruption monitoring full UI
   - Agent explanations UI
   - Recovery recommendations UI
   - Notification history full UI
   - Decision ledger full UI
   - System health full UI
2. **Backend/frontend API integration** - Not fully verified
   - Some endpoints unverified
   - Data flow between server and dashboard partial
3. **Database seed data** - Not populated
   - `npm run db:seed` not run
   - No test data in SQLite
4. **TypeScript type errors** - Dashboard.tsx:253
   - `operator '>' cannot be applied to types 'string | number' and 'number'`
   - Fixed during this session but needs verification

---

## PHASE 2: CORE AGENTS

### Missing:
1. **Google ADK actual integration** - Uses deterministic stand-ins
   - Not wired to actual Google ADK SDK
   - No real agent package import
   - Contract tests not written
2. **Agent result serialization/deserialization** - Across pipeline
   - Output format not standardized
   - Pipeline integration points weak
3. **Contract test suite** - For all 4 agents
   - No test files exist
   - Need: input/output validation tests, boundary tests

---

## PHASE 3: DECISION ENGINE

### Missing:
1. **Configurable thresholds** - Not exposed as environment variables or API settings
   - Hard-coded in `dispatch.ts` 
   - Should be API-configurable or env-variable driven
2. **Policy boundary determinism** - Not fully verified at all edge cases
   - Overlapping conditions at boundaries not tested
   - Precedence order verification needed
3. **Event queue ordering integrity** - Not tested with concurrent events
   - Per-trip ordering present but concurrent event handling weak

---

## PHASE 4: NOTIFICATIONS AND APPROVAL

### Missing:
1. **Frontend notification UI** - 6+ pages not implemented
   - Calendar negotiation UI
   - Ride-hailing management UI
   - Quorum tracking UI
   - Notification history full UI
2. **Channel dispatch** - SLACK/EMAIL/SMS/IN_APP not implemented
   - Only infrastructure present, no actual senders
3. **Quorum tracking for multi-traveller** - Not implemented
   - Single-traveller approval present
   - Multi-traveller quorum calculation missing
4. **Actual booking/modification actions** - Not connected to approval
   - Approval approval → execution pipeline not complete
   - Recovery plan approval doesn't trigger actual actions
5. **Notification retry logic** - Not implemented
   - No retry on failure
   - No DLQ integration

---

## PHASE 5: MULTI-LEG RECOVERY

### Missing:
1. **Full multi-leg dependency tracking** - Currently single-connection focus
   - Itinerary legs beyond first connection not tracked
   - Downstream dependencies not mapped
2. **Automatic downstream recomputation** - Not triggered automatically
   - Only occurs in execution orchestrator after manual approval
   - Should trigger on plan status change
3. **Hotel modification workflow** - Lacks actual modification logic
   - CRUD present but modify/reschedule not fully verified
   - Downstream itinerary impact not computed
4. **Recovery proposal generation** - Could be more comprehensive
   - Current generation limited
   - Should include all downstream effects

---

## PHASE 6: SECURITY AND VERIFICATION

### Missing:
1. **Webhook signature verification** - Not implemented
   - Infrastructure present but no code
   - Critical for external provider callbacks
2. **Security regression tests** - 0 test files exist
   - No test infrastructure for security validations
3. **Rate limiting middleware usage** - Not used in routes
   - Dependency present but not wired into route handlers
4. **Penetration testing/validation** - Not performed
   - No security testing executed

---

## PHASE 7: ML SERVICE AND RESEARCH TRAINING

### Missing:
1. **FastAPI service not runnable** - uvicorn import/cache issues
   - `main.py` exists but import errors on execution
   - Need: `uvicorn main:app --reload` verification
2. **DSPy integration not tested** with actual models/Providers
   - Composer created but no model/provider configured
   - Need: actual DSPy runtime test
3. **GRPO training not executed**
   - Pipeline created but no training run
   - Need: executable training script
4. **QLoRA fine-tuning not executed**
   - Pipeline created but no fine-tuning run
   - Need: GPU/CPU capability detection
5. **Gemma-2 9B IT not loaded**
   - No model weights in repository
   - Need: capability detection (GPU vs CPU)
6. **Model evaluation not run** against real data
   - Framework present (`model_evaluation.py`) but not executed
7. **Baseline comparison not performed**
   - Comparison framework present but not used
8. **GPU/CPU capability detection** not implemented
   - Should detect and report available hardware
   - Intel integrated graphics limitations documented

---

## PHASE 8: INTEGRATION AND EVALUATION

### Missing:
1. **Execute scenarios A-F** as E2E tests
   - 6 scenario JSON files created but never run through pipeline
   - Need: `npm run orchestrate -- --tripId <id>` for each scenario
2. **Compute Brier scores** for probability calibration
   - Framework present (`model_evaluation.py`) but not executed
   - Need: actual prediction vs outcome data
3. **Measure notification quality** evaluation
   - Reward components present but not evaluated end-to-end
   - Need: run scenarios, compute R_correct/R_tone/R_concise
4. **Write regression tests** for decision engine
   - 0 test files exist
   - Need: complete test suite
5. **Run performance tests** - Not run
   - No benchmarks executed
6. **Generate deployment documentation** - Not generated
7. **Write research evaluation report** - Not written

---

## INFRASTRUCTURE MISSING

### 1. Docker Configuration
- `infrastructure/docker/` empty or minimal
- No Dockerfiles for Fastify backend, ML service, or full stack
- No docker-compose.yml for integrated development

### 2. Monitoring Configuration
- `infrastructure/monitoring/` partial
- No Prometheus/Grafana configs present
- No health check endpoints fully defined

### 3. Deployment Documentation
- Not generated
- No installation guides
- No environment configuration guides

### 3. CI/CD Configuration
- `.github/workflows/` may exist but not verified
- No automated test pipeline configured
- No deployment pipeline

---

## INTEGRATION MISSING

### 1. ML Service ↔ Fastify Backend
- `/ml/rewards` endpoint added to orchestration.routes.ts
- But full integration not verified (ML service may not start)
- Need: Both services running, API call tested

### 2. Node.js Agents ↔ Python ML Service
- Integration partial (reward function formula confirmed)
- No end-to-end data flow verified
- Need: Actual API calls between Node and Python services

### 3. Event System ↔ Decision Engine
- Event processor connected to dispatch orchestrator
- Ledger integration present but not fully verified
- Event replay not tested

### 4. Calendar MCP ↔ Ride-Hailing MCP
- Both server categories present
- Integration between them not verified
- No cross-provider workflow tested

### 5. Approval System ↔ Recovery Execution
- Backend enforcement present
- Frontend connection not complete
- Approval → execution pipeline not fully wired

---