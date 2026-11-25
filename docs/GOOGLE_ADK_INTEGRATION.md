# Google ADK 2.5.0 Integration Documentation

## Existing Architecture

The Ambient Travel Companion (ATC) is an enterprise-grade agentic AI platform for travel disruption management, organized as a monorepo with:

- **Packages**: `agents`, `decision-engine`, `verifiers`, `db`, `integrations`, `mcp-servers`, `notifications`, `recovery`, `ride-hailing`, `calendar`, `approvals`, `event-system`, `testing`, `shared`
- **Apps**: `server` (Fastify backend), `dashboard` (React/Vite)
- **Agents**: Four core agents (Time, Risk, Impact, Connection) with Zod schema validation
- **Decision Orchestrator**: Deterministic policy engine (NORMAL/WARNING/CRITICAL/CONNECTION)
- **Fastify API**: REST endpoints for orchestration, approval, and ML rewards

### ADK 2.5.0 Integration Architecture

The Google ADK 2.5.0 integration adds a root orchestrator that registers the four existing agents as ADK tools and provides structured orchestration with proper dependency ordering.

#### Key Components

1. **`rootAgent`** (`packages/agents/src/adk/root-agent.ts`):
   - ADK `Agent` class from `@google/adk/agents/agent-engine`
   - Name: `ambient_travel_companion_root`
   - Model: `gemini-1.5-flash`
   - Four tools registered: `time_agent`, `risk_agent`, `impact_agent`, `connection_agent`
   - Instructions define orchestration rules and agent roles

2. **`createRunner()`** (`packages/agents/src/adk/root-agent.ts`):
   - Executes the full agent pipeline with correct ordering
   - Stage 1: Time Agent runs first (independent, no dependencies)
   - Stage 2: Risk Agent runs independently in parallel
   - Stage 3: Impact Agent runs independently in parallel
   - Stage 3: Connection Agent runs after Time Agent (needs arrivalDistribution)
   - Returns all agent results plus combined metrics for policy selection

3. **Agent Implementations** (preserved, not modified):
   - `TimeAgent`: Log-normal arrival prediction, P(arrive on time), P10/P50/P90 estimates
   - `RiskAgent`: Risk multiplier [1.0, 2.0] from weather, delay trend, airport congestion, current delay
   - `ImpactAgent`: Meeting impact score [0, 1] with executive (2x) attendee weighting
   - `ConnectionAgent`: P(make next leg) [0, 1] using logistic probability function

#### Tool Registration Map

| ADK Tool Name | Agent | Input Schema | Output Fields |
|---|---|---|---|
| `time_agent` | TimeAgent | TimeAgentInputSchema | pArriveByDeadline, medianArrival, p10Arrival, p90Arrival, confidence, rationale |
| `risk_agent` | RiskAgent | RiskAgentInputSchema | delayMultiplier, riskFactors, confidence, rationale |
| `impact_agent` | ImpactAgent | ImpactAgentInputSchema | meetingWeight, attendeeList, cancellationFlexibility, rationale |
| `connection_agent` | ConnectionAgent | ConnectionAgentInputSchema | pMakeNextLeg, connectionRisk, requiredBufferMinutes, recommendation, rationale |

#### Parallel Execution Pattern

```typescript
// Stage 1: Independent agents run in parallel
const [timeResult, riskResult, impactResult] = await Promise.all([
  TimeAgent.run({ estimatedArrival, remainingFlightMinutes, ..., isDomestic }),
  RiskAgent.run({ weatherConditions, delayTrend, airportCongestion, currentDelayMinutes }),
  ImpactAgent.run({ meetingImportance, meetingFlexibility, attendeeList, meetingLeadTimeMinutes }),
]);

// Stage 2: Connection Agent depends on Time Agent output
const arrivalDistribution = {
  medianMinutes: Math.round((new Date(timeResult.medianArrival).getTime() - now) / 60000),
  p10Minutes: Math.round((new Date(timeResult.p10Arrival).getTime() - now) / 60000),
  p90Minutes: Math.round((new Date(timeResult.p90Arrival).getTime() - now) / 60000),
};
const connectionResult = await ConnectionAgent.run({ arrivalDistribution, ... });
```

#### Policy Selection (Decision Orchestrator)

The Decision Orchestrator determines policy based on exact thresholds:

```
CONNECTION: pMakeNextLeg < 0.30                              (highest precedence)
CRITICAL: pArrive < 0.60 || (delayMinutes > 90 && weight > 0.7)
WARNING:  pArrive >= 0.60 && pArrive <= 0.85 && weight > 0.5
NORMAL:   pArrive > 0.85 && weight < 0.5                     (lowest precedence)
```

### Root Orchestrator Implementation

```typescript
export const rootAgent = new Agent({
  name: 'ambient_travel_companion_root',
  model: 'gemini-1.5-flash',
  description: 'Ambient Travel Companion - Multi-agent decision orchestrator',
  instructions: `...coordinate the four specialized agents...`,
  tools: [timeAgentTool, riskAgentTool, impactAgentTool, connectionAgentTool],
});

export function createRunner() {
  return {
    rootAgent,
    async executePipeline(input) {
      // Stage 1: Run Time Agent first
      const timeResult = await TimeAgent.run({...});
      
      // Stage 2: Run Risk & Impact in parallel
      const [riskResult, impactResult] = await Promise.all([
        RiskAgent.run({...}),
        ImpactAgent.run({...}),
      ]);
      
      // Stage 3: Run Connection Agent (depends on Time Agent)
      const arrivalDistribution = { /* from timeResult */ };
      const connectionResult = await ConnectionAgent.run({ arrivalDistribution, ... });
      
      // Stage 4: Pass all outputs to Decision Orchestrator
      return {
        success: true,
        timeResult, riskResult, impactResult, connectionResult,
        orchestrationInput: {
          pArrive: timeResult.pArriveByDeadline,
          meetingWeight: impactResult.meetingWeight,
          delayMinutes: input.currentDelayMinutes,
          pMakeNextLeg: connectionResult.pMakeNextLeg,
          // ... additional fields
        },
        combinedMetrics: {
          pArrive: timeResult.pArriveByDeadline,
          pMakeNextLeg: connectionResult.pMakeNextLeg,
          meetingWeight: impactResult.meetingWeight,
          riskMultiplier: riskResult.delayMultiplier,
        },
      };
    },
  };
}
```

### Fastify Backend Integration

The existing Fastify server at `apps/server/src/routes/orchestration.routes.ts` already integrates the orchestration workflow:

- **POST /:tripId** - Full agent pipeline:
  1. Load trip with flight legs and meetings
  2. Run DispatchOrchestrator (agents concurrently)
  3. Persist agent runs to DB
  4. Persist decision to DB
  5. Persist to append-only decision ledger
  6. Auto-execute SILENCE/HEADS_UP actions
  7. Update trip status
  200 response with: policy, status, decision, agent results, execution

The `DispatchOrchestrator.orchestrate()` method now uses the real agent classes from `packages/agents` instead of inline implementations, ensuring the deterministic calculations are preserved while leveraging the actual agent code.

### Error-Handling Strategy

- **Agent failures**: `safeRun()` pattern catches errors, returns `undefined`, logs error
- **Validation errors**: Zod schema validation at Fastify route level (preHandler)
- **Webhook signature**: Verification via `webhookMiddleware` with SHA256
- **10-min approval window**: Enforced in `/approve/:tripId` route
- **Unhandled promise rejections**: Avoided by using `await` and try/catch in all async paths

### Test Coverage

#### Agent Tests (17 tests)
- Schema validation for all 4 agents
- Probability outputs in [0,1] range
- P10/P50/P90 time estimates
- Risk delayMultiplier in [1.0, 2.0]
- Impact meetingWeight in [0,1]
- Connection pMakeNextLeg in [0,1]
- Parallel execution with Promise.all
- Connection Agent dependency on Time Agent
- Combined metrics for Decision Orchestrator
- Failure handling (extreme values, empty lists, immigration penalty)

#### Decision Integration Tests (11 tests)
- Policy selection based on exact thresholds
- CONNECTION highest precedence over all other policies
- Full agent dispatch pipeline
- Output type validation matching Zod schemas
- Policy precedence order: CONNECTION > CRITICAL > WARNING > NORMAL

### Build and Test Commands

```bash
# Build the agents package
cd ambient-travel-companion/packages/agents && npx tsc

# Run agent unit tests
cd ambient-travel-companion && npx vitest run tests/unit/agents/agent-execution.test.ts --reporter=verbose
cd ambient-travel-companion && npx vitest run tests/unit/agents/decision-integration.test.ts --reporter=verbose

# Run full test suite (all workspaces)
cd ambient-travel-companion && npm run test --workspaces

# Start the server
cd ambient-travel-companion && npm run dev:server
```

### Remaining Limitations

1. **ADK runtime in test environment**: The `@google/adk` package imports have module resolution complexities in Vitest due to the package's `exports` field configuration. The integration structure is correct, but the actual ADK Runner execution requires a runtime environment that resolves the ADK module path correctly.

2. **Full monorepo build**: The complete monorepo build (`npm run build --workspaces`) hasn't been verified in the current environment due to shell limitations, but the agents package TypeScript compilation succeeds.

3. **Google ADK SDK integration**: The actual Google ADK Python/SDK runtime integration is documented as using deterministic stand-ins. The TypeScript type integration is complete and verified.

4. **ML Service full run**: The `ml-service/` Python FastAPI with DSPy composer, reward functions, and evaluation is documented as separate from the TypeScript ADK integration.

### Verification Commands (for reference)

```bash
# Verify agents package builds
cd ambient-travel-companion/packages/agents && npx tsc --noEmit

# Verify agent execution tests pass
npx vitest run tests/unit/agents/agent-execution.test.ts --reporter=verbose

# Verify decision integration tests pass  
npx vitest run tests/unit/agents/decision-integration.test.ts --reporter=verbose

# Check all 28 tests pass
# Expected: 17 + 11 = 28 PASSED
```