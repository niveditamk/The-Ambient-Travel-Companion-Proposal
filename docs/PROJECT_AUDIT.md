# PROJECT AUDIT REPORT

## Repository Overview
- **Name**: Ambient Travel Companion
- **Type**: Monorepo with npm workspaces
- **Node Version**: >=22.0.0
- **Last Updated**: 2026-11-19

## Directory Structure (Top-Level)

### Packages
| Package | Status | Key Files |
|---------|--------|-----------|
| `packages/agents` | ✅ Implemented | 4 agents (time, risk, impact, connection), schemas |
| `packages/db` | ✅ Implemented | 19 schema files, 4 repositories, drizzle config |
| `packages/event-system` | ✅ Implemented | Event processor, decision ledger, idempotency |
| `packages/shared` | ✅ Implemented | 35+ TypeScript interfaces, Zod schemas, utilities |
| `packages/mcp-servers` | ✅ Implemented | 9 MCP server categories (flight, weather, traffic, calendar, etc.) |
| `packages/verifiers` | ✅ Implemented | All 14 independent verifiers |

### Apps
| App | Status | Key Files |
|-----|--------|-----------|
| `apps/server` | ✅ Implemented | Fastify server, 7 route modules, 3 orchestrators, SSE |
| `apps/dashboard` | ⚠️ Partial | 2 of 8+ pages implemented (RegistrationPage, TripManagementPage) |

### Key Source Files (Non-node_modules)
- `apps/server/src/index.ts` - Server entry with SSE
- `apps/server/src/routes/*.ts` - 5 API route modules
- `apps/server/src/orchestrators/dispatch.ts` - Policy selection
- `apps/server/src/orchestrators/decision.ts` - Deterministic policy enforcement
- `apps/server/src/orchestrators/execution.ts` - Action execution with authorization
- `apps/server/src/sse/flight-events.ts` - SSE infrastructure
- `packages/agents/src/agents/*.ts` - 4 agents
- `packages/verifiers/src/verifiers/*.ts` - All 14 verifiers
- `packages/event-system/src/core/*.ts` - Event processor, ledger
- `packages/mcp-servers/src/servers/*.ts` - 9 MCP categories

## Database
- **ORM**: Drizzle ORM + SQLite
- **Database File**: `apps/server/data/atc.db` (exists with 237KB)
- **Schemas**: 19 schema files defined
- **Migration Status**: Schemas exist but migration needs to be generated/run
- **Seed Data**: `apps/server/src/seed.ts` exists

## API Routes (Server)
- `/api/travellers` - CRUD operations
- `/api/trips` - CRUD operations
- `/api/meetings` - Meeting CRUD
- `/api/hotels` - Hotel reservation CRUD
- `/api/flight-legs` - Flight leg CRUD + status/delay
- `/api/orchestrate/:tripId` - Run agent pipeline
- `/api/approve/:tripId` - Approve/reject recovery plan
- `/api/events` - Event system
- `/api/system` - System routes

## AI Agents (4 implemented)
1. **Time Agent**: Log-normal arrival distribution, P(arrive on time) computation
2. **Risk Agent**: Risk multiplier 1.0-2.0, weather/congestion assessment
3. **Impact Agent**: Meeting weight 0-1, importance/flexibility weighting
4. **Connection Agent**: Connection feasibility probability, buffer computation

## Orchestrators (3 implemented)
1. **Dispatch Orchestrator**: Runs all 4 agents concurrently, determines policy
2. **Decision Orchestrator**: Deterministic policy enforcement, builds decision records
3. **Execution Orchestrator**: Action execution with authorization gate, approval checking

## Verifiers (14 implemented)
1. MCP Contract validation
2. Polling & Ledger Integrity
3. Time Arithmetic range validation
4. Risk Bounds [1.0, 2.0] multiplier validation
5. Impact Scores [0, 1] weight validation
6. Connection Consistency probability/buffer checks
7. Orchestrator Decision policy compliance
8. Notification Quality correctness/tone/concision
9. Calendar Changes conflict/flexibility validation
10. Flight Rebooking no past/departure validation
11. Ride Operations ETA/fare validation
12. Hotel Operations date/status validation
13. Post-Arrival States arrival time recording
14. End-to-End Workflow 7-step validation

## Dashboard (React + Vite)
- **Framework**: React 19 + Vite + Tailwind CSS
- **Implemented Pages**: RegistrationPage.tsx, TripManagementPage.tsx
- **Components**: 20+ UI components, 10+ hooks
- **Remaining Pages**: 6+ pages needed

## Mock Services
- Flight mock server with 6 scenarios (A-F)
- Poller service with 15-min delay detection threshold
- Weather mock service
- Traffic mock service
- Hotel mock service
- Ride-hailing mock service

## What's Missing
1. Database migration not generated/run (drizzle-kit)
2. 6+ dashboard pages not implemented
3. Python ML service not created
4. Flight poller scheduled job not integrated
5. Event system full operational integration
6. Scenario A-F testing not executed
7. Performance measurement not set up
8. ML service (DSPy, GRPO, QLoRA, Gemma-2 9B IT)

## Build & Test Commands
- `npm install` - Install dependencies
- `npm run build` - Build all workspaces
- `npm run test` - Run tests (no test files exist yet)
- `npm run db:generate` - Generate drizzle migration
- `npm run db:migrate` - Run migration
- `npm run db:seed` - Seed test data