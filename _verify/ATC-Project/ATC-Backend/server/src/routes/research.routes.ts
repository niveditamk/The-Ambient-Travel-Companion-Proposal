import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  commitmentModifications,
  constraintValidations,
  cprEvaluations,
  experimentTrialResults,
  itineraryBaselines,
  nrcdEvaluations,
  proactiveInventoryTimelines,
  recoveryExpenses,
  researchDatasets,
  researchExperiments,
  researchScenarios,
} from '../db/schema.js';
import { authorizeActor } from '../services/security.service.js';
import { ADMIN_PORTAL_ROLES, authenticateRequest } from '../middleware/auth.js';
import {
  computeCfsFormula,
  evaluateCommitmentPreservation,
  evaluateConstraintFeasibility,
  evaluateNrcdForEvent,
  freezeItineraryBaseline,
  recordProactiveTimeline,
  recordRecoveryExpenseIdempotent,
} from '../services/research-metrics.service.js';
import {
  ensureDefaultResearchDataset,
  generateResearchReport,
  listExperiments,
  reproduceExperiment,
  runResearchExperiment,
} from '../services/research-experiment.service.js';

const freezeBaselineSchema = z.object({
  tripId: z.string().min(1),
  commitments: z
    .array(
      z.object({
        id: z.string().min(1),
        commitmentType: z.enum(['FLIGHT', 'HOTEL', 'MEETING', 'TRANSPORT', 'OTHER']),
        externalRefId: z.string().min(1),
        title: z.string().min(1),
        startAt: z.number().int(),
        endAt: z.number().int(),
        location: z.string().nullable().optional(),
        origin: z.string().nullable().optional(),
        destination: z.string().nullable().optional(),
        costUsd: z.number().nonnegative().default(0),
        currency: z.string().default('USD'),
        disrupted: z.boolean().optional(),
        metadata: z.record(z.unknown()).optional(),
      }),
    )
    .optional(),
});

const evaluateCprSchema = z.object({
  tripId: z.string().min(1),
  baselineId: z.string().min(1),
  systemName: z.string().min(1).default('PROPOSED_ATC'),
  disruptedCommitmentIds: z.array(z.string()),
  disruptionEventIds: z.array(z.string()).optional(),
  recoveredStates: z.array(
    z.object({
      commitmentId: z.string().min(1),
      status: z.enum(['PRESERVED', 'MODIFIED', 'CANCELLED']),
      startAt: z.number().int().optional(),
      endAt: z.number().int().optional(),
      location: z.string().nullable().optional(),
      origin: z.string().nullable().optional(),
      destination: z.string().nullable().optional(),
      costUsd: z.number().nonnegative().optional(),
      reason: z.string().optional(),
      metadata: z.record(z.unknown()).optional(),
    }),
  ),
});

const validateCfsSchema = z.object({
  tripId: z.string().min(1),
  recoveryPlanId: z.string().optional(),
  systemName: z.string().default('PROPOSED_ATC'),
  itinerary: z.object({
    legs: z.array(
      z.object({
        id: z.string(),
        flightNumber: z.string(),
        airline: z.string().optional(),
        departureAirport: z.string(),
        arrivalAirport: z.string(),
        departureAt: z.number(),
        arrivalAt: z.number(),
        cabin: z.string().optional(),
        nonTransferable: z.boolean().optional(),
        leadMinutesBeforeDeparture: z.number().optional(),
      }),
    ),
    hotels: z.array(
      z.object({
        id: z.string(),
        hotelName: z.string(),
        checkIn: z.number(),
        checkOut: z.number(),
        lateCheckInAllowed: z.boolean(),
        lateCheckInCutoff: z.number().nullable().optional(),
      }),
    ),
    meetings: z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        scheduledStart: z.number(),
        scheduledEnd: z.number(),
        flexibility: z.string(),
        location: z.string().nullable().optional(),
      }),
    ),
    groundTransferMinutes: z.number().optional(),
    totalRecoveryCostUsd: z.number().nonnegative(),
    humanCorrectionRequired: z.boolean().optional(),
  }),
  constraints: z.object({
    budgetCapUsd: z.number().nonnegative(),
    defaultMctMinutes: z.number().optional(),
    groundTransferMinutes: z.number().optional(),
    hotelOperatingHours: z
      .object({
        lateCheckInAllowed: z.boolean(),
        checkInCutoffAt: z.number(),
      })
      .optional(),
    bookingRestrictions: z
      .object({
        minLeadMinutes: z.number().optional(),
        allowNonTransferable: z.boolean().optional(),
        maxStops: z.number().optional(),
      })
      .optional(),
    travellerPreferences: z
      .object({
        preferredCabin: z.string().optional(),
        avoidRedEye: z.boolean().optional(),
        preferredAirlines: z.array(z.string()).optional(),
        maxGroundWaitMinutes: z.number().optional(),
      })
      .optional(),
  }),
});

const plgSchema = z.object({
  tripId: z.string().min(1),
  systemName: z.string().default('PROPOSED_ATC'),
  scenarioType: z.string().default('REPRODUCIBLE_SCENARIO'),
  earlyWarningSignalAt: z.number().nullable().optional(),
  aiDetectedAt: z.number().nullable().optional(),
  inventorySearchedAt: z.number().nullable().optional(),
  availabilityVerifiedAt: z.number().nullable().optional(),
  inventoryHoldAt: z.number().nullable().optional(),
  inventoryConfirmedAt: z.number().nullable().optional(),
  officialDisruptionAt: z.number(),
  revalidatedBeforeExecAt: z.number().nullable().optional(),
  providerConfirmationRef: z.string().nullable().optional(),
  holdState: z.enum(['NONE', 'SEARCHED', 'HELD', 'CONFIRMED', 'FAILED']),
  evidenceSource: z.enum(['INVENTORY_SIMULATOR', 'PROVIDER_SANDBOX', 'LIVE_PROVIDER', 'ASSUMED_OFFSET']).optional(),
  reactiveBaselineMinutes: z.number().optional(),
  isTestScenario: z.boolean().optional(),
});

const expenseSchema = z.object({
  tripId: z.string().min(1),
  recoveryEventId: z.string().min(1),
  systemName: z.string().default('PROPOSED_ATC'),
  category: z.enum([
    'FLIGHT_FARE_DIFF',
    'REBOOKING_FEE',
    'CANCELLATION_PENALTY',
    'HOTEL_MODIFICATION',
    'ADDITIONAL_ACCOMMODATION',
    'TRANSPORT_EXPENSE',
    'OTHER_PENALTY',
  ]),
  originalAmount: z.number().nonnegative(),
  originalCurrency: z.string().min(3).max(3).default('USD'),
  costType: z.enum(['ESTIMATED', 'SIMULATED', 'CONFIRMED']).default('CONFIRMED'),
  providerRef: z.string().optional(),
  idempotencyKey: z.string().min(3),
  description: z.string().min(3),
});

export async function researchRoutes(app: FastifyInstance) {
  await ensureDefaultResearchDataset(app.db);

  app.addHook('preHandler', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return reply;
  });

  // ── Aggregated Overview ────────────────────────────────────────────────────
  app.get('/overview', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const [cprRows, cfsRows, plgRows, nrcdRows, expRows, experiments, scenarios, mods, expenses] =
      await Promise.all([
        app.db.select().from(cprEvaluations).orderBy(desc(cprEvaluations.evaluatedAt)).limit(100),
        app.db.select().from(constraintValidations).orderBy(desc(constraintValidations.evaluatedAt)).limit(100),
        app.db.select().from(proactiveInventoryTimelines).orderBy(desc(proactiveInventoryTimelines.recordedAt)).limit(100),
        app.db.select().from(nrcdEvaluations).orderBy(desc(nrcdEvaluations.evaluatedAt)).limit(100),
        app.db.select().from(experimentTrialResults).orderBy(desc(experimentTrialResults.createdAt)).limit(300),
        listExperiments(app.db),
        app.db.select().from(researchScenarios).orderBy(researchScenarios.id),
        app.db.select().from(commitmentModifications).orderBy(desc(commitmentModifications.createdAt)).limit(50),
        app.db.select().from(recoveryExpenses).orderBy(desc(recoveryExpenses.createdAt)).limit(80),
      ]);

    const atcCpr = cprRows.filter((r) => r.systemName === 'PROPOSED_ATC');
    const avgCpr = atcCpr.length
      ? Number((atcCpr.reduce((s, r) => s + r.cprPercent, 0) / atcCpr.length).toFixed(2))
      : null;

    const atcCfs = cfsRows.filter((r) => r.systemName === 'PROPOSED_ATC');
    const cfsScore = atcCfs.length
      ? computeCfsFormula(atcCfs.filter((r) => r.cfsContribution === 1).length, atcCfs.length)
      : null;

    const eligiblePlg = plgRows.filter(
      (r) => r.systemName === 'PROPOSED_ATC' && r.eligibleForPlg === 1 && r.plgMinutes !== null,
    );
    const avgPlg = eligiblePlg.length
      ? Number((eligiblePlg.reduce((s, r) => s + (r.plgMinutes ?? 0), 0) / eligiblePlg.length).toFixed(2))
      : null;

    const avgNrcd = nrcdRows.length
      ? Number((nrcdRows.reduce((s, r) => s + r.netRecoveryCostDeltaUsd, 0) / nrcdRows.length).toFixed(2))
      : null;
    const savingsRows = nrcdRows.filter((r) => r.costSavingsPct !== null);
    const avgSavingsPct = savingsRows.length
      ? Number((savingsRows.reduce((s, r) => s + (r.costSavingsPct ?? 0), 0) / savingsRows.length).toFixed(2))
      : null;

    const latestExperiment = experiments[0] ?? null;

    return {
      success: true,
      data: {
        metricsSummary: {
          cprPercent: avgCpr,
          cprEvaluationsCount: atcCpr.length,
          cfsPercent: cfsScore,
          cfsEvaluationsCount: atcCfs.length,
          avgPlgMinutes: avgPlg,
          plgEligibleCount: eligiblePlg.length,
          plgTotalCount: plgRows.filter((r) => r.systemName === 'PROPOSED_ATC').length,
          avgNrcdUsd: avgNrcd,
          avgCostSavingsPct: avgSavingsPct,
          nrcdEvaluationsCount: nrcdRows.length,
        },
        latestExperiment: latestExperiment
          ? {
              ...latestExperiment,
              summary: latestExperiment.summaryJson ? JSON.parse(latestExperiment.summaryJson) : null,
            }
          : null,
        experimentsCount: experiments.length,
        scenariosCount: scenarios.length,
        recentCpr: cprRows.slice(0, 20),
        recentCfs: cfsRows.slice(0, 20),
        recentPlg: plgRows.slice(0, 20),
        recentNrcd: nrcdRows.slice(0, 20),
        recentModifications: mods.slice(0, 20),
        recentExpenses: expenses.slice(0, 25),
        recentTrials: expRows.slice(0, 60),
      },
    };
  });

  // ── 1. CPR Endpoints ───────────────────────────────────────────────────────
  app.get('/cpr', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const [baselines, evaluations, modifications] = await Promise.all([
      app.db.select().from(itineraryBaselines).orderBy(desc(itineraryBaselines.frozenAt)).limit(40),
      app.db.select().from(cprEvaluations).orderBy(desc(cprEvaluations.evaluatedAt)).limit(60),
      app.db.select().from(commitmentModifications).orderBy(desc(commitmentModifications.createdAt)).limit(60),
    ]);
    return { success: true, data: { baselines, evaluations, modifications } };
  });

  app.post('/cpr/freeze', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER'],
      '/api/research/cpr/freeze',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const data = freezeBaselineSchema.parse(request.body);
    const result = await freezeItineraryBaseline(app.db, {
      tripId: data.tripId,
      commitments: data.commitments,
      createdBy: auth.user.name,
    });
    return reply.code(201).send({ success: true, data: result });
  });

  app.post('/cpr/evaluate', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR'],
      '/api/research/cpr/evaluate',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const data = evaluateCprSchema.parse(request.body);
    const result = await evaluateCommitmentPreservation(app.db, {
      ...data,
      actorId: auth.user.name,
    });
    return reply.code(201).send({ success: true, data: result });
  });

  // ── 2. CFS Endpoints ───────────────────────────────────────────────────────
  app.get('/cfs', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const rows = await app.db
      .select()
      .from(constraintValidations)
      .orderBy(desc(constraintValidations.evaluatedAt))
      .limit(80);
    const total = rows.length;
    const feasibleNoCorrection = rows.filter((r) => r.cfsContribution === 1).length;
    return {
      success: true,
      data: {
        cfsPercent: total > 0 ? computeCfsFormula(feasibleNoCorrection, total) : null,
        totalEvaluated: total,
        feasibleWithoutCorrectionCount: feasibleNoCorrection,
        validations: rows,
      },
    };
  });

  app.post('/cfs/validate', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER'],
      '/api/research/cfs/validate',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });
    const data = validateCfsSchema.parse(request.body);
    const res = await evaluateConstraintFeasibility(app.db, data);
    if (!res.feasible) {
      return reply.code(200).send({
        success: true,
        rejectedBeforeExecution: true,
        data: res,
      });
    }
    return reply.code(201).send({ success: true, rejectedBeforeExecution: false, data: res });
  });

  // ── 3. PLG Endpoints ───────────────────────────────────────────────────────
  app.get('/plg', async () => {
    const rows = await app.db
      .select()
      .from(proactiveInventoryTimelines)
      .orderBy(desc(proactiveInventoryTimelines.recordedAt))
      .limit(80);
    const eligible = rows.filter((r) => r.eligibleForPlg === 1 && r.plgMinutes !== null);
    const avgPlgMinutes = eligible.length
      ? Number((eligible.reduce((s, r) => s + (r.plgMinutes ?? 0), 0) / eligible.length).toFixed(2))
      : null;
    return {
      success: true,
      data: {
        avgPlgMinutes,
        eligibleCount: eligible.length,
        totalCount: rows.length,
        timelines: rows,
      },
    };
  });

  app.post('/plg/record', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR'],
      '/api/research/plg/record',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });
    const data = plgSchema.parse(request.body);
    const res = await recordProactiveTimeline(app.db, data);
    return reply.code(201).send({ success: true, data: res });
  });

  // ── 4. NRCD Endpoints ──────────────────────────────────────────────────────
  app.get('/nrcd', async () => {
    const [expenses, evaluations] = await Promise.all([
      app.db.select().from(recoveryExpenses).orderBy(desc(recoveryExpenses.createdAt)).limit(100),
      app.db.select().from(nrcdEvaluations).orderBy(desc(nrcdEvaluations.evaluatedAt)).limit(60),
    ]);
    return { success: true, data: { expenses, evaluations } };
  });

  app.post('/nrcd/expense', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR'],
      '/api/research/nrcd/expense',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });
    const data = expenseSchema.parse(request.body);
    const res = await recordRecoveryExpenseIdempotent(app.db, data);
    return reply.code(res.duplicate ? 200 : 201).send({ success: true, data: res });
  });

  app.post('/nrcd/evaluate', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR'],
      '/api/research/nrcd/evaluate',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });
    const body = z
      .object({
        tripId: z.string().min(1),
        recoveryEventId: z.string().min(1),
        reactiveManualCostUsd: z.number().nonnegative(),
        singlePromptCostUsd: z.number().nonnegative().nullable().optional(),
        ruleBasedCostUsd: z.number().nonnegative().nullable().optional(),
        hasMissingCostData: z.boolean().optional(),
      })
      .parse(request.body);
    const res = await evaluateNrcdForEvent(app.db, body);
    return reply.code(201).send({ success: true, data: res });
  });

  // ── 5 & 6. Datasets, Scenarios, Experiments & Reports ──────────────────────
  app.get('/datasets', async () => {
    await ensureDefaultResearchDataset(app.db);
    const [datasets, scenarios] = await Promise.all([
      app.db.select().from(researchDatasets).orderBy(desc(researchDatasets.createdAt)),
      app.db.select().from(researchScenarios).orderBy(researchScenarios.id),
    ]);
    return { success: true, data: { datasets, scenarios } };
  });

  app.post('/datasets', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER'], '/api/research/datasets');
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const body = z
      .object({
        name: z.string().min(3),
        version: z.string().min(1),
        split: z.enum(['TRAIN', 'VALIDATION', 'EVALUATION']),
        scenarios: z.array(z.record(z.unknown())).default([]),
      })
      .parse(request.body);

    const serialized = JSON.stringify(body.scenarios);
    const id = `ds-${nanoid(10)}`;
    const [created] = await app.db
      .insert(researchDatasets)
      .values({
        id,
        name: body.name,
        version: body.version,
        split: body.split,
        scenariosJson: serialized,
        checksumSha256: crypto.createHash('sha256').update(serialized).digest('hex'),
        createdBy: auth.user.name,
        createdAt: Date.now(),
      })
      .returning();
    return reply.code(201).send({ success: true, data: created });
  });

  app.get('/experiments', async () => {
    const rows = await listExperiments(app.db);
    return {
      success: true,
      data: rows.map((r) => ({
        ...r,
        summary: r.summaryJson ? JSON.parse(r.summaryJson) : null,
      })),
    };
  });

  app.post('/experiments/run', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR'],
      '/api/research/experiments/run',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const body = z
      .object({
        name: z.string().min(3).default('ATC Three-System Benchmark Experiment'),
        description: z.string().optional(),
        datasetId: z.string().default('ds-eval-v1'),
        trialsPerScenario: z.number().int().min(1).max(10).default(2),
        modelVersion: z.string().optional(),
        promptTemplate: z.string().optional(),
        ruleVersion: z.string().optional(),
        seedBase: z.number().int().optional(),
      })
      .parse(request.body ?? {});

    try {
      const result = await runResearchExperiment(app.db, {
        ...body,
        actorId: auth.user.name,
      });
      return reply.code(201).send({ success: true, data: result });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Experiment failed';
      return reply.code(msg.includes('leakage') ? 400 : 404).send({ success: false, error: msg });
    }
  });

  app.get<{ Params: { id: string } }>('/experiments/:id', async (request, reply) => {
    const [exp] = await app.db
      .select()
      .from(researchExperiments)
      .where(eq(researchExperiments.id, request.params.id))
      .limit(1);
    if (!exp) return reply.code(404).send({ success: false, error: 'Experiment not found' });

    const trials = await app.db
      .select()
      .from(experimentTrialResults)
      .where(eq(experimentTrialResults.experimentId, exp.id))
      .orderBy(experimentTrialResults.scenarioId, experimentTrialResults.trialNumber);

    return {
      success: true,
      data: {
        experiment: { ...exp, summary: exp.summaryJson ? JSON.parse(exp.summaryJson) : null },
        trials,
      },
    };
  });

  app.post<{ Params: { id: string } }>('/experiments/:id/reproduce', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR'],
      `/api/research/experiments/${request.params.id}/reproduce`,
      request.params.id,
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    try {
      const result = await reproduceExperiment(app.db, request.params.id, auth.user.name);
      return reply.code(201).send({ success: true, data: result });
    } catch (err) {
      return reply.code(404).send({ success: false, error: err instanceof Error ? err.message : 'Not found' });
    }
  });

  app.get<{ Params: { id: string } }>('/experiments/:id/report', async (request, reply) => {
    const q = request.query as { format?: 'json' | 'csv' | 'markdown' };
    const format = q.format === 'csv' || q.format === 'json' ? q.format : 'markdown';
    try {
      const report = await generateResearchReport(app.db, request.params.id, format);
      reply.header('Content-Disposition', `attachment; filename="${report.filename}"`);
      return reply.type(report.contentType).send(report.content);
    } catch (err) {
      return reply.code(404).send({ success: false, error: err instanceof Error ? err.message : 'Not found' });
    }
  });
}
