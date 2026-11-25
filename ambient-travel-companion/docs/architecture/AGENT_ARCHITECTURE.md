# Multi-Agent Architecture

Implemented in `packages/agents/src/`:

1. **TimeAgent (`time-agent.ts`)**: Computes log-normal arrival distribution (`p10`, `median`, `p90`) and `P(arrive_by_deadline)`.
2. **RiskAgent (`risk-agent.ts`)**: Evaluates delay, weather, and congestion severity into bounded `riskMultiplier` (`[1.0, 2.0]`).
3. **ImpactAgent (`impact-agent.ts`)**: Computes `meetingWeight` (`[0, 1]`) from meeting importance, rigidity, and executive attendees.
4. **ConnectionAgent (`connection-agent.ts`)**: Calculates `P(make_next_leg)` accounting for minimum connection time, transfers, and immigration.
5. **DecisionOrchestrator & Google ADK Root Agent (`adk/root-agent.ts`, `orchestrators/execution.ts`)**: Collects Zod-validated outputs and applies deterministic precedence policy:
   - `CONNECTION`: `P(make_next_leg) < 0.30` -> Alternative flight search & rebooking proposal
   - `CRITICAL`: `P(arrive) < 0.60 OR (delay > 90 && weight > 0.7)` -> Recovery proposal
   - `WARNING`: `0.60 <= P(arrive) <= 0.85 && weight > 0.5` -> Heads-up notification
   - `NORMAL`: `P(arrive) > 0.85 && weight < 0.5` -> Silence + ledger log
6. **RecoveryPlanningAgent (`recovery-planning-agent.ts`)**: Ranks flight rebooking, calendar rescheduling, VIP transfer, and hotel late check-in options by utility and quorum.
7. **NotificationNegotiationAgent (`notification-negotiation-agent.ts`)**: Composes concise (`<=120`-word) messages scored with `R = 0.5*R_correct + 0.3*R_tone + 0.2*R_concise`.
8. **AnalyticsIntelligenceAgent (`analytics-intelligence-agent.ts`)**: Computes disruption rates, airline/airport hotspots, and policy distributions from live SQLite records.
