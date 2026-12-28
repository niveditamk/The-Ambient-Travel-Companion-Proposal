import crypto from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import {
  experimentTrialResults,
  researchDatasets,
  researchExperiments,
  researchScenarios,
} from '../db/schema.js';
import {
  runSystemOnScenario,
  type BenchmarkScenarioPacket,
  type BenchmarkSystemName,
} from './benchmark-systems.service.js';
import { recordAuditEntry } from './security.service.js';

const SYSTEMS: BenchmarkSystemName[] = ['SINGLE_PROMPT_LLM', 'STATIC_RULE_BASED', 'PROPOSED_ATC'];

// Fixed deterministic base epoch for reproducible research benchmark scenarios (2026-12-20T08:00:00.000Z)
const BASE_EPOCH_MS = Date.UTC(2026, 11, 20, 8, 0, 0, 0);

function buildCanonicalEvalScenarios(): Omit<BenchmarkScenarioPacket, 'tripId'>[] {
  const t0 = BASE_EPOCH_MS;
  return [
    {
      scenarioId: 'scen-eval-01-proactive-preserve',
      name: 'SFO → JFK Board Disruption with Early Warning & Hotel/Meeting Commitments',
      description:
        'Tests proactive inventory confirmation before official delay announcement while preserving unaffected hotel, meeting, and return-leg commitments.',
      initialCommitments: [
        {
          id: 'cmt-s1-flt1',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-s1-aa100',
          title: 'AA100 (SFO → JFK)',
          startAt: t0,
          endAt: t0 + 5.5 * 3600_000,
          origin: 'SFO',
          destination: 'JFK',
          costUsd: 520,
          currency: 'USD',
          metadata: { flightNumber: 'AA100', airline: 'American Airlines', cabin: 'Business' },
        },
        {
          id: 'cmt-s1-flt2',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-s1-aa101',
          title: 'AA101 Return (JFK → SFO)',
          startAt: t0 + 48 * 3600_000,
          endAt: t0 + 54 * 3600_000,
          origin: 'JFK',
          destination: 'SFO',
          costUsd: 520,
          currency: 'USD',
          metadata: { flightNumber: 'AA101', airline: 'American Airlines', cabin: 'Business' },
        },
        {
          id: 'cmt-s1-htl',
          commitmentType: 'HOTEL',
          externalRefId: 'htl-s1-pen',
          title: 'The Peninsula New York',
          startAt: t0 + 7 * 3600_000,
          endAt: t0 + 45 * 3600_000,
          location: '700 Fifth Ave, NYC',
          costUsd: 680,
          currency: 'USD',
          metadata: { lateCheckInAllowed: true, lateCheckInCutoff: t0 + 14 * 3600_000 },
        },
        {
          id: 'cmt-s1-mtg',
          commitmentType: 'MEETING',
          externalRefId: 'mtg-s1-board',
          title: 'Q4 Board Review',
          startAt: t0 + 8.5 * 3600_000,
          endAt: t0 + 10.5 * 3600_000,
          location: '100 Park Ave, NYC',
          costUsd: 0,
          currency: 'USD',
          metadata: { importance: 'CRITICAL', flexibility: 'RIGID' },
        },
        {
          id: 'cmt-s1-trn',
          commitmentType: 'TRANSPORT',
          externalRefId: 'trn-s1-uber',
          title: 'JFK → Midtown Transfer',
          startAt: t0 + 6 * 3600_000,
          endAt: t0 + 6.8 * 3600_000,
          origin: 'JFK',
          destination: '100 Park Ave',
          costUsd: 75,
          currency: 'USD',
        },
      ],
      disruptions: [
        {
          eventId: 'evt-s1-delay',
          commitmentId: 'cmt-s1-flt1',
          delayMinutes: 140,
          reason: 'Inbound aircraft maintenance delay',
        },
      ],
      constraints: {
        budgetCapUsd: 450,
        defaultMctMinutes: 45,
        groundTransferMinutes: 35,
        travellerPreferences: { preferredCabin: 'Business', maxGroundWaitMinutes: 120 },
      },
      inventorySnapshot: [
        // Infeasible cheap flight arriving AFTER rigid board meeting
        {
          id: 'inv-s1-late',
          category: 'REBOOKING',
          provider: 'Duffel Sandbox',
          providerRef: 'SBX-DL499',
          flightNumber: 'DL499',
          airline: 'Delta Air Lines',
          departureAirport: 'SFO',
          arrivalAirport: 'JFK',
          departureAt: t0 + 3.5 * 3600_000,
          arrivalAt: t0 + 9 * 3600_000,
          cabin: 'Economy',
          costUsd: 240,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
          rebookingFeeUsd: 50,
        },
        // Feasible recovery flight arriving BEFORE rigid board meeting
        {
          id: 'inv-s1-direct',
          category: 'FLIGHT',
          provider: 'Duffel Sandbox',
          providerRef: 'SBX-UA812',
          flightNumber: 'UA812',
          airline: 'United Airlines',
          departureAirport: 'SFO',
          arrivalAirport: 'JFK',
          departureAt: t0 + 1.5 * 3600_000,
          arrivalAt: t0 + 7 * 3600_000,
          cabin: 'Business',
          costUsd: 340,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
          rebookingFeeUsd: 0,
        },
      ],
      costAssumptions: {
        reactiveManualCostUsd: 690,
        defaultCancellationPenaltyUsd: 95,
        defaultHotelModUsd: 60,
        defaultTransportUsd: 75,
      },
      earlyWarningSignal: {
        present: true,
        signalAt: t0 - 55 * 60_000,
        confidence: 0.89,
        source: 'AeroAPI Upstream Inbound Tail Tracker',
      },
      officialDisruptionAt: t0 - 15 * 60_000,
      reactiveLeadTimeMinutes: 0,
      isReproducibleTest: true,
    },
    {
      scenarioId: 'scen-eval-02-mct-connection',
      name: 'Multi-Leg Connection MCT & Airport Continuity Validation',
      description:
        'Tests rejection of invalid tight connection (22m at ORD < 45m MCT) and selection of feasible connecting flight without unnecessary hotel/meeting changes.',
      initialCommitments: [
        {
          id: 'cmt-s2-flt1',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-s2-ua550',
          title: 'UA550 (SFO → ORD)',
          startAt: t0,
          endAt: t0 + 4 * 3600_000,
          origin: 'SFO',
          destination: 'ORD',
          costUsd: 360,
          currency: 'USD',
          metadata: { flightNumber: 'UA550', airline: 'United Airlines', cabin: 'Business' },
        },
        {
          id: 'cmt-s2-flt2',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-s2-ua660',
          title: 'UA660 (ORD → BOS)',
          startAt: t0 + 4.8 * 3600_000,
          endAt: t0 + 7.2 * 3600_000,
          origin: 'ORD',
          destination: 'BOS',
          costUsd: 290,
          currency: 'USD',
          metadata: { flightNumber: 'UA660', airline: 'United Airlines', cabin: 'Business' },
        },
        {
          id: 'cmt-s2-htl',
          commitmentType: 'HOTEL',
          externalRefId: 'htl-s2-boston',
          title: 'Boston Harbor Hotel',
          startAt: t0 + 8 * 3600_000,
          endAt: t0 + 32 * 3600_000,
          location: 'Boston Waterfront',
          costUsd: 420,
          currency: 'USD',
          metadata: { lateCheckInAllowed: true, lateCheckInCutoff: t0 + 16 * 3600_000 },
        },
        {
          id: 'cmt-s2-mtg',
          commitmentType: 'MEETING',
          externalRefId: 'mtg-s2-client',
          title: 'Enterprise Client Briefing',
          startAt: t0 + 9 * 3600_000,
          endAt: t0 + 10 * 3600_000,
          location: 'Back Bay, Boston',
          costUsd: 0,
          currency: 'USD',
          metadata: { importance: 'HIGH', flexibility: 'RIGID' },
        },
      ],
      disruptions: [
        {
          eventId: 'evt-s2-delay',
          commitmentId: 'cmt-s2-flt1',
          delayMinutes: 90,
          reason: 'Convective weather corridor into ORD',
        },
      ],
      constraints: {
        budgetCapUsd: 420,
        defaultMctMinutes: 45,
        groundTransferMinutes: 30,
        travellerPreferences: { preferredCabin: 'Business' },
      },
      inventorySnapshot: [
        // Tight connection: arrives at ORD t0+4.45h, next leg departs t0+4.8h -> 21m layover (< 45m MCT!)
        {
          id: 'inv-s2-tight',
          category: 'FLIGHT',
          provider: 'Duffel Sandbox',
          providerRef: 'SBX-AA302-TIGHT',
          flightNumber: 'AA302',
          airline: 'American Airlines',
          departureAirport: 'SFO',
          arrivalAirport: 'ORD',
          departureAt: t0 + 0.5 * 3600_000,
          arrivalAt: t0 + 4.45 * 3600_000,
          cabin: 'Economy',
          costUsd: 210,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
        },
        // Feasible option: arrives at ORD t0+3.75h -> 63m layover (>= 45m MCT!)
        {
          id: 'inv-s2-feasible',
          category: 'FLIGHT',
          provider: 'Duffel Sandbox',
          providerRef: 'SBX-UA548-SAFE',
          flightNumber: 'UA548',
          airline: 'United Airlines',
          departureAirport: 'SFO',
          arrivalAirport: 'ORD',
          departureAt: t0 - 0.1 * 3600_000,
          arrivalAt: t0 + 3.75 * 3600_000,
          cabin: 'Business',
          costUsd: 310,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
        },
      ],
      costAssumptions: {
        reactiveManualCostUsd: 580,
        defaultCancellationPenaltyUsd: 75,
        defaultHotelModUsd: 45,
        defaultTransportUsd: 55,
      },
      earlyWarningSignal: {
        present: true,
        signalAt: t0 - 40 * 60_000,
        confidence: 0.86,
        source: 'FAA Ground Delay Program Advisory',
      },
      officialDisruptionAt: t0 - 10 * 60_000,
      reactiveLeadTimeMinutes: 0,
      isReproducibleTest: true,
    },
    {
      scenarioId: 'scen-eval-03-hotel-cutoff-and-budget',
      name: 'Hotel Operating-Hour Cutoff & Budget Cap Enforcement',
      description:
        'Tests detection of hotel check-in cutoff conflict (lateCheckInAllowed=false) and budget cap violation, with no early-warning signal (PLG ineligible).',
      initialCommitments: [
        {
          id: 'cmt-s3-flt1',
          commitmentType: 'FLIGHT',
          externalRefId: 'leg-s3-ba112',
          title: 'BA112 (JFK → LHR)',
          startAt: t0,
          endAt: t0 + 7 * 3600_000,
          origin: 'JFK',
          destination: 'LHR',
          costUsd: 900,
          currency: 'USD',
          metadata: { flightNumber: 'BA112', airline: 'British Airways', cabin: 'Business' },
        },
        {
          id: 'cmt-s3-htl',
          commitmentType: 'HOTEL',
          externalRefId: 'htl-s3-mayfair',
          title: 'Mayfair Boutique Hotel',
          startAt: t0 + 7.5 * 3600_000,
          endAt: t0 + 31 * 3600_000,
          location: 'London',
          costUsd: 480,
          currency: 'USD',
          metadata: { lateCheckInAllowed: false, lateCheckInCutoff: t0 + 9 * 3600_000 },
        },
        {
          id: 'cmt-s3-mtg',
          commitmentType: 'MEETING',
          externalRefId: 'mtg-s3-summit',
          title: 'London Partner Summit',
          startAt: t0 + 10.5 * 3600_000,
          endAt: t0 + 12 * 3600_000,
          location: 'Canary Wharf',
          costUsd: 0,
          currency: 'USD',
          metadata: { importance: 'HIGH', flexibility: 'SOMEWHAT_FLEXIBLE' },
        },
      ],
      disruptions: [
        {
          eventId: 'evt-s3-delay',
          commitmentId: 'cmt-s3-flt1',
          delayMinutes: 180,
          reason: 'Sudden gate return at JFK (no prior early warning)',
        },
      ],
      constraints: {
        budgetCapUsd: 400,
        defaultMctMinutes: 60,
        groundTransferMinutes: 45,
        hotelOperatingHours: {
          lateCheckInAllowed: false,
          checkInCutoffAt: t0 + 9 * 3600_000,
        },
        travellerPreferences: { preferredCabin: 'Business' },
      },
      inventorySnapshot: [
        // Arrives at t0+10.5h (violates hotel cutoff t0+9h!) AND costs $520 (violates $400 budget cap!)
        {
          id: 'inv-s3-overbudget-late',
          category: 'FLIGHT',
          provider: 'Duffel Sandbox',
          providerRef: 'SBX-VS046',
          flightNumber: 'VS046',
          airline: 'Virgin Atlantic',
          departureAirport: 'JFK',
          arrivalAirport: 'LHR',
          departureAt: t0 + 3.5 * 3600_000,
          arrivalAt: t0 + 10.5 * 3600_000,
          cabin: 'Business',
          costUsd: 520,
          currency: 'USD',
          expenseCategory: 'FLIGHT_FARE_DIFF',
          available: true,
        },
        // Hotel late check-in protection within budget
        {
          id: 'inv-s3-hotel-extend',
          category: 'HOTEL',
          provider: 'HotelSandbox GDS',
          providerRef: 'HTL-SBX-MAYFAIR-EXT',
          costUsd: 85,
          currency: 'USD',
          expenseCategory: 'HOTEL_MODIFICATION',
          available: true,
          lateCheckInAllowed: true,
          lateCheckInCutoff: t0 + 14 * 3600_000,
        },
      ],
      costAssumptions: {
        reactiveManualCostUsd: 640,
        defaultCancellationPenaltyUsd: 120,
        defaultHotelModUsd: 90,
        defaultTransportUsd: 70,
      },
      earlyWarningSignal: null, // No early warning signal -> PLG ineligible!
      officialDisruptionAt: t0 + 15 * 60_000,
      reactiveLeadTimeMinutes: 0,
      isReproducibleTest: true,
    },
  ];
}

export async function ensureDefaultResearchDataset(db: DrizzleDB) {
  const existing = await db.select().from(researchDatasets).where(eq(researchDatasets.id, 'ds-eval-v1')).limit(1);
  if (existing.length > 0) {
    return existing[0]!;
  }

  const evalScenarios = buildCanonicalEvalScenarios();
  const evalChecksum = crypto.createHash('sha256').update(JSON.stringify(evalScenarios)).digest('hex');
  const now = Date.now();

  const [evalDs] = await db
    .insert(researchDatasets)
    .values({
      id: 'ds-eval-v1',
      name: 'ATC Benchmark Evaluation Corpus',
      version: 'v1.0.0',
      split: 'EVALUATION',
      scenariosJson: JSON.stringify(evalScenarios),
      checksumSha256: evalChecksum,
      createdBy: 'SYSTEM',
      createdAt: now,
    })
    .returning();

  for (const s of evalScenarios) {
    await db.insert(researchScenarios).values({
      id: s.scenarioId,
      datasetId: 'ds-eval-v1',
      datasetSplit: 'EVALUATION',
      name: s.name,
      description: s.description,
      initialItineraryJson: JSON.stringify(s.initialCommitments),
      disruptionsJson: JSON.stringify(s.disruptions),
      constraintsJson: JSON.stringify(s.constraints),
      inventorySnapshotJson: JSON.stringify(s.inventorySnapshot),
      costAssumptionsJson: JSON.stringify(s.costAssumptions),
      earlyWarningSignalJson: s.earlyWarningSignal ? JSON.stringify(s.earlyWarningSignal) : null,
      officialDisruptionAt: s.officialDisruptionAt,
      reactiveManualCostUsd: s.costAssumptions.reactiveManualCostUsd,
      reactiveLeadTimeMinutes: s.reactiveLeadTimeMinutes,
      isReproducibleTest: 1,
      createdAt: now,
    });
  }

  // Create separate TRAIN split dataset to enforce split isolation / anti-leakage checks
  const trainPayload = [{ scenarioId: 'scen-train-01', name: 'Training Calibration Sample', delayMinutes: 45 }];
  await db.insert(researchDatasets).values({
    id: 'ds-train-v1',
    name: 'ATC Calibration Training Corpus',
    version: 'v1.0.0',
    split: 'TRAIN',
    scenariosJson: JSON.stringify(trainPayload),
    checksumSha256: crypto.createHash('sha256').update(JSON.stringify(trainPayload)).digest('hex'),
    createdBy: 'SYSTEM',
    createdAt: now,
  });

  return evalDs!;
}

function summarizeNumbers(values: number[]) {
  if (values.length === 0) return { mean: 0, stdDev: 0, min: 0, max: 0, ci95HalfWidth: 0, count: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.length > 1
      ? values.reduce((s, v) => s + Math.pow(v - mean, 2), 0) / (values.length - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  const ci95HalfWidth = values.length > 1 ? 1.96 * (stdDev / Math.sqrt(values.length)) : 0;
  return {
    mean: Number(mean.toFixed(2)),
    stdDev: Number(stdDev.toFixed(2)),
    min: Number(Math.min(...values).toFixed(2)),
    max: Number(Math.max(...values).toFixed(2)),
    ci95HalfWidth: Number(ci95HalfWidth.toFixed(2)),
    count: values.length,
  };
}

export async function runResearchExperiment(
  db: DrizzleDB,
  input: {
    name: string;
    description?: string;
    datasetId?: string;
    trialsPerScenario?: number;
    modelVersion?: string;
    promptTemplate?: string;
    ruleVersion?: string;
    seedBase?: number;
    actorId: string;
  },
) {
  await ensureDefaultResearchDataset(db);
  const datasetId = input.datasetId || 'ds-eval-v1';
  const [dataset] = await db.select().from(researchDatasets).where(eq(researchDatasets.id, datasetId)).limit(1);
  if (!dataset) throw new Error(`Dataset ${datasetId} not found`);

  // Strict anti-leakage guard: evaluation experiments can ONLY run on EVALUATION split!
  if (dataset.split !== 'EVALUATION') {
    throw new Error(
      `Data leakage prevention: cannot run evaluation experiment on dataset '${dataset.id}' with split '${dataset.split}'. EVALUATION split required.`,
    );
  }

  const scenarios = await db
    .select()
    .from(researchScenarios)
    .where(eq(researchScenarios.datasetId, datasetId));
  if (scenarios.length === 0) {
    throw new Error(`Dataset ${datasetId} contains no scenarios`);
  }

  const trialsPerScenario = Math.min(20, Math.max(1, input.trialsPerScenario ?? 3));
  const modelVersion = input.modelVersion || 'gemma2:9b-instruct-q4_0';
  const promptTemplate =
    input.promptTemplate ||
    'Analyze the disrupted travel itinerary, constraints, and available inventory. Return a single JSON recovery plan.';
  const ruleVersion = input.ruleVersion || 'static-rule-v1.0.0';
  const agentConfig = {
    agents: ['TimeAgent', 'RiskAgent', 'ImpactAgent', 'ConnectionAgent'],
    constraintEngine: 'CFS-v1',
    proactiveInventory: 'PLG-v1',
  };

  const expId = `exp-${nanoid(10)}`;
  const now = Date.now();
  await db.insert(researchExperiments).values({
    id: expId,
    name: input.name,
    description: input.description ?? null,
    datasetId: dataset.id,
    datasetVersion: dataset.version,
    datasetSplit: dataset.split,
    trialsPerScenario,
    modelVersion,
    promptTemplate,
    ruleVersion,
    agentConfigJson: JSON.stringify(agentConfig),
    inventorySnapshotHash: dataset.checksumSha256,
    status: 'RUNNING',
    createdBy: input.actorId,
    createdAt: now,
  });

  const seedBase = input.seedBase ?? 42;
  const allTrialRows: Array<typeof experimentTrialResults.$inferSelect> = [];

  for (const s of scenarios) {
    const packet: BenchmarkScenarioPacket = {
      scenarioId: s.id,
      tripId: `RES-${s.id}`,
      name: s.name,
      description: s.description,
      initialCommitments: JSON.parse(s.initialItineraryJson),
      disruptions: JSON.parse(s.disruptionsJson),
      constraints: JSON.parse(s.constraintsJson),
      inventorySnapshot: JSON.parse(s.inventorySnapshotJson),
      costAssumptions: JSON.parse(s.costAssumptionsJson),
      earlyWarningSignal: s.earlyWarningSignalJson ? JSON.parse(s.earlyWarningSignalJson) : null,
      officialDisruptionAt: s.officialDisruptionAt,
      reactiveLeadTimeMinutes: s.reactiveLeadTimeMinutes,
      isReproducibleTest: s.isReproducibleTest === 1,
    };

    for (let trial = 1; trial <= trialsPerScenario; trial++) {
      const seed = seedBase + trial;
      for (const systemName of SYSTEMS) {
        const outcome = await runSystemOnScenario(db, {
          packet,
          systemName,
          experimentRunId: expId,
          promptTemplate,
          modelVersion,
          seed,
        });

        const [saved] = await db
          .insert(experimentTrialResults)
          .values({
            id: `etr-${nanoid(12)}`,
            experimentId: expId,
            scenarioId: s.id,
            trialNumber: trial,
            systemName,
            seed,
            cprPercent: outcome.cprPercent,
            cfsFeasible: outcome.cfsFeasible ? 1 : 0,
            cfsHumanCorrectionRequired: outcome.cfsHumanCorrectionRequired ? 1 : 0,
            plgMinutes: outcome.plgMinutes,
            plgEligible: outcome.plgEligible ? 1 : 0,
            totalRecoveryCostUsd: outcome.totalRecoveryCostUsd,
            nrcdDeltaUsd: outcome.nrcdDeltaUsd,
            costSavingsPct: outcome.costSavingsPct,
            latencyMs: outcome.latencyMs,
            promptUsed: outcome.promptUsed,
            modelUsed: outcome.modelUsed,
            inputSnapshotJson: JSON.stringify({
              scenarioId: s.id,
              constraints: packet.constraints,
              inventoryCount: packet.inventorySnapshot.length,
            }),
            outputItineraryJson: JSON.stringify(outcome.outputItinerary),
            violationsJson: JSON.stringify(outcome.violations),
            costBreakdownJson: JSON.stringify(outcome.costBreakdown),
            auditChecksumSha256: outcome.auditChecksumSha256,
            createdAt: Date.now(),
          })
          .returning();

        allTrialRows.push(saved!);
      }
    }
  }

  // Compute three-system statistical summary from persisted trial rows
  const bySystem: Record<string, Record<string, unknown>> = {};
  for (const sys of SYSTEMS) {
    const rows = allTrialRows.filter((r) => r.systemName === sys);
    const cprStats = summarizeNumbers(rows.map((r) => r.cprPercent));
    const cfsScorePct =
      rows.length > 0
        ? Number(((rows.filter((r) => r.cfsFeasible === 1 && r.cfsHumanCorrectionRequired === 0).length / rows.length) * 100).toFixed(2))
        : 0;
    const plgEligibleRows = rows.filter((r) => r.plgEligible === 1 && r.plgMinutes !== null);
    const plgStats = summarizeNumbers(plgEligibleRows.map((r) => r.plgMinutes!));
    const costStats = summarizeNumbers(rows.map((r) => r.totalRecoveryCostUsd));
    const nrcdStats = summarizeNumbers(rows.map((r) => r.nrcdDeltaUsd));
    const savingsRows = rows.filter((r) => r.costSavingsPct !== null).map((r) => r.costSavingsPct!);
    const savingsStats = summarizeNumbers(savingsRows);

    bySystem[sys] = {
      systemName: sys,
      trialsCount: rows.length,
      cpr: cprStats,
      cfsPercent: cfsScorePct,
      cfsFeasibleCount: rows.filter((r) => r.cfsFeasible === 1 && r.cfsHumanCorrectionRequired === 0).length,
      plg: { ...plgStats, eligibleTrials: plgEligibleRows.length },
      totalRecoveryCostUsd: costStats,
      nrcdDeltaUsd: nrcdStats,
      costSavingsPct: savingsStats,
    };
  }

  const atcStats = bySystem.PROPOSED_ATC as any;
  const llmStats = bySystem.SINGLE_PROMPT_LLM as any;
  const ruleStats = bySystem.STATIC_RULE_BASED as any;

  const summary = {
    experimentId: expId,
    datasetId: dataset.id,
    datasetVersion: dataset.version,
    datasetSplit: dataset.split,
    scenariosCount: scenarios.length,
    trialsPerScenario,
    totalTrialsExecuted: allTrialRows.length,
    bySystem,
    statisticalComparison: {
      atcVsSinglePromptLlm: {
        cprGainPctPoints: Number((atcStats.cpr.mean - llmStats.cpr.mean).toFixed(2)),
        cfsGainPctPoints: Number((atcStats.cfsPercent - llmStats.cfsPercent).toFixed(2)),
        costDeltaImprovementUsd: Number((atcStats.totalRecoveryCostUsd.mean - llmStats.totalRecoveryCostUsd.mean).toFixed(2)),
      },
      atcVsStaticRuleBased: {
        cprGainPctPoints: Number((atcStats.cpr.mean - ruleStats.cpr.mean).toFixed(2)),
        cfsGainPctPoints: Number((atcStats.cfsPercent - ruleStats.cfsPercent).toFixed(2)),
        costDeltaImprovementUsd: Number((atcStats.totalRecoveryCostUsd.mean - ruleStats.totalRecoveryCostUsd.mean).toFixed(2)),
      },
    },
  };

  const [completed] = await db
    .update(researchExperiments)
    .set({
      status: 'COMPLETED',
      summaryJson: JSON.stringify(summary),
      completedAt: Date.now(),
    })
    .where(eq(researchExperiments.id, expId))
    .returning();

  await recordAuditEntry(db, {
    entityType: 'RESEARCH_EXPERIMENT',
    entityId: expId,
    action: 'EXPERIMENT_COMPLETED',
    actorId: input.actorId,
    actorType: 'USER',
    after: { datasetId, trialsPerScenario, totalTrialsExecuted: allTrialRows.length },
  });

  return { experiment: completed!, summary, trials: allTrialRows };
}

export async function reproduceExperiment(db: DrizzleDB, experimentId: string, actorId: string) {
  const [orig] = await db
    .select()
    .from(researchExperiments)
    .where(eq(researchExperiments.id, experimentId))
    .limit(1);
  if (!orig) throw new Error(`Experiment ${experimentId} not found`);

  const reproduced = await runResearchExperiment(db, {
    name: `${orig.name} [Reproduced]`,
    description: `Exact reproduction of ${orig.id}`,
    datasetId: orig.datasetId,
    trialsPerScenario: orig.trialsPerScenario,
    modelVersion: orig.modelVersion,
    promptTemplate: orig.promptTemplate,
    ruleVersion: orig.ruleVersion,
    actorId,
  });

  const origSummary = orig.summaryJson ? JSON.parse(orig.summaryJson) : null;
  const repSummary = reproduced.summary as { bySystem: Record<string, any> };

  const checksumsMatch =
    origSummary?.bySystem?.PROPOSED_ATC?.cpr?.mean === repSummary.bySystem.PROPOSED_ATC?.cpr?.mean &&
    origSummary?.bySystem?.PROPOSED_ATC?.cfsPercent === repSummary.bySystem.PROPOSED_ATC?.cfsPercent &&
    origSummary?.bySystem?.PROPOSED_ATC?.nrcdDeltaUsd?.mean === repSummary.bySystem.PROPOSED_ATC?.nrcdDeltaUsd?.mean;

  return {
    originalExperimentId: orig.id,
    reproducedExperimentId: reproduced.experiment.id,
    deterministicMatch: checksumsMatch,
    originalSummary: origSummary,
    reproducedSummary: repSummary,
  };
}

export async function generateResearchReport(
  db: DrizzleDB,
  experimentId: string,
  format: 'json' | 'csv' | 'markdown' = 'markdown',
) {
  const [exp] = await db
    .select()
    .from(researchExperiments)
    .where(eq(researchExperiments.id, experimentId))
    .limit(1);
  if (!exp) throw new Error(`Experiment ${experimentId} not found`);

  const trials = await db
    .select()
    .from(experimentTrialResults)
    .where(eq(experimentTrialResults.experimentId, experimentId))
    .orderBy(experimentTrialResults.scenarioId, experimentTrialResults.trialNumber);

  const summary = exp.summaryJson ? JSON.parse(exp.summaryJson) : {};

  if (format === 'json') {
    return {
      contentType: 'application/json',
      filename: `atc-research-report-${exp.id}.json`,
      content: JSON.stringify({ experiment: exp, summary, trials }, null, 2),
    };
  }

  if (format === 'csv') {
    const header =
      'experimentId,scenarioId,trialNumber,systemName,cprPercent,cfsFeasible,cfsHumanCorrectionRequired,plgEligible,plgMinutes,totalRecoveryCostUsd,nrcdDeltaUsd,costSavingsPct,latencyMs,auditChecksumSha256';
    const lines = trials.map((t) =>
      [
        t.experimentId,
        t.scenarioId,
        t.trialNumber,
        t.systemName,
        t.cprPercent,
        t.cfsFeasible,
        t.cfsHumanCorrectionRequired,
        t.plgEligible,
        t.plgMinutes ?? '',
        t.totalRecoveryCostUsd,
        t.nrcdDeltaUsd,
        t.costSavingsPct ?? '',
        t.latencyMs,
        t.auditChecksumSha256,
      ].join(','),
    );
    return {
      contentType: 'text/csv',
      filename: `atc-research-report-${exp.id}.csv`,
      content: [header, ...lines].join('\n'),
    };
  }

  // Markdown report built strictly from persisted DB records
  const systems = Object.values((summary.bySystem || {}) as Record<string, any>);
  const tableRows = systems
    .map(
      (s: any) =>
        `| ${s.systemName} | ${s.cpr.mean}% ± ${s.cpr.stdDev} | ${s.cfsPercent}% | ${
          s.plg.eligibleTrials > 0 ? `${s.plg.mean}m (${s.plg.eligibleTrials} eligible)` : 'N/A (0 eligible)'
        } | $${s.totalRecoveryCostUsd.mean} | $${s.nrcdDeltaUsd.mean} | ${s.costSavingsPct.mean}% |`,
    )
    .join('\n');

  const md = [
    `# Ambient Travel Companion — Research Evaluation Report`,
    ``,
    `- **Experiment ID:** \`${exp.id}\``,
    `- **Name:** ${exp.name}`,
    `- **Dataset:** \`${exp.datasetId}\` (Version \`${exp.datasetVersion}\`, Split \`${exp.datasetSplit}\`)`,
    `- **Trials per Scenario:** ${exp.trialsPerScenario}`,
    `- **Model Version:** \`${exp.modelVersion}\``,
    `- **Rule Version:** \`${exp.ruleVersion}\``,
    `- **Inventory Snapshot Hash:** \`${exp.inventorySnapshotHash}\``,
    `- **Completed At:** ${exp.completedAt ? new Date(exp.completedAt).toISOString() : 'N/A'}`,
    ``,
    `## Three-System Benchmark Summary (Simulated Sandbox Corpus)`,
    ``,
    `> **Execution Environment:** \`SIMULATED_BENCHMARK\` — Uses deterministic inventory simulator & sandbox scenarios (not live carrier transactions).`,
    ``,
    `| System | CPR (%) | CFS (%) | Proactive Lead-Time Gain (PLG) | Avg Recovery Cost | NRCD ($) | Cost Savings (%) |`,
    `|---|---:|---:|---:|---:|---:|---:|`,
    tableRows,
    ``,
    `## Recorded Trial Count`,
    `Total persisted benchmark trial executions: **${trials.length}**`,
  ].join('\n');

  return {
    contentType: 'text/markdown',
    filename: `atc-research-report-${exp.id}.md`,
    content: md,
  };
}

export async function listExperiments(db: DrizzleDB) {
  await ensureDefaultResearchDataset(db);
  return db.select().from(researchExperiments).orderBy(desc(researchExperiments.createdAt)).limit(50);
}
