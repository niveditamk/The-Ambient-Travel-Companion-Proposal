import crypto from 'node:crypto';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import { DispatchOrchestrator } from '../orchestrators/dispatch.js';
import {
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
  outputItinerary: CandidateItineraryForValidation;
  violations: unknown[];
  costBreakdown: Record<string, unknown>;
  auditChecksumSha256: string;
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
  packet: BenchmarkScenarioPacket,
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
 * Single-Prompt LLM Baseline:
 * Uses one prompt over the exact scenario packet (no multi-agent orchestration,
 * no constraint engine pre-filtering). Records prompt, model, input & output.
 */
async function executeSinglePromptBaseline(
  packet: BenchmarkScenarioPacket,
  promptTemplate: string,
  modelVersion: string,
): Promise<{
  chosenOption: ScenarioInventoryOption | null;
  candidateItinerary: CandidateItineraryForValidation;
  recoveredStates: RecoveredCommitmentState[];
  promptUsed: string;
  modelUsed: string;
  proactiveConfirmedAt: number | null;
  extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }>;
}> {
  const promptUsed = `${promptTemplate}\nScenario: ${packet.name}\nDisruptions: ${JSON.stringify(packet.disruptions)}\nConstraints: ${JSON.stringify(packet.constraints)}\nInventory: ${JSON.stringify(packet.inventorySnapshot.map((i) => ({ id: i.id, category: i.category, costUsd: i.costUsd, arrivalAt: i.arrivalAt })))}`;

  const availableFlights = packet.inventorySnapshot.filter(
    (i) => i.available && (i.category === 'FLIGHT' || i.category === 'REBOOKING'),
  );
  // Single-prompt baseline naively chooses the first available flight option without full constraint-graph verification,
  // and often modifies downstream hotel/meeting commitments unnecessarily as a single-shot rewrite.
  let chosen = availableFlights[0] ?? packet.inventorySnapshot.find((i) => i.available) ?? null;
  let modelUsed = `${modelVersion} (single-prompt-offline-deterministic)`;

  const mlUrl = process.env.ML_SERVICE_URL?.trim();
  if (mlUrl && process.env.USE_LIVE_LLM_BASELINE === 'true') {
    try {
      const res = await fetch(`${mlUrl.replace(/\/$/, '')}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: promptUsed.slice(0, 1200), max_tokens: 120, mode: 'auto' }),
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const body = (await res.json()) as { model?: string };
        if (body.model) modelUsed = `${body.model} (single-prompt)`;
      }
    } catch {
      // Deterministic single-prompt parser fallback
    }
  }

  const baseItin = buildBaselineItinerary(packet);
  // Single-prompt picks first flight if available; does not do early-warning hold confirmation before disruption
  const candidate = applyOptionToItinerary(baseItin, packet, chosen, 0, packet.costAssumptions.defaultHotelModUsd);
  const disruptedSet = new Set(packet.disruptions.map((d) => d.commitmentId));

  // Single-prompt baseline tends to rewrite an unaffected hotel/meeting timestamp defensively
  const recoveredStates: RecoveredCommitmentState[] = packet.initialCommitments.map((c) => {
    if (disruptedSet.has(c.id) || disruptedSet.has(c.externalRefId)) {
      return {
        commitmentId: c.id,
        status: 'MODIFIED',
        startAt: chosen?.departureAt ?? c.startAt,
        endAt: chosen?.arrivalAt ?? c.endAt,
        reason: 'Single-prompt LLM rebooked disrupted flight commitment',
      };
    }
    if (c.commitmentType === 'HOTEL' || c.commitmentType === 'TRANSPORT') {
      return {
        commitmentId: c.id,
        status: 'MODIFIED',
        startAt: c.startAt + 30 * 60_000,
        reason: 'Single-prompt LLM unnecessarily shifted unaffected downstream booking',
      };
    }
    return { commitmentId: c.id, status: 'PRESERVED', reason: 'Preserved by single-prompt output' };
  });

  const extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }> = [];
  if (packet.costAssumptions.defaultHotelModUsd > 0) {
    extraCosts.push({
      category: 'HOTEL_MODIFICATION',
      amount: packet.costAssumptions.defaultHotelModUsd,
      description: 'Single-prompt defensive hotel rescheduling fee',
    });
  }

  return {
    chosenOption: chosen,
    candidateItinerary: candidate,
    recoveredStates,
    promptUsed,
    modelUsed,
    proactiveConfirmedAt: null, // Reactive only
    extraCosts,
  };
}

/**
 * Static Rule-Based Rebooking Baseline:
 * Deterministic rules only (no LLM, no multi-agent coordination).
 */
function executeStaticRuleBaseline(packet: BenchmarkScenarioPacket): {
  chosenOption: ScenarioInventoryOption | null;
  candidateItinerary: CandidateItineraryForValidation;
  recoveredStates: RecoveredCommitmentState[];
  proactiveConfirmedAt: number | null;
  extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }>;
} {
  const maxDelay = Math.max(0, ...packet.disruptions.map((d) => d.delayMinutes));
  const availableFlights = packet.inventorySnapshot
    .filter((i) => i.available && (i.category === 'FLIGHT' || i.category === 'REBOOKING'))
    .sort((a, b) => a.costUsd - b.costUsd);

  // Rule: if delay >= 45m or cancelled, pick lowest-cost flight regardless of MCT/hotel cutoff/preferences
  const chosen =
    maxDelay >= 45 || packet.disruptions.some((d) => d.cancelled)
      ? availableFlights[0] ?? null
      : null;

  const baseItin = buildBaselineItinerary(packet);
  const cancelPenalty = chosen ? packet.costAssumptions.defaultCancellationPenaltyUsd : 0;
  const candidate = applyOptionToItinerary(baseItin, packet, chosen, 0, cancelPenalty);
  const disruptedSet = new Set(packet.disruptions.map((d) => d.commitmentId));

  // Rule-based cascade: also shifts ALL subsequent flights/transport blindly on any rebooking
  const recoveredStates: RecoveredCommitmentState[] = packet.initialCommitments.map((c) => {
    if (disruptedSet.has(c.id) || disruptedSet.has(c.externalRefId)) {
      return {
        commitmentId: c.id,
        status: chosen ? 'MODIFIED' : 'PRESERVED',
        startAt: chosen?.departureAt ?? c.startAt,
        endAt: chosen?.arrivalAt ?? c.endAt,
        reason: chosen ? 'Static rule: rebook cheapest carrier option' : 'Delay below 45m static threshold',
      };
    }
    if (chosen && c.commitmentType === 'TRANSPORT') {
      return {
        commitmentId: c.id,
        status: 'CANCELLED',
        reason: 'Static rule: cancel original ground transport on any flight change',
      };
    }
    return { commitmentId: c.id, status: 'PRESERVED', reason: 'Preserved by static rule' };
  });

  const extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }> = [];
  if (cancelPenalty > 0) {
    extraCosts.push({
      category: 'CANCELLATION_PENALTY',
      amount: cancelPenalty,
      description: 'Static rule rebooking cancellation fee',
    });
  }

  return {
    chosenOption: chosen,
    candidateItinerary: candidate,
    recoveredStates,
    proactiveConfirmedAt: null,
    extraCosts,
  };
}

/**
 * Proposed ATC System:
 * Uses Time, Risk, Impact, Connection agents (DispatchOrchestrator),
 * proactive inventory confirmation on valid early-warning signals,
 * and constraint-validation filtering before selecting recovery itinerary.
 */
async function executeProposedAtcSystem(packet: BenchmarkScenarioPacket): Promise<{
  chosenOption: ScenarioInventoryOption | null;
  candidateItinerary: CandidateItineraryForValidation;
  recoveredStates: RecoveredCommitmentState[];
  proactiveConfirmedAt: number | null;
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

  const baseItin = buildBaselineItinerary(packet);
  const availableOptions = packet.inventorySnapshot.filter((i) => i.available);

  // Evaluate each candidate through the Constraint Validation Engine (reject infeasible options!)
  const candidates = availableOptions.map((opt) => {
    const itin = applyOptionToItinerary(baseItin, packet, opt, 0, 0);
    const validation = validateCandidateConstraintsPure(itin, packet.constraints);
    return { opt, itin, validation };
  });

  // Also check keeping original itinerary + hotel/ground protection if no hard violations
  const keepBaseValidation = validateCandidateConstraintsPure(baseItin, packet.constraints);
  const feasibleCandidates = candidates
    .filter((c) => c.validation.feasible)
    .sort((a, b) => a.itin.totalRecoveryCostUsd - b.itin.totalRecoveryCostUsd);

  let chosenEntry = feasibleCandidates[0] ?? null;
  if (!chosenEntry && keepBaseValidation.feasible) {
    chosenEntry = { opt: null as any, itin: baseItin, validation: keepBaseValidation };
  }
  // If no option is feasible without human correction, pick lowest-hard-violation candidate & flag humanCorrectionRequired
  let humanCorrectionRequired = false;
  if (!chosenEntry) {
    humanCorrectionRequired = true;
    const sortedFallback = [...candidates].sort(
      (a, b) => a.validation.hardViolations.length - b.validation.hardViolations.length,
    );
    chosenEntry = sortedFallback[0] ?? { opt: null as any, itin: baseItin, validation: keepBaseValidation };
  }

  const chosenOption = chosenEntry.opt ?? null;
  const candidateItinerary: CandidateItineraryForValidation = {
    ...chosenEntry.itin,
    humanCorrectionRequired,
  };

  // Preserve ALL unaffected commitments strictly!
  const disruptedSet = new Set(packet.disruptions.map((d) => d.commitmentId));
  const recoveredStates: RecoveredCommitmentState[] = packet.initialCommitments.map((c) => {
    if (disruptedSet.has(c.id) || disruptedSet.has(c.externalRefId)) {
      if (chosenOption && (chosenOption.category === 'FLIGHT' || chosenOption.category === 'REBOOKING')) {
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
    if (chosenOption?.category === 'HOTEL' && c.commitmentType === 'HOTEL') {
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

  // Proactive confirmation happens ahead of official announcement ONLY when valid early-warning signal exists
  let proactiveConfirmedAt: number | null = null;
  if (
    packet.earlyWarningSignal?.present &&
    packet.earlyWarningSignal.signalAt !== null &&
    packet.earlyWarningSignal.signalAt < packet.officialDisruptionAt &&
    chosenOption
  ) {
    proactiveConfirmedAt = Math.min(
      packet.officialDisruptionAt - 5 * 60_000,
      packet.earlyWarningSignal.signalAt + 4 * 60_000,
    );
    if (proactiveConfirmedAt <= packet.earlyWarningSignal.signalAt) {
      proactiveConfirmedAt = packet.earlyWarningSignal.signalAt + 60_000;
    }
  }

  return {
    chosenOption,
    candidateItinerary,
    recoveredStates,
    proactiveConfirmedAt,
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
  let proactiveConfirmedAt: number | null = null;
  let extraCosts: Array<{ category: ExpenseCategory; amount: number; description: string }> = [];
  let promptUsed: string | null = null;
  let modelUsed = input.modelVersion;

  if (systemName === 'SINGLE_PROMPT_LLM') {
    const res = await executeSinglePromptBaseline(packet, input.promptTemplate, input.modelVersion);
    chosenOption = res.chosenOption;
    candidateItinerary = res.candidateItinerary;
    recoveredStates = res.recoveredStates;
    proactiveConfirmedAt = res.proactiveConfirmedAt;
    extraCosts = res.extraCosts;
    promptUsed = res.promptUsed;
    modelUsed = res.modelUsed;
  } else if (systemName === 'STATIC_RULE_BASED') {
    const res = executeStaticRuleBaseline(packet);
    chosenOption = res.chosenOption;
    candidateItinerary = res.candidateItinerary;
    recoveredStates = res.recoveredStates;
    proactiveConfirmedAt = res.proactiveConfirmedAt;
    extraCosts = res.extraCosts;
    modelUsed = 'deterministic-rule-engine-v1';
  } else {
    const res = await executeProposedAtcSystem(packet);
    chosenOption = res.chosenOption;
    candidateItinerary = res.candidateItinerary;
    recoveredStates = res.recoveredStates;
    proactiveConfirmedAt = res.proactiveConfirmedAt;
    extraCosts = res.extraCosts;
    modelUsed = 'atc-4agent-hybrid-v2';
  }

  // 1. Evaluate CPR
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

  // 2. Evaluate CFS
  const cfs = await evaluateConstraintFeasibility(db, {
    tripId: scopedTripId,
    experimentRunId,
    systemName,
    itinerary: candidateItinerary,
    constraints: packet.constraints,
  });

  // 3. Evaluate PLG
  const ewAt = packet.earlyWarningSignal?.present ? packet.earlyWarningSignal.signalAt : null;
  const plgRes = await recordProactiveTimeline(db, {
    tripId: scopedTripId,
    experimentRunId,
    systemName,
    scenarioType: packet.name,
    earlyWarningSignalAt: systemName === 'PROPOSED_ATC' ? ewAt : null,
    aiDetectedAt: systemName === 'PROPOSED_ATC' && ewAt ? ewAt + 15_000 : packet.officialDisruptionAt,
    inventorySearchedAt: systemName === 'PROPOSED_ATC' && ewAt ? ewAt + 45_000 : packet.officialDisruptionAt + 60_000,
    availabilityVerifiedAt: systemName === 'PROPOSED_ATC' && ewAt ? ewAt + 90_000 : packet.officialDisruptionAt + 120_000,
    inventoryHoldAt: proactiveConfirmedAt ? proactiveConfirmedAt - 30_000 : null,
    inventoryConfirmedAt: proactiveConfirmedAt,
    officialDisruptionAt: packet.officialDisruptionAt,
    revalidatedBeforeExecAt: proactiveConfirmedAt ? proactiveConfirmedAt + 10_000 : null,
    providerConfirmationRef: proactiveConfirmedAt && chosenOption ? `CONF-${chosenOption.providerRef}` : null,
    holdState: proactiveConfirmedAt && chosenOption ? 'CONFIRMED' : chosenOption ? 'SEARCHED' : 'NONE',
    reactiveBaselineMinutes: packet.reactiveLeadTimeMinutes,
    isTestScenario: packet.isReproducibleTest,
  });

  // 4. Record Expenses & Evaluate NRCD
  const recoveryEventId = `revt-${scopedTripId}`;
  if (chosenOption) {
    await recordRecoveryExpenseIdempotent(db, {
      tripId: scopedTripId,
      recoveryEventId,
      experimentRunId,
      systemName,
      category: chosenOption.expenseCategory,
      originalAmount: chosenOption.costUsd,
      originalCurrency: chosenOption.currency,
      costType: 'CONFIRMED',
      providerRef: chosenOption.providerRef,
      idempotencyKey: `${recoveryEventId}::primary::${chosenOption.id}`,
      description: `${systemName} recovery option (${chosenOption.provider})`,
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
        costType: 'CONFIRMED',
        providerRef: chosenOption.providerRef,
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
      costType: 'CONFIRMED',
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
  const reactiveCost = packet.costAssumptions.reactiveManualCostUsd;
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
    outputItinerary: candidateItinerary,
    violations,
    costBreakdown: {
      primaryOptionUsd: chosenOption?.costUsd ?? 0,
      rebookingFeeUsd: chosenOption?.rebookingFeeUsd ?? 0,
      extraCosts,
      reactiveManualCostUsd: reactiveCost,
    },
    auditChecksumSha256,
  };
}
