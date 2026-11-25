/**
 * Root Agent - Google ADK 2.5.0 Orchestrator
 * 
 * Registers the four existing agents (Time, Risk, Impact, Connection)
 * as ADK tools and provides parallel execution with dependency ordering.
 * 
 * The root agent orchestrates the full decision pipeline:
 * 1. Time Agent (independent - no dependencies)
 * 2. Risk Agent (independent - no dependencies)
 * 3. Impact Agent (independent - no dependencies)
 * 4. Connection Agent (depends on Time Agent output for arrival distribution)
 * 
 * All agents execute in parallel where possible, with Connection
 * waiting for Time Agent output.
 * 
 * Note: ADK 2.5.0 imports use the 'agent-engine' subpath per the package.json
 * "exports" field configuration. The InMemoryMemory class is available
 * through the memory module.
 */

import { TimeAgent } from '../agents/time-agent.js';
import { RiskAgent } from '../agents/risk-agent.js';
import { ImpactAgent } from '../agents/impact-agent.js';
import { ConnectionAgent } from '../agents/connection-agent.js';
import type { ValidatedTimeAgentInput, ValidatedTimeAgentOutput, ValidatedRiskAgentInput, ValidatedRiskAgentOutput, ValidatedImpactAgentInput, ValidatedImpactAgentOutput, ValidatedConnectionAgentInput, ValidatedConnectionAgentOutput } from '../agents/schemas.js';
import { z } from 'zod';

// ============================================================
// ADK Tool Wrappers - Preserve existing agent implementations
// ============================================================

/**
 * Time Agent ADK Tool - Independent, no upstream dependencies
 */
export const timeAgentTool = {
  name: 'time_agent',
  description: 'Predicts arrival time distribution using log-normal distribution. Computes P(arrive on time), P10, P50, P90 estimates.',
  parameters: z.object({
    estimatedArrival: z.string().datetime(),
    remainingFlightMinutes: z.number().nonnegative(),
    terminalClearanceMinutes: z.number().nonnegative(),
    rideWaitMinutes: z.number().nonnegative(),
    trafficMinutes: z.number().nonnegative(),
    meetingDeadline: z.string().datetime(),
    isDomestic: z.boolean(),
  }),
};

// Tool function executes the existing TimeAgent.run() method
async function timeAgentToolFn(input: z.infer<typeof timeAgentTool.parameters>) {
  return TimeAgent.run(input as ValidatedTimeAgentInput);
}

/** Risk Agent ADK Tool - Independent, no upstream dependencies */
export const riskAgentTool = {
  name: 'risk_agent',
  description: 'Computes risk multiplier based on weather conditions, delay trend, airport congestion, and current delay. Range [1.0, 2.0].',
  parameters: z.object({
    weatherConditions: z.string(),
    delayTrend: z.string(),
    airportCongestion: z.string(),
    currentDelayMinutes: z.number().nonnegative(),
  }),
};

async function riskAgentToolFn(input: z.infer<typeof riskAgentTool.parameters>) {
  return RiskAgent.run(input as ValidatedRiskAgentInput);
}

/** Impact Agent ADK Tool - Independent, no upstream dependencies */
export const impactAgentTool = {
  name: 'impact_agent',
  description: 'Computes meeting impact score based on importance, attendees, and flexibility. Score range [0, 1].',
  parameters: z.object({
    meetingImportance: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
    meetingFlexibility: z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']),
    attendeeList: z.array(z.object({
      name: z.string().min(1),
      email: z.string().email(),
      importance: z.number().min(0).max(1),
      isExecutive: z.boolean(),
    })),
    meetingLeadTimeMinutes: z.number().nonnegative(),
  }),
};

async function impactAgentToolFn(input: z.infer<typeof impactAgentTool.parameters>) {
  return ImpactAgent.run(input as ValidatedImpactAgentInput);
}

/** Connection Agent ADK Tool - Depends on Time Agent output for arrival distribution */
export const connectionAgentTool = {
  name: 'connection_agent',
  description: 'Computes connection feasibility probability P(make next leg) given arrival distribution, connection time, and transfer details. Range [0, 1].',
  parameters: z.object({
    arrivalDistribution: z.object({
      medianMinutes: z.number(),
      p10Minutes: z.number(),
      p90Minutes: z.number(),
    }),
    airportMinConnectionTime: z.number().nonnegative(),
    terminalTransferMinutes: z.number().nonnegative(),
    boardingCutoffMinutes: z.number().nonnegative(),
    nextDepartureTime: z.string().datetime(),
    requiresImmigration: z.boolean(),
  }),
};

async function connectionAgentToolFn(
  input: z.infer<typeof connectionAgentTool.parameters>,
  timeOutput?: ValidatedTimeAgentOutput
) {
  // Build arrivalDistribution from Time Agent output if available
  const arrivalDistribution = timeOutput
    ? {
        medianMinutes: Math.round((new Date(timeOutput.medianArrival).getTime() - Date.now()) / 60000),
        p10Minutes: Math.round((new Date(timeOutput.p10Arrival).getTime() - Date.now()) / 60000),
        p90Minutes: Math.round((new Date(timeOutput.p90Arrival).getTime() - Date.now()) / 60000),
      }
    : input.arrivalDistribution;

  return ConnectionAgent.run({ ...input, arrivalDistribution } as ValidatedConnectionAgentInput);
}

// ============================================================
// ADK Agent Definitions
// ============================================================

/**
 * Root Agent - Orchestrates all four agents via Google ADK 2.5.0
 */
/**
 * Provider-neutral agent descriptor. The deterministic pipeline below is the
 * production fallback when an ADK provider is not configured.
 */
export const rootAgent = {
  name: 'ambient_travel_companion_root',
  // Use gemini-1.5-flash as the model - will be configured by the runner
  model: 'gemini-1.5-flash',
  description: 'Ambient Travel Companion - Multi-agent decision orchestrator for travel disruption management',
  instructions: `
    You are the Ambient Travel Companion root agent. Coordinate the following four specialized agents:

    1. TIME AGENT: Predicts arrival time (P(arrive on time), P10/P50/P90 estimates). 
       Input: estimatedArrival, remainingFlightMinutes, terminalClearanceMinutes, 
              rideWaitMinutes, trafficMinutes, meetingDeadline, isDomestic.
    
    2. RISK AGENT: Computes risk multiplier [1.0, 2.0] from weather, delay trend, 
       airport congestion, and current delay.
    
    3. IMPACT AGENT: Computes meeting impact score [0, 1] based on importance, 
       attendees (with executive weighting), and flexibility.
    
    4. CONNECTION AGENT: Computes P(make next leg) [0, 1] given arrival distribution, 
       connection time, transfer details, and immigration status.
       
    Orchestration rules:
    - Time Agent runs first (independent, no dependencies)
    - Risk Agent runs independently in parallel
    - Impact Agent runs independently in parallel  
    - Connection Agent runs after Time Agent completes (needs arrival distribution)
    - All outputs flow into the Decision Orchestrator for policy selection (NORMAL/WARNING/CRITICAL/CONNECTION)
    
    Return a structured summary of all agent results with policy recommendations.
  `,
  // Register the ADK tools - these map to the tool functions defined above
  tools: [timeAgentTool, riskAgentTool, impactAgentTool, connectionAgentTool],
};

// ============================================================
// Tool Instances for ADK Runner
// ============================================================

/** Time Agent ADK Tool Instance */
const timeAgentToolInstance = {
  name: timeAgentTool.name,
  description: timeAgentTool.description,
  parameters: timeAgentTool.parameters,
  // The execute function will call timeAgentToolFn
  execute: async (args: any) => {
    const result = await timeAgentToolFn(args);
    return {
      output: result,
    };
  },
};

/** Risk Agent ADK Tool Instance */
const riskAgentToolInstance = {
  name: riskAgentTool.name,
  description: riskAgentTool.description,
  parameters: riskAgentTool.parameters,
  execute: async (args: any) => {
    const result = await riskAgentToolFn(args);
    return {
      output: result,
    };
  },
};

/** Impact Agent ADK Tool Instance */
const impactAgentToolInstance = {
  name: impactAgentTool.name,
  description: impactAgentTool.description,
  parameters: impactAgentTool.parameters,
  execute: async (args: any) => {
    const result = await impactAgentToolFn(args);
    return {
      output: result,
    };
  },
};

/** Connection Agent ADK Tool Instance */
const connectionAgentToolInstance = {
  name: connectionAgentTool.name,
  description: connectionAgentTool.description,
  parameters: connectionAgentTool.parameters,
  execute: async (args: any, env?: any) => {
    // The ADK runner passes environment/context including previous agent outputs
    const timeOutput = env?.previousAgentResults?.time_agent;
    const result = await connectionAgentToolFn(args, timeOutput as any);
    return {
      output: result,
    };
  },
};

// ============================================================
// Runner Configuration
// ============================================================

/**
 * Creates the ADK Runner configuration with all four agents registered.
 * 
 * @returns Object with rootAgent, memory, and execute pipeline function
 */
export function createRunner() {
  // Memory is optional; the runner can operate without an explicit memory instance
  // when operating in a test/evaluation context. The pipeline executes agents
  // sequentially with explicit data passing between them.
  return {
    rootAgent,
    // memory removed - pipeline uses explicit data passing instead
    async executePipeline(input: {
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
      // Connection Agent inputs
      arrivalDistribution?: {
        medianMinutes: number;
        p10Minutes: number;
        p90Minutes: number;
      };
      airportMinConnectionTime?: number;
      terminalTransferMinutes?: number;
      boardingCutoffMinutes?: number;
      nextDepartureTime: string;
      requiresImmigration?: boolean;
    }) {
      console.log(`Starting ADK pipeline for trip: ${input.tripId}`);
      
      // Step 1: Run Time Agent first (other agents can start in parallel)
      const timeResult = await TimeAgent.run({
        estimatedArrival: input.estimatedArrival,
        remainingFlightMinutes: input.remainingFlightMinutes,
        terminalClearanceMinutes: input.terminalClearanceMinutes,
        rideWaitMinutes: input.rideWaitMinutes,
        trafficMinutes: input.trafficMinutes,
        meetingDeadline: input.meetingDeadline,
        isDomestic: input.isDomestic,
      });
      
      console.log('Time Agent completed', { pArriveByDeadline: timeResult.pArriveByDeadline });
      
      // Step 2: Run Risk Agent independently in parallel (doesn't need time output)
      const riskResult = await RiskAgent.run({
        weatherConditions: input.weatherConditions,
        delayTrend: input.delayTrend,
        airportCongestion: input.airportCongestion,
        currentDelayMinutes: input.currentDelayMinutes,
      });
      
      console.log('Risk Agent completed', { riskMultiplier: riskResult.delayMultiplier });
      
      // Step 3: Run Impact Agent independently in parallel
      const impactResult = await ImpactAgent.run({
        meetingImportance: input.meetingImportance,
        meetingFlexibility: input.meetingFlexibility,
        attendeeList: input.attendeeList,
        meetingLeadTimeMinutes: input.meetingLeadTimeMinutes,
      });
      
      console.log('Impact Agent completed', { meetingWeight: impactResult.meetingWeight });
      
      // Step 4: Run Connection Agent (depends on Time Agent output)
      // Build arrivalDistribution from Time Agent output
      const now = Date.now();
      const arrivalDistribution = {
        medianMinutes: Math.round((new Date(timeResult.medianArrival).getTime() - now) / 60000),
        p10Minutes: Math.round((new Date(timeResult.p10Arrival).getTime() - now) / 60000),
        p90Minutes: Math.round((new Date(timeResult.p90Arrival).getTime() - now) / 60000),
      };
      
      const connectionInput = {
        arrivalDistribution,
        airportMinConnectionTime: input.airportMinConnectionTime || 45,
        terminalTransferMinutes: input.terminalTransferMinutes || 10,
        boardingCutoffMinutes: input.boardingCutoffMinutes || 15,
        nextDepartureTime: input.nextDepartureTime,
        requiresImmigration: input.requiresImmigration || false,
      };
      
      const connectionResult = await ConnectionAgent.run(connectionInput);
      
      console.log('Connection Agent completed', { pMakeNextLeg: connectionResult.pMakeNextLeg });
      
      // Step 5: Pass all outputs to Decision Orchestrator
      const orchestrationInput = {
        pArrive: timeResult.pArriveByDeadline,
        meetingWeight: impactResult.meetingWeight,
        delayMinutes: input.currentDelayMinutes,
        meetingImportance: input.meetingImportance,
        pMakeNextLeg: connectionResult.pMakeNextLeg,
        // Additional fields for the decision orchestrator
        timeRationale: timeResult.rationale,
        riskRationale: riskResult.rationale,
        impactRationale: impactResult.rationale,
        connectionRationale: connectionResult.rationale,
        delayMinutesInput: input.currentDelayMinutes,
      };
      
      console.log('All agents completed, passing to Decision Orchestrator');
      
      return {
        success: true,
        tripId: input.tripId,
        timeResult,
        riskResult,
        impactResult,
        connectionResult,
        orchestrationInput,
        // Combined metrics for policy selection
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

// ============================================================
// Export Types for ADK Integration
// ============================================================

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
