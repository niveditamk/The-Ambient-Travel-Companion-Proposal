# AI/ML Master Audit

Audit date: 2026-11-24

## Scope and method

Read-only audit scope: packages/shared, packages/agents, packages/mcp-servers,
packages/event-system, packages/verifiers, packages/notification-engine,
apps/ml-service, apps/server, apps/dashboard, tests, and docs.

Status is based on source, contracts, integration, and execution evidence. A
source file or documentation claim alone is not treated as working functionality.

| Status | Definition |
|---|---|
| COMPLETED | Executable implementation with supporting integration and test evidence. |
| PARTIAL | Implementation exists but has material integration, test, fidelity, or provider gaps. |
| MISSING | No corresponding executable component was found. |
| BLOCKED | Code path exists but required runtime, model, GPU, credential, or provider is unavailable. |

## Evidence collected

- Dashboard and server TypeScript type checks and production builds passed.
- ML service Python bytecode compilation passed, but this is not a FastAPI or ML
  runtime test.
- Workspace tests: webhook security verifier reported 17 passing tests; several
  workspace packages report no tests.
- Root test run: 71 passed, 8 failed, three suites could not load, and one
  unhandled rejection occurred.
- Ollama is installed, but Ollama was unreachable at localhost port 11434. There
  is no evidence of downloaded Gemma weights or real inference.
- The active Python interpreter could not import FastAPI. Therefore ML
  dependencies are declared but not installed/executed in this environment.

## Executive findings

1. Core travel decisions are deterministic TypeScript heuristics, not live
   multi-agent or LLM decisions.
2. The server dispatch orchestrator duplicates simplified inline versions of
   Time, Risk, Impact, and Connection logic instead of invoking the agents in
   packages/agents.
3. Every MCP adapter defaults to mock/in-memory behavior. No live provider
   implementation was found in those adapters.
4. Active ML source has real Ollama, Gemma, DSPy, and GPU QLoRA/GRPO paths, but
   none has runtime evidence because Ollama and Python dependencies are absent.
5. Calendar negotiation, flight recovery, hotel recovery, and ride recovery
   agents are absent. MCP-shaped mock adapters do not constitute recovery agents.
6. Root tests are not release-ready. Three suites have broken imports/syntax and
   verifier contracts fail at runtime.
7. Existing documentation overstates verified functionality. One dashboard
   document says all pages use real API data, while dashboard source retains
   canned telemetry and several prose-only feature routes.

## Agent and orchestration matrix

| Component | Status | Existing executable files | Contract and actual behavior | Missing, mocked, or hardcoded evidence | Tests/evidence |
|---|---|---|---|---|---|
| Time Agent | PARTIAL | packages/agents/src/agents/time-agent.ts; duplicate inline logic in apps/server/src/orchestrators/dispatch.ts | Zod input/output contracts in packages/agents/src/agents/schemas.ts. Log-normal CDF returns arrival probability and percentiles. | Fixed sigma 0.25; domestic buffer and server terminal/traffic values are static. Server does not call package agent. | Agent contract/execution tests passed; no live travel-data evidence. |
| Risk Agent | PARTIAL | packages/agents/src/agents/risk-agent.ts; duplicate inline dispatcher | Weather, trend, congestion, and delay map to a bounded multiplier. | Static mappings; airline factor declared but unused; server dispatcher ignores weather argument. | Agent tests passed; no live weather/traffic data. |
| Impact Agent | PARTIAL | packages/agents/src/agents/impact-agent.ts; duplicate inline dispatcher | Meeting/attendee data maps to weight, flexibility, and rationale. | Server dispatcher returns no attendees and fixed rules; no calendar negotiation. | Agent tests passed; no provider evidence. |
| Connection Agent | PARTIAL | packages/agents/src/agents/connection-agent.ts; duplicate inline dispatcher | Arrival distribution/MCT/transfer/cutoff to connection probability. | Server ignores its MCT parameter and uses fixed 10/15 minute transfer/cutoff. | Agent tests passed; no live airport MCT source. |
| Decision Orchestrator | PARTIAL | apps/server/src/orchestrators/decision.ts and policy code in dispatch.ts | Deterministic precedence: CONNECTION, CRITICAL, WARNING, NORMAL. | Duplicate policy ownership; not learned reasoning. | Decision integration tests passed; policy test suite cannot load. |
| Dispatch Agent | PARTIAL | apps/server/src/orchestrators/dispatch.ts; packages/agents/src/adk/root-agent.ts | Concurrently runs four deterministic inline functions and creates a policy/action record. | Does not invoke package agents or live MCP data. ADK root is documented as deterministic stand-in behavior. | Agent tests passed; true API E2E suite does not compile. |
| Execution Agent | PARTIAL | apps/server/src/orchestrators/execution.ts; orchestration.routes.ts | Creates recovery plans, records executions, blocks non-auto action without approval ID. | Dispatch returns local/mock outputs; no provider execution or postcondition verification. | No server route tests found. |
| Notification Composer | BLOCKED | apps/ml-service/main.py; app/composers/dspy_composer.py; notification-engine workflow | Active ML endpoint uses DSPy configured for Ollama Gemma and 0.5/0.3/0.2 reward. | Ollama/DSPy unavailable locally. Notification engine itself simulates channels in memory. | Python compile only; no FastAPI/DSPy/Gemma request executed. |
| Calendar Negotiation Agent | MISSING | None found. | Calendar read/write adapters only. | No negotiation policy, availability optimizer, or provider binding. | No dedicated tests. |
| Flight Recovery Agent | MISSING | None found. | Recovery plans contain static descriptions. | No offer search/ranking/provider-booking agent. | No dedicated tests. |
| Hotel Recovery Agent | MISSING | None found. | Hotel MCP supports local reservation data. | No recovery agent/supplier integration/postcondition verification. | No dedicated tests. |
| Ride Recovery Agent | MISSING | None found. | Ride MCP exposes static local selection/status. | No recovery agent or live dispatch integration. | No dedicated tests. |

## MCP server matrix

All MCP implementations use the local abstraction in
packages/mcp-servers/src/types/mcp.types.ts. It provides request/response
envelopes, Zod parsing, and error conversion; it is not a network MCP transport.

| MCP | Status | Files and contract | Actual connection / hardcoding | Test evidence |
|---|---|---|---|---|
| Base MCP | PARTIAL | types/mcp.types.ts: MCPServer, request, response, errors, tools. | No JSON-RPC/stdin/SSE transport, auth, registry, or tracing. | No dedicated package tests. |
| Flight | PARTIAL | servers/flight.server.ts: get legs/status/update. | Default mode mock; in-memory fixture mutation; no airline/status API client. | No dedicated MCP tests. |
| Weather | PARTIAL | servers/weather.server.ts: airport/leg lookup. | Static airport data; live parameter has no live provider branch. | No dedicated MCP tests. |
| Traffic | PARTIAL | servers/traffic.server.ts: airport/route lookup. | Static data/route heuristics; no traffic provider client. | No dedicated MCP tests. |
| Calendar | PARTIAL | calendar-read.server.ts: list/get event. | In-memory events only; no Google or Microsoft Calendar API. | No dedicated MCP tests. |
| Messaging | PARTIAL | messaging.server.ts: send/get. | In-memory messages; no Slack/email/SMS provider. | No dedicated MCP tests. |
| Calendar Action | PARTIAL | calendar-write.server.ts: create/update/delete. | In-memory mutation only; no approval enforcement in adapter. | No dedicated MCP tests. |
| Booking | PARTIAL | flight-booking.server.ts: book/cancel/confirm. | Explicit dry run creates local ID and PENDING booking; no Duffel/airline call. | No dedicated MCP tests. |
| Hotel | PARTIAL | hotel.server.ts: book/cancel. | In-memory mock reservation; no hotel supplier API. | No dedicated MCP tests. |
| Ride | PARTIAL | ride-hailing.server.ts: request/status. | Static local rides; no Uber/Lyft/provider client. | No dedicated MCP tests. |

## AI/ML matrix

| Area | Status | Existing executable implementation | Missing/blocking evidence |
|---|---|---|---|
| Gemma-2 9B IT | BLOCKED | apps/ml-service/main.py names an Ollama Gemma model for inference and google/gemma-2-9b-it for training. | No reachable Ollama server, model weights, load response, or inference output. |
| Ollama | BLOCKED | Async tags/generate calls; health, model status, and model load endpoints. | Local port 11434 connection failure. |
| DSPy | BLOCKED | dspy.LM plus Signature/Predict composition program. | Package unavailable in active Python environment; no generated result. |
| Reward functions | PARTIAL | Active endpoint scores factual text mentions, tone, concision, then 0.5 correct + 0.3 tone + 0.2 concise. | GRPO reward callback differs; older reward module has a fact-existence rather than text-match defect. |
| Dataset preparation | PARTIAL | JSON/JSONL path under training directory, prompt requirement, Dataset.from_list. | No training data directory/dataset found; no split/version/quality pipeline. |
| Transformers/PyTorch | BLOCKED | AutoTokenizer, AutoModelForCausalLM, 4-bit BitsAndBytesConfig source path. | Declared only; no installed packages/GPU evidence. |
| TRL/GRPO | BLOCKED | GRPOConfig and GRPOTrainer source path. | Requires CUDA, model access, dependencies, dataset; no run/log/checkpoint. |
| QLoRA | BLOCKED | NF4 quantization plus PEFT LoraConfig path. | CUDA mandatory in code; no GPU evidence. |
| Model evaluation | PARTIAL | Brier, ECE, baseline comparison, optional notification reward in evaluate endpoint. | No held-out real dataset or before/after model result. Fixture Brier value is deterministic scenario logic, not model evaluation. |
| FastAPI | PARTIAL | Active service declares health, status, load, predict, compose, evaluate, train, training status. Server proxies ML status. | FastAPI absent in active interpreter; endpoints unserved/untested. |

## Active ML API contracts

| Endpoint | Input/output | Status |
|---|---|---|
| GET /health | Service state and model readiness. | PARTIAL: source only. |
| GET /model/status | Model, URL, server/model/readiness booleans, error, timestamp. | PARTIAL: source only; Ollama is unavailable. |
| POST /model/load | Verifies tags and a generation call, returns 503 if unavailable. | BLOCKED: no successful load evidence. |
| POST /predict | Prompt, max tokens, temperature to Ollama generation. | BLOCKED: no running Ollama. |
| POST /compose-notification | Full disruption facts and audience to DSPy/Gemma, returns notification/reward. | BLOCKED: no DSPy/Ollama runtime. |
| POST /evaluate | Prediction/target arrays with optional baseline and notification pairs. | PARTIAL: calculation source exists; no HTTP test/data evidence. |
| POST /train | Dataset path plus GRPO/QLoRA settings, queues background job. | BLOCKED: no data, dependencies, Hugging Face model access, or CUDA. |
| GET /training/status | In-memory job list. | PARTIAL: nonpersistent, no job execution evidence. |

## Server, event, dashboard, and persistence

| Area | Status | Actual behavior | Gaps |
|---|---|---|---|
| Fastify API | PARTIAL | Routes exist for trips, flights, meetings, hotels, events, orchestration, approval, and health. SQLite/libSQL schema exists. | No verified live HTTP flow in audit; server workspace has no route tests. |
| Approval persistence | PARTIAL | Persists recovery-plan status and approvals; duplicate plans are rejected unless PROPOSED. Current source has fail-closed service-token/allow-list checks. | Browser lacks a gateway-issued identity/token; no approved live flow evidence. No transaction/race test. |
| External action protection | PARTIAL | Execution orchestrator requires approval ID for non-auto actions. | Providers are absent, dispatch uses mock/local outputs, and no external postcondition exists. |
| Event system | PARTIAL | Event processor, retry/DLQ abstraction, idempotency, decision ledger. | No broker/persistent queue or production transport; poller is mock-backed. |
| Notification engine | PARTIAL | Four-channel workflow, idempotency, retry types. | Delivery functions simulate providers; no real Slack/email/SMS request. |
| Verifiers | PARTIAL | Fifteen verifier source files including webhook HMAC. | Contract suite has eight failures; not a trustworthy release gate. |
| Dashboard | PARTIAL | React API client, server-backed approval page, ML status card. | Several routes resolve to FeaturePage prose; canned system/event data remains; no dashboard unit/E2E tests. |
| Docs | PARTIAL | Architecture, API, security, and progress documents exist. | Claims conflict with current source/test/runtime evidence. |

## Missing, mock, TODO, and placeholder inventory

| Finding | Evidence |
|---|---|
| Real provider adapters absent | All MCP functions default to mock; no provider HTTP implementation in adapter source. |
| Live poller absent | apps/server/src/services contains flight/weather/traffic mock services; event routes describe live source as future work. |
| Training assets absent | No active training directory, dataset, checkpoint, or training log found. |
| Four recovery agents absent | No Calendar Negotiation, Flight Recovery, Hotel Recovery, or Ride Recovery agent source exists. |
| Placeholder dashboard routes | App.tsx maps multiple requested screens to FeaturePage rather than functional views. |
| Static telemetry | SystemHealth begins with fixed service/verification records; useTripEvents has canned executive activity. |
| Static quorum | approval-quorum.ts returns a default 2-of-3 voter config and documents a future DB query. |
| Agent drift | Package agents and server dispatcher have distinct formulas/contracts. |
| Legacy mock ML files | Legacy ml-service app modules and several active-app helper modules still contain mock/fallback symbols, though active main entry path does not call them. |

## Test execution evidence

| Command/evidence | Result |
|---|---|
| Dashboard build | Passed. |
| Server build | Passed. |
| ML workspace build/test | Passed Python compilation only. |
| Workspace tests | Webhook verifier: 17 passed. Other package scripts mostly reported no tests. |
| Root Vitest run | 71 passed, 8 failed; 3 suites unable to load; 1 unhandled rejection. |
| Agent tests | Contract 9, decision integration 11, and execution 17 passed against deterministic implementations. |
| Scenario tests | Structure 8 and execution 7 passed; reported Brier 0.0963 vs fixed baseline 0.2500. Not ML evaluation. |
| E2E suite | Did not compile: illegal imports inside a test function and unresolved symbols/dependencies. |
| Integration suite | Did not load: incorrect relative import to packages/shared. |
| Policy suite | Did not load: nonexistent packages/decision-engine import. |
| Verifier contracts | Eight failures: absent calendar constraints, invalid DB mock, non-Zod MCP schema, absent notification body. |

## Required remediation order

1. Repair root test imports/syntax and verifier contracts, then make the root
   test suite a CI gate.
2. Choose one authoritative agent layer and make server orchestration call
   packages/agents rather than duplicate heuristics.
3. Replace mock MCP implementations with credentialed provider adapters, retain
   dry-run only as an explicit deployment configuration, and verify provider
   postconditions.
4. Provision Python 3.11, install requirements, start Ollama, pull the exact
   Gemma model, and capture successful load/predict/compose HTTP evidence.
5. Create versioned train/validation/test datasets; run QLoRA/GRPO on CUDA;
   persist checkpoints, logs, model version, and held-out evaluation.
6. Implement the four missing recovery/negotiation agents against real offers
   and availability.
7. Quarantine or remove unreachable legacy mock modules after migration, then
   revise documentation to match verified deployment evidence.

## Final classification

Overall status: **PARTIAL**.

The repository is a meaningful deterministic travel-workflow prototype with the
beginning of a real ML service, but it is not yet a verified production Agentic
AI Travel Companion. Gemma inference, DSPy generation, QLoRA/GRPO training,
live provider actions, and reliable end-to-end testing are currently
**BLOCKED** or **MISSING**.
