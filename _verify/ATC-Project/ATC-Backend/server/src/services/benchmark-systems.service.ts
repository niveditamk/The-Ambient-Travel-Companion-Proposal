import crypto from 'node:crypto';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import { DispatchOrchestrator } from '../orchestrators/dispatch.js';
import {
  InventorySimulator,
  evaluateCommitmentPreservation,
  evaluateConstraintFeasibility,
  evaluateNrcdForEvent,
  freezeItineraryBaseline,
  recordProactiveTimeline,
  recordRecoveryExpenseIdempotent,
  validateCandidateConstraintsPure,
  type CandidateItineraryForValidation,
  type CommitmentItem,
  type ExpenseCategory,
  type ItineraryConstraintsSpec,
  type RecoveredCommitmentState,
  type SimulatedInventorySlot,
} from './research-metrics.service.js';

export type BenchmarkSystemName = 'SINGLE_PROMPT_LLM' | 'STATIC_RULE_BASED' | 'PROPOSED_ATC';

export interface ScenarioInventoryOption {
  id: string;
  category: 'FLIGHT' | 'HOTEL' | 'GROUND_TRANSPORT' | 'REBOOKING' | 'RECOVERY_SERVICE';
  provider: string;
  providerRef: string;
  flightNumber?: string;
  airline?: string;
  departureAirport?: string;
  arrivalAirport?: string;
  departureAt?: number;
  arrivalAt?: number;
  cabin?: string;
  nonTransferable?: boolean;
  leadMinutesBeforeDeparture?: number;
  costUsd: number;
  currency: string;
  expenseCategory: ExpenseCategory;
  available: boolean;
  availableUnits?: number;
  depletesAtMs?: number;
  rebookingFeeUsd?: number;
  cancellationPenaltyUsd?: number;
  lateCheckInAllowed?: boolean;
  lateCheckInCutoff?: number;
}

export interface BenchmarkScenarioPacket {
  scenarioId: string;
  tripId: string;
  name: string;
  description: string;
  initialCommitments: CommitmentItem[];
  disruptions: Array<{
    eventId: string;
    commitmentId: string;
    delayMinutes: number;
    cancelled?: boolean;
    reason: string;
  }>;
  constraints: ItineraryConstraintsSpec;
  inventorySnapshot: ScenarioInventoryOption[];
  costAssumptions: {
    reactiveManualCostUsd: number;
    defaultCancellationPenaltyUsd: number;
    defaultHotelModUsd: number;
    defaultTransportUsd: number;
  };
  earlyWarningSignal: {
    present: boolean;
    signalAt: number | null;
    confidence: number;
    source: string;
  } | null;
  officialDisruptionAt: number;
  reactiveLeadTimeMinutes: number;
  isReproducibleTest: boolean;
}

export type SinglePromptLlmInvoker = (
  prompt: string,
  modelVersion: string,
) => Promise<{ text: string; model: string; source: 'OLLAMA_LIVE' | 'ML_SERVICE' | 'SIMULATED_LLM' | 'CUSTOM_LLM' }>;

export interface SystemRunOutcome {
  systemName: BenchmarkSystemName;
  cprPercent: number;
  cfsFeasible: boolean;
  cfsHumanCorrectionRequired: boolean;
  plgEligible: boolean;
  plgMinutes: number | null;
  totalRecoveryCostUsd: number;
  nrcdDeltaUsd: number;
  costSavingsPct: number | null;
  latencyMs: number;
  promptUsed: string | null;
  modelUsed: string;
  executionEnvironment: 'SIMULATED_BENCHMARK' | 'SANDBOX_PROVIDER';
  outputItinerary: CandidateItineraryForValidation;
  violations: unknown[];
  costBreakdown: Record<string, unknown>;
  auditChecksumSha256: string;
}

export const SinglePromptLlmDecisionSchema = z.object({
  selectedOptionId: z.string().nullable(),
  commitmentDecisions: z
    .array(
      z.object({
        commitmentId: z.string().min(1),
        status: z.enum(['PRESERVED', 'MODIFIED', 'CANCELLED']),
        newStartAt: z.number().nullable().optional(),
        newEndAt: z.number().nullable().optional(),
        reason: z.string().optional(),
      }),
    )
    .optional(),
  rationale: z.string().optional(),
});

export type SinglePromptLlmDecision = z.infer<typeof SinglePromptLlmDecisionSchema>;

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('LLM output did not contain a valid JSON object');
  }
}

function createSimulatorFromSnapshot(snapshot: ScenarioInventoryOption[]): InventorySimulator {
  const slots: SimulatedInventorySlot[] = snapshot.map((item) => ({
    id: item.id,
    availableUnits: item.availableUnits ?? (item.available ? 2 : 0),
    available: item.available,
    depletesAtMs: item.depletesAtMs,
    providerRef: item.providerRef,
  }));
  return new InventorySimulator(slots);
}

function buildBaselineItinerary(packet: BenchmarkScenarioPacket): CandidateItineraryForValidation {
  const flights = packet.initialCommitments.filter((c) => c.commitmentType === 'FLIGHT');
  const hotels = packet.initialCommitments.filter((c) => c.commitmentType === 'HOTEL');
  const meetings = packet.initialCommitments.filter((c) => c.commitmentType === 'MEETING');
  const firstDelay = packet.disruptions[0]?.delayMinutes ?? 0;

  return {
    legs: flights.map((f, idx) => ({
      id: f.externalRefId,
      flightNumber: String(f.metadata?.flightNumber || f.title),
      airline: String(f.metadata?.airline || 'Carrier'),
      departureAirport: f.origin || 'SFO',
      arrivalAirport: f.destination || 'JFK',
      departureAt: f.startAt + (idx === 0 ? firstDelay * 60_000 : 0),
      arrivalAt: f.endAt + (idx === 0 ? firstDelay * 60_000 : 0),
      cabin: String(f.metadata?.cabin || 'Business'),
    })),
    hotels: hotels.map((h) => ({
      id: h.externalRefId,
      hotelName: h.title,
      checkIn: h.startAt,
      checkOut: h.endAt,
      lateCheckInAllowed: Boolean(h.metadata?.lateCheckInAllowed),
      lateCheckInCutoff: (h.metadata?.lateCheckInCutoff as number | undefined) ?? null,
    })),
    meetings: meetings.map((m) => ({
      id: m.externalRefId,
      title: m.title,
      scheduledStart: m.startAt,
      scheduledEnd: m.endAt,
      flexibility: String(m.metadata?.flexibility || 'SOMEWHAT_FLEXIBLE'),
      location: m.location,
    })),
    groundTransferMinutes: packet.constraints.groundTransferMinutes ?? 35,
    totalRecoveryCostUsd: 0,
  };
}

function applyOptionToItinerary(
  base: CandidateItineraryForValidation,
  _packet: BenchmarkScenarioPacket,
  option: ScenarioInventoryOption | null,
  extraDelayOnLeg0Min: number,
  extraModifiedCostUsd = 0,
): CandidateItineraryForValidation {
  const clone: CandidateItineraryForValidation = {
    legs: base.legs.map((l) => ({ ...l })),
    hotels: base.hotels.map((h) => ({ ...h })),
    meetings: base.meetings.map((m) => ({ ...m })),
    groundTransferMinutes: base.groundTransferMinutes,
    totalRecoveryCostUsd: Number(((option?.costUsd ?? 0) + (option?.rebookingFeeUsd ?? 0) + extraModifiedCostUsd).toFixed(2)),
  };

  if (option && (option.category === 'FLIGHT' || option.category === 'REBOOKING') && clone.legs[0]) {
    clone.legs[0] = {
      ...clone.legs[0],
      flightNumber: option.flightNumber || clone.legs[0].flightNumber,
      airline: option.airline || clone.legs[0].airline,
      departureAirport: option.departureAirport || clone.legs[0].departureAirport,
      arrivalAirport: option.arrivalAirport || clone.legs[0].arrivalAirport,
      departureAt: option.departureAt ?? clone.legs[0].departureAt,
      arrivalAt: option.arrivalAt ?? clone.legs[0].arrivalAt,
      cabin: option.cabin || clone.legs[0].cabin,
      nonTransferable: option.nonTransferable,
      leadMinutesBeforeDeparture: option.leadMinutesBeforeDeparture,
    };
  } else if (clone.legs[0] && extraDelayOnLeg0Min > 0) {
    clone.legs[0].departureAt += extraDelayOnLeg0Min * 60_000;
    clone.legs[0].arrivalAt += extraDelayOnLeg0Min * 60_000;
  }

  if (option && option.category === 'HOTEL' && clone.hotels[0]) {
    clone.hotels[0].lateCheckInAllowed = option.lateCheckInAllowed ?? true;
    clone.hotels[0].lateCheckInCutoff = option.lateCheckInCutoff ?? clone.hotels[0].checkIn + 10 * 3600_000;
  }

  return clone;
}

/**
 * Independently executed reactive manual baseline:
 * Runs after official disruption announcement under identical inventory and constraints.
 * Searches available inventory at reactive time (officialDisruptionAt + 15m agent triage)
 * and computes simulated transaction costs rather than relying on an opaque constant.
 */
export function executeReactiveManualBaseline(packet: BenchmarkScenarioPacket): {
  chosenOption: ScenarioInventoryOption | null;
  totalCostUsd: number;
  expenses: Array<{ category: ExpenseCategory; amount: number; description: string; providerRef?: string }>;
  evaluatedAt: number;
} {
  const sim = createSimulatorFromSnapshot(packet.inventorySnapshot);
  const triageAt = packet.officialDisruptionAt + 15 * 60_000;
  const search = sim.search(triageAt);
  const availableOpts = packet.inventorySnapshot.filter((i) => search.availableIds.includes(i.id));

  const baseItin = buildBaselineItinerary(packet);
  // Manual reactive agent checks flights first, then falls back to hotel protection
  const flightOpts = availableOpts.filter((o) => o.category === 'FLIGHT' || o.category === 'REBOOKING');
  const feasibleFlight = flightOpts.find((o) =>
    validateCandidateConstraintsPure(applyOptionToItinerary(baseItin, packet, o, 0, 0), packet.constraints).feasible,
  );
  const chosen = feasibleFlight ?? flightOpts[0] ?? availableOpts[0] ?? null;

  const expenses: Array<{ category: ExpenseCategory; amount: number; description: string; providerRef?: string }> = [];
  if (chosen) {
    const hold = sim.hold(triageAt + 60_000, chosen.id);
    if (hold.ok && hold.hold) {
      const conf = sim.confirm(triageAt + 120_000, hold.hold.holdId);
      if (conf.ok) {
        expenses.push({
          category: chosen.expenseCategory,
          amount: chosen.costUsd,
          description: `Reactive manual booking (${chosen.provider})`,
          providerRef: conf.providerConfirmationRef,
        });
        if (chosen.rebookingFeeUsd && chosen.rebookingFeeUsd > 0) {
          expenses.push({
            category: 'REBOOKING_FEE',
            amount: chosen.rebookingFeeUsd,
            description: 'Reactive manual carrier rebooking fee',
            providerRef: conf.providerConfirmationRef,
          });
        }
      }
    }
  }

  // Account for reactive last-minute cancellation/re-accommodation penalties when disrupted leg changes
  const hasCancellationPenalty = packet.disruptions.some((d) => d.cancelled || d.delayMinutes >= 90);
  if (hasCancellationPenalty && packet.costAssumptions.defaultCancellationPenaltyUsd > 0) {
    expenses.push({
      category: 'CANCELLATION_PENALTY',
      amount: packet.costAssumptions.defaultCancellationPenaltyUsd,
      description: 'Reactive post-disruption change/cancellation fee',
    });
  }
  const hasLateHotelRisk = packet.initialCommitments.some((c) => c.commitmentType === 'HOTEL') &&
    packet.disruptions.some((d) => d.delayMinutes >= 120);
  if (hasLateHotelRisk && chosen?.category !== 'HOTEL' && packet.costAssumptions.defaultHotelModUsd > 0) {
    expenses.push({
      category: 'HOTEL_MODIFICATION',
      amount: packet.costAssumptions.defaultHotelModUsd,
      description: 'Reactive manual hotel modification/late-arrival fee',
    });
  }

  const totalCostUsd = Number(expenses.reduce((s, e) => s + e.amount, 0).toFixed(2));
  return {
    chosenOption: chosen,
    totalCostUsd,
    expenses,
    evaluatedAt: triageAt,
  };
}

async function defaultInvokeSinglePromptLlm(
  prompt: string,
  modelVersion: string,
  packet: BenchmarkScenarioPacket,
  availableOptions: ScenarioInventoryOption[],
): Promise<{ text: string; model: string; source: 'OLLAMA_LIVE' | 'ML_SERVICE' | 'SIMULATED_LLM' }> {
  const mlUrl = process.env.ML_SERVICE_URL?.trim();
  const useLive = process.env.USE_LIVE_LLM_BASELINE === 'true';

  if (useLive && mlUrl) {
    const res = await fetch(`${mlUrl.replace(/\/$/, '')}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, max_tokens: 450, temperature: 0.1, mode: 'auto' }),
      signal: AbortSignal.timeout(45_000),
    });
    if (res.ok) {
      const body = (await res.json()) as { text?: string; model?: string };
      if (body.text) {
        return { text: body.text, model: body.model || modelVersion, source: 'ML_SERVICE' };
      }
    }
    if (process.env.REQUIRE_LIVE_LLM === 'true') {
      throw new Error(`ML service /predict failed with status ${res.status}`);
    }
  }

  if (useLive) {
    const ollamaBase = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
    try {
      const res = await fetch(`${ollamaBase}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: modelVersion,
          prompt,
          stream: false,
          format: 'json',
          options: { num_predict: 450, temperature: 0.1 },
        }),
        signal: AbortSignal.timeout(90_000),
      });
      if (res.ok) {
        const body = (await res.json()) as { response?: string; model?: string };
        if (body.response) {
          return { text: body.response, model: body.model || modelVersion, source: 'OLLAMA_LIVE' };
        }
      }
    } catch (err) {
      if (process.env.REQUIRE_LIVE_LLM === 'true') {
        throw err instanceof Error ? err : new Error('Live Ollama LLM inference failed');
      }
    }
  }

  // Offline / fast CI test single-prompt structured simulator (fairly evaluates options within budget without artificial sabotage)
  const disruptedIds = new Set(packet.disruptions.map((d) => d.commitmentId));
  const withinBudget = availableOptions.filter((o) => o.costUsd + (o.rebookingFeeUsd ?? 0) <= packet.constraints.budgetCapUsd);
  const pool = withinBudget.length > 0 ? withinBudget : availableOptions;
  const chosen =
    pool.find((o) => o.category === 'FLIGHT' || o.category === 'REBOOKING') ??
    pool[0] ??
    null;

  const decisions: SinglePromptLlmDecision['commitmentDecisions'] = packet.initialCommitments.map((c) => {
    if (disruptedIds.has(c.id) || disruptedIds.has(c.externalRefId)) {
      if (chosen && (chosen.category === 'FLIGHT' || chosen.category === 'REBOOKING')) {
        return {
          commitmentId: c.id,
          status: 'MODIFIED',
          newStartAt: chosen.departureAt ?? c.startAt,
          newEndAt: chosen.arrivalAt ?? c.endAt,
          reason: `Single-prompt selected ${chosen.flightNumber || chosen.providerRef}`,
        };
      }
    }
    return {
      commitmentId: c.id,
      status: chosen?.category === 'HOTEL' && c.commitmentType === 'HOTEL' ? 'MODIFIED' : 'PRESERVED',
      reason: 'Single-prompt JSON output',
    };
  });

  const payload: SinglePromptLlmDecision = {
    selectedOptionId: chosen?.id ?? null,
    commitmentDecisions: decisions,
    rationale: 'Single-prompt structured recovery selection from prompt inventory',
  };

  return {
    text: JSON.stringify(payload),
    model: `${modelVersion} (simulated-single-prompt-json)`,
    source: 'SIMULATED_LLM',
  };
}

/**
 * Single-Prompt LLM Baseline:
 * Sends the scenario packet in one prompt, validates the structured JSON returned by the LLM,
 * and constructs both the recovery option selection and commitment states strictly from the LLM response.
 */
export async function executeSinglePromptBaseline(
  packet: BenchmarkScenarioPacket,
  promptTemplate: string,
  modelVersion: string,
  customInvoker?: SinglePromptLlmInvoker,
): Promise<{
  chosenOption: ScenarioInventoryOption | null;
  candidateItinerary: CandidateItineraryForValidation;
  recoveredStates: RecoveredCommitmentState[];
  promptUsed: string;
  modelUsed: string;
  llmSource: string;
  timelineEvidence: {
    searchedAt: number;
    verifiedAt: number;
    heldAt: number | null;
    confirmedAt: number | null;
    providerConfirmationRef: string | null;
    holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED';
  };
  extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }>;
}> {
  const sim = createSimulatorFromSnapshot(packet.inventorySnapshot);
  const reactiveStart = packet.officialDisruptionAt + 30_000;
  const search = sim.search(reactiveStart);
  const availableOptions = packet.inventorySnapshot.filter((i) => search.availableIds.includes(i.id));

  const promptUsed = [
    promptTemplate,
    `Return ONLY valid JSON with fields: {"selectedOptionId": string|null, "commitmentDecisions": [{"commitmentId": string, "status": "PRESERVED"|"MODIFIED"|"CANCELLED", "newStartAt": number|null, "newEndAt": number|null, "reason": string}], "rationale": string}.`,
    `Scenario: ${packet.name}`,
    `Commitments: ${JSON.stringify(packet.initialCommitments.map((c) => ({ id: c.id, type: c.commitmentType, startAt: c.startAt, endAt: c.endAt })))}`,
    `Disruptions: ${JSON.stringify(packet.disruptions)}`,
    `Constraints: ${JSON.stringify(packet.constraints)}`,
    `AvailableInventory: ${JSON.stringify(availableOptions.map((i) => ({ id: i.id, category: i.category, flightNumber: i.flightNumber, departureAt: i.departureAt, arrivalAt: i.arrivalAt, costUsd: i.costUsd, rebookingFeeUsd: i.rebookingFeeUsd ?? 0 })))}`,
  ].join('\n');

  const llmRes = customInvoker
    ? await customInvoker(promptUsed, modelVersion)
    : await defaultInvokeSinglePromptLlm(promptUsed, modelVersion, packet, availableOptions);

  const parsedJson = extractJsonObject(llmRes.text);
  const validated = SinglePromptLlmDecisionSchema.parse(parsedJson);

  // Select recovery option strictly from parsed LLM output
  let chosen: ScenarioInventoryOption | null = validated.selectedOptionId
    ? availableOptions.find((i) => i.id === validated.selectedOptionId) ?? null
    : null;

  let verifiedAt = reactiveStart + 15_000;
  let heldAt: number | null = null;
  let confirmedAt: number | null = null;
  let providerConfirmationRef: string | null = null;
  let holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED' = chosen ? 'SEARCHED' : 'NONE';

  if (chosen) {
    const vCheck = sim.verifyAvailability(verifiedAt, chosen.id);
    if (vCheck.verified) {
      const holdRes = sim.hold(verifiedAt + 5_000, chosen.id);
      if (holdRes.ok && holdRes.hold) {
        heldAt = holdRes.hold.heldAt;
        holdState = 'HELD';
        const confRes = sim.confirm(heldAt + 5_000, holdRes.hold.holdId);
        if (confRes.ok && confRes.confirmedAt && confRes.providerConfirmationRef) {
          confirmedAt = confRes.confirmedAt;
          providerConfirmationRef = confRes.providerConfirmationRef;
          holdState = 'CONFIRMED';
        } else {
          holdState = 'FAILED';
          chosen = null;
        }
      } else {
        holdState = 'FAILED';
        chosen = null;
      }
    } else {
      holdState = 'FAILED';
      chosen = null;
    }
  }

  const baseItin = buildBaselineItinerary(packet);
  const candidate = applyOptionToItinerary(baseItin, packet, chosen, 0, 0);

  // Build recovered commitment states strictly from LLM output decisions
  const decisionMap = new Map(
    (validated.commitmentDecisions ?? []).map((d) => [d.commitmentId, d]),
  );

  const recoveredStates: RecoveredCommitmentState[] = [];
  for (const c of packet.initialCommitments) {
    const dec = decisionMap.get(c.id) || decisionMap.get(c.externalRefId);
    if (!dec) {
      // Do NOT invent PRESERVED for omitted commitments; omit so CPR accurately measures missing records
      continue;
    }
    recoveredStates.push({
      commitmentId: c.id,
      status: dec.status,
      startAt: dec.newStartAt ?? undefined,
      endAt: dec.newEndAt ?? undefined,
      reason: dec.reason || validated.rationale || 'Selected by single-prompt LLM',
    });
  }

  return {
    chosenOption: chosen,
    candidateItinerary: candidate,
    recoveredStates,
    promptUsed,
    modelUsed: `${llmRes.model} [${llmRes.source}]`,
    llmSource: llmRes.source,
    timelineEvidence: {
      searchedAt: reactiveStart,
      verifiedAt,
      heldAt,
      confirmedAt,
      providerConfirmationRef,
      holdState,
    },
    extraCosts: [],
  };
}

/**
 * Independent Static Rule-Based Recovery Baseline:
 * Pure deterministic policy rules (no LLM, no multi-agent probabilistic graph).
 * Operates reactively after disruption announcement using identical inventory conditions.
 */
function executeStaticRuleBaseline(packet: BenchmarkScenarioPacket): {
  chosenOption: ScenarioInventoryOption | null;
  candidateItinerary: CandidateItineraryForValidation;
  recoveredStates: RecoveredCommitmentState[];
  timelineEvidence: {
    searchedAt: number;
    verifiedAt: number;
    heldAt: number | null;
    confirmedAt: number | null;
    providerConfirmationRef: string | null;
    holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED';
  };
  extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }>;
} {
  const sim = createSimulatorFromSnapshot(packet.inventorySnapshot);
  const searchedAt = packet.officialDisruptionAt + 20_000;
  const search = sim.search(searchedAt);
  const availableFlights = packet.inventorySnapshot
    .filter((i) => search.availableIds.includes(i.id) && (i.category === 'FLIGHT' || i.category === 'REBOOKING'))
    .sort((a, b) => a.costUsd + (a.rebookingFeeUsd ?? 0) - (b.costUsd + (b.rebookingFeeUsd ?? 0)));

  const maxDelay = Math.max(0, ...packet.disruptions.map((d) => d.delayMinutes));
  const hasCancellation = packet.disruptions.some((d) => d.cancelled);

  // Rule: if delay >= 45m or cancelled, pick cheapest available flight option within budget if one exists, else cheapest available
  let chosen: ScenarioInventoryOption | null = null;
  if (maxDelay >= 45 || hasCancellation) {
    const withinCap = availableFlights.filter((f) => f.costUsd + (f.rebookingFeeUsd ?? 0) <= packet.constraints.budgetCapUsd);
    chosen = withinCap[0] ?? availableFlights[0] ?? null;
  }

  let verifiedAt = searchedAt + 10_000;
  let heldAt: number | null = null;
  let confirmedAt: number | null = null;
  let providerConfirmationRef: string | null = null;
  let holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED' = chosen ? 'SEARCHED' : 'NONE';

  if (chosen) {
    const vCheck = sim.verifyAvailability(verifiedAt, chosen.id);
    if (vCheck.verified) {
      const holdRes = sim.hold(verifiedAt + 5_000, chosen.id);
      if (holdRes.ok && holdRes.hold) {
        heldAt = holdRes.hold.heldAt;
        holdState = 'HELD';
        const confRes = sim.confirm(heldAt + 5_000, holdRes.hold.holdId);
        if (confRes.ok && confRes.confirmedAt && confRes.providerConfirmationRef) {
          confirmedAt = confRes.confirmedAt;
          providerConfirmationRef = confRes.providerConfirmationRef;
          holdState = 'CONFIRMED';
        } else {
          holdState = 'FAILED';
          chosen = null;
        }
      }
    }
  }

  const baseItin = buildBaselineItinerary(packet);
  const candidate = applyOptionToItinerary(baseItin, packet, chosen, 0, 0);
  const disruptedSet = new Set(packet.disruptions.map((d) => d.commitmentId));

  // Static rule only modifies the disrupted commitment (no artificial sabotage of unrelated bookings)
  const recoveredStates: RecoveredCommitmentState[] = packet.initialCommitments.map((c) => {
    if (disruptedSet.has(c.id) || disruptedSet.has(c.externalRefId)) {
      return {
        commitmentId: c.id,
        status: chosen ? 'MODIFIED' : 'PRESERVED',
        startAt: chosen?.departureAt ?? c.startAt,
        endAt: chosen?.arrivalAt ?? c.endAt,
        reason: chosen ? `Static rule selected ${chosen.flightNumber || chosen.providerRef}` : 'Below 45m rule threshold',
      };
    }
    return { commitmentId: c.id, status: 'PRESERVED', reason: 'Preserved by static rule' };
  });

  return {
    chosenOption: chosen,
    candidateItinerary: candidate,
    recoveredStates,
    timelineEvidence: {
      searchedAt,
      verifiedAt,
      heldAt,
      confirmedAt,
      providerConfirmationRef,
      holdState,
    },
    extraCosts: [],
  };
}

/**
 * Proposed ATC System:
 * Uses Time, Risk, Impact, Connection agents (via DispatchOrchestrator),
 * stateful InventorySimulator with depletion/hold/confirmation transitions,
 * and Constraint Validation Engine before selecting a feasible recovery itinerary.
 */
async function executeProposedAtcSystem(packet: BenchmarkScenarioPacket): Promise<{
  chosenOption: ScenarioInventoryOption | null;
  candidateItinerary: CandidateItineraryForValidation;
  recoveredStates: RecoveredCommitmentState[];
  timelineEvidence: {
    earlyWarningSignalAt: number | null;
    aiDetectedAt: number;
    searchedAt: number;
    verifiedAt: number;
    heldAt: number | null;
    confirmedAt: number | null;
    revalidatedBeforeExecAt: number | null;
    providerConfirmationRef: string | null;
    holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED';
  };
  extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }>;
  agentSummary: string;
}> {
  const dispatch = new DispatchOrchestrator();
  const flightCommitments = packet.initialCommitments.filter((c) => c.commitmentType === 'FLIGHT');
  const meetingCommitments = packet.initialCommitments.filter((c) => c.commitmentType === 'MEETING');
  const delayMap = new Map<string, number>();
  for (const d of packet.disruptions) {
    delayMap.set(d.commitmentId, d.delayMinutes);
  }

  const orchStart = Date.now();
  const orch = await dispatch.orchestrate(
    packet.tripId,
    flightCommitments.map((f, idx) => ({
      id: f.externalRefId,
      flightNumber: String(f.metadata?.flightNumber || f.title),
      departureAirport: f.origin || 'SFO',
      arrivalAirport: f.destination || 'JFK',
      scheduledDeparture: f.startAt,
      scheduledArrival: f.endAt,
      delayMinutes: delayMap.get(f.id) ?? delayMap.get(f.externalRefId) ?? 0,
      status: 'DELAYED',
      legOrder: idx,
      isConnection: idx > 0 ? 1 : 0,
    })),
    meetingCommitments.map((m) => ({
      id: m.externalRefId,
      title: m.title,
      scheduledStart: m.startAt,
      scheduledEnd: m.endAt,
      importance: String(m.metadata?.importance || 'HIGH'),
      flexibility: String(m.metadata?.flexibility || 'SOMEWHAT_FLEXIBLE'),
    })),
  );
  const orchElapsedMs = Math.max(100, Date.now() - orchStart);

  const sim = createSimulatorFromSnapshot(packet.inventorySnapshot);
  const hasEarlyWarning = Boolean(
    packet.earlyWarningSignal?.present &&
      packet.earlyWarningSignal.signalAt !== null &&
      packet.earlyWarningSignal.signalAt < packet.officialDisruptionAt,
  );
  const earlyWarningSignalAt = hasEarlyWarning ? packet.earlyWarningSignal!.signalAt! : null;
  const baseClock = earlyWarningSignalAt ?? packet.officialDisruptionAt;
  const aiDetectedAt = baseClock + orchElapsedMs;
  const searchedAt = aiDetectedAt + 1_000;

  const search = sim.search(searchedAt);
  const baseItin = buildBaselineItinerary(packet);
  const availableOptions = packet.inventorySnapshot.filter((i) => search.availableIds.includes(i.id));

  // Evaluate each available option through the Constraint Validation Engine
  const candidates = availableOptions.map((opt) => {
    const itin = applyOptionToItinerary(baseItin, packet, opt, 0, 0);
    const validation = validateCandidateConstraintsPure(itin, packet.constraints);
    return { opt, itin, validation };
  });

  const keepBaseValidation = validateCandidateConstraintsPure(baseItin, packet.constraints);
  const feasibleCandidates = candidates
    .filter((c) => c.validation.feasible)
    .sort((a, b) => a.itin.totalRecoveryCostUsd - b.itin.totalRecoveryCostUsd);

  let chosenEntry = feasibleCandidates[0] ?? null;
  if (!chosenEntry && keepBaseValidation.feasible) {
    chosenEntry = { opt: null as any, itin: baseItin, validation: keepBaseValidation };
  }
  let humanCorrectionRequired = false;
  if (!chosenEntry) {
    humanCorrectionRequired = true;
    const sortedFallback = [...candidates].sort(
      (a, b) => a.validation.hardViolations.length - b.validation.hardViolations.length,
    );
    chosenEntry = sortedFallback[0] ?? { opt: null as any, itin: baseItin, validation: keepBaseValidation };
  }

  let chosenOption: ScenarioInventoryOption | null = chosenEntry.opt ?? null;
  const verifiedAt = searchedAt + 1_000;
  let heldAt: number | null = null;
  let confirmedAt: number | null = null;
  let revalidatedBeforeExecAt: number | null = null;
  let providerConfirmationRef: string | null = null;
  let holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED' = chosenOption ? 'SEARCHED' : 'NONE';

  // Only execute/confirm through InventorySimulator when itinerary is feasible
  if (chosenOption && !humanCorrectionRequired && chosenEntry.validation.feasible) {
    const vCheck = sim.verifyAvailability(verifiedAt, chosenOption.id);
    if (vCheck.verified) {
      const holdRes = sim.hold(verifiedAt + 1_000, chosenOption.id);
      if (holdRes.ok && holdRes.hold) {
        heldAt = holdRes.hold.heldAt;
        holdState = 'HELD';
        const confirmAt = heldAt + 1_000;
        const confRes = sim.confirm(confirmAt, holdRes.hold.holdId);
        if (confRes.ok && confRes.confirmedAt && confRes.providerConfirmationRef) {
          confirmedAt = confRes.confirmedAt;
          providerConfirmationRef = confRes.providerConfirmationRef;
          revalidatedBeforeExecAt = confirmedAt + 500;
          holdState = 'CONFIRMED';
        } else {
          holdState = 'FAILED';
        }
      } else {
        holdState = 'FAILED';
      }
    } else {
      holdState = 'FAILED';
    }
  }

  const candidateItinerary: CandidateItineraryForValidation = {
    ...chosenEntry.itin,
    humanCorrectionRequired,
  };

  const disruptedSet = new Set(packet.disruptions.map((d) => d.commitmentId));
  const recoveredStates: RecoveredCommitmentState[] = packet.initialCommitments.map((c) => {
    if (disruptedSet.has(c.id) || disruptedSet.has(c.externalRefId)) {
      if (chosenOption && !humanCorrectionRequired && (chosenOption.category === 'FLIGHT' || chosenOption.category === 'REBOOKING')) {
        return {
          commitmentId: c.id,
          status: 'MODIFIED',
          startAt: chosenOption.departureAt ?? c.startAt,
          endAt: chosenOption.arrivalAt ?? c.endAt,
          reason: `ATC ${orch.policy} policy selected constraint-verified ${chosenOption.flightNumber || chosenOption.providerRef}`,
        };
      }
      return {
        commitmentId: c.id,
        status: 'PRESERVED',
        reason: `ATC ${orch.policy} preserved original flight timing`,
      };
    }
    if (chosenOption?.category === 'HOTEL' && c.commitmentType === 'HOTEL' && !humanCorrectionRequired) {
      return {
        commitmentId: c.id,
        status: 'MODIFIED',
        reason: 'Proactive hotel late check-in protection applied',
      };
    }
    return {
      commitmentId: c.id,
      status: 'PRESERVED',
      reason: 'Unaffected original commitment preserved intact by ATC',
    };
  });

  return {
    chosenOption: humanCorrectionRequired ? null : chosenOption,
    candidateItinerary,
    recoveredStates,
    timelineEvidence: {
      earlyWarningSignalAt,
      aiDetectedAt,
      searchedAt,
      verifiedAt,
      heldAt,
      confirmedAt,
      revalidatedBeforeExecAt,
      providerConfirmationRef,
      holdState,
    },
    extraCosts: [],
    agentSummary: `${orch.policy} -> ${orch.decision.action} (${orch.decision.rationale})`,
  };
}

export async function runSystemOnScenario(
  db: DrizzleDB,
  input: {
    packet: BenchmarkScenarioPacket;
    systemName: BenchmarkSystemName;
    experimentRunId: string;
    promptTemplate: string;
    modelVersion: string;
    seed: number;
    singlePromptInvoker?: SinglePromptLlmInvoker;
  },
): Promise<SystemRunOutcome> {
  const startMs = Date.now();
  const { packet, systemName, experimentRunId } = input;

  // Freeze an immutable baseline per (tripId + system + trial)
  const scopedTripId = `${packet.tripId}::${experimentRunId}::${systemName}::${input.seed}`;
  const { baseline } = await freezeItineraryBaseline(db, {
    tripId: scopedTripId,
    commitments: packet.initialCommitments,
    createdBy: systemName,
  });

  let chosenOption: ScenarioInventoryOption | null = null;
  let candidateItinerary: CandidateItineraryForValidation;
  let recoveredStates: RecoveredCommitmentState[];
  let extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }> = [];
  let promptUsed: string | null = null;
  let modelUsed = input.modelVersion;
  let earlyWarningSignalAt: number | null = null;
  let aiDetectedAt: number | null = null;
  let inventorySearchedAt: number | null = null;
  let availabilityVerifiedAt: number | null = null;
  let inventoryHoldAt: number | null = null;
  let inventoryConfirmedAt: number | null = null;
  let revalidatedBeforeExecAt: number | null = null;
  let providerConfirmationRef: string | null = null;
  let holdState: 'NONE' | 'SEARCHED' | 'HELD' | 'CONFIRMED' | 'FAILED' = 'NONE';

  if (systemName === 'SINGLE_PROMPT_LLM') {
    const res = await executeSinglePromptBaseline(
      packet,
      input.promptTemplate,
      input.modelVersion,
      input.singlePromptInvoker,
    );
    chosenOption = res.chosenOption;
    candidateItinerary = res.candidateItinerary;
    recoveredStates = res.recoveredStates;
    extraCosts = res.extraCosts;
    promptUsed = res.promptUsed;
    modelUsed = res.modelUsed;
    aiDetectedAt = packet.officialDisruptionAt;
    inventorySearchedAt = res.timelineEvidence.searchedAt;
    availabilityVerifiedAt = res.timelineEvidence.verifiedAt;
    inventoryHoldAt = res.timelineEvidence.heldAt;
    inventoryConfirmedAt = res.timelineEvidence.confirmedAt;
    providerConfirmationRef = res.timelineEvidence.providerConfirmationRef;
    holdState = res.timelineEvidence.holdState;
  } else if (systemName === 'STATIC_RULE_BASED') {
    const res = executeStaticRuleBaseline(packet);
    chosenOption = res.chosenOption;
    candidateItinerary = res.candidateItinerary;
    recoveredStates = res.recoveredStates;
    extraCosts = res.extraCosts;
    modelUsed = 'deterministic-rule-engine-v2';
    aiDetectedAt = packet.officialDisruptionAt;
    inventorySearchedAt = res.timelineEvidence.searchedAt;
    availabilityVerifiedAt = res.timelineEvidence.verifiedAt;
    inventoryHoldAt = res.timelineEvidence.heldAt;
    inventoryConfirmedAt = res.timelineEvidence.confirmedAt;
    providerConfirmationRef = res.timelineEvidence.providerConfirmationRef;
    holdState = res.timelineEvidence.holdState;
  } else {
    const res = await executeProposedAtcSystem(packet);
    chosenOption = res.chosenOption;
    candidateItinerary = res.candidateItinerary;
    recoveredStates = res.recoveredStates;
    extraCosts = res.extraCosts;
    modelUsed = 'atc-adk-4agent-hybrid-v2';
    earlyWarningSignalAt = res.timelineEvidence.earlyWarningSignalAt;
    aiDetectedAt = res.timelineEvidence.aiDetectedAt;
    inventorySearchedAt = res.timelineEvidence.searchedAt;
    availabilityVerifiedAt = res.timelineEvidence.verifiedAt;
    inventoryHoldAt = res.timelineEvidence.heldAt;
    inventoryConfirmedAt = res.timelineEvidence.confirmedAt;
    revalidatedBeforeExecAt = res.timelineEvidence.revalidatedBeforeExecAt;
    providerConfirmationRef = res.timelineEvidence.providerConfirmationRef;
    holdState = res.timelineEvidence.holdState;
  }

  // 1. Evaluate CPR (missing records are NOT counted as preserved)
  const cpr = await evaluateCommitmentPreservation(db, {
    tripId: scopedTripId,
    baselineId: baseline.id,
    experimentRunId,
    systemName,
    disruptedCommitmentIds: packet.disruptions.map((d) => d.commitmentId),
    disruptionEventIds: packet.disruptions.map((d) => d.eventId),
    recoveredStates,
    actorId: systemName,
  });

  // 2. Evaluate CFS (strict validation before execution)
  const cfs = await evaluateConstraintFeasibility(db, {
    tripId: scopedTripId,
    experimentRunId,
    systemName,
    itinerary: candidateItinerary,
    constraints: packet.constraints,
  });

  // 3. Evaluate PLG using genuine simulator timeline events (never hardcoded offsets)
  const plgRes = await recordProactiveTimeline(db, {
    tripId: scopedTripId,
    experimentRunId,
    systemName,
    scenarioType: packet.name,
    earlyWarningSignalAt,
    aiDetectedAt,
    inventorySearchedAt,
    availabilityVerifiedAt,
    inventoryHoldAt,
    inventoryConfirmedAt,
    officialDisruptionAt: packet.officialDisruptionAt,
    revalidatedBeforeExecAt,
    providerConfirmationRef,
    holdState,
    evidenceSource: 'INVENTORY_SIMULATOR',
    reactiveBaselineMinutes: packet.reactiveLeadTimeMinutes,
    isTestScenario: packet.isReproducibleTest,
  });

  // 4. Record simulated transaction expenses & independently run reactive manual baseline
  const recoveryEventId = `revt-${scopedTripId}`;
  const expenseCostType = packet.isReproducibleTest ? 'SIMULATED' : 'CONFIRMED';

  if (chosenOption) {
    await recordRecoveryExpenseIdempotent(db, {
      tripId: scopedTripId,
      recoveryEventId,
      experimentRunId,
      systemName,
      category: chosenOption.expenseCategory,
      originalAmount: chosenOption.costUsd,
      originalCurrency: chosenOption.currency,
      costType: expenseCostType,
      providerRef: providerConfirmationRef || chosenOption.providerRef,
      idempotencyKey: `${recoveryEventId}::primary::${chosenOption.id}`,
      description: `${systemName} simulated recovery option (${chosenOption.provider})`,
    });
    if (chosenOption.rebookingFeeUsd && chosenOption.rebookingFeeUsd > 0) {
      await recordRecoveryExpenseIdempotent(db, {
        tripId: scopedTripId,
        recoveryEventId,
        experimentRunId,
        systemName,
        category: 'REBOOKING_FEE',
        originalAmount: chosenOption.rebookingFeeUsd,
        originalCurrency: chosenOption.currency,
        costType: expenseCostType,
        providerRef: providerConfirmationRef || chosenOption.providerRef,
        idempotencyKey: `${recoveryEventId}::fee::${chosenOption.id}`,
        description: `${systemName} carrier rebooking fee`,
      });
    }
  }
  for (let i = 0; i < extraCosts.length; i++) {
    const ec = extraCosts[i]!;
    await recordRecoveryExpenseIdempotent(db, {
      tripId: scopedTripId,
      recoveryEventId,
      experimentRunId,
      systemName,
      category: ec.category,
      originalAmount: ec.amount,
      originalCurrency: 'USD',
      costType: expenseCostType,
      idempotencyKey: `${recoveryEventId}::extra::${i}`,
      description: ec.description,
    });
  }

  const totalCostUsd = Number(
    (
      (chosenOption?.costUsd ?? 0) +
      (chosenOption?.rebookingFeeUsd ?? 0) +
      extraCosts.reduce((s, e) => s + e.amount, 0)
    ).toFixed(2),
  );

  const reactiveBaseline = executeReactiveManualBaseline(packet);
  const reactiveCost = reactiveBaseline.totalCostUsd;
  const nrcdDeltaUsd = Number((totalCostUsd - reactiveCost).toFixed(2));
  const costSavingsPct =
    reactiveCost > 0 ? Number((((reactiveCost - totalCostUsd) / reactiveCost) * 100).toFixed(2)) : null;

  if (systemName === 'PROPOSED_ATC') {
    await evaluateNrcdForEvent(db, {
      tripId: scopedTripId,
      recoveryEventId,
      experimentRunId,
      reactiveManualCostUsd: reactiveCost,
    });
  }

  const latencyMs = Math.max(1, Date.now() - startMs);
  const violations = [...cfs.hardViolations, ...cfs.softViolations];
  const auditChecksumSha256 = crypto
    .createHash('sha256')
    .update(JSON.stringify({ systemName, scenarioId: packet.scenarioId, cpr: cpr.evaluation.cprPercent, feasible: cfs.feasible, totalCostUsd }))
    .digest('hex');

  return {
    systemName,
    cprPercent: cpr.evaluation.cprPercent,
    cfsFeasible: cfs.feasible && !candidateItinerary.humanCorrectionRequired,
    cfsHumanCorrectionRequired: Boolean(candidateItinerary.humanCorrectionRequired || !cfs.feasible),
    plgEligible: plgRes.eligibleForPlg,
    plgMinutes: plgRes.plgMinutes,
    totalRecoveryCostUsd: totalCostUsd,
    nrcdDeltaUsd,
    costSavingsPct,
    latencyMs,
    promptUsed,
    modelUsed,
    executionEnvironment: 'SIMULATED_BENCHMARK',
    outputItinerary: candidateItinerary,
    violations,
    costBreakdown: {
      costType: expenseCostType,
      primaryOptionUsd: chosenOption?.costUsd ?? 0,
      rebookingFeeUsd: chosenOption?.rebookingFeeUsd ?? 0,
      extraCosts,
      reactiveManualCostUsd: reactiveCost,
      reactiveManualExpenses: reactiveBaseline.expenses,
      reactiveBaselineSource: 'INDEPENDENT_REACTIVE_SIMULATOR',
      simulationNotice: 'Simulated benchmark inventory & transaction ledger (not live airline charge)',
    },
    auditChecksumSha256,
  };
}
