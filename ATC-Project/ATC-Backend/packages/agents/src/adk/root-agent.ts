/**
 * Root Agent - Google ADK 2.5.0 Orchestrator
 *
 * Executes Time, Risk, Impact, and Connection specialist agents as genuine
 * `@google/adk` BaseAgent nodes inside a ParallelAgent + SequentialAgent
 * pipeline driven by `InMemoryRunner`.
 *
 * Pipeline topology:
 *   SequentialAgent (ambient_travel_companion_root)
 *     ├── ParallelAgent (parallel_triage_agents)
 *     │     ├── TimeAdkAgent
 *     │     ├── RiskAdkAgent
 *     │     └── ImpactAdkAgent
 *     └── ConnectionAdkAgent (consumes TimeAdkAgent state output)
 */

import {
  BaseAgent,
  FunctionTool,
  InMemoryRunner,
  ParallelAgent,
  SequentialAgent,
  createEvent,
  type Event,
  type InvocationContext,
} from '@google/adk';
import { z } from 'zod';
import { TimeAgent } from '../agents/time-agent.js';
import { RiskAgent } from '../agents/risk-agent.js';
import { ImpactAgent } from '../agents/impact-agent.js';
import { ConnectionAgent } from '../agents/connection-agent.js';
import {
  ConnectionAgentInputSchema,
  ImpactAgentInputSchema,
  RiskAgentInputSchema,
  TimeAgentInputSchema,
  type ValidatedConnectionAgentInput,
  type ValidatedConnectionAgentOutput,
  type ValidatedImpactAgentInput,
  type ValidatedImpactAgentOutput,
  type ValidatedRiskAgentInput,
  type ValidatedRiskAgentOutput,
  type ValidatedTimeAgentInput,
  type ValidatedTimeAgentOutput,
} from '../agents/schemas.js';

// ============================================================
// ADK FunctionTool Definitions
// ============================================================

export const timeAgentTool = new FunctionTool({
  name: 'time_agent',
  description:
    'Predicts arrival time distribution using log-normal distribution. Computes P(arrive on time), P10, P50, P90 estimates.',
  parameters: TimeAgentInputSchema as any,
  execute: async (input) => TimeAgent.run(input),
});

export const riskAgentTool = new FunctionTool({
  name: 'risk_agent',
  description:
    'Computes risk multiplier based on weather conditions, delay trend, airport congestion, and current delay. Range [1.0, 2.0].',
  parameters: RiskAgentInputSchema as any,
  execute: async (input) => RiskAgent.run(input),
});

export const impactAgentTool = new FunctionTool({
  name: 'impact_agent',
  description:
    'Computes meeting impact score based on importance, attendees, and flexibility. Score range [0, 1].',
  parameters: ImpactAgentInputSchema as any,
  execute: async (input) => ImpactAgent.run(input),
});

export const connectionAgentTool = new FunctionTool({
  name: 'connection_agent',
  description:
    'Computes connection feasibility probability P(make next leg) given arrival distribution, connection time, and transfer details. Range [0, 1].',
  parameters: ConnectionAgentInputSchema as any,
  execute: async (input) => ConnectionAgent.run(input),
});

// ============================================================
// ADK Pipeline Types & State Keys
// ============================================================

export interface AdkAgentTelemetry {
  agentId: 'time' | 'risk' | 'impact' | 'connection';
  agentName: string;
  status: 'COMPLETED' | 'FAILED' | 'SKIPPED';
  durationMs: number;
  error?: string;
  timestamp: string;
}

export interface AdkPipelineInput {
  tripId: string;
  // Time Agent inputs
  estimatedArrival: string;
  remainingFlightMinutes: number;
  terminalClearanceMinutes: number;
  rideWaitMinutes: number;
  trafficMinutes: number;
  meetingDeadline: string;
  isDomestic: boolean;
  // Risk Agent inputs
  weatherConditions: string;
  delayTrend: string;
  airportCongestion: string;
  currentDelayMinutes: number;
  // Impact Agent inputs
  meetingImportance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  meetingFlexibility: 'RIGID' | 'SOMEWHAT_FLEXIBLE' | 'FLEXIBLE';
  attendeeList: Array<{
    name: string;
    email: string;
    importance: number;
    isExecutive: boolean;
  }>;
  meetingLeadTimeMinutes: number;
  // Connection Agent inputs (optional when trip has only 1 leg)
  hasConnection?: boolean;
  arrivalDistribution?: {
    medianMinutes: number;
    p10Minutes: number;
    p90Minutes: number;
  };
  airportMinConnectionTime?: number;
  terminalTransferMinutes?: number;
  boardingCutoffMinutes?: number;
  nextDepartureTime?: string;
  requiresImmigration?: boolean;
}

export interface AdkPipelineResult {
  success: boolean;
  tripId: string;
  runtime: 'GOOGLE_ADK_IN_MEMORY_RUNNER';
  adkAppName: string;
  adkEventCount: number;
  timeResult: ValidatedTimeAgentOutput;
  riskResult: ValidatedRiskAgentOutput;
  impactResult: ValidatedImpactAgentOutput;
  connectionResult?: ValidatedConnectionAgentOutput;
  telemetry: AdkAgentTelemetry[];
  errors: Array<{ agentId: string; error: string }>;
  orchestrationInput: {
    pArrive: number;
    meetingWeight: number;
    delayMinutes: number;
    meetingImportance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    pMakeNextLeg: number;
    timeRationale: string;
    riskRationale: string;
    impactRationale: string;
    connectionRationale?: string;
    delayMinutesInput: number;
  };
  combinedMetrics: {
    pArrive: number;
    pMakeNextLeg: number;
    meetingWeight: number;
    riskMultiplier: number;
  };
}

// ============================================================
// ADK BaseAgent Nodes
// ============================================================

class TimeAdkAgent extends BaseAgent {
  constructor() {
    super({
      name: 'time_agent',
      description: 'Google ADK node computing log-normal arrival probabilities',
    });
  }

  protected async *runAsyncImpl(context: InvocationContext): AsyncGenerator<Event, void, void> {
    const start = performance.now();
    const input = context.session.state['pipelineInput'] as AdkPipelineInput;
    try {
      const result = await TimeAgent.run({
        estimatedArrival: input.estimatedArrival,
        remainingFlightMinutes: input.remainingFlightMinutes,
        terminalClearanceMinutes: input.terminalClearanceMinutes,
        rideWaitMinutes: input.rideWaitMinutes,
        trafficMinutes: input.trafficMinutes,
        meetingDeadline: input.meetingDeadline,
        isDomestic: input.isDomestic,
      });
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      const telemetry: AdkAgentTelemetry = {
        agentId: 'time',
        agentName: 'Time Agent',
        status: 'COMPLETED',
        durationMs,
        timestamp: new Date().toISOString(),
      };
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: result,
        actions: {
          stateDelta: {
            timeResult: result,
            telemetry_time: telemetry,
          },
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      const fallback: ValidatedTimeAgentOutput = {
        pArriveByDeadline: 0.5,
        medianArrival: input.estimatedArrival,
        p10Arrival: input.estimatedArrival,
        p90Arrival: input.estimatedArrival,
        confidence: 0,
        rationale: `Time Agent failed safely: ${message}`,
      };
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: fallback,
        actions: {
          stateDelta: {
            timeResult: fallback,
            error_time: message,
            telemetry_time: {
              agentId: 'time',
              agentName: 'Time Agent',
              status: 'FAILED',
              durationMs,
              error: message,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    }
  }

  protected async *runLiveImpl(_context: InvocationContext): AsyncGenerator<Event, void, void> {
    // Live audio/video streaming not used for deterministic computation
  }
}

class RiskAdkAgent extends BaseAgent {
  constructor() {
    super({
      name: 'risk_agent',
      description: 'Google ADK node computing weather/congestion/delay risk multiplier',
    });
  }

  protected async *runAsyncImpl(context: InvocationContext): AsyncGenerator<Event, void, void> {
    const start = performance.now();
    const input = context.session.state['pipelineInput'] as AdkPipelineInput;
    try {
      const result = await RiskAgent.run({
        weatherConditions: input.weatherConditions,
        delayTrend: input.delayTrend,
        airportCongestion: input.airportCongestion,
        currentDelayMinutes: input.currentDelayMinutes,
      });
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: result,
        actions: {
          stateDelta: {
            riskResult: result,
            telemetry_risk: {
              agentId: 'risk',
              agentName: 'Risk Agent',
              status: 'COMPLETED',
              durationMs,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      const fallback: ValidatedRiskAgentOutput = {
        delayMultiplier: 1.5,
        riskFactors: [{ factor: 'agent_error_fallback', severity: 1.5, description: message }],
        confidence: 0,
        rationale: `Risk Agent failed safely: ${message}`,
      };
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: fallback,
        actions: {
          stateDelta: {
            riskResult: fallback,
            error_risk: message,
            telemetry_risk: {
              agentId: 'risk',
              agentName: 'Risk Agent',
              status: 'FAILED',
              durationMs,
              error: message,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    }
  }

  protected async *runLiveImpl(_context: InvocationContext): AsyncGenerator<Event, void, void> {}
}

class ImpactAdkAgent extends BaseAgent {
  constructor() {
    super({
      name: 'impact_agent',
      description: 'Google ADK node computing meeting & attendee impact weight',
    });
  }

  protected async *runAsyncImpl(context: InvocationContext): AsyncGenerator<Event, void, void> {
    const start = performance.now();
    const input = context.session.state['pipelineInput'] as AdkPipelineInput;
    try {
      const result = await ImpactAgent.run({
        meetingImportance: input.meetingImportance,
        meetingFlexibility: input.meetingFlexibility,
        attendeeList: input.attendeeList,
        meetingLeadTimeMinutes: input.meetingLeadTimeMinutes,
      });
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: result,
        actions: {
          stateDelta: {
            impactResult: result,
            telemetry_impact: {
              agentId: 'impact',
              agentName: 'Impact Agent',
              status: 'COMPLETED',
              durationMs,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      const fallback: ValidatedImpactAgentOutput = {
        meetingWeight: 0.5,
        attendeeList: [],
        cancellationFlexibility: 'UNKNOWN',
        rationale: `Impact Agent failed safely: ${message}`,
      };
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: fallback,
        actions: {
          stateDelta: {
            impactResult: fallback,
            error_impact: message,
            telemetry_impact: {
              agentId: 'impact',
              agentName: 'Impact Agent',
              status: 'FAILED',
              durationMs,
              error: message,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    }
  }

  protected async *runLiveImpl(_context: InvocationContext): AsyncGenerator<Event, void, void> {}
}

class ConnectionAdkAgent extends BaseAgent {
  constructor() {
    super({
      name: 'connection_agent',
      description: 'Google ADK node computing connection feasibility from Time Agent output',
    });
  }

  protected async *runAsyncImpl(context: InvocationContext): AsyncGenerator<Event, void, void> {
    const start = performance.now();
    const input = context.session.state['pipelineInput'] as AdkPipelineInput;
    if (input.hasConnection === false || !input.nextDepartureTime) {
      return;
    }
    try {
      const timeResult = context.session.state['timeResult'] as ValidatedTimeAgentOutput | undefined;
      const now = Date.now();
      const arrivalDistribution = input.arrivalDistribution ?? (
        timeResult
          ? {
              medianMinutes: Math.round((new Date(timeResult.medianArrival).getTime() - now) / 60000),
              p10Minutes: Math.round((new Date(timeResult.p10Arrival).getTime() - now) / 60000),
              p90Minutes: Math.round((new Date(timeResult.p90Arrival).getTime() - now) / 60000),
            }
          : { medianMinutes: 60, p10Minutes: 45, p90Minutes: 90 }
      );

      const result = await ConnectionAgent.run({
        arrivalDistribution,
        airportMinConnectionTime: input.airportMinConnectionTime ?? 45,
        terminalTransferMinutes: input.terminalTransferMinutes ?? 10,
        boardingCutoffMinutes: input.boardingCutoffMinutes ?? 15,
        nextDepartureTime: input.nextDepartureTime,
        requiresImmigration: input.requiresImmigration ?? false,
      });
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: result,
        actions: {
          stateDelta: {
            connectionResult: result,
            telemetry_connection: {
              agentId: 'connection',
              agentName: 'Connection Agent',
              status: 'COMPLETED',
              durationMs,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const durationMs = Math.max(1, Math.round(performance.now() - start));
      const fallback: ValidatedConnectionAgentOutput = {
        pMakeNextLeg: 0,
        connectionRisk: 'HIGH',
        requiredBufferMinutes: 45,
        recommendation: 'REBOOK_IMMEDIATELY',
        rationale: `Connection Agent failed safely: ${message}`,
      };
      yield createEvent({
        invocationId: context.invocationId,
        author: this.name,
        output: fallback,
        actions: {
          stateDelta: {
            connectionResult: fallback,
            error_connection: message,
            telemetry_connection: {
              agentId: 'connection',
              agentName: 'Connection Agent',
              status: 'FAILED',
              durationMs,
              error: message,
              timestamp: new Date().toISOString(),
            } satisfies AdkAgentTelemetry,
          },
        },
      });
    }
  }

  protected async *runLiveImpl(_context: InvocationContext): AsyncGenerator<Event, void, void> {}
}

// ============================================================
// ADK Root Agent Topology & Runner Execution
// ============================================================

export function buildRootAdkAgent() {
  const parallelTriage = new ParallelAgent({
    name: 'parallel_triage_agents',
    description: 'Runs Time, Risk, and Impact agents concurrently via Google ADK',
    subAgents: [new TimeAdkAgent(), new RiskAdkAgent(), new ImpactAdkAgent()],
  });

  return new SequentialAgent({
    name: 'ambient_travel_companion_root',
    description:
      'Ambient Travel Companion - Google ADK multi-agent orchestrator (parallel triage -> connection dependency)',
    subAgents: [parallelTriage, new ConnectionAdkAgent()],
  });
}

export const rootAgent = {
  name: 'ambient_travel_companion_root',
  model: 'gemini-1.5-flash',
  description: 'Ambient Travel Companion - Multi-agent decision orchestrator via Google ADK 2.5.0',
  tools: [timeAgentTool, riskAgentTool, impactAgentTool, connectionAgentTool],
};

export async function runAdkPipeline(input: AdkPipelineInput): Promise<AdkPipelineResult> {
  const adkAgent = buildRootAdkAgent();
  const appName = 'ambient-travel-companion-adk';
  const runner = new InMemoryRunner({ agent: adkAgent, appName });

  const stateDelta: Record<string, unknown> = {
    pipelineInput: input,
  };

  let eventCount = 0;
  const collectedState: Record<string, unknown> = {};

  for await (const evt of runner.runEphemeral({
    userId: `trip-${input.tripId}`,
    newMessage: {
      role: 'user',
      parts: [{ text: `Evaluate travel disruption for trip ${input.tripId}` }],
    },
    stateDelta,
  })) {
    eventCount += 1;
    if (evt.actions?.stateDelta) {
      Object.assign(collectedState, evt.actions.stateDelta);
    }
  }

  const timeResult = collectedState['timeResult'] as ValidatedTimeAgentOutput;
  const riskResult = collectedState['riskResult'] as ValidatedRiskAgentOutput;
  const impactResult = collectedState['impactResult'] as ValidatedImpactAgentOutput;
  const connectionResult = collectedState['connectionResult'] as ValidatedConnectionAgentOutput | undefined;

  const telemetry: AdkAgentTelemetry[] = [];
  for (const key of ['telemetry_time', 'telemetry_risk', 'telemetry_impact', 'telemetry_connection'] as const) {
    const t = collectedState[key] as AdkAgentTelemetry | undefined;
    if (t) telemetry.push(t);
  }

  const errors: Array<{ agentId: string; error: string }> = [];
  for (const agentId of ['time', 'risk', 'impact', 'connection'] as const) {
    const errMsg = collectedState[`error_${agentId}`] as string | undefined;
    if (errMsg) errors.push({ agentId, error: errMsg });
  }

  const pMakeNextLeg = connectionResult?.pMakeNextLeg ?? 1.0;

  return {
    success: errors.length === 0,
    tripId: input.tripId,
    runtime: 'GOOGLE_ADK_IN_MEMORY_RUNNER',
    adkAppName: appName,
    adkEventCount: eventCount,
    timeResult,
    riskResult,
    impactResult,
    connectionResult,
    telemetry,
    errors,
    orchestrationInput: {
      pArrive: timeResult.pArriveByDeadline,
      meetingWeight: impactResult.meetingWeight,
      delayMinutes: input.currentDelayMinutes,
      meetingImportance: input.meetingImportance,
      pMakeNextLeg,
      timeRationale: timeResult.rationale,
      riskRationale: riskResult.rationale,
      impactRationale: impactResult.rationale,
      connectionRationale: connectionResult?.rationale,
      delayMinutesInput: input.currentDelayMinutes,
    },
    combinedMetrics: {
      pArrive: timeResult.pArriveByDeadline,
      pMakeNextLeg,
      meetingWeight: impactResult.meetingWeight,
      riskMultiplier: riskResult.delayMultiplier,
    },
  };
}

export function createRunner() {
  const adkAgent = buildRootAdkAgent();
  return {
    rootAgent,
    adkAgent,
    executePipeline: runAdkPipeline,
  };
}

export type {
  ValidatedTimeAgentInput,
  ValidatedTimeAgentOutput,
  ValidatedRiskAgentInput,
  ValidatedRiskAgentOutput,
  ValidatedImpactAgentInput,
  ValidatedImpactAgentOutput,
  ValidatedConnectionAgentInput,
  ValidatedConnectionAgentOutput,
};

export type { z } from 'zod';
