import {
  sqliteTable,
  text,
  integer,
  index,
  real,
} from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

// ─────────────────────────── users ───────────────────────────────────────────
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').unique().notNull(),
  passwordHash: text('password_hash'),
  firstName: text('first_name'),
  lastName: text('last_name'),
  phone: text('phone'),
  role: text('role').default('TRAVELLER'),
  emailVerified: integer('email_verified').default(0).notNull(),
  verificationTokenHash: text('verification_token_hash'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

// ─────────────────────────── sessions ────────────────────────────────────────
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    tokenHash: text('token_hash').unique().notNull(),
    portalScope: text('portal_scope').default('legacy').notNull(),
    rememberMe: integer('remember_me').default(0).notNull(),
    expiresAt: integer('expires_at').notNull(),
    revokedAt: integer('revoked_at'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    userIdIdx: index('sessions_user_id_idx').on(table.userId),
  }),
);

// ─────────────────────────── password_reset_tokens ───────────────────────────
export const passwordResetTokens = sqliteTable(
  'password_reset_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    tokenHash: text('token_hash').unique().notNull(),
    expiresAt: integer('expires_at').notNull(),
    usedAt: integer('used_at'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    userIdIdx: index('prt_user_id_idx').on(table.userId),
  }),
);

// ─────────────────────────── travellers ──────────────────────────────────────
export const travellers = sqliteTable('travellers', {
  id: text('id').primaryKey(),
  userId: text('user_id').references(() => users.id),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone'),
  automationMode: text('automation_mode').default('AI_ASSISTED').notNull(),
  preferences: text('preferences'), // JSON
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

export const emergencyContacts = sqliteTable('emergency_contacts', {
  id: text('id').primaryKey(),
  travellerId: text('traveller_id').references(() => travellers.id),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email'),
  relationship: text('relationship'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

// ─────────────────────────── trips ───────────────────────────────────────────
export const trips = sqliteTable('trips', {
  id: text('id').primaryKey(),
  customerId: text('customer_id').references(() => users.id),
  travellerId: text('traveller_id')
    .references(() => travellers.id)
    .notNull(),
  status: text('status').default('REGISTERED').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  startDate: integer('start_date'),
  endDate: integer('end_date'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

// ─────────────────────────── flight_legs ─────────────────────────────────────
export const flightLegs = sqliteTable(
  'flight_legs',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    flightNumber: text('flight_number').notNull(),
    airline: text('airline'),
    departureAirport: text('departure_airport').notNull(),
    arrivalAirport: text('arrival_airport').notNull(),
    scheduledDeparture: integer('scheduled_departure').notNull(),
    scheduledArrival: integer('scheduled_arrival').notNull(),
    actualDeparture: integer('actual_departure'),
    actualArrival: integer('actual_arrival'),
    status: text('status').default('SCHEDULED'),
    delayMinutes: integer('delay_minutes').default(0),
    delayReason: text('delay_reason'),
    gate: text('gate'),
    terminal: text('terminal'),
    equipment: text('equipment'),
    legOrder: integer('leg_order').notNull(),
    isConnection: integer('is_connection').default(0),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    tripIdIdx: index('flight_legs_trip_id_idx').on(table.tripId),
  }),
);

// ─────────────────────────── meetings ────────────────────────────────────────
export const meetings = sqliteTable(
  'meetings',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    title: text('title').notNull(),
    description: text('description'),
    location: text('location'),
    scheduledStart: integer('scheduled_start').notNull(),
    scheduledEnd: integer('scheduled_end').notNull(),
    importance: text('importance').default('MEDIUM').notNull(),
    flexibility: text('flexibility').default('SOMEWHAT_FLEXIBLE').notNull(),
    tags: text('tags'), // JSON array
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    tripIdIdx: index('meetings_trip_id_idx').on(table.tripId),
  }),
);

export const attendees = sqliteTable('attendees', {
  id: text('id').primaryKey(),
  meetingId: text('meeting_id').references(() => meetings.id),
  name: text('name').notNull(),
  email: text('email').notNull(),
  role: text('role'),
  title: text('title'),
  isExecutive: integer('is_executive').default(0),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

// ─────────────────────────── hotel_reservations ───────────────────────────────
export const hotelReservations = sqliteTable(
  'hotel_reservations',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    hotelName: text('hotel_name').notNull(),
    address: text('address'),
    checkIn: integer('check_in').notNull(),
    checkOut: integer('check_out').notNull(),
    confirmationNumber: text('confirmation_number'),
    lateCheckInAllowed: integer('late_check_in_allowed').default(0),
    lateCheckInCutoff: integer('late_check_in_cutoff'),
    roomType: text('room_type'),
    guestName: text('guest_name'),
    specialRequests: text('special_requests'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    tripIdIdx: index('hotel_reservations_trip_id_idx').on(table.tripId),
  }),
);

// ─────────────────────────── transportation ───────────────────────────────────
export const transportation = sqliteTable(
  'transportation',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    type: text('type').notNull(), // RIDE_HAILING | RENTAL | SHUTTLE | PRIVATE
    pickupLocation: text('pickup_location').notNull(),
    dropoffLocation: text('dropoff_location').notNull(),
    scheduledPickup: integer('scheduled_pickup').notNull(),
    provider: text('provider'),
    status: text('status').default('CONFIRMED'),
    rideId: text('ride_id'),
    driverName: text('driver_name'),
    vehicleModel: text('vehicle_model'),
    eta: integer('eta'),
    estimatedFare: real('estimated_fare'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    tripIdIdx: index('transportation_trip_id_idx').on(table.tripId),
  }),
);

// ─────────────────────────── events ──────────────────────────────────────────
export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    type: text('type').notNull(),
    data: text('data').notNull(), // JSON
    sequenceNumber: integer('sequence_number').default(0).notNull(),
    status: text('status').default('PENDING').notNull(), // PENDING | PROCESSING | RETRYING | COMPLETED | FAILED_DLQ
    retryCount: integer('retry_count').default(0).notNull(),
    maxRetries: integer('max_retries').default(3).notNull(),
    nextRetryAt: integer('next_retry_at'),
    lastError: text('last_error'),
    workflowInstanceId: text('workflow_instance_id'),
    processed: integer('processed').default(0),
    processedAt: integer('processed_at'),
    idempotencyKey: text('idempotency_key').unique(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    tripIdIdx: index('events_trip_id_idx').on(table.tripId),
    processedIdx: index('events_processed_idx').on(table.processed),
    statusIdx: index('events_status_idx').on(table.status),
  }),
);

// ─────────────────────────── agent_runs ──────────────────────────────────────
export const agentRuns = sqliteTable(
  'agent_runs',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    agentType: text('agent_type').notNull(), // TIME|RISK|IMPACT|CONNECTION
    input: text('input').notNull(), // JSON
    output: text('output'), // JSON
    startedAt: integer('started_at').$defaultFn(() => Date.now()),
    completedAt: integer('completed_at'),
    durationMs: integer('duration_ms'),
    status: text('status').default('RUNNING').notNull(),
    error: text('error'),
  },
  (table) => ({
    tripIdIdx: index('agent_runs_trip_id_idx').on(table.tripId),
  }),
);

// ─────────────────────────── decisions ───────────────────────────────────────
export const decisions = sqliteTable(
  'decisions',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    agentRunIds: text('agent_run_ids').notNull(), // JSON array
    action: text('action').notNull(), // SILENCE|HEADS_UP|PROPOSE_RECOVERY|CONNECTION_RECOVERY
    pArriveByDeadline: real('p_arrive_by_deadline'),
    meetingWeight: real('meeting_weight'),
    delayMinutes: integer('delay_minutes'),
    riskMultiplier: real('risk_multiplier'),
    pMakeNextLeg: real('p_make_next_leg'),
    rationale: text('rationale'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    tripIdIdx: index('decisions_trip_id_idx').on(table.tripId),
  }),
);

// ─────────────────────────── decision_ledger ─────────────────────────────────
export const decisionLedger = sqliteTable(
  'decision_ledger',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    sequenceNumber: integer('sequence_number').notNull(),
    decisionId: text('decision_id').references(() => decisions.id),
    timestamp: integer('timestamp').$defaultFn(() => Date.now()),
    agentInputs: text('agent_inputs'), // JSON
    agentOutputs: text('agent_outputs'), // JSON
    probabilityEstimates: text('probability_estimates'), // JSON
    rationale: text('rationale'),
    approvalStatus: text('approval_status').default('PENDING').notNull(),
    executionStatus: text('execution_status').default('PENDING').notNull(),
    verificationResults: text('verification_results'), // JSON
  },
  (table) => ({
    tripIdIdx: index('decision_ledger_trip_id_idx').on(table.tripId),
  }),
);

// ─────────────────────────── recovery_plans ──────────────────────────────────
export const recoveryPlans = sqliteTable(
  'recovery_plans',
  {
    id: text('id').primaryKey(),
    customerId: text('customer_id').references(() => users.id),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    decisionId: text('decision_id').references(() => decisions.id),
    options: text('options').notNull(), // JSON array of RecoveryOption
    selectedOption: text('selected_option'), // JSON
    status: text('status').default('PROPOSED').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    approvedAt: integer('approved_at'),
    approvedBy: text('approved_by'),
  },
  (table) => ({
    tripIdIdx: index('recovery_plans_trip_id_idx').on(table.tripId),
  }),
);

export const recoveryActions = sqliteTable('recovery_actions', {
  id: text('id').primaryKey(),
  recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
  type: text('type').notNull(),
  description: text('description'),
  status: text('status').default('PENDING').notNull(),
  executedAt: integer('executed_at'),
  result: text('result'), // JSON
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

// ─────────────────────────── approvals ───────────────────────────────────────
export const approvals = sqliteTable('approvals', {
  id: text('id').primaryKey(),
  tripId: text('trip_id')
    .references(() => trips.id)
    .notNull(),
  recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
  requestedAt: integer('requested_at').$defaultFn(() => Date.now()),
  respondedAt: integer('responded_at'),
  response: text('response'), // APPROVED|REJECTED|EXPIRED
  respondedBy: text('responded_by'),
  expiresAt: integer('expires_at'),
});

// ─────────────────────────── tool_executions ─────────────────────────────────
export const toolExecutions = sqliteTable('tool_executions', {
  id: text('id').primaryKey(),
  agentRunId: text('agent_run_id').references(() => agentRuns.id),
  toolName: text('tool_name').notNull(),
  input: text('input'), // JSON
  output: text('output'), // JSON
  startedAt: integer('started_at').$defaultFn(() => Date.now()),
  completedAt: integer('completed_at'),
  durationMs: integer('duration_ms'),
  status: text('status').default('PENDING').notNull(),
  error: text('error'),
});

// ─────────────────────────── notifications ────────────────────────────────────
export const notifications = sqliteTable('notifications', {
  id: text('id').primaryKey(),
  customerId: text('customer_id').references(() => users.id),
  tripId: text('trip_id')
    .references(() => trips.id)
    .notNull(),
  type: text('type').notNull(), // TRAVELLER_ALERT|ATTENDEE_MESSAGE|PROVIDER_REQUEST
  channel: text('channel').notNull(), // SLACK|EMAIL|SMS|IN_APP
  recipient: text('recipient').notNull(),
  subject: text('subject'),
  body: text('body').notNull(),
  status: text('status').default('PENDING').notNull(),
  isRead: integer('is_read').default(0).notNull(),
  sentAt: integer('sent_at'),
  response: text('response'), // CONFIRM_LATE|ASK_LATER|ALL_GOOD
  respondedAt: integer('responded_at'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

// ─────────────────────────── verification_results ────────────────────────────
export const verificationResults = sqliteTable('verification_results', {
  id: text('id').primaryKey(),
  tripId: text('trip_id')
    .references(() => trips.id)
    .notNull(),
  decisionLedgerId: text('decision_ledger_id').references(
    () => decisionLedger.id,
  ),
  verifierType: text('verifier_type').notNull(),
  passed: integer('passed').notNull(),
  details: text('details'), // JSON
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

// ─────────────────────────── audit_log ───────────────────────────────────────
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').references(() => trips.id),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    actorId: text('actor_id'),
    actorType: text('actor_type'), // USER|AGENT|SYSTEM
    before: text('before'), // JSON snapshot
    after: text('after'), // JSON snapshot
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    tripIdIdx: index('audit_log_trip_id_idx').on(table.tripId),
    entityIdx: index('audit_log_entity_idx').on(
      table.entityType,
      table.entityId,
    ),
  }),
);

// ─────────────────────────── workflow_modes ──────────────────────────────────
export const workflowModes = sqliteTable('workflow_modes', {
  id: text('id').primaryKey(),
  mode: text('mode').notNull(), // HUMAN_CONTROLLED | FULLY_AUTOMATED | HYBRID
  active: integer('active').default(1).notNull(),
  previousMode: text('previous_mode'),
  changedBy: text('changed_by').notNull(),
  changedByRole: text('changed_by_role').notNull(),
  reason: text('reason').notNull(),
  changedAt: integer('changed_at').$defaultFn(() => Date.now()).notNull(),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
});

// ─────────────────────────── workflow_policies ───────────────────────────────
export const workflowPolicies = sqliteTable('workflow_policies', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  severityThreshold: text('severity_threshold').default('MEDIUM').notNull(), // LOW | MEDIUM | HIGH | CRITICAL
  maxFinancialImpactUsd: real('max_financial_impact_usd').default(250).notNull(),
  spendingLimitUsd: real('spending_limit_usd').default(250).notNull(),
  minConnectionProbability: real('min_connection_probability').default(0.65).notNull(),
  minTimeRemainingMin: integer('min_time_remaining_min').default(120).notNull(),
  minAiConfidence: real('min_ai_confidence').default(0.75).notNull(),
  minInventoryAvailability: integer('min_inventory_availability').default(1).notNull(),
  requireHumanForPaid: integer('require_human_for_paid').default(1).notNull(),
  defaultRoute: text('default_route').default('HUMAN_APPROVAL').notNull(), // FULLY_AUTOMATED | HUMAN_APPROVAL | HUMAN_REVIEW_AFTER | MANUAL_ESCALATION
  priority: integer('priority').default(10).notNull(),
  enabled: integer('enabled').default(1).notNull(),
  rulesJson: text('rules_json'), // JSON
  createdBy: text('created_by'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()),
  updatedAt: integer('updated_at'),
});

// ─────────────────────────── workflow_instances ──────────────────────────────
export const workflowInstances = sqliteTable(
  'workflow_instances',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    eventId: text('event_id').references(() => events.id),
    decisionId: text('decision_id').references(() => decisions.id),
    recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
    policyId: text('policy_id').references(() => workflowPolicies.id),
    mode: text('mode').notNull(), // HUMAN_CONTROLLED | FULLY_AUTOMATED
    routingDecision: text('routing_decision').notNull(), // FULLY_AUTOMATED | HUMAN_APPROVAL | HUMAN_REVIEW_AFTER | MANUAL_ESCALATION
    status: text('status').default('DETECTED').notNull(), // DETECTED | ANALYSED | AWAITING_HUMAN | EXECUTING | EXECUTED | VERIFIED | REJECTED | CHANGES_REQUESTED | ESCALATED | FAILED
    disruptionSeverity: text('disruption_severity').default('MEDIUM').notNull(),
    financialImpactUsd: real('financial_impact_usd').default(0).notNull(),
    recoveryCostUsd: real('recovery_cost_usd').default(0).notNull(),
    aiConfidence: real('ai_confidence').default(0.8).notNull(),
    connectionProbability: real('connection_probability'),
    timeRemainingMin: integer('time_remaining_min'),
    inventoryAvailable: integer('inventory_available').default(1).notNull(),
    detectedAt: integer('detected_at').notNull(),
    recommendedAt: integer('recommended_at'),
    decidedAt: integer('decided_at'),
    executedAt: integer('executed_at'),
    verifiedAt: integer('verified_at'),
    completedAt: integer('completed_at'),
    baselineProcessingMs: integer('baseline_processing_ms').default(1800000).notNull(), // 30m explicit baseline
    actualProcessingMs: integer('actual_processing_ms'),
    explanation: text('explanation'),
    traceJson: text('trace_json'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    tripIdIdx: index('wf_instances_trip_id_idx').on(table.tripId),
    statusIdx: index('wf_instances_status_idx').on(table.status),
  }),
);

// ─────────────────────────── human_decisions ─────────────────────────────────
export const humanDecisions = sqliteTable(
  'human_decisions',
  {
    id: text('id').primaryKey(),
    workflowInstanceId: text('workflow_instance_id')
      .references(() => workflowInstances.id)
      .notNull(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
    decisionType: text('decision_type').notNull(), // APPROVE | REJECT | REQUEST_CHANGES | MODIFY_AI | MANUAL_RECOMMENDATION | ESCALATE
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    selectedOptionJson: text('selected_option_json'),
    manualRecommendationJson: text('manual_recommendation_json'),
    changesRequested: text('changes_requested'),
    rationale: text('rationale').notNull(),
    approvedAmountUsd: real('approved_amount_usd').default(0),
    nonce: text('nonce').unique().notNull(),
    expiresAt: integer('expires_at').notNull(),
    signatureHash: text('signature_hash').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    wfIdx: index('human_decisions_wf_idx').on(table.workflowInstanceId),
    tripIdx: index('human_decisions_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── human_feedback ──────────────────────────────────
export const humanFeedback = sqliteTable(
  'human_feedback',
  {
    id: text('id').primaryKey(),
    workflowInstanceId: text('workflow_instance_id').references(() => workflowInstances.id),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    decisionId: text('decision_id').references(() => decisions.id),
    recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    actorRole: text('actor_role').notNull(),
    feedbackType: text('feedback_type').notNull(), // ACCEPTANCE_RATIONALE | REJECTION_RATIONALE | ANALYSIS_CORRECTION | MODIFICATION | MANUAL_RECOMMENDATION | OPERATIONAL_RULE
    rating: integer('rating'),
    aiPredictionJson: text('ai_prediction_json'),
    humanCorrectionJson: text('human_correction_json'),
    rationale: text('rationale').notNull(),
    proposedRuleJson: text('proposed_rule_json'),
    validationStatus: text('validation_status').default('PENDING').notNull(), // PENDING | VALIDATED | REJECTED | APPLIED
    validatedBy: text('validated_by'),
    validatedAt: integer('validated_at'),
    qualityScore: real('quality_score'),
    usedInModelVersion: text('used_in_model_version'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    tripIdx: index('human_feedback_trip_idx').on(table.tripId),
    statusIdx: index('human_feedback_status_idx').on(table.validationStatus),
  }),
);

// ─────────────────────────── automated_decisions ─────────────────────────────
export const automatedDecisions = sqliteTable(
  'automated_decisions',
  {
    id: text('id').primaryKey(),
    workflowInstanceId: text('workflow_instance_id')
      .references(() => workflowInstances.id)
      .notNull(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    policyId: text('policy_id').references(() => workflowPolicies.id),
    riskClassification: text('risk_classification').notNull(), // LOW | MEDIUM | HIGH | CRITICAL
    selectedStrategy: text('selected_strategy').notNull(),
    actionType: text('action_type').notNull(),
    estimatedCostUsd: real('estimated_cost_usd').default(0).notNull(),
    spendingLimitUsd: real('spending_limit_usd').default(250).notNull(),
    withinAuthorizationLimit: integer('within_authorization_limit').default(1).notNull(),
    requiresHumanApproval: integer('requires_human_approval').default(0).notNull(),
    aiConfidence: real('ai_confidence').notNull(),
    decisionPayloadJson: text('decision_payload_json').notNull(),
    explanation: text('explanation').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    wfIdx: index('auto_decisions_wf_idx').on(table.workflowInstanceId),
  }),
);

// ─────────────────────────── travel_inventory ────────────────────────────────
export const travelInventory = sqliteTable(
  'travel_inventory',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').references(() => trips.id),
    category: text('category').notNull(), // FLIGHT | HOTEL | GROUND_TRANSPORT | REBOOKING | RECOVERY_SERVICE
    provider: text('provider').notNull(),
    providerRef: text('provider_ref').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    origin: text('origin'),
    destination: text('destination'),
    departureAt: integer('departure_at'),
    arrivalAt: integer('arrival_at'),
    availabilityStatus: text('availability_status').default('AVAILABLE').notNull(), // AVAILABLE | LIMITED | HOLD_EXPIRED | UNAVAILABLE | BOOKED
    availableUnits: integer('available_units').default(1).notNull(),
    price: real('price').notNull(),
    currency: text('currency').default('USD').notNull(),
    bookingRestrictionsJson: text('booking_restrictions_json'),
    cancellationPolicy: text('cancellation_policy'),
    holdExpiresAt: integer('hold_expires_at'),
    lastVerifiedAt: integer('last_verified_at').notNull(),
    isTestInventory: integer('is_test_inventory').default(1).notNull(),
    metadataJson: text('metadata_json'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    categoryIdx: index('travel_inventory_cat_idx').on(table.category),
    statusIdx: index('travel_inventory_status_idx').on(table.availabilityStatus),
  }),
);

// ─────────────────────────── inventory_history ───────────────────────────────
export const inventoryHistory = sqliteTable(
  'inventory_history',
  {
    id: text('id').primaryKey(),
    inventoryId: text('inventory_id')
      .references(() => travelInventory.id)
      .notNull(),
    changeType: text('change_type').notNull(), // CREATED | REVALIDATED | HOLD_ACQUIRED | BOOKED | EXPIRED | PRICE_CHANGED | UNAVAILABLE
    previousStatus: text('previous_status'),
    newStatus: text('new_status').notNull(),
    previousPrice: real('previous_price'),
    newPrice: real('new_price'),
    reason: text('reason'),
    actorId: text('actor_id'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    invIdx: index('inventory_history_inv_idx').on(table.inventoryId),
  }),
);

// ─────────────────────────── execution_records ───────────────────────────────
export const executionRecords = sqliteTable(
  'execution_records',
  {
    id: text('id').primaryKey(),
    workflowInstanceId: text('workflow_instance_id')
      .references(() => workflowInstances.id)
      .notNull(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    recoveryPlanId: text('recovery_plan_id').references(() => recoveryPlans.id),
    automatedDecisionId: text('automated_decision_id').references(() => automatedDecisions.id),
    humanDecisionId: text('human_decision_id').references(() => humanDecisions.id),
    inventoryItemId: text('inventory_item_id').references(() => travelInventory.id),
    idempotencyKey: text('idempotency_key').unique().notNull(),
    mode: text('mode').notNull(),
    actionType: text('action_type').notNull(),
    provider: text('provider').notNull(),
    providerRef: text('provider_ref'),
    status: text('status').default('PENDING').notNull(), // PENDING | REVALIDATED | EXECUTED | VERIFIED | FAILED | BLOCKED_UNAVAILABLE | BLOCKED_UNAUTHORIZED | DUPLICATE_PREVENTED
    costUsd: real('cost_usd').default(0).notNull(),
    currency: text('currency').default('USD').notNull(),
    dryRun: integer('dry_run').default(1).notNull(),
    requestPayloadJson: text('request_payload_json'),
    responsePayloadJson: text('response_payload_json'),
    verificationPayloadJson: text('verification_payload_json'),
    latencyMs: integer('latency_ms').default(0).notNull(),
    executedBy: text('executed_by').notNull(),
    executedAt: integer('executed_at'),
    verifiedAt: integer('verified_at'),
    error: text('error'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    wfIdx: index('exec_records_wf_idx').on(table.workflowInstanceId),
    tripIdx: index('exec_records_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── system_metrics ──────────────────────────────────
export const systemMetrics = sqliteTable('system_metrics', {
  id: text('id').primaryKey(),
  windowLabel: text('window_label').notNull(),
  category: text('category').notNull(), // OPERATIONAL | LEAD_TIME | AI | AUTOMATION | INVENTORY | SECURITY
  metricName: text('metric_name').notNull(),
  metricValue: real('metric_value').notNull(),
  unit: text('unit').notNull(),
  metadataJson: text('metadata_json'),
  recordedAt: integer('recorded_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── productivity_metrics ────────────────────────────
export const productivityMetrics = sqliteTable(
  'productivity_metrics',
  {
    id: text('id').primaryKey(),
    workflowInstanceId: text('workflow_instance_id').references(() => workflowInstances.id),
    tripId: text('trip_id').references(() => trips.id),
    mode: text('mode').notNull(),
    baselineSource: text('baseline_source').notNull(),
    baselinePeriod: text('baseline_period').notNull(),
    baselineProcessingMs: real('baseline_processing_ms').notNull(),
    automatedProcessingMs: real('automated_processing_ms').notNull(),
    timeSavedMs: real('time_saved_ms').notNull(),
    baselineLeadTimeMs: real('baseline_lead_time_ms').notNull(),
    actualLeadTimeMs: real('actual_lead_time_ms').notNull(),
    leadTimeReductionPct: real('lead_time_reduction_pct').notNull(),
    baselineOutputUnits: real('baseline_output_units').notNull(),
    automatedOutputUnits: real('automated_output_units').notNull(),
    productivityImprovementPct: real('productivity_improvement_pct').notNull(),
    tasksReduced: integer('tasks_reduced').default(0).notNull(),
    manualTasksBefore: integer('manual_tasks_before').default(6).notNull(),
    automatedTasksCompleted: integer('automated_tasks_completed').default(0).notNull(),
    humanInterventions: integer('human_interventions').default(0).notNull(),
    eligibleWorkflows: integer('eligible_workflows').default(1).notNull(),
    autoCompletedWorkflows: integer('auto_completed_workflows').default(0).notNull(),
    automationRatePct: real('automation_rate_pct').default(0).notNull(),
    recordedAt: integer('recorded_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    wfIdx: index('prod_metrics_wf_idx').on(table.workflowInstanceId),
  }),
);

// ─────────────────────────── evaluation_results ──────────────────────────────
export const evaluationResults = sqliteTable(
  'evaluation_results',
  {
    id: text('id').primaryKey(),
    cycleId: text('cycle_id').notNull(),
    tripId: text('trip_id').references(() => trips.id),
    workflowInstanceId: text('workflow_instance_id').references(() => workflowInstances.id),
    modelVersion: text('model_version').notNull(),
    predictedOutcomeJson: text('predicted_outcome_json').notNull(),
    actualOutcomeJson: text('actual_outcome_json').notNull(),
    arrivalAccuracy: real('arrival_accuracy').notNull(),
    connectionAccuracy: real('connection_accuracy').notNull(),
    riskAccuracy: real('risk_accuracy').notNull(),
    brierScore: real('brier_score').notNull(),
    calibrationError: real('calibration_error').notNull(),
    recommendationAccepted: integer('recommendation_accepted'),
    recommendationQuality: real('recommendation_quality').notNull(),
    falsePositive: integer('false_positive').default(0).notNull(),
    falseNegative: integer('false_negative').default(0).notNull(),
    feedbackCount: integer('feedback_count').default(0).notNull(),
    notes: text('notes'),
    evaluatedAt: integer('evaluated_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    cycleIdx: index('eval_results_cycle_idx').on(table.cycleId),
  }),
);

// ─────────────────────────── model_versions ──────────────────────────────────
export const modelVersions = sqliteTable('model_versions', {
  id: text('id').primaryKey(),
  version: text('version').unique().notNull(),
  modelType: text('model_type').notNull(), // PREDICTIVE_CALIBRATOR | POLICY_ROUTER | NOTIFICATION_COMPOSER
  status: text('status').default('CANDIDATE').notNull(), // CANDIDATE | STAGING | ACTIVE | ARCHIVED | REJECTED
  trainingSamples: integer('training_samples').default(0).notNull(),
  validatedFeedbackIdsJson: text('validated_feedback_ids_json'),
  metricsJson: text('metrics_json').notNull(),
  policySnapshotJson: text('policy_snapshot_json'),
  approvedBy: text('approved_by'),
  promotedAt: integer('promoted_at'),
  createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── security_events ─────────────────────────────────
export const securityEvents = sqliteTable(
  'security_events',
  {
    id: text('id').primaryKey(),
    eventType: text('event_type').notNull(),
    severity: text('severity').notNull(), // LOW | MEDIUM | HIGH | CRITICAL
    actorId: text('actor_id'),
    actorRole: text('actor_role'),
    ipAddress: text('ip_address'),
    endpoint: text('endpoint').notNull(),
    resourceId: text('resource_id'),
    blocked: integer('blocked').default(1).notNull(),
    detailsJson: text('details_json'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    typeIdx: index('sec_events_type_idx').on(table.eventType),
    createdIdx: index('sec_events_created_idx').on(table.createdAt),
  }),
);

// ─────────────────────────── audit_logs ──────────────────────────────────────
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').references(() => trips.id),
    workflowInstanceId: text('workflow_instance_id').references(() => workflowInstances.id),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    actorId: text('actor_id').notNull(),
    actorRole: text('actor_role'),
    actorType: text('actor_type').notNull(), // USER | AGENT | SYSTEM
    beforeJson: text('before_json'),
    afterJson: text('after_json'),
    signatureHash: text('signature_hash').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    tripIdIdx: index('audit_logs_trip_id_idx').on(table.tripId),
    wfIdIdx: index('audit_logs_wf_id_idx').on(table.workflowInstanceId),
  }),
);

// ─────────────────────────── itinerary_baselines ─────────────────────────────
export const itineraryBaselines = sqliteTable(
  'itinerary_baselines',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').notNull(),
    version: integer('version').default(1).notNull(),
    commitmentsJson: text('commitments_json').notNull(),
    totalOriginalCostUsd: real('total_original_cost_usd').default(0).notNull(),
    currency: text('currency').default('USD').notNull(),
    checksumSha256: text('checksum_sha256').notNull(),
    createdBy: text('created_by').notNull(),
    frozenAt: integer('frozen_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    tripIdx: index('itinerary_baselines_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── itinerary_commitments ───────────────────────────
export const itineraryCommitments = sqliteTable(
  'itinerary_commitments',
  {
    id: text('id').primaryKey(),
    baselineId: text('baseline_id')
      .references(() => itineraryBaselines.id)
      .notNull(),
    tripId: text('trip_id').notNull(),
    commitmentType: text('commitment_type').notNull(), // FLIGHT | HOTEL | MEETING | TRANSPORT | OTHER
    externalRefId: text('external_ref_id').notNull(),
    title: text('title').notNull(),
    startAt: integer('start_at').notNull(),
    endAt: integer('end_at').notNull(),
    location: text('location'),
    costUsd: real('cost_usd').default(0).notNull(),
    currency: text('currency').default('USD').notNull(),
    disrupted: integer('disrupted').default(0).notNull(),
    unaffected: integer('unaffected').default(1).notNull(),
    status: text('status').default('ORIGINAL').notNull(), // ORIGINAL | PRESERVED | MODIFIED | CANCELLED | ADDED
    metadataJson: text('metadata_json'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    baseIdx: index('itinerary_commitments_base_idx').on(table.baselineId),
    tripIdx: index('itinerary_commitments_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── commitment_modifications ────────────────────────
export const commitmentModifications = sqliteTable(
  'commitment_modifications',
  {
    id: text('id').primaryKey(),
    tripId: text('trip_id').notNull(),
    baselineId: text('baseline_id')
      .references(() => itineraryBaselines.id)
      .notNull(),
    commitmentId: text('commitment_id')
      .references(() => itineraryCommitments.id)
      .notNull(),
    disruptionEventId: text('disruption_event_id').notNull(),
    previousStateJson: text('previous_state_json').notNull(),
    newStateJson: text('new_state_json').notNull(),
    modificationType: text('modification_type').notNull(), // PRESERVED | RESCHEDULED | REBOOKED | CANCELLED | UNNECESSARY_CHANGE
    reason: text('reason').notNull(),
    necessary: integer('necessary').default(1).notNull(),
    unnecessaryChangeDetected: integer('unnecessary_change_detected').default(0).notNull(),
    actorId: text('actor_id').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    tripIdx: index('commitment_mods_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── cpr_evaluations ─────────────────────────────────
export const cprEvaluations = sqliteTable('cpr_evaluations', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').notNull(),
  baselineId: text('baseline_id')
    .references(() => itineraryBaselines.id)
    .notNull(),
  experimentRunId: text('experiment_run_id'),
  systemName: text('system_name').notNull(),
  disruptionCount: integer('disruption_count').default(1).notNull(),
  totalOriginalCommitments: integer('total_original_commitments').notNull(),
  disruptedCommitments: integer('disrupted_commitments').notNull(),
  totalUnaffectedCommitments: integer('total_unaffected_commitments').notNull(),
  unaffectedRetained: integer('unaffected_retained').notNull(),
  unnecessaryChanges: integer('unnecessary_changes').notNull(),
  cprPercent: real('cpr_percent').notNull(),
  comparisonDiffJson: text('comparison_diff_json').notNull(),
  evaluatedAt: integer('evaluated_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── constraint_validations ──────────────────────────
export const constraintValidations = sqliteTable('constraint_validations', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').notNull(),
  recoveryPlanId: text('recovery_plan_id'),
  experimentRunId: text('experiment_run_id'),
  systemName: text('system_name').notNull(),
  feasible: integer('feasible').notNull(),
  humanCorrectionRequired: integer('human_correction_required').default(0).notNull(),
  hardViolationsCount: integer('hard_violations_count').default(0).notNull(),
  softViolationsCount: integer('soft_violations_count').default(0).notNull(),
  totalConstraintsChecked: integer('total_constraints_checked').notNull(),
  cfsContribution: integer('cfs_contribution').notNull(),
  violationsJson: text('violations_json').notNull(),
  checksJson: text('checks_json').notNull(),
  evidenceJson: text('evidence_json').notNull(),
  evaluatedAt: integer('evaluated_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── proactive_inventory_timelines ───────────────────
export const proactiveInventoryTimelines = sqliteTable('proactive_inventory_timelines', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').notNull(),
  experimentRunId: text('experiment_run_id'),
  systemName: text('system_name').notNull(),
  scenarioType: text('scenario_type').notNull(),
  eligibleForPlg: integer('eligible_for_plg').notNull(),
  ineligibleReason: text('ineligible_reason'),
  earlyWarningSignalAt: integer('early_warning_signal_at'),
  aiDetectedAt: integer('ai_detected_at'),
  inventorySearchedAt: integer('inventory_searched_at'),
  availabilityVerifiedAt: integer('availability_verified_at'),
  inventoryHoldAt: integer('inventory_hold_at'),
  inventoryConfirmedAt: integer('inventory_confirmed_at'),
  officialDisruptionAt: integer('official_disruption_at').notNull(),
  revalidatedBeforeExecAt: integer('revalidated_before_exec_at'),
  providerConfirmationRef: text('provider_confirmation_ref'),
  holdState: text('hold_state').notNull(), // NONE | SEARCHED | HELD | CONFIRMED | FAILED
  plgMinutes: real('plg_minutes'),
  reactiveBaselineMinutes: real('reactive_baseline_minutes').default(0).notNull(),
  timelineEventsJson: text('timeline_events_json').notNull(),
  isTestScenario: integer('is_test_scenario').default(1).notNull(),
  recordedAt: integer('recorded_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── recovery_expenses ───────────────────────────────
export const recoveryExpenses = sqliteTable(
  'recovery_expenses',
  {
    id: text('id').primaryKey(),
    customerId: text('customer_id').references(() => users.id),
    tripId: text('trip_id').notNull(),
    recoveryEventId: text('recovery_event_id').notNull(),
    experimentRunId: text('experiment_run_id'),
    systemName: text('system_name').notNull(),
    category: text('category').notNull(), // FLIGHT_FARE_DIFF | REBOOKING_FEE | CANCELLATION_PENALTY | HOTEL_MODIFICATION | ADDITIONAL_ACCOMMODATION | TRANSPORT_EXPENSE | OTHER_PENALTY
    originalAmount: real('original_amount').notNull(),
    originalCurrency: text('original_currency').notNull(),
    normalizedUsd: real('normalized_usd').notNull(),
    exchangeRateToUsd: real('exchange_rate_to_usd').notNull(),
    costType: text('cost_type').notNull(), // ESTIMATED | CONFIRMED
    providerRef: text('provider_ref'),
    idempotencyKey: text('idempotency_key').unique().notNull(),
    description: text('description').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    tripIdx: index('recovery_expenses_trip_idx').on(table.tripId),
    evtIdx: index('recovery_expenses_evt_idx').on(table.recoveryEventId),
  }),
);

// ─────────────────────────── bookings ────────────────────────────────────────
export const bookings = sqliteTable(
  'bookings',
  {
    id: text('id').primaryKey(),
    customerId: text('customer_id')
      .references(() => users.id)
      .notNull(),
    tripId: text('trip_id')
      .references(() => trips.id)
      .notNull(),
    bookingReference: text('booking_reference').notNull(),
    bookingType: text('booking_type').notNull(), // FLIGHT | HOTEL | RIDE | PACKAGE
    provider: text('provider').notNull(),
    title: text('title').notNull(),
    status: text('status').default('CONFIRMED').notNull(),
    totalAmount: real('total_amount').default(0).notNull(),
    currency: text('currency').default('USD').notNull(),
    detailsJson: text('details_json'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
    updatedAt: integer('updated_at'),
  },
  (table) => ({
    customerIdx: index('bookings_customer_idx').on(table.customerId),
    tripIdx: index('bookings_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── ai_conversations ────────────────────────────────
export const aiConversations = sqliteTable(
  'ai_conversations',
  {
    id: text('id').primaryKey(),
    customerId: text('customer_id')
      .references(() => users.id)
      .notNull(),
    tripId: text('trip_id').references(() => trips.id),
    role: text('role').notNull(), // USER | ASSISTANT
    message: text('message').notNull(),
    metadataJson: text('metadata_json'),
    createdAt: integer('created_at').$defaultFn(() => Date.now()),
  },
  (table) => ({
    customerIdx: index('ai_conversations_customer_idx').on(table.customerId),
    tripIdx: index('ai_conversations_trip_idx').on(table.tripId),
  }),
);

// ─────────────────────────── nrcd_evaluations ────────────────────────────────
export const nrcdEvaluations = sqliteTable('nrcd_evaluations', {
  id: text('id').primaryKey(),
  tripId: text('trip_id').notNull(),
  recoveryEventId: text('recovery_event_id').notNull(),
  experimentRunId: text('experiment_run_id'),
  atcTotalCostUsd: real('atc_total_cost_usd').notNull(),
  reactiveManualCostUsd: real('reactive_manual_cost_usd').notNull(),
  singlePromptCostUsd: real('single_prompt_cost_usd'),
  ruleBasedCostUsd: real('rule_based_cost_usd'),
  netRecoveryCostDeltaUsd: real('net_recovery_cost_delta_usd').notNull(),
  costSavingsPct: real('cost_savings_pct'),
  hasMissingCostData: integer('has_missing_cost_data').default(0).notNull(),
  breakdownJson: text('breakdown_json').notNull(),
  evaluatedAt: integer('evaluated_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── research_datasets ───────────────────────────────
export const researchDatasets = sqliteTable('research_datasets', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  version: text('version').notNull(),
  split: text('split').notNull(), // TRAIN | VALIDATION | EVALUATION
  scenariosJson: text('scenarios_json').notNull(),
  checksumSha256: text('checksum_sha256').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── research_scenarios ──────────────────────────────
export const researchScenarios = sqliteTable('research_scenarios', {
  id: text('id').primaryKey(),
  datasetId: text('dataset_id')
    .references(() => researchDatasets.id)
    .notNull(),
  datasetSplit: text('dataset_split').notNull(), // TRAIN | VALIDATION | EVALUATION
  name: text('name').notNull(),
  description: text('description').notNull(),
  initialItineraryJson: text('initial_itinerary_json').notNull(),
  disruptionsJson: text('disruptions_json').notNull(),
  constraintsJson: text('constraints_json').notNull(),
  inventorySnapshotJson: text('inventory_snapshot_json').notNull(),
  costAssumptionsJson: text('cost_assumptions_json').notNull(),
  earlyWarningSignalJson: text('early_warning_signal_json'),
  officialDisruptionAt: integer('official_disruption_at').notNull(),
  reactiveManualCostUsd: real('reactive_manual_cost_usd').notNull(),
  reactiveLeadTimeMinutes: real('reactive_lead_time_minutes').default(0).notNull(),
  isReproducibleTest: integer('is_reproducible_test').default(1).notNull(),
  createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
});

// ─────────────────────────── research_experiments ────────────────────────────
export const researchExperiments = sqliteTable('research_experiments', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  datasetId: text('dataset_id')
    .references(() => researchDatasets.id)
    .notNull(),
  datasetVersion: text('dataset_version').notNull(),
  datasetSplit: text('dataset_split').notNull(),
  trialsPerScenario: integer('trials_per_scenario').default(3).notNull(),
  modelVersion: text('model_version').notNull(),
  promptTemplate: text('prompt_template').notNull(),
  ruleVersion: text('rule_version').notNull(),
  agentConfigJson: text('agent_config_json').notNull(),
  inventorySnapshotHash: text('inventory_snapshot_hash').notNull(),
  summaryJson: text('summary_json'),
  status: text('status').default('CREATED').notNull(), // CREATED | RUNNING | COMPLETED | FAILED
  createdBy: text('created_by').notNull(),
  createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  completedAt: integer('completed_at'),
});

// ─────────────────────────── experiment_trial_results ────────────────────────
export const experimentTrialResults = sqliteTable(
  'experiment_trial_results',
  {
    id: text('id').primaryKey(),
    experimentId: text('experiment_id')
      .references(() => researchExperiments.id)
      .notNull(),
    scenarioId: text('scenario_id')
      .references(() => researchScenarios.id)
      .notNull(),
    trialNumber: integer('trial_number').notNull(),
    systemName: text('system_name').notNull(), // SINGLE_PROMPT_LLM | STATIC_RULE_BASED | PROPOSED_ATC
    seed: integer('seed').notNull(),
    cprPercent: real('cpr_percent').notNull(),
    cfsFeasible: integer('cfs_feasible').notNull(),
    cfsHumanCorrectionRequired: integer('cfs_human_correction_required').notNull(),
    plgMinutes: real('plg_minutes'),
    plgEligible: integer('plg_eligible').notNull(),
    totalRecoveryCostUsd: real('total_recovery_cost_usd').notNull(),
    nrcdDeltaUsd: real('nrcd_delta_usd').notNull(),
    costSavingsPct: real('cost_savings_pct'),
    latencyMs: integer('latency_ms').notNull(),
    promptUsed: text('prompt_used'),
    modelUsed: text('model_used'),
    inputSnapshotJson: text('input_snapshot_json').notNull(),
    outputItineraryJson: text('output_itinerary_json').notNull(),
    violationsJson: text('violations_json').notNull(),
    costBreakdownJson: text('cost_breakdown_json').notNull(),
    auditChecksumSha256: text('audit_checksum_sha256').notNull(),
    createdAt: integer('created_at').$defaultFn(() => Date.now()).notNull(),
  },
  (table) => ({
    expIdx: index('exp_trial_results_exp_idx').on(table.experimentId),
    scenIdx: index('exp_trial_results_scen_idx').on(table.scenarioId),
  }),
);

// ═══════════════════════════ RELATIONS ════════════════════════════════════════

export const usersRelations = relations(users, ({ many }) => ({
  travellers: many(travellers),
}));

export const travellersRelations = relations(travellers, ({ one, many }) => ({
  user: one(users, { fields: [travellers.userId], references: [users.id] }),
  emergencyContacts: many(emergencyContacts),
  trips: many(trips),
}));

export const emergencyContactsRelations = relations(
  emergencyContacts,
  ({ one }) => ({
    traveller: one(travellers, {
      fields: [emergencyContacts.travellerId],
      references: [travellers.id],
    }),
  }),
);

export const tripsRelations = relations(trips, ({ one, many }) => ({
  traveller: one(travellers, {
    fields: [trips.travellerId],
    references: [travellers.id],
  }),
  flightLegs: many(flightLegs),
  meetings: many(meetings),
  hotelReservations: many(hotelReservations),
  transportation: many(transportation),
  events: many(events),
  agentRuns: many(agentRuns),
  decisions: many(decisions),
  decisionLedger: many(decisionLedger),
  recoveryPlans: many(recoveryPlans),
  approvals: many(approvals),
  notifications: many(notifications),
  verificationResults: many(verificationResults),
}));

export const flightLegsRelations = relations(flightLegs, ({ one }) => ({
  trip: one(trips, { fields: [flightLegs.tripId], references: [trips.id] }),
}));

export const meetingsRelations = relations(meetings, ({ one, many }) => ({
  trip: one(trips, { fields: [meetings.tripId], references: [trips.id] }),
  attendees: many(attendees),
}));

export const attendeesRelations = relations(attendees, ({ one }) => ({
  meeting: one(meetings, {
    fields: [attendees.meetingId],
    references: [meetings.id],
  }),
}));

export const hotelReservationsRelations = relations(
  hotelReservations,
  ({ one }) => ({
    trip: one(trips, {
      fields: [hotelReservations.tripId],
      references: [trips.id],
    }),
  }),
);

export const transportationRelations = relations(transportation, ({ one }) => ({
  trip: one(trips, {
    fields: [transportation.tripId],
    references: [trips.id],
  }),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  trip: one(trips, { fields: [events.tripId], references: [trips.id] }),
}));

export const agentRunsRelations = relations(agentRuns, ({ one, many }) => ({
  trip: one(trips, { fields: [agentRuns.tripId], references: [trips.id] }),
  toolExecutions: many(toolExecutions),
}));

export const decisionsRelations = relations(decisions, ({ one, many }) => ({
  trip: one(trips, { fields: [decisions.tripId], references: [trips.id] }),
  ledgerEntries: many(decisionLedger),
  recoveryPlans: many(recoveryPlans),
}));

export const decisionLedgerRelations = relations(decisionLedger, ({ one }) => ({
  trip: one(trips, { fields: [decisionLedger.tripId], references: [trips.id] }),
  decision: one(decisions, {
    fields: [decisionLedger.decisionId],
    references: [decisions.id],
  }),
}));

export const recoveryPlansRelations = relations(
  recoveryPlans,
  ({ one, many }) => ({
    trip: one(trips, {
      fields: [recoveryPlans.tripId],
      references: [trips.id],
    }),
    decision: one(decisions, {
      fields: [recoveryPlans.decisionId],
      references: [decisions.id],
    }),
    actions: many(recoveryActions),
    approvals: many(approvals),
  }),
);

export const recoveryActionsRelations = relations(
  recoveryActions,
  ({ one }) => ({
    plan: one(recoveryPlans, {
      fields: [recoveryActions.recoveryPlanId],
      references: [recoveryPlans.id],
    }),
  }),
);

export const approvalsRelations = relations(approvals, ({ one }) => ({
  trip: one(trips, { fields: [approvals.tripId], references: [trips.id] }),
  recoveryPlan: one(recoveryPlans, {
    fields: [approvals.recoveryPlanId],
    references: [recoveryPlans.id],
  }),
}));

export const toolExecutionsRelations = relations(toolExecutions, ({ one }) => ({
  agentRun: one(agentRuns, {
    fields: [toolExecutions.agentRunId],
    references: [agentRuns.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  trip: one(trips, {
    fields: [notifications.tripId],
    references: [trips.id],
  }),
}));

export const verificationResultsRelations = relations(
  verificationResults,
  ({ one }) => ({
    trip: one(trips, {
      fields: [verificationResults.tripId],
      references: [trips.id],
    }),
    ledgerEntry: one(decisionLedger, {
      fields: [verificationResults.decisionLedgerId],
      references: [decisionLedger.id],
    }),
  }),
);

// ═══════════════════════════ TYPE EXPORTS ═════════════════════════════════════
export const bookingsRelations = relations(bookings, ({ one }) => ({
  customer: one(users, {
    fields: [bookings.customerId],
    references: [users.id],
  }),
  trip: one(trips, {
    fields: [bookings.tripId],
    references: [trips.id],
  }),
}));

export const aiConversationsRelations = relations(aiConversations, ({ one }) => ({
  customer: one(users, {
    fields: [aiConversations.customerId],
    references: [users.id],
  }),
  trip: one(trips, {
    fields: [aiConversations.tripId],
    references: [trips.id],
  }),
}));

export type User = typeof users.$inferSelect;
export type Booking = typeof bookings.$inferSelect;
export type NewBooking = typeof bookings.$inferInsert;
export type AiConversation = typeof aiConversations.$inferSelect;
export type NewAiConversation = typeof aiConversations.$inferInsert;
export type NewUser = typeof users.$inferInsert;
export type Traveller = typeof travellers.$inferSelect;
export type NewTraveller = typeof travellers.$inferInsert;
export type EmergencyContact = typeof emergencyContacts.$inferSelect;
export type NewEmergencyContact = typeof emergencyContacts.$inferInsert;
export type Trip = typeof trips.$inferSelect;
export type NewTrip = typeof trips.$inferInsert;
export type FlightLeg = typeof flightLegs.$inferSelect;
export type NewFlightLeg = typeof flightLegs.$inferInsert;
export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;
export type Attendee = typeof attendees.$inferSelect;
export type NewAttendee = typeof attendees.$inferInsert;
export type HotelReservation = typeof hotelReservations.$inferSelect;
export type NewHotelReservation = typeof hotelReservations.$inferInsert;
export type Transportation = typeof transportation.$inferSelect;
export type NewTransportation = typeof transportation.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type AgentRun = typeof agentRuns.$inferSelect;
export type NewAgentRun = typeof agentRuns.$inferInsert;
export type Decision = typeof decisions.$inferSelect;
export type NewDecision = typeof decisions.$inferInsert;
export type DecisionLedgerEntry = typeof decisionLedger.$inferSelect;
export type NewDecisionLedgerEntry = typeof decisionLedger.$inferInsert;
export type RecoveryPlan = typeof recoveryPlans.$inferSelect;
export type NewRecoveryPlan = typeof recoveryPlans.$inferInsert;
export type RecoveryAction = typeof recoveryActions.$inferSelect;
export type NewRecoveryAction = typeof recoveryActions.$inferInsert;
export type Approval = typeof approvals.$inferSelect;
export type NewApproval = typeof approvals.$inferInsert;
export type ToolExecution = typeof toolExecutions.$inferSelect;
export type NewToolExecution = typeof toolExecutions.$inferInsert;
export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
export type VerificationResult = typeof verificationResults.$inferSelect;
export type NewVerificationResult = typeof verificationResults.$inferInsert;
export type AuditLogEntry = typeof auditLog.$inferSelect;
export type NewAuditLogEntry = typeof auditLog.$inferInsert;
export type WorkflowMode = typeof workflowModes.$inferSelect;
export type WorkflowPolicy = typeof workflowPolicies.$inferSelect;
export type WorkflowInstance = typeof workflowInstances.$inferSelect;
export type HumanDecision = typeof humanDecisions.$inferSelect;
export type HumanFeedbackRow = typeof humanFeedback.$inferSelect;
export type AutomatedDecision = typeof automatedDecisions.$inferSelect;
export type TravelInventoryItem = typeof travelInventory.$inferSelect;
export type InventoryHistoryEntry = typeof inventoryHistory.$inferSelect;
export type ExecutionRecord = typeof executionRecords.$inferSelect;
export type SystemMetricRow = typeof systemMetrics.$inferSelect;
export type ProductivityMetricRow = typeof productivityMetrics.$inferSelect;
export type EvaluationResultRow = typeof evaluationResults.$inferSelect;
export type ModelVersionRow = typeof modelVersions.$inferSelect;
export type SecurityEventRow = typeof securityEvents.$inferSelect;
export type AuditLogsEntry = typeof auditLogs.$inferSelect;
export type ItineraryBaselineRow = typeof itineraryBaselines.$inferSelect;
export type ItineraryCommitmentRow = typeof itineraryCommitments.$inferSelect;
export type CommitmentModificationRow = typeof commitmentModifications.$inferSelect;
export type CprEvaluationRow = typeof cprEvaluations.$inferSelect;
export type ConstraintValidationRow = typeof constraintValidations.$inferSelect;
export type ProactiveInventoryTimelineRow = typeof proactiveInventoryTimelines.$inferSelect;
export type RecoveryExpenseRow = typeof recoveryExpenses.$inferSelect;
export type NrcdEvaluationRow = typeof nrcdEvaluations.$inferSelect;
export type ResearchDatasetRow = typeof researchDatasets.$inferSelect;
export type ResearchScenarioRow = typeof researchScenarios.$inferSelect;
export type ResearchExperimentRow = typeof researchExperiments.$inferSelect;
export type ExperimentTrialResultRow = typeof experimentTrialResults.$inferSelect;
