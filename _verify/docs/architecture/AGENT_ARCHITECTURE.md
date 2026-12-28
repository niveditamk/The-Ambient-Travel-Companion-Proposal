# Multi-Agent & Recovery Loop Architecture

Implemented in `packages/agents/src/`, `apps/server/src/orchestrators/dispatch.ts`, and `apps/server/src/services/hybrid-workflow.service.ts`.

## Core Agents (1–8)

1. **TimeAgent (`time-agent.ts`)**: Computes log-normal arrival distribution (`p10`, `median`, `p90`) and `P(arrive_by_deadline)`.
2. **RiskAgent (`risk-agent.ts`)**: Evaluates delay, weather, and congestion severity into bounded `riskMultiplier` (`[1.0, 2.0]`).
3. **ImpactAgent (`impact-agent.ts`)**: Computes `meetingWeight` (`[0, 1]`) from meeting importance, rigidity, and executive attendees.
4. **ConnectionAgent (`connection-agent.ts`)**: Calculates `P(make_next_leg)` accounting for minimum connection time, transfers, and immigration.
5. **Google ADK Root Agent & DispatchOrchestrator (`adk/root-agent.ts`, `orchestrators/dispatch.ts`)**: Executes agents via Google ADK runtime, validates Zod outputs, measures actual durations, and enforces deterministic policy precedence (`CONNECTION` > `CRITICAL` > `WARNING` > `NORMAL`, plus explicit handling of intermediate uncovered boundary cases).
6. **RecoveryPlanningAgent (`recovery-planning-agent.ts`)**: Ranks flight rebooking, calendar rescheduling, VIP transfer, and hotel late check-in options by utility and quorum.
7. **NotificationNegotiationAgent (`notification-negotiation-agent.ts`)**: Composes concise (`<=120`-word) messages scored with `R = 0.5*R_correct + 0.3*R_tone + 0.2*R_concise`.
8. **AnalyticsIntelligenceAgent (`analytics-intelligence-agent.ts`)**: Computes disruption rates, airline/airport hotspots, and policy distributions from live SQLite records.

## Agent Workflow Diagram

```mermaid
flowchart LR
    POLL["Flight Poller / GPS Webhook"] --> QUEUE["Ordered Event Queue (SQLite)"]
    QUEUE --> WORKER["PersistentEventWorker"]
    WORKER --> ADK["Google ADK Root Agent"]
    ADK --> TIME["TimeAgent"]
    ADK --> RISK["RiskAgent"]
    ADK --> IMP["ImpactAgent"]
    ADK --> CONN["ConnectionAgent"]
    TIME & RISK & IMP & CONN --> POLICY{"Policy Precedence Gate"}
    POLICY --> LEDGER["Append-Only Decision Ledger"]
```

## Human-Generated, Human-in-the-Loop, and Automated Loops

```mermaid
flowchart TD
    EVENT["Travel Disruption Event"] --> MODE{"Workflow Mode & Policy Engine"}
    MODE -->|Mode 1: Manual Rec| MANUAL["Human Creates or Modifies Recommendation"]
    MODE -->|Mode 2: HITL / High Spend| HITL["AI Analysis -> Pending Approval / Request Changes"]
    MODE -->|Mode 3: Permitted Low-Risk| AUTO["Automated Policy Approval"]
    MANUAL --> AUTH["Backend RBAC, Quorum & Nonce Check"]
    HITL --> AUTH
    AUTO --> AUTH
    AUTH --> REVAL["Inventory Revalidation (AVAILABLE / HELD)"]
    REVAL --> EXEC["Provider Adapter Execution"]
    EXEC --> VRF["14 Independent Verifiers & Audit Signature"]
```
