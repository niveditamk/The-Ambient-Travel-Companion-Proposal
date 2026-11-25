import { z } from 'zod';

export const ProbabilitySchema = z.number().min(0).max(1);
export const ConfidenceSchema = ProbabilitySchema;

export const AgentTypeSchema = z.enum([
  'TIME',
  'RISK',
  'IMPACT',
  'CONNECTION',
  'DECISION_ORCHESTRATOR',
  'DISPATCH',
  'EXECUTION',
  'NOTIFICATION_COMPOSER',
  'CALENDAR_NEGOTIATION',
  'FLIGHT_RECOVERY',
  'HOTEL_RECOVERY',
  'RIDE_RECOVERY',
]);
export type ValidatedAgentType = z.infer<typeof AgentTypeSchema>;

export const AgentRunStatusSchema = z.enum([
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'TIMEOUT',
  'CANCELLED',
]);
export type ValidatedAgentRunStatus = z.infer<typeof AgentRunStatusSchema>;

export const AgentErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'EXECUTION_ERROR',
  'TIMEOUT',
  'DEPENDENCY_ERROR',
  'SERIALIZATION_ERROR',
  'UNKNOWN_ERROR',
]);

export const AgentErrorSchema = z.object({
  code: AgentErrorCodeSchema,
  message: z.string().min(1).max(2_000),
  retryable: z.boolean(),
  details: z.unknown().optional(),
});
export type ValidatedAgentError = z.infer<typeof AgentErrorSchema>;

export const TravelDisruptionSchema = z.object({
  id: z.string().min(1),
  tripId: z.string().min(1),
  type: z.enum([
    'FLIGHT_DELAY',
    'FLIGHT_CANCELLATION',
    'FLIGHT_DIVERSION',
    'GATE_CHANGE',
    'MISSED_CONNECTION',
    'WEATHER',
    'TRAFFIC',
    'HOTEL_ISSUE',
    'RIDE_ISSUE',
  ]),
  detectedAt: z.string().datetime(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  description: z.string().min(1),
  source: z.string().min(1),
  affectedFlightLegId: z.string().min(1).optional(),
  metadata: z.record(z.unknown()).optional(),
});
export type ValidatedTravelDisruption = z.infer<typeof TravelDisruptionSchema>;

export const FlightPredictionSchema = z.object({
  pArriveByDeadline: ProbabilitySchema,
  medianArrival: z.string().datetime(),
  p10Arrival: z.string().datetime(),
  p90Arrival: z.string().datetime(),
  confidence: ConfidenceSchema,
  rationale: z.string().min(1),
});
export type ValidatedFlightPrediction = z.infer<typeof FlightPredictionSchema>;

export const TimeAgentInputSchema = z.object({
  estimatedArrival: z.string().datetime(),
  remainingFlightMinutes: z.number().nonnegative(),
  terminalClearanceMinutes: z.number().nonnegative(),
  rideWaitMinutes: z.number().nonnegative(),
  trafficMinutes: z.number().nonnegative(),
  meetingDeadline: z.string().datetime(),
  isDomestic: z.boolean(),
});
export type ValidatedTimeAgentInput = z.infer<typeof TimeAgentInputSchema>;
export const TimeAgentOutputSchema = FlightPredictionSchema;
export type ValidatedTimeAgentOutput = z.infer<typeof TimeAgentOutputSchema>;

export const RiskFactorSchema = z.object({
  factor: z.string().min(1),
  severity: z.number().min(1).max(2),
  description: z.string().min(1),
});
export type ValidatedRiskFactor = z.infer<typeof RiskFactorSchema>;

export const RiskAgentInputSchema = z.object({
  weatherConditions: z.string(),
  delayTrend: z.string(),
  airportCongestion: z.string(),
  currentDelayMinutes: z.number().nonnegative(),
});
export type ValidatedRiskAgentInput = z.infer<typeof RiskAgentInputSchema>;

export const RiskAssessmentSchema = z.object({
  delayMultiplier: z.number().min(1).max(2),
  riskFactors: z.array(RiskFactorSchema),
  confidence: ConfidenceSchema,
  rationale: z.string().min(1),
});
export type ValidatedRiskAssessment = z.infer<typeof RiskAssessmentSchema>;
export const RiskAgentOutputSchema = RiskAssessmentSchema;
export type ValidatedRiskAgentOutput = z.infer<typeof RiskAgentOutputSchema>;

export const AttendeeImpactSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  importance: ProbabilitySchema,
  isExecutive: z.boolean(),
});
export type ValidatedAttendeeImpact = z.infer<typeof AttendeeImpactSchema>;

export const MeetingAttendeeImpactSchema = AttendeeImpactSchema.extend({
  impactMultiplier: ProbabilitySchema,
});
export type ValidatedMeetingAttendeeImpact = z.infer<typeof MeetingAttendeeImpactSchema>;

export const ImpactAgentInputSchema = z.object({
  meetingImportance: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  meetingFlexibility: z.enum(['RIGID', 'SOMEWHAT_FLEXIBLE', 'FLEXIBLE']),
  attendeeList: z.array(AttendeeImpactSchema),
  meetingLeadTimeMinutes: z.number().nonnegative(),
});
export type ValidatedImpactAgentInput = z.infer<typeof ImpactAgentInputSchema>;

export const MeetingImpactSchema = z.object({
  meetingWeight: ProbabilitySchema,
  attendeeList: z.array(MeetingAttendeeImpactSchema),
  cancellationFlexibility: z.string().min(1),
  rationale: z.string().min(1),
});
export type ValidatedMeetingImpact = z.infer<typeof MeetingImpactSchema>;
export const ImpactAgentOutputSchema = MeetingImpactSchema;
export type ValidatedImpactAgentOutput = z.infer<typeof ImpactAgentOutputSchema>;

export const ConnectionAgentInputSchema = z.object({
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
});
export type ValidatedConnectionAgentInput = z.infer<typeof ConnectionAgentInputSchema>;

export const ConnectionPredictionSchema = z.object({
  pMakeNextLeg: ProbabilitySchema,
  connectionRisk: z.enum(['LOW', 'MARGINAL', 'MODERATE', 'HIGH', 'CRITICAL']),
  requiredBufferMinutes: z.number().nonnegative(),
  recommendation: z.string().min(1),
  rationale: z.string().min(1),
});
export type ValidatedConnectionPrediction = z.infer<typeof ConnectionPredictionSchema>;
export const ConnectionAgentOutputSchema = ConnectionPredictionSchema;
export type ValidatedConnectionAgentOutput = z.infer<typeof ConnectionAgentOutputSchema>;

export const RecoveryRecommendationSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  description: z.string().min(1),
  confidence: ConfidenceSchema,
  estimatedCost: z.number().nonnegative().optional(),
  estimatedDelayMinutes: z.number().nonnegative().optional(),
  requiresApproval: z.boolean(),
  details: z.record(z.unknown()).optional(),
});
export type ValidatedRecoveryRecommendation = z.infer<typeof RecoveryRecommendationSchema>;

export const AgentExecutionContractSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().min(1),
  input: z.unknown(),
  output: z.unknown().optional(),
  executionStatus: AgentRunStatusSchema,
  confidence: ConfidenceSchema.optional(),
  executionDuration: z.number().nonnegative(),
  timestamp: z.string().datetime(),
  error: AgentErrorSchema.optional(),
}).superRefine((value, ctx) => {
  if (value.executionStatus === 'COMPLETED' && value.output === undefined) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['output'], message: 'Completed executions require output.' });
  }
  if (['FAILED', 'TIMEOUT', 'CANCELLED'].includes(value.executionStatus) && !value.error) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['error'], message: 'Failed executions require an error.' });
  }
});
export type ValidatedAgentExecutionContract = z.infer<typeof AgentExecutionContractSchema>;

export const AgentRunSchema = z.object({
  id: z.string(),
  tripId: z.string(),
  agentType: AgentTypeSchema,
  input: z.unknown(),
  output: z.unknown(),
  startedAt: z.date(),
  completedAt: z.date().optional(),
  durationMs: z.number().nonnegative().optional(),
  status: AgentRunStatusSchema,
  error: z.string().optional(),
});
export type ValidatedAgentRun = z.infer<typeof AgentRunSchema>;
