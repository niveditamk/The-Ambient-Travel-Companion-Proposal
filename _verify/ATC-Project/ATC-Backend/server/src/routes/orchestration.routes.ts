/** Core orchestration, approval (RBAC + quorum), state and notification-quality routes. */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import {
  agentRuns,
  approvals,
  auditLog,
  decisionLedger,
  decisions,
  recoveryActions,
  recoveryPlans,
  trips,
} from '../db/schema.js';
import { DispatchOrchestrator } from '../orchestrators/dispatch.js';
import { ExecutionOrchestrator } from '../orchestrators/execution.js';
import { assertTripOwnership, authenticateRequest, verifyActiveSession, verifyCsrfForCookieAuth } from '../middleware/auth.js';
import { recordSecurityEvent } from '../services/security.service.js';
import { nanoid } from 'nanoid';
import {
  serializeAgentExecution,
  validateAgentExecution,
  type AgentExecutionContract,
} from '@atc/shared';

const approvalSchema = z.object({
  response: z.enum(['APPROVED', 'REJECTED']),
  respondedBy: z.string().min(1).optional(),
  recoveryPlanId: z.string().min(1),
  selectedOptionId: z.string().min(1).optional(),
  requiredQuorum: z.number().int().min(1).max(5).optional(),
});

const rewardSchema = z.object({
  notification_text: z.string().min(1),
  delay_minutes: z.number().nonnegative().optional(),
  estimated_arrival: z.string().optional(),
  meeting_weight: z.number().min(0).max(1).optional(),
  has_plain_language: z.boolean().optional(),
});

function scoreNotification(input: z.infer<typeof rewardSchema>) {
  const words = input.notification_text.trim().split(/\s+/).filter(Boolean);
  const technical = ['parrive', 'risk_multiplier', 'decision_ledger', 'ledger_gap'].filter((term) =>
    input.notification_text.toLowerCase().includes(term)
  ).length;
  const correctness =
    [input.delay_minutes, input.estimated_arrival, input.meeting_weight].filter((v) => v !== undefined).length / 3;
  const tone = technical > 3 && !input.has_plain_language ? 0.9 : 1;
  const concise = words.length <= 150 ? 1 : Math.max(0, 1 - (words.length - 150) / 50);
  return {
    correctness: Number(correctness.toFixed(4)),
    tone: Number(tone.toFixed(4)),
    concise: Number(concise.toFixed(4)),
    combined: Number((0.5 * correctness + 0.3 * tone + 0.2 * concise).toFixed(4)),
    word_count: words.length,
  };
}

export async function orchestrationRoutes(app: FastifyInstance) {
  const dispatch = new DispatchOrchestrator();
  const execution = new ExecutionOrchestrator(app.db);

  app.post<{ Params: { tripId: string } }>('/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ['ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER']);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, true))) return;
    const trip = await app.db.query.trips.findFirst({
      where: eq(trips.id, tripId),
      with: { flightLegs: true, meetings: { with: { attendees: true } } },
    });
    if (!trip) return reply.code(404).send({ success: false, error: 'Trip not found' });

    const startedAt = Date.now();
    const result = await dispatch.orchestrate(tripId, trip.flightLegs, trip.meetings);
    const durationMs = Date.now() - startedAt;
    const agentRunId = `arun-${nanoid(12)}`;

    const dispatchExecution: AgentExecutionContract = validateAgentExecution({
      agentId: agentRunId,
      agentName: 'Dispatch Agent',
      input: { tripId, flightLegs: trip.flightLegs.length, meetings: trip.meetings.length },
      output: result.agentResults,
      executionStatus: 'COMPLETED',
      executionDuration: durationMs,
      timestamp: new Date().toISOString(),
    });

    await app.db.insert(agentRuns).values({
      id: agentRunId,
      tripId,
      agentType: 'DISPATCH',
      input: JSON.stringify(dispatchExecution.input),
      output: serializeAgentExecution(dispatchExecution),
      completedAt: Date.now(),
      durationMs,
      status: 'COMPLETED',
    });

    await app.db.insert(decisions).values({
      id: result.decision.id,
      tripId,
      agentRunIds: JSON.stringify([agentRunId]),
      action: result.decision.action,
      pArriveByDeadline: result.decision.pArriveByDeadline,
      meetingWeight: result.decision.meetingWeight,
      delayMinutes: result.decision.delayMinutes,
      riskMultiplier: result.decision.riskMultiplier,
      pMakeNextLeg: result.decision.pMakeNextLeg,
      rationale: result.decision.rationale,
    });

    const entries = await app.db
      .select({ id: decisionLedger.id })
      .from(decisionLedger)
      .where(eq(decisionLedger.tripId, tripId));

    await app.db.insert(decisionLedger).values({
      id: `dl-${nanoid(12)}`,
      tripId,
      sequenceNumber: entries.length + 1,
      decisionId: result.decision.id,
      timestamp: Date.now(),
      agentInputs: JSON.stringify({ tripId }),
      agentOutputs: JSON.stringify(result.agentResults),
      probabilityEstimates: JSON.stringify({
        pArriveByDeadline: result.decision.pArriveByDeadline,
        pMakeNextLeg: result.decision.pMakeNextLeg,
      }),
      rationale: result.decision.rationale,
      approvalStatus: result.decision.action === 'SILENCE' ? 'AUTO' : 'PENDING',
      executionStatus: result.decision.action === 'SILENCE' ? 'COMPLETED' : 'PENDING',
    });

    const executionResult = await execution.execute(result.decision);
    const automatic = result.decision.action === 'SILENCE' || result.decision.action === 'HEADS_UP';
    await app.db
      .update(trips)
      .set({ status: automatic ? 'MONITORING' : 'DISRUPTED', updatedAt: Date.now() })
      .where(eq(trips.id, tripId));

    return reply.send({
      success: true,
      data: {
        tripId,
        policy: result.policy,
        status: result.status,
        decision: result.decision,
        actions: result.actions,
        agents: {
          time: result.agentResults.timeOutput ?? null,
          risk: result.agentResults.riskOutput ?? null,
          impact: result.agentResults.impactOutput ?? null,
          connection: result.agentResults.connectionOutput ?? null,
        },
        execution: executionResult,
        durationMs,
      },
    });
  });

  app.post<{ Params: { tripId: string } }>('/approve/:tripId', async (request, reply) => {
    const { tripId } = request.params;

    // Fail-closed authorization BEFORE body validation: accept EITHER authenticated DB-backed session (APPROVER / ADMIN)
    // OR service-to-service x-approval-token header with an allow-listed actor.
    const bearerUser = await verifyActiveSession(request, app.db);
    let actorName = '';
    let actorRole = '';

    if (bearerUser) {
      const csrf = verifyCsrfForCookieAuth(request);
      if (!csrf.ok) {
        return reply.code(403).send({ success: false, error: csrf.reason || 'CSRF validation failed' });
      }
      if (bearerUser.role !== 'APPROVER' && bearerUser.role !== 'ADMIN') {
        await recordSecurityEvent(app.db, {
          eventType: 'UNAUTHORIZED_APPROVAL',
          severity: 'HIGH',
          actorId: bearerUser.sub,
          actorRole: bearerUser.role,
          ipAddress: request.ip,
          endpoint: `/api/orchestrate/approve/${tripId}`,
          blocked: true,
          details: { actorEmail: bearerUser.email },
        });
        return reply.code(403).send({
          success: false,
          error: `Role '${bearerUser.role}' is not authorized to approve or reject recovery plans. APPROVER or ADMIN required.`,
        });
      }
      actorName = bearerUser.name;
      actorRole = bearerUser.role;
    }

    const data = approvalSchema.parse(request.body);

    if (!bearerUser) {
      const approvalToken = process.env.APPROVAL_SERVICE_TOKEN;
      const allowedActors = (process.env.APPROVAL_ALLOWED_ACTORS || '')
        .split(',')
        .map((actor) => actor.trim())
        .filter(Boolean);
      if (!approvalToken || allowedActors.length === 0) {
        await recordSecurityEvent(app.db, {
          eventType: 'UNAUTHORIZED_APPROVAL',
          severity: 'HIGH',
          ipAddress: request.ip,
          endpoint: `/api/orchestrate/approve/${tripId}`,
          resourceId: data.recoveryPlanId,
          blocked: true,
          details: { reason: 'No active session or approval token' },
        });
        return reply.code(401).send({
          success: false,
          error: 'Sign in with an APPROVER/ADMIN account or provide a valid approval service token.',
        });
      }
      if (request.headers['x-approval-token'] !== approvalToken) {
        await recordSecurityEvent(app.db, {
          eventType: 'UNAUTHORIZED_APPROVAL',
          severity: 'HIGH',
          ipAddress: request.ip,
          endpoint: `/api/orchestrate/approve/${tripId}`,
          resourceId: data.recoveryPlanId,
          blocked: true,
          details: { reason: 'Invalid approval service token' },
        });
        return reply.code(401).send({
          success: false,
          error: 'Authentication required. Please sign in as an APPROVER or ADMIN.',
        });
      }
      const suppliedActor = data.respondedBy?.trim() || '';
      if (!allowedActors.includes(suppliedActor)) {
        await recordSecurityEvent(app.db, {
          eventType: 'UNAUTHORIZED_APPROVAL',
          severity: 'HIGH',
          actorId: suppliedActor || null,
          ipAddress: request.ip,
          endpoint: `/api/orchestrate/approve/${tripId}`,
          resourceId: data.recoveryPlanId,
          blocked: true,
          details: { reason: 'Actor not allow-listed' },
        });
        return reply.code(403).send({
          success: false,
          error: `Actor '${suppliedActor}' is not on the authorized approver list.`,
        });
      }
      actorName = suppliedActor;
      actorRole = 'APPROVER';
    }

    const trip = await app.db.query.trips.findFirst({ where: eq(trips.id, tripId) });
    if (!trip) return reply.code(404).send({ success: false, error: 'Trip not found' });

    const [plan] = await app.db
      .select()
      .from(recoveryPlans)
      .where(eq(recoveryPlans.id, data.recoveryPlanId))
      .limit(1);
    if (!plan || plan.tripId !== tripId) {
      return reply.code(404).send({ success: false, error: 'Recovery plan not found for this trip' });
    }

    // Prevent duplicate approvals on already finalized plans or expired plans (>10 min window)
    if (plan.status !== 'PROPOSED') {
      return reply.code(409).send({
        success: false,
        error: `Recovery plan already ${plan.status}. Duplicate approval prevented.`,
      });
    }
    const approvalWindowMs = Number(process.env.APPROVAL_WINDOW_MINUTES || '10') * 60_000;
    if (plan.createdAt && Date.now() - plan.createdAt > approvalWindowMs) {
      await app.db
        .update(recoveryPlans)
        .set({ status: 'EXPIRED' })
        .where(eq(recoveryPlans.id, plan.id));
      return reply.code(409).send({
        success: false,
        error: 'Recovery plan approval window (10 minutes) has expired.',
      });
    }

    // Check existing votes for this plan (prevent duplicate vote by same actor + track quorum)
    const existingVotes = await app.db
      .select()
      .from(approvals)
      .where(eq(approvals.recoveryPlanId, plan.id));

    if (existingVotes.some((v) => v.respondedBy === actorName)) {
      return reply.code(409).send({
        success: false,
        error: `${actorName} has already voted on this recovery plan. Duplicate vote prevented.`,
      });
    }

    let options: Array<{ id?: string; type?: string; description?: string; requiredQuorum?: number }> = [];
    let selectedOption: { id?: string; type?: string; description?: string; requiredQuorum?: number } | undefined;
    try {
      options = JSON.parse(plan.options);
      selectedOption = data.selectedOptionId
        ? options.find((option) => option.id === data.selectedOptionId)
        : options[0];
      if (data.response === 'APPROVED' && !selectedOption) {
        return reply.code(400).send({
          success: false,
          error: 'A valid recovery option must be selected before approval',
        });
      }
    } catch {
      return reply.code(500).send({ success: false, error: 'Recovery plan options are invalid' });
    }

    const requiredQuorum =
      data.requiredQuorum ??
      selectedOption?.requiredQuorum ??
      options[0]?.requiredQuorum ??
      Number(process.env.APPROVAL_DEFAULT_QUORUM || '1');

    const approvalId = `apr-${nanoid(12)}`;
    const now = Date.now();
    await app.db.insert(approvals).values({
      id: approvalId,
      tripId,
      recoveryPlanId: plan.id,
      response: data.response,
      respondedBy: actorName,
      respondedAt: now,
      expiresAt: now + 10 * 60_000,
    });

    const approvedVotes =
      existingVotes.filter((v) => v.response === 'APPROVED').length +
      (data.response === 'APPROVED' ? 1 : 0);
    const quorumMet = data.response === 'APPROVED' && approvedVotes >= requiredQuorum;
    const finalPlanStatus =
      data.response === 'REJECTED' ? 'REJECTED' : quorumMet ? 'APPROVED' : 'PROPOSED';

    await app.db
      .update(recoveryPlans)
      .set({
        status: finalPlanStatus,
        selectedOption: data.response === 'APPROVED' ? JSON.stringify(selectedOption) : plan.selectedOption,
        approvedAt: quorumMet ? now : null,
        approvedBy: quorumMet ? actorName : null,
      })
      .where(eq(recoveryPlans.id, plan.id));

    await app.db.insert(auditLog).values({
      id: `aud-${nanoid(12)}`,
      tripId,
      entityType: 'RECOVERY_PLAN',
      entityId: plan.id,
      action: `APPROVAL_${data.response}`,
      actorId: actorName,
      actorType: 'USER',
      before: JSON.stringify({ status: plan.status, votes: existingVotes.length }),
      after: JSON.stringify({ status: finalPlanStatus, role: actorRole, approvedVotes, requiredQuorum }),
    });

    if (quorumMet && selectedOption) {
      // Backend approval enforcement immediately before execution
      const [freshPlan] = await app.db
        .select()
        .from(recoveryPlans)
        .where(eq(recoveryPlans.id, plan.id))
        .limit(1);
      const freshVotes = await app.db
        .select()
        .from(approvals)
        .where(eq(approvals.recoveryPlanId, plan.id));
      const freshApprovedCount = freshVotes.filter((v) => v.response === 'APPROVED').length;
      if (!freshPlan || freshPlan.status !== 'APPROVED' || freshApprovedCount < requiredQuorum) {
        return reply.code(403).send({
          success: false,
          error: 'Backend pre-execution approval gate failed: valid APPROVED status and quorum required.',
        });
      }

      const dryRun = process.env.DRY_RUN_MODE !== 'false';
      const { executeProviderAdapter } = await import('../services/provider-adapter.service.js');
      const providerResult = await executeProviderAdapter({
        tripId,
        actionType: selectedOption.type ?? 'REBOOK_FLIGHT',
        description: selectedOption.description ?? 'Approved recovery action',
        costUsd: 0,
        currency: 'USD',
        idempotencyKey: `orch-exec-${plan.id}`,
      });
      await app.db.insert(recoveryActions).values({
        id: `ract-${nanoid(12)}`,
        recoveryPlanId: plan.id,
        type: selectedOption.type ?? 'UNKNOWN',
        description: selectedOption.description ?? 'Approved recovery action',
        status: dryRun ? 'DRY_RUN_VALIDATED' : 'EXECUTED',
        executedAt: now,
        result: JSON.stringify({
          dryRun,
          approvedBy: actorName,
          quorum: `${freshApprovedCount}/${requiredQuorum}`,
          providerConfirmation: providerResult.confirmationCode,
          providerMode: providerResult.mode,
        }),
      });
      await app.db.update(trips).set({ status: 'RECOVERING', updatedAt: now }).where(eq(trips.id, tripId));
      if (plan.decisionId) {
        await app.db
          .update(decisionLedger)
          .set({ approvalStatus: 'APPROVED', executionStatus: dryRun ? 'DRY_RUN_COMPLETED' : 'QUEUED' })
          .where(eq(decisionLedger.decisionId, plan.decisionId));
      }
    } else if (data.response === 'REJECTED' && plan.decisionId) {
      await app.db
        .update(decisionLedger)
        .set({ approvalStatus: 'REJECTED', executionStatus: 'CANCELLED' })
        .where(eq(decisionLedger.decisionId, plan.decisionId));
    }

    return reply.send({
      success: true,
      data: {
        approvalId,
        response: data.response,
        respondedBy: actorName,
        role: actorRole,
        recoveryPlanId: plan.id,
        planStatus: finalPlanStatus,
        quorum: { approvedVotes, requiredQuorum, quorumMet },
        execution:
          data.response === 'REJECTED'
            ? { status: 'NOT_EXECUTED', message: 'Recovery plan was rejected; no external action was executed.' }
            : quorumMet
            ? {
                status: process.env.DRY_RUN_MODE !== 'false' ? 'DRY_RUN_COMPLETED' : 'APPROVED_AWAITING_EXECUTION',
                message:
                  process.env.DRY_RUN_MODE !== 'false'
                    ? `Quorum met (${approvedVotes}/${requiredQuorum}). Recovery action recorded in DRY_RUN mode.`
                    : `Quorum met (${approvedVotes}/${requiredQuorum}). Recovery action queued for execution.`,
              }
            : {
                status: 'AWAITING_QUORUM',
                message: `Vote recorded (${approvedVotes}/${requiredQuorum}). Waiting for remaining approver(s).`,
              },
      },
    });
  });

  app.get<{ Params: { tripId: string } }>('/approvals/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, false))) return;
    const trip = await app.db.query.trips.findFirst({ where: eq(trips.id, tripId) });
    if (!trip) return reply.code(404).send({ success: false, error: 'Trip not found' });
    const [plans, approvalHistory] = await Promise.all([
      app.db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, tripId)),
      app.db.select().from(approvals).where(eq(approvals.tripId, tripId)).orderBy(desc(approvals.respondedAt)),
    ]);
    const actions = plans.length
      ? await app.db.select().from(recoveryActions).where(eq(recoveryActions.recoveryPlanId, plans[0]!.id))
      : [];
    return reply.send({ success: true, data: { tripId, plans, approvalHistory, actions } });
  });

  app.get<{ Params: { tripId: string } }>('/:tripId', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const { tripId } = request.params;
    if (!(await assertTripOwnership(app.db, user, tripId, reply, false))) return;
    const [latestDecision] = await app.db
      .select()
      .from(decisions)
      .where(eq(decisions.tripId, tripId))
      .orderBy(desc(decisions.createdAt))
      .limit(1);
    const [ledgerEntries, runs, plans, approvalVotes] = await Promise.all([
      app.db.select().from(decisionLedger).where(eq(decisionLedger.tripId, tripId)),
      app.db.select().from(agentRuns).where(eq(agentRuns.tripId, tripId)),
      app.db.select().from(recoveryPlans).where(eq(recoveryPlans.tripId, tripId)),
      app.db.select().from(approvals).where(eq(approvals.tripId, tripId)).orderBy(desc(approvals.respondedAt)),
    ]);

    const approvalRequests = plans.map((plan) => {
      const options = JSON.parse(plan.options) as Array<{ id?: string; type?: string; description?: string; requiredQuorum?: number }>;
      const planVotes = approvalVotes.filter((v) => v.recoveryPlanId === plan.id);
      const approvedVotes = planVotes.filter((v) => v.response === 'APPROVED').length;
      const requiredQuorum = options[0]?.requiredQuorum ?? Number(process.env.APPROVAL_DEFAULT_QUORUM || '1');
      return {
        id: plan.id,
        planId: plan.id,
        action: 'Recovery plan',
        status: plan.status,
        options,
        selectedOption: plan.selectedOption ? JSON.parse(plan.selectedOption) : null,
        requiredQuorum,
        approvedVotes,
        totalVoters: Math.max(requiredQuorum, planVotes.length),
        votes: planVotes,
      };
    });

    return {
      success: true,
      data: {
        tripId,
        latestDecision: latestDecision ?? null,
        ledgerEntries,
        agentRuns: runs,
        recoveryPlans: plans,
        approvalRequests,
        approvalHistory: approvalVotes,
      },
    };
  });

  app.post('/ml/rewards', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply);
    if (!user) return;
    const parsed = rewardSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ success: false, error: parsed.error.flatten() });
    return reply.send({ success: true, data: scoreNotification(parsed.data) });
  });
}
