import { describe, expect, it } from 'vitest';
import {
  AgentExecutionContractSchema,
  ConnectionAgentOutputSchema,
  ImpactAgentInputSchema,
  RecoveryRecommendationSchema,
  TimeAgentInputSchema,
  TimeAgentOutputSchema,
} from '../src/schemas/agent.schema.ts';
import {
  AgentContractError,
  deserializeAgentExecution,
  executeAgent,
  serializeAgentExecution,
  validateAgentInput,
  validateAgentOutput,
} from '../src/utils/agent-contract.ts';

const validTimeInput = {
  estimatedArrival: '2026-11-24T10:00:00.000Z',
  remainingFlightMinutes: 90,
  terminalClearanceMinutes: 15,
  rideWaitMinutes: 10,
  trafficMinutes: 20,
  meetingDeadline: '2026-11-24T13:00:00.000Z',
  isDomestic: true,
};

const validTimeOutput = {
  pArriveByDeadline: 0.8,
  medianArrival: '2026-11-24T12:15:00.000Z',
  p10Arrival: '2026-11-24T11:55:00.000Z',
  p90Arrival: '2026-11-24T12:40:00.000Z',
  confidence: 0.9,
  rationale: 'Arrival prediction is based on the current itinerary.',
};

describe('shared agent contracts', () => {
  it('validates specialist inputs and outputs at runtime', () => {
    expect(validateAgentInput(TimeAgentInputSchema, validTimeInput)).toEqual(validTimeInput);
    expect(validateAgentOutput(TimeAgentOutputSchema, validTimeOutput)).toEqual(validTimeOutput);
    expect(ImpactAgentInputSchema.safeParse({
      meetingImportance: 'HIGH',
      meetingFlexibility: 'FLEXIBLE',
      attendeeList: [{ name: 'Avery', email: 'avery@example.com', importance: 0.8, isExecutive: false }],
      meetingLeadTimeMinutes: 60,
    }).success).toBe(true);
    expect(ConnectionAgentOutputSchema.safeParse({
      pMakeNextLeg: 0.55,
      connectionRisk: 'MARGINAL',
      requiredBufferMinutes: 15,
      recommendation: 'Monitor the connection.',
      rationale: 'The transfer buffer is narrow.',
    }).success).toBe(true);
  });

  it('rejects invalid probabilities and unbounded confidence', () => {
    expect(() => validateAgentOutput(TimeAgentOutputSchema, {
      ...validTimeOutput,
      confidence: 1.1,
    })).toThrow(AgentContractError);
    expect(TimeAgentInputSchema.safeParse({
      ...validTimeInput,
      remainingFlightMinutes: -1,
    }).success).toBe(false);
  });

  it('requires output for completed executions and errors for failures', () => {
    expect(AgentExecutionContractSchema.safeParse({
      agentId: 'time',
      agentName: 'Time Agent',
      input: validTimeInput,
      executionStatus: 'COMPLETED',
      executionDuration: 5,
      timestamp: '2026-11-24T09:00:00.000Z',
    }).success).toBe(false);
    expect(AgentExecutionContractSchema.safeParse({
      agentId: 'time',
      agentName: 'Time Agent',
      input: validTimeInput,
      executionStatus: 'FAILED',
      executionDuration: 5,
      timestamp: '2026-11-24T09:00:00.000Z',
      error: { code: 'EXECUTION_ERROR', message: 'Provider unavailable', retryable: true },
    }).success).toBe(true);
  });

  it('serializes validated execution records without losing their contract', () => {
    const serialized = serializeAgentExecution({
      agentId: 'time',
      agentName: 'Time Agent',
      input: validTimeInput,
      output: validTimeOutput,
      executionStatus: 'COMPLETED',
      confidence: 0.9,
      executionDuration: 15,
      timestamp: '2026-11-24T09:00:00.000Z',
    });
    expect(deserializeAgentExecution(serialized)).toMatchObject({
      agentId: 'time',
      executionStatus: 'COMPLETED',
      output: validTimeOutput,
    });
  });

  it('turns execution failures into safe, typed error records', async () => {
    const result = await executeAgent(
      { agentId: 'risk', agentName: 'Risk Agent', input: { airport: 'JFK' } },
      async () => { throw new Error('Upstream weather provider unavailable'); },
    );
    expect(result.executionStatus).toBe('FAILED');
    expect(result.error).toMatchObject({ code: 'EXECUTION_ERROR', retryable: false });
  });

  it('validates recovery recommendations', () => {
    expect(RecoveryRecommendationSchema.safeParse({
      id: 'rebook-1',
      type: 'REBOOK_FLIGHT',
      description: 'Rebook on the next available flight.',
      confidence: 0.78,
      estimatedDelayMinutes: 45,
      requiresApproval: true,
    }).success).toBe(true);
  });
});
