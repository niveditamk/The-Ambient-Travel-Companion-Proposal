import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  auditLogs,
  automatedDecisions,
  evaluationResults,
  executionRecords,
  humanDecisions,
  humanFeedback,
  inventoryHistory,
  modelVersions,
  travelInventory,
  workflowInstances,
  workflowPolicies,
} from '../db/schema.js';
import { ADMIN_PORTAL_ROLES, authenticateRequest } from '../middleware/auth.js';
import {
  authorizeActor,
  createWebhookSignature,
  getSecuritySummary,
  recordAuditEntry,
  recordSecurityEvent,
  verifyIncomingWebhook,
} from '../services/security.service.js';
import {
  ensureDefaultInventory,
  getInventoryHistory,
  revalidateInventoryItem,
  searchInventory,
} from '../services/inventory.service.js';
import {
  ensureDefaultWorkflowState,
  evaluateWorkflowPolicy,
  getCurrentWorkflowMode,
  getProductivityAndEvaluationAnalytics,
  getWorkflowModeHistory,
  promoteModelVersion,
  rollbackModelVersion,
  runControlledImprovementCycle,
  startHybridWorkflow,
  submitHumanFeedbackEntry,
  submitHumanWorkflowDecision,
  switchWorkflowMode,
  validateHumanFeedbackEntry,
} from '../services/hybrid-workflow.service.js';

const modeSwitchSchema = z.object({
  mode: z.enum(['HUMAN_CONTROLLED', 'FULLY_AUTOMATED']),
  reason: z.string().min(5, 'Reason for mode change is required (min 5 chars)'),
});

const policyCreateSchema = z.object({
  name: z.string().min(3),
  description: z.string().optional(),
  severityThreshold: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
  maxFinancialImpactUsd: z.number().nonnegative().default(250),
  spendingLimitUsd: z.number().nonnegative().default(250),
  minConnectionProbability: z.number().min(0).max(1).default(0.65),
  minTimeRemainingMin: z.number().int().nonnegative().default(90),
  minAiConfidence: z.number().min(0).max(1).default(0.72),
  requireHumanForPaid: z.boolean().default(true),
  defaultRoute: z.enum(['FULLY_AUTOMATED', 'HUMAN_APPROVAL', 'HUMAN_REVIEW_AFTER', 'MANUAL_ESCALATION']),
  priority: z.number().int().min(1).max(100).default(10),
  enabled: z.boolean().default(true),
});

const runWorkflowSchema = z.object({
  tripId: z.string().min(1),
  modeOverride: z.enum(['HUMAN_CONTROLLED', 'FULLY_AUTOMATED']).optional(),
  eventType: z.string().optional(),
  delayMinutesOverride: z.number().int().min(0).max(1440).optional(),
  preferredInventoryId: z.string().optional(),
  requestedActionType: z.string().optional(),
  idempotencyKey: z.string().optional(),
});

const humanDecisionSchema = z.object({
  decisionType: z.enum(['APPROVE', 'REJECT', 'REQUEST_CHANGES', 'MODIFY_AI', 'MANUAL_RECOMMENDATION', 'ESCALATE']),
  selectedOptionId: z.string().optional(),
  modifiedOption: z
    .object({
      type: z.string().min(1),
      description: z.string().min(3),
      costUsd: z.number().nonnegative().optional(),
      inventoryId: z.string().optional(),
      provider: z.string().optional(),
    })
    .optional(),
  manualRecommendation: z
    .object({
      type: z.string().min(1),
      description: z.string().min(3),
      costUsd: z.number().nonnegative(),
      inventoryId: z.string().optional(),
      provider: z.string().optional(),
    })
    .optional(),
  changesRequested: z.string().optional(),
  rationale: z.string().min(3),
  nonce: z.string().optional(),
  expiresAt: z.number().int().optional(),
});

const feedbackSchema = z.object({
  workflowInstanceId: z.string().optional(),
  tripId: z.string().min(1),
  decisionId: z.string().optional(),
  recoveryPlanId: z.string().optional(),
  feedbackType: z.enum([
    'ACCEPTANCE_RATIONALE',
    'REJECTION_RATIONALE',
    'ANALYSIS_CORRECTION',
    'MODIFICATION',
    'MANUAL_RECOMMENDATION',
    'OPERATIONAL_RULE',
  ]),
  rating: z.number().int().min(1).max(5).optional(),
  aiPrediction: z.record(z.unknown()).optional(),
  humanCorrection: z.record(z.unknown()).optional(),
  rationale: z.string().min(5),
  proposedRule: z.record(z.unknown()).optional(),
});

const inventoryCreateSchema = z.object({
  tripId: z.string().optional(),
  category: z.enum(['FLIGHT', 'HOTEL', 'GROUND_TRANSPORT', 'REBOOKING', 'RECOVERY_SERVICE']),
  provider: z.string().min(2),
  providerRef: z.string().min(2),
  title: z.string().min(3),
  description: z.string().optional(),
  origin: z.string().optional(),
  destination: z.string().optional(),
  price: z.number().nonnegative(),
  currency: z.string().default('USD'),
  availableUnits: z.number().int().min(0).default(1),
  holdMinutes: z.number().int().min(-60).max(1440).default(30),
  cancellationPolicy: z.string().default('Standard recovery policy'),
  isTestInventory: z.boolean().default(true),
});

export async function hybridWorkflowRoutes(app: FastifyInstance) {
  await ensureDefaultWorkflowState(app.db);

  // ── Mode Configuration & History ───────────────────────────────────────────
  app.get('/mode', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const [current, history] = await Promise.all([
      getCurrentWorkflowMode(app.db),
      getWorkflowModeHistory(app.db),
    ]);
    return { success: true, data: { current, history } };
  });

  app.post('/mode', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER'], '/api/workflow/mode');
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const parsed = modeSwitchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: parsed.error.issues[0]?.message || 'Invalid mode payload' });
    }

    const updated = await switchWorkflowMode(app.db, {
      mode: parsed.data.mode,
      actorId: auth.user.sub,
      actorName: auth.user.name,
      actorRole: auth.user.role,
      reason: parsed.data.reason,
    });
    return { success: true, data: updated };
  });

  // ── Configurable Policy Engine ─────────────────────────────────────────────
  app.get('/policies', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    await ensureDefaultWorkflowState(app.db);
    const rows = await app.db.select().from(workflowPolicies).orderBy(workflowPolicies.priority);
    return { success: true, data: rows };
  });

  app.post('/policies', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER'], '/api/workflow/policies');
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const data = policyCreateSchema.parse(request.body);
    const id = `pol-${nanoid(10)}`;
    const now = Date.now();
    const [created] = await app.db
      .insert(workflowPolicies)
      .values({
        id,
        name: data.name,
        description: data.description ?? null,
        severityThreshold: data.severityThreshold,
        maxFinancialImpactUsd: data.maxFinancialImpactUsd,
        spendingLimitUsd: data.spendingLimitUsd,
        minConnectionProbability: data.minConnectionProbability,
        minTimeRemainingMin: data.minTimeRemainingMin,
        minAiConfidence: data.minAiConfidence,
        requireHumanForPaid: data.requireHumanForPaid ? 1 : 0,
        defaultRoute: data.defaultRoute,
        priority: data.priority,
        enabled: data.enabled ? 1 : 0,
        createdBy: auth.user.name,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    await recordAuditEntry(app.db, {
      entityType: 'WORKFLOW_POLICY',
      entityId: id,
      action: 'POLICY_CREATED',
      actorId: auth.user.sub,
      actorRole: auth.user.role,
      actorType: 'USER',
      after: created,
    });
    return reply.code(201).send({ success: true, data: created });
  });

  app.patch<{ Params: { id: string } }>('/policies/:id', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER'], `/api/workflow/policies/${request.params.id}`);
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const [existing] = await app.db.select().from(workflowPolicies).where(eq(workflowPolicies.id, request.params.id)).limit(1);
    if (!existing) return reply.code(404).send({ success: false, error: 'Policy not found' });

    const patchSchema = policyCreateSchema.partial();
    const data = patchSchema.parse(request.body);
    const [updated] = await app.db
      .update(workflowPolicies)
      .set({
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.severityThreshold !== undefined ? { severityThreshold: data.severityThreshold } : {}),
        ...(data.maxFinancialImpactUsd !== undefined ? { maxFinancialImpactUsd: data.maxFinancialImpactUsd } : {}),
        ...(data.spendingLimitUsd !== undefined ? { spendingLimitUsd: data.spendingLimitUsd } : {}),
        ...(data.minConnectionProbability !== undefined ? { minConnectionProbability: data.minConnectionProbability } : {}),
        ...(data.minTimeRemainingMin !== undefined ? { minTimeRemainingMin: data.minTimeRemainingMin } : {}),
        ...(data.minAiConfidence !== undefined ? { minAiConfidence: data.minAiConfidence } : {}),
        ...(data.requireHumanForPaid !== undefined ? { requireHumanForPaid: data.requireHumanForPaid ? 1 : 0 } : {}),
        ...(data.defaultRoute !== undefined ? { defaultRoute: data.defaultRoute } : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.enabled !== undefined ? { enabled: data.enabled ? 1 : 0 } : {}),
        updatedAt: Date.now(),
      })
      .where(eq(workflowPolicies.id, existing.id))
      .returning();

    await recordAuditEntry(app.db, {
      entityType: 'WORKFLOW_POLICY',
      entityId: existing.id,
      action: 'POLICY_UPDATED',
      actorId: auth.user.sub,
      actorRole: auth.user.role,
      actorType: 'USER',
      before: existing,
      after: updated,
    });
    return { success: true, data: updated };
  });

  app.post('/policies/evaluate', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const schema = z.object({
      mode: z.enum(['HUMAN_CONTROLLED', 'FULLY_AUTOMATED']),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
      financialImpactUsd: z.number().nonnegative(),
      recoveryCostUsd: z.number().nonnegative(),
      connectionProbability: z.number().min(0).max(1),
      timeRemainingMin: z.number().int().nonnegative(),
      inventoryAvailable: z.boolean(),
      aiConfidence: z.number().min(0).max(1),
      isPaidAction: z.boolean(),
      travellerAutoApproveAllowed: z.boolean().default(true),
    });
    const input = schema.parse(request.body);
    const result = await evaluateWorkflowPolicy(app.db, input);
    return { success: true, data: result };
  });

  // ── Workflow Execution & Listing ───────────────────────────────────────────
  app.post('/run', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER'],
      '/api/workflow/run',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const data = runWorkflowSchema.parse(request.body);
    try {
      const result = await startHybridWorkflow(app.db, {
        ...data,
        actorId: auth.user.sub,
        actorName: auth.user.name,
        actorRole: auth.user.role,
      });
      return reply.code(201).send({ success: true, data: result });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Workflow run failed';
      request.log.warn({ error: message }, 'POST /api/workflow/run rejected');
      const statusCode = message.includes('not found')
        ? 404
        : message.includes('expired') || message.includes('already') || message.includes('exhausted')
          ? 409
          : 400;
      return reply.code(statusCode).send({ success: false, error: message });
    }
  });

  app.get('/instances', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const q = request.query as { tripId?: string };
    const rows = q.tripId
      ? await app.db
          .select()
          .from(workflowInstances)
          .where(eq(workflowInstances.tripId, q.tripId))
          .orderBy(desc(workflowInstances.createdAt))
      : await app.db.select().from(workflowInstances).orderBy(desc(workflowInstances.createdAt)).limit(100);
    return { success: true, data: rows };
  });

  app.get<{ Params: { id: string } }>('/instances/:id', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const [wf] = await app.db
      .select()
      .from(workflowInstances)
      .where(eq(workflowInstances.id, request.params.id))
      .limit(1);
    if (!wf) return reply.code(404).send({ success: false, error: 'Workflow instance not found' });

    const [autoDecs, hDecs, execs, fbs] = await Promise.all([
      app.db.select().from(automatedDecisions).where(eq(automatedDecisions.workflowInstanceId, wf.id)),
      app.db.select().from(humanDecisions).where(eq(humanDecisions.workflowInstanceId, wf.id)),
      app.db.select().from(executionRecords).where(eq(executionRecords.workflowInstanceId, wf.id)),
      app.db.select().from(humanFeedback).where(eq(humanFeedback.workflowInstanceId, wf.id)),
    ]);

    return {
      success: true,
      data: {
        workflow: wf,
        automatedDecisions: autoDecs,
        humanDecisions: hDecs,
        executionRecords: execs,
        feedback: fbs,
      },
    };
  });

  app.get('/executions', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const rows = await app.db.select().from(executionRecords).orderBy(desc(executionRecords.createdAt)).limit(100);
    return { success: true, data: rows };
  });

  // ── Human-in-the-Loop Decisions & Manual Recommendations ───────────────────
  app.post<{ Params: { id: string } }>('/instances/:id/decision', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER'],
      `/api/workflow/instances/${request.params.id}/decision`,
      request.params.id,
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const data = humanDecisionSchema.parse(request.body);
    try {
      const result = await submitHumanWorkflowDecision(app.db, {
        workflowInstanceId: request.params.id,
        ...data,
        actorId: auth.user.sub,
        actorName: auth.user.name,
        actorRole: auth.user.role,
      });
      return { success: true, data: result };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Decision processing failed';
      const code = msg.includes('not found')
        ? 404
        : msg.includes('expired') || msg.includes('replay') || msg.includes('already')
          ? 409
          : 400;
      return reply.code(code).send({ success: false, error: msg });
    }
  });

  app.get('/human-decisions', async () => {
    const rows = await app.db.select().from(humanDecisions).orderBy(desc(humanDecisions.createdAt)).limit(100);
    return { success: true, data: rows };
  });

  // ── Human Feedback & Controlled Continuous Improvement Loop ────────────────
  app.get('/feedback', async () => {
    const rows = await app.db.select().from(humanFeedback).orderBy(desc(humanFeedback.createdAt)).limit(100);
    return { success: true, data: rows };
  });

  app.post('/feedback', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER'],
      '/api/workflow/feedback',
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const data = feedbackSchema.parse(request.body);
    const created = await submitHumanFeedbackEntry(app.db, {
      ...data,
      actorId: auth.user.sub,
      actorName: auth.user.name,
      actorRole: auth.user.role,
    });
    return reply.code(201).send({ success: true, data: created });
  });

  app.post<{ Params: { id: string } }>('/feedback/:id/validate', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN', 'APPROVER'],
      `/api/workflow/feedback/${request.params.id}/validate`,
      request.params.id,
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const body = z.object({ approved: z.boolean() }).parse(request.body);
    const updated = await validateHumanFeedbackEntry(app.db, {
      feedbackId: request.params.id,
      approved: body.approved,
      validatorId: auth.user.name,
      validatorRole: auth.user.role,
    });
    return { success: true, data: updated };
  });

  app.post('/improve', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER'], '/api/workflow/improve');
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const body = z.object({ promoteImmediately: z.boolean().optional().default(false) }).parse(request.body ?? {});
    const res = await runControlledImprovementCycle(app.db, {
      actorId: auth.user.sub,
      actorRole: auth.user.role,
      promoteImmediately: body.promoteImmediately,
    });
    return { success: true, data: res };
  });

  app.post<{ Params: { id: string } }>('/models/:id/promote', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN'],
      `/api/workflow/models/${request.params.id}/promote`,
      request.params.id,
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const promoted = await promoteModelVersion(app.db, {
      versionId: request.params.id,
      actorId: auth.user.sub,
      actorRole: auth.user.role,
    });
    return { success: true, data: promoted };
  });

  app.post<{ Params: { id: string } }>('/models/:id/rollback', async (request, reply) => {
    const auth = await authorizeActor(
      request,
      app.db,
      ['ADMIN'],
      `/api/workflow/models/${request.params.id}/rollback`,
      request.params.id,
    );
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    const body = z.object({ reason: z.string().optional() }).parse(request.body ?? {});
    const res = await rollbackModelVersion(app.db, {
      targetVersionId: request.params.id,
      actorId: auth.user.sub,
      actorRole: auth.user.role,
      reason: body.reason,
    });
    return { success: true, data: res };
  });

  app.get('/models', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    await ensureDefaultWorkflowState(app.db);
    const rows = await app.db.select().from(modelVersions).orderBy(desc(modelVersions.createdAt));
    return { success: true, data: rows };
  });

  // ── Travel Inventory Intelligence ──────────────────────────────────────────
  app.get('/inventory', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const q = request.query as { tripId?: string; category?: string; onlyAvailable?: string };
    const result = await searchInventory(app.db, {
      tripId: q.tripId,
      category: q.category as any,
      onlyAvailable: q.onlyAvailable === 'true',
    });
    return { success: true, data: result };
  });

  app.post('/inventory', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER', 'OPERATOR'], '/api/workflow/inventory');
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });

    await ensureDefaultInventory(app.db);
    const data = inventoryCreateSchema.parse(request.body);
    const now = Date.now();
    const id = `inv-${nanoid(10)}`;
    const status = data.holdMinutes < 0 ? 'HOLD_EXPIRED' : data.availableUnits > 0 ? 'AVAILABLE' : 'UNAVAILABLE';
    const [created] = await app.db
      .insert(travelInventory)
      .values({
        id,
        tripId: data.tripId ?? null,
        category: data.category,
        provider: data.provider,
        providerRef: data.providerRef,
        title: data.title,
        description: data.description ?? null,
        origin: data.origin ?? null,
        destination: data.destination ?? null,
        availabilityStatus: status,
        availableUnits: data.availableUnits,
        price: data.price,
        currency: data.currency,
        cancellationPolicy: data.cancellationPolicy,
        holdExpiresAt: now + data.holdMinutes * 60_000,
        lastVerifiedAt: now,
        isTestInventory: data.isTestInventory ? 1 : 0,
        updatedAt: now,
      })
      .returning();

    await app.db.insert(inventoryHistory).values({
      id: `invh-${nanoid(12)}`,
      inventoryId: id,
      changeType: 'CREATED',
      previousStatus: null,
      newStatus: status,
      previousPrice: null,
      newPrice: data.price,
      reason: 'Added recovery inventory option',
      actorId: auth.user.name,
    });
    return reply.code(201).send({ success: true, data: created });
  });

  app.post<{ Params: { id: string } }>('/inventory/:id/revalidate', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN', 'APPROVER', 'OPERATOR'], `/api/workflow/inventory/${request.params.id}/revalidate`);
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });
    const check = await revalidateInventoryItem(app.db, request.params.id, auth.user.name || 'OPERATOR_REVALIDATE');
    if (!check.item) return reply.code(404).send({ success: false, error: check.reason });
    return { success: true, data: check };
  });

  app.get('/inventory/history', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const q = request.query as { inventoryId?: string };
    const rows = await getInventoryHistory(app.db, q.inventoryId);
    return { success: true, data: rows };
  });

  // ── System Evaluation, Productivity, Security & Audit ──────────────────────
  app.get('/analytics', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const data = await getProductivityAndEvaluationAnalytics(app.db);
    return { success: true, data };
  });

  app.get('/evaluations', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const rows = await app.db.select().from(evaluationResults).orderBy(desc(evaluationResults.evaluatedAt)).limit(100);
    return { success: true, data: rows };
  });

  app.get('/security', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const summary = await getSecuritySummary(app.db);
    return { success: true, data: summary };
  });

  app.get('/audit', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return;
    const q = request.query as { tripId?: string; workflowInstanceId?: string };
    const rows = q.workflowInstanceId
      ? await app.db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.workflowInstanceId, q.workflowInstanceId))
          .orderBy(desc(auditLogs.createdAt))
      : q.tripId
      ? await app.db.select().from(auditLogs).where(eq(auditLogs.tripId, q.tripId)).orderBy(desc(auditLogs.createdAt))
      : await app.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(120);
    return { success: true, data: rows };
  });

  // Signed webhook ingress with HMAC-SHA256 + timestamp replay protection
  app.post('/webhook', async (request, reply) => {
    const rawBody = JSON.stringify(request.body ?? {});
    const verification = verifyIncomingWebhook({
      rawBody,
      signatureHeader: request.headers['x-atc-signature'] as string | undefined,
      timestampHeader: request.headers['x-atc-timestamp'] as string | undefined,
    });
    if (!verification.valid) {
      await recordSecurityEvent(app.db, {
        eventType: 'WEBHOOK_SIGNATURE_INVALID',
        severity: 'HIGH',
        ipAddress: request.ip,
        endpoint: '/api/workflow/webhook',
        blocked: true,
        details: { reason: verification.reason },
      });
      return reply.code(401).send({ success: false, error: verification.reason });
    }

    const body = z
      .object({
        tripId: z.string().min(1),
        eventType: z.string().default('FLIGHT_DELAY_DETECTED'),
        delayMinutes: z.number().int().min(0).optional(),
        idempotencyKey: z.string().optional(),
      })
      .parse(request.body);

    const wfRes = await startHybridWorkflow(app.db, {
      tripId: body.tripId,
      eventType: body.eventType,
      delayMinutesOverride: body.delayMinutes,
      idempotencyKey: body.idempotencyKey,
      actorId: 'WEBHOOK_PROVIDER',
      actorName: 'Signed Provider Webhook',
      actorRole: 'SYSTEM',
    });

    return reply.code(202).send({ success: true, data: wfRes });
  });

  // Helper endpoint for authorized admins to inspect sample HMAC webhook header shape (does not expose secret)
  app.post('/webhook/sign-preview', async (request, reply) => {
    const auth = await authorizeActor(request, app.db, ['ADMIN'], '/api/workflow/webhook/sign-preview');
    if (!auth.authorized) return reply.code(auth.statusCode).send({ success: false, error: auth.error });
    const rawBody = JSON.stringify(request.body ?? {});
    return { success: true, data: createWebhookSignature(rawBody) };
  });
}
