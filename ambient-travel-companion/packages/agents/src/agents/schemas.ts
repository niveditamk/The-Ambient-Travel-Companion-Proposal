/**
 * Compatibility entry point for existing agent imports.
 *
 * Schemas and inferred types intentionally live in @atc/shared so the
 * specialist agents, backend and MCP integrations validate the same contract.
 */
export {
  AgentRunStatusSchema,
  ConnectionAgentInputSchema,
  ConnectionAgentOutputSchema,
  ImpactAgentInputSchema,
  ImpactAgentOutputSchema,
  RiskAgentInputSchema,
  RiskAgentOutputSchema,
  TimeAgentInputSchema,
  TimeAgentOutputSchema,
} from '@atc/shared';

export type {
  ValidatedAgentRunStatus,
  ValidatedConnectionAgentInput,
  ValidatedConnectionAgentOutput,
  ValidatedImpactAgentInput,
  ValidatedImpactAgentOutput,
  ValidatedRiskAgentInput,
  ValidatedRiskAgentOutput,
  ValidatedTimeAgentInput,
  ValidatedTimeAgentOutput,
} from '@atc/shared';
