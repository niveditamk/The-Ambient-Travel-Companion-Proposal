/**
 * Ambient Travel Companion - Agentic AI Modules
 * 
 * Four core agents using Google ADK for TypeScript:
 * - Time Agent: Log-normal arrival prediction
 * - Risk Agent: Weather, delay trend, congestion analysis
 * - Impact Agent: Meeting importance, attendee impact
 * - Connection Agent: Connection feasibility probability
 * 
 * ADK Orchestrator: Root agent that registers and runs all four agents
 * in parallel where possible, with Connection Agent depending on Time Agent.
 */

export { TimeAgent } from './agents/time-agent.js';
export { RiskAgent } from './agents/risk-agent.js';
export { ImpactAgent } from './agents/impact-agent.js';
export { ConnectionAgent } from './agents/connection-agent.js';
export { RecoveryPlanningAgent, type RecoveryPlanningInput, type RecoveryPlanningOutput } from './agents/recovery-planning-agent.js';
export { NotificationNegotiationAgent, type NotificationNegotiationInput, type NotificationNegotiationOutput } from './agents/notification-negotiation-agent.js';
export { AnalyticsIntelligenceAgent, type AnalyticsIntelligenceInput, type AnalyticsIntelligenceOutput } from './agents/analytics-intelligence-agent.js';

// ADK Integration Guide
// The root agent and runner are defined in src/adk/root-agent.ts
// for Google ADK 2.5.0 integration. See that file for the full specification.
// export { rootAgent } from './adk/root-agent';
// export { createRunner } from './adk/root-agent';

// Type exports for agent inputs/outputs
export type { 
  ValidatedTimeAgentInput, ValidatedTimeAgentOutput,
  ValidatedRiskAgentInput, ValidatedRiskAgentOutput,
  ValidatedImpactAgentOutput,
  ValidatedConnectionAgentInput, ValidatedConnectionAgentOutput 
} from './agents/schemas.js';

// Agent run status
export enum AgentRunStatus {
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  TIMEOUT = 'TIMEOUT',
}

/**
 * Agent run metadata
 */
export interface AgentRun {
  id: string;
  tripId: string;
  agentType: string;
  input: any;
  output: any;
  startedAt: number;
  completedAt?: number;
  durationMs?: number;
  status: AgentRunStatus;
  error?: string;
}