function normalizeOrigin(url?: string): string {
  if (!url) return '';
  let cleaned = url.trim();
  while (cleaned.endsWith('/')) cleaned = cleaned.slice(0, -1);
  if (cleaned.endsWith('/api')) cleaned = cleaned.slice(0, -4);
  return cleaned;
}

export const BACKEND_ORIGIN = normalizeOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined);
const BASE_URL = BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/api` : '/api';
export const SSE_URL = BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/sse` : '/sse';
const TOKEN_KEY = 'atc_admin_token';
const USER_KEY = 'atc_admin_user';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'CUSTOMER' | 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'TRAVELLER' | 'VIEWER';
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: AuthUser): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('atc_customer_') || key.startsWith('atc_cache_'))) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
    sessionStorage.clear();
  } catch {
    // ignore storage errors
  }
}

function getCsrfCookie(): string | null {
  try {
    const match =
      document.cookie.match(/(?:^|;\s*)atc_admin_csrf=([^;]+)/) ||
      document.cookie.match(/(?:^|;\s*)atc_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]!) : null;
  } catch {
    return null;
  }
}

async function fetchApi<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const csrf = getCsrfCookie();
  const headers: Record<string, string> = {
    'X-ATC-Portal': 'admin',
    ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    ...((options?.headers as Record<string, string>) || {}),
  };

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        `Cannot reach ATC Backend at ${BACKEND_ORIGIN || 'http://localhost:3000'}. Verify ATC-Backend is running and retry.`
      );
    }
    throw err;
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.error || err.message || `API Error ${res.status}`);
  }
  const json = await res.json();
  if (json && typeof json === 'object' && 'success' in json && 'data' in json) {
    return json.data as T;
  }
  return json as T;
}

// ── Types matching server responses ──────────────────────────────────────────

export interface ApiTraveller {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  preferences: string | null;
  updatedAt: number;
}

export interface ApiFlightLeg {
  id: string;
  tripId: string;
  flightNumber: string;
  airline: string;
  departureAirport: string;
  arrivalAirport: string;
  scheduledDeparture: number;
  scheduledArrival: number;
  actualDeparture: number | null;
  actualArrival: number | null;
  status: string;
  delayMinutes: number;
  delayReason: string | null;
  gate: string | null;
  terminal: string | null;
  equipment: string | null;
  legOrder: number;
  isConnection: number;
  updatedAt: number;
}

export interface ApiAttendee {
  id: string;
  meetingId: string;
  name: string;
  email: string;
  role: string | null;
  title: string | null;
  isExecutive: number;
}

export interface ApiMeeting {
  id: string;
  tripId: string;
  title: string;
  description: string | null;
  location: string;
  scheduledStart: number;
  scheduledEnd: number;
  importance: string;
  flexibility: string | null;
  tags: string | null;
  updatedAt: number;
  attendees?: ApiAttendee[];
}

export interface ApiHotel {
  id: string;
  tripId: string;
  hotelName: string;
  address: string;
  checkIn: number;
  checkOut: number;
  confirmationNumber: string | null;
  roomType: string | null;
  guestName: string | null;
  lateCheckInAllowed?: number;
}

export interface ApiTrip {
  id: string;
  travellerId: string;
  title: string;
  description: string | null;
  status: string;
  startDate: number | null;
  endDate: number | null;
  updatedAt: number;
  traveller?: ApiTraveller;
  flightLegs?: ApiFlightLeg[];
  meetings?: ApiMeeting[];
  hotelReservations?: ApiHotel[];
  transportation?: Array<{
    id: string;
    type: string;
    pickupLocation: string;
    dropoffLocation: string;
    provider: string | null;
    status: string | null;
    eta: number | null;
    estimatedFare: number | null;
  }>;
}

export interface ApiDecisionRecord {
  id: string;
  tripId: string;
  action: string;
  pArriveByDeadline: number | null;
  meetingWeight: number | null;
  delayMinutes: number | null;
  riskMultiplier: number | null;
  pMakeNextLeg: number | null;
  rationale: string;
  createdAt: number;
}

export interface ApiLedgerEntry {
  id: string;
  tripId: string;
  sequenceNumber: number;
  decisionId: string | null;
  timestamp: number;
  agentInputs: string | null;
  agentOutputs: string | null;
  probabilityEstimates: string | null;
  rationale: string | null;
  approvalStatus: string;
  executionStatus: string;
}

export interface ApiAgentRun {
  id: string;
  tripId: string;
  agentType: string;
  input: string | null;
  output: string | null;
  completedAt: number | null;
  durationMs: number | null;
  status: string;
}

export interface ApiOrchestrationResult {
  tripId: string;
  policy: string;
  status: string;
  decision: {
    id: string;
    action: string;
    pArriveByDeadline: number;
    meetingWeight: number;
    delayMinutes: number;
    riskMultiplier: number;
    pMakeNextLeg: number | null;
    rationale: string;
  };
  actions: unknown[];
  agents: {
    time: { pArriveByDeadline: number; medianArrival?: string; rationale: string } | null;
    risk: { riskMultiplier: number; riskFactors?: string[]; rationale?: string } | null;
    impact: { meetingWeight: number; rationale: string } | null;
    connection: { pMakeNextLeg: number; recommendation: string; rationale?: string } | null;
  };
  execution: unknown;
  durationMs: number;
}

export interface ApiRecoveryOption {
  id: string;
  type: string;
  description: string;
  costDelta?: string;
  pArriveOnTime?: number;
  estimatedArrivalDeltaMin?: number;
  requiredQuorum?: number;
}

export interface ApiApprovalVote {
  id: string;
  tripId: string;
  recoveryPlanId: string | null;
  response: string | null;
  respondedBy: string | null;
  respondedAt: number | null;
}

export interface ApiApprovalRequest {
  id: string;
  planId: string;
  action: string;
  status: 'PROPOSED' | 'APPROVED' | 'REJECTED' | string;
  options: ApiRecoveryOption[];
  selectedOption: ApiRecoveryOption | null;
  requiredQuorum: number;
  approvedVotes?: number;
  totalVoters: number;
  votes?: ApiApprovalVote[];
}

export interface ApiOrchestrationState {
  tripId: string;
  latestDecision: ApiDecisionRecord | null;
  ledgerEntries: ApiLedgerEntry[];
  agentRuns: ApiAgentRun[];
  recoveryPlans: Array<{ id: string; status: string; options: string; selectedOption: string | null; approvedBy: string | null; approvedAt: number | null }>;
  approvalRequests?: ApiApprovalRequest[];
  approvalHistory?: ApiApprovalVote[];
}

export interface ApiApprovalResult {
  approvalId: string;
  response: 'APPROVED' | 'REJECTED';
  respondedBy: string;
  role: string;
  recoveryPlanId: string;
  planStatus: string;
  quorum: { approvedVotes: number; requiredQuorum: number; quorumMet: boolean };
  execution: { status: string; message: string };
}

export interface ApiNotificationItem {
  id: string;
  tripId: string;
  type: string;
  channel: string;
  recipient: string;
  subject: string | null;
  body: string;
  status: string;
  sentAt: number | null;
  response: string | null;
  respondedAt: number | null;
  createdAt: number | null;
}

export interface ApiAlternativeFlight {
  id: string;
  provider: string;
  dryRun: boolean;
  flightNumber: string;
  airline: string;
  route: string;
  departureTime: string;
  arrivalTime: string;
  costDeltaUsd: number;
  pArriveOnTime: number;
  cabin: string;
  recommended: boolean;
  rationale: string;
}

export interface ApiVerificationResult {
  id: string;
  tripId: string;
  verifierType: string;
  category?: string;
  detailsText?: string;
  passed: boolean | number;
  details: string | null;
  createdAt: number | null;
}

export interface ApiHealthResponse {
  status: string;
  uptime: number;
  timestamp: string;
  database: string;
  tripCount?: number;
  version: string;
}

export interface ApiModelStatus {
  model: string;
  server_available: boolean;
  model_available: boolean;
  inference_ready: boolean;
  error: string | null;
  last_checked: number | null;
}

// ── API client ───────────────────────────────────────────────────────────────

export const api = {
  // Auth (Admin Portal Scoped)
  login: async (email: string, password: string, rememberMe = false) => {
    const res = await fetchApi<{ token: string; expiresAt: number; user: AuthUser }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, rememberMe }),
    });
    setAuthSession(res.token, res.user);
    return res;
  },
  registerUser: (payload: {
    fullName: string;
    email: string;
    password: string;
    confirmPassword: string;
    role?: AuthUser['role'];
  }) =>
    fetchApi<{ message: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  forgotPassword: (email: string) =>
    fetchApi<{ message: string; resetToken?: string; note?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { token: string; newPassword: string; confirmPassword: string }) =>
    fetchApi<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  changePassword: async (payload: { currentPassword: string; newPassword: string; confirmPassword: string }) => {
    const res = await fetchApi<{ message: string; token: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const stored = getStoredUser();
    if (stored && res.token) {
      setAuthSession(res.token, stored);
    }
    return res;
  },
  getMe: () => fetchApi<AuthUser & { exp?: number }>('/auth/admin/me'),
  getSetupStatus: () => fetchApi<{ needsInitialAdmin: boolean }>('/auth/admin/setup-status'),
  bootstrapAdmin: async (payload: { fullName: string; email: string; password: string }) => {
    const res = await fetchApi<{ message: string; token: string; user: AuthUser }>('/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token && res.user) setAuthSession(res.token, res.user);
    return res;
  },
  getActors: () => fetchApi<Array<{ id: string; email: string; name: string; role: string }>>('/auth/admin/actors'),
  updateProfile: (payload: { firstName?: string; lastName?: string; phone?: string }) =>
    fetchApi<AuthUser & { phone?: string }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  logout: async () => {
    try {
      await fetchApi<{ message: string }>('/auth/admin/logout', { method: 'POST', body: '{}' });
    } catch {
      // ignore network error while logging out locally
    } finally {
      clearAuthSession();
    }
  },

  // Travellers
  createTraveller: (data: Record<string, unknown>) =>
    fetchApi<ApiTraveller>('/travellers', { method: 'POST', body: JSON.stringify(data) }),
  getTravellers: () => fetchApi<ApiTraveller[]>('/travellers'),
  getTraveller: (id: string) => fetchApi<ApiTraveller>(`/travellers/${id}`),

  // Trips
  createTrip: (data: Record<string, unknown>) =>
    fetchApi<ApiTrip>('/trips', { method: 'POST', body: JSON.stringify(data) }),
  getTrips: () => fetchApi<ApiTrip[]>('/trips'),
  getTrip: (id: string) => fetchApi<ApiTrip>(`/trips/${id}`),
  updateTripStatus: (id: string, status: string) =>
    fetchApi<{ id: string; status: string }>(`/trips/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  getTripEvents: (id: string) => fetchApi<Array<{ id: string; type: string; data: string; timestamp: number }>>(`/trips/${id}/events`),
  getTripDecisions: (id: string) => fetchApi<ApiDecisionRecord[]>(`/trips/${id}/decisions`),
  updateTripLocation: (
    id: string,
    payload: { latitude: number; longitude: number; accuracyMeters?: number; speedKmh?: number; heading?: number; source?: 'BROWSER_GPS' | 'MANUAL' }
  ) =>
    fetchApi<{
      tripId: string;
      latitude: number;
      longitude: number;
      accuracyMeters?: number;
      speedKmh?: number;
      source: string;
      updatedAt: number;
      weather?: { source: string; weather: { temperature: number; condition: string; windSpeed: number; humidity: number } };
      routeToDestination?: { source: string; route: { name: string; durationMinutes: number; distanceKm: number; congestionLevel: string } | null };
    }>(`/trips/${id}/location`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getTripLocation: (id: string) =>
    fetchApi<{
      tripId: string;
      latitude: number;
      longitude: number;
      accuracyMeters?: number;
      speedKmh?: number;
      source: string;
      updatedAt: number;
      weather?: { source: string; weather: { temperature: number; condition: string; windSpeed: number; humidity: number } };
      routeToDestination?: { source: string; route: { name: string; durationMinutes: number; distanceKm: number; congestionLevel: string } | null };
    } | null>(`/trips/${id}/location`),

  // Flights
  createFlightLeg: (data: Record<string, unknown>) =>
    fetchApi<ApiFlightLeg>('/flight-legs', { method: 'POST', body: JSON.stringify(data) }),
  getFlightLegs: (tripId?: string) =>
    fetchApi<ApiFlightLeg[]>(tripId ? `/flight-legs?tripId=${tripId}` : '/flight-legs'),
  updateFlightDelay: (id: string, delayMinutes: number, delayReason?: string) =>
    fetchApi<ApiFlightLeg>(`/flight-legs/${id}/delay`, {
      method: 'PATCH',
      body: JSON.stringify({ delayMinutes, delayReason }),
    }),

  // Meetings
  createMeeting: (data: Record<string, unknown>) =>
    fetchApi<ApiMeeting>('/meetings', { method: 'POST', body: JSON.stringify(data) }),
  getMeetings: (tripId?: string) =>
    fetchApi<ApiMeeting[]>(tripId ? `/meetings?tripId=${tripId}` : '/meetings'),

  // Hotels
  createHotel: (data: Record<string, unknown>) =>
    fetchApi<ApiHotel>('/hotels', { method: 'POST', body: JSON.stringify(data) }),
  getHotels: (tripId?: string) =>
    fetchApi<ApiHotel[]>(tripId ? `/hotels?tripId=${tripId}` : '/hotels'),

  // Orchestration
  runOrchestration: (tripId: string) =>
    fetchApi<ApiOrchestrationResult>(`/orchestrate/${tripId}`, { method: 'POST', body: '{}' }),
  getOrchestrationState: (tripId: string) =>
    fetchApi<ApiOrchestrationState>(`/orchestrate/${tripId}`),
  submitApproval: (
    tripId: string,
    data: { response: 'APPROVED' | 'REJECTED'; respondedBy?: string; recoveryPlanId: string; selectedOptionId?: string; requiredQuorum?: number }
  ) =>
    fetchApi<ApiApprovalResult>(`/orchestrate/approve/${tripId}`, { method: 'POST', body: JSON.stringify(data) }),
  getApprovals: (tripId: string) =>
    fetchApi<{ tripId: string; plans: unknown[]; approvalHistory: ApiApprovalVote[]; actions: unknown[] }>(`/orchestrate/approvals/${tripId}`),

  // Notifications
  getNotifications: (tripId?: string) =>
    fetchApi<ApiNotificationItem[]>(tripId ? `/notifications?tripId=${tripId}` : '/notifications'),
  getNotificationProviders: () =>
    fetchApi<{ dryRunMode: boolean; channels: Record<string, { mode: string; configured: boolean; provider?: string; detail?: string }>; telemetryApis: Record<string, { liveEnabled: boolean; configured: boolean; provider: string }> }>('/notifications/providers'),
  composeNotification: (data: { tripId: string; channel?: string; audience?: string; recipientOverride?: string; delayMinutes?: number; recoveryRecommendation?: string }) =>
    fetchApi<{
      notification: ApiNotificationItem;
      delivery: { channel: string; delivered: boolean; deliveryMode: string; provider: string; externalMessageId?: string; httpStatus?: number; detail: string };
      generator: string;
      mlFallbackReason: string | null;
      reward: { correctness: number; tone: number; concise: number; combined: number; wordCount: number };
    }>('/notifications/compose', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  sendDirectNotification: (data: { tripId: string; channel: 'IN_APP' | 'SMS' | 'SLACK' | 'EMAIL'; recipient: string; subject?: string; body: string }) =>
    fetchApi<ApiNotificationItem>('/notifications', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  respondNotification: (id: string, response: 'CONFIRM_LATE' | 'ASK_LATER' | 'ALL_GOOD') =>
    fetchApi<ApiNotificationItem>(`/notifications/${id}/respond`, { method: 'POST', body: JSON.stringify({ response }) }),

  // Integrations (Live HTTP)
  getIntegrationsStatus: () =>
    fetchApi<{ dryRunMode: boolean; channels: Record<string, unknown>; telemetryApis: Record<string, { liveEnabled: boolean; configured: boolean; provider: string }> }>('/integrations/status'),
  getLiveWeather: (lat = 40.6413, lon = -73.7781) =>
    fetchApi<{ source: string; weather: { temperature: number; condition: string; visibility: number; humidity: number; windSpeed: number } }>(`/integrations/weather?lat=${lat}&lon=${lon}`),

  // Recovery & Operations
  getRecoveryAlternatives: (tripId: string) =>
    fetchApi<{ tripId: string; origin: string; destination: string; alternatives: ApiAlternativeFlight[] }>(`/recovery/alternatives/${tripId}`),
  calendarNegotiate: (data: { tripId: string; meetingId: string; shiftMinutes: number; message?: string }) =>
    fetchApi<{ meetingId: string; dryRun: boolean; proposedStart: string; notificationId: string }>('/recovery/calendar-negotiate', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  hotelModify: (data: { tripId: string; hotelId: string; lateCheckInAllowed: boolean; specialRequests?: string }) =>
    fetchApi<{ hotel: ApiHotel; dryRun: boolean }>('/recovery/hotel-modify', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  rideHail: (data: { tripId: string; pickupLocation: string; dropoffLocation: string; provider?: string }) =>
    fetchApi<{ transportation: { id: string; eta: number; estimatedFare: number; status: string }; dryRun: boolean }>('/recovery/ride-hail', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Verifications
  getVerifications: (tripId: string) => fetchApi<ApiVerificationResult[]>(`/verifications/${tripId}`),
  runVerifications: (tripId: string) =>
    fetchApi<{ tripId: string; total: number; passedCount: number; failedCount: number; results: ApiVerificationResult[] }>(`/verifications/run/${tripId}`, {
      method: 'POST',
      body: '{}',
    }),

  // ML
  predictArrival: (payload: { estimated_arrival_minutes_from_now: number; deadline_minutes_from_now: number; delay_minutes: number; is_domestic: boolean }) =>
    fetchApi<{ model: string; p_arrive_by_deadline: number; p10_minutes: number; p50_minutes: number; p90_minutes: number }>('/ml/predict-arrival', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  predictRisk: (payload: { delay_minutes: number; weather_severity: number; congestion_score: number; hour_of_day: number }) =>
    fetchApi<{ model: string; risk_multiplier: number; factors: string[] }>('/ml/predict-risk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  predictConnection: (payload: { buffer_minutes: number; delay_minutes: number; terminal_transfer_minutes?: number; boarding_cutoff_minutes?: number; requires_immigration?: boolean }) =>
    fetchApi<{ model: string; p_make_next_leg: number; required_buffer_minutes: number; recommendation: string }>('/ml/predict-connection', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  evaluateModel: (payload: { predictions: number[]; targets: number[]; baseline_predictions?: number[] }) =>
    fetchApi<{ brier_score: number; calibration_error: number; samples: number; baseline_brier_score?: number; brier_improvement_percent?: number }>('/ml/evaluate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMlModels: () =>
    fetchApi<{
      data_origin: string;
      split_strategy: string;
      train_rows: number;
      test_rows: number;
      disruption_base_rate_test: number;
      selected_best_classifier: string;
      classifiers: Array<{
        model: string;
        accuracy: number;
        precision: number;
        recall: number;
        f1: number;
        roc_auc: number;
        brier_score: number;
        ece: number;
      }>;
      regression: {
        gradient_boosting_regressor: { mae_minutes: number; rmse_minutes: number };
        mean_baseline: { mae_minutes: number; rmse_minutes: number };
      };
    }>('/ml/models'),
  predictDisruption: (payload: {
    airline?: string;
    origin?: string;
    day_of_week?: number;
    scheduled_hour?: number;
    weather_severity?: number;
    airport_congestion?: number;
    historical_delay_rate?: number;
    connection_buffer_min?: number;
  }) =>
    fetchApi<{
      disruption_probability: number;
      expected_delay_minutes: number;
      risk_tier: string;
      selected_model: string;
      per_model_probabilities: Record<string, number>;
      model_source: string;
      data_origin: string;
    }>('/ml/predict-disruption', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Operational Analytics (Live SQLite DB + Agent 8)
  getAnalyticsOverview: () =>
    fetchApi<{
      dataOrigin: string;
      generatedAt: number;
      totals: { trips: number; flights: number; decisions: number; notificationsSent: number; notificationsTotal: number };
      agentIntelligence: {
        totalFlights: number;
        disruptedFlights: number;
        disruptionRate: number;
        averageDelayMinutes: number;
        p95DelayMinutes: number;
        topDelayedAirline: string | null;
        topDisruptedAirport: string | null;
        policyBreakdown: Record<string, number>;
        insights: string[];
      };
      delayBuckets: Array<{ label: string; count: number }>;
      airlineComparison: Array<{ airline: string; flights: number; delayedFlights: number; avgDelayMinutes: number }>;
      airportDisruptions: Array<{ airport: string; departures: number; disrupted: number; avgDelayMinutes: number }>;
      recoveryStats: { totalPlans: number; approved: number; executed: number; rejected: number; proposed: number };
      verifierStats: { totalChecks: number; passed: number; failed: number };
    }>('/analytics/overview'),

  // Events & Poller
  getEvents: (tripId?: string) =>
    fetchApi<Array<{ id: string; tripId: string; type: string; data: string; timestamp: number }>>(tripId ? `/events?tripId=${tripId}` : '/events'),
  createEvent: (data: Record<string, unknown>) =>
    fetchApi<unknown>('/events', { method: 'POST', body: JSON.stringify(data) }),
  startPoller: (tripId: string) =>
    fetchApi<unknown>(`/events/poller/start/${tripId}`, { method: 'POST', body: '{}' }),
  stopPoller: (tripId: string) =>
    fetchApi<unknown>(`/events/poller/stop/${tripId}`, { method: 'POST', body: '{}' }),
  getPollerStatus: () => fetchApi<{ activePollers: string[]; count: number }>('/events/poller/status'),

  // System
  getHealth: () => fetchApi<ApiHealthResponse>('/health'),
  getConfig: () => fetchApi<Record<string, unknown>>('/config'),
  getModelStatus: () => fetchApi<ApiModelStatus>('/ml/status'),

  // Hybrid Human-in-the-Loop + Automated Workflow
  getWorkflowMode: () =>
    fetchApi<{
      current: { id: string; mode: 'HUMAN_CONTROLLED' | 'FULLY_AUTOMATED'; changedBy: string; changedByRole: string; reason: string; changedAt: number };
      history: Array<{ id: string; mode: string; previousMode: string | null; changedBy: string; changedByRole: string; reason: string; changedAt: number }>;
    }>('/workflow/mode'),
  switchWorkflowMode: (payload: { mode: 'HUMAN_CONTROLLED' | 'FULLY_AUTOMATED'; reason: string }) =>
    fetchApi<{ id: string; mode: string; reason: string; changedBy: string; changedAt: number }>('/workflow/mode', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getWorkflowPolicies: () =>
    fetchApi<Array<{
      id: string;
      name: string;
      description: string | null;
      severityThreshold: string;
      maxFinancialImpactUsd: number;
      spendingLimitUsd: number;
      minConnectionProbability: number;
      minTimeRemainingMin: number;
      minAiConfidence: number;
      requireHumanForPaid: number;
      defaultRoute: string;
      priority: number;
      enabled: number;
    }>>('/workflow/policies'),
  updateWorkflowPolicy: (id: string, payload: Record<string, unknown>) =>
    fetchApi<unknown>(`/workflow/policies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  runHybridWorkflow: (payload: {
    tripId: string;
    modeOverride?: 'HUMAN_CONTROLLED' | 'FULLY_AUTOMATED';
    delayMinutesOverride?: number;
    preferredInventoryId?: string;
    requestedActionType?: string;
    idempotencyKey?: string;
  }) =>
    fetchApi<{
      workflow: {
        id: string;
        tripId: string;
        mode: string;
        routingDecision: string;
        status: string;
        disruptionSeverity: string;
        recoveryCostUsd: number;
        aiConfidence: number;
        explanation: string | null;
        recoveryPlanId: string | null;
      };
      options: Array<{ id: string; inventoryId?: string; type: string; description: string; costUsd: number; provider: string }>;
      executionRecord: { id: string; status: string; providerRef: string | null } | null;
    }>('/workflow/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getWorkflowInstances: (tripId?: string) =>
    fetchApi<Array<{
      id: string;
      tripId: string;
      mode: string;
      routingDecision: string;
      status: string;
      disruptionSeverity: string;
      financialImpactUsd: number;
      recoveryCostUsd: number;
      aiConfidence: number;
      recoveryPlanId: string | null;
      detectedAt: number;
      completedAt: number | null;
      actualProcessingMs: number | null;
      explanation: string | null;
    }>>(tripId ? `/workflow/instances?tripId=${tripId}` : '/workflow/instances'),
  submitWorkflowDecision: (
    instanceId: string,
    payload: {
      decisionType: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES' | 'MODIFY_AI' | 'MANUAL_RECOMMENDATION' | 'ESCALATE';
      selectedOptionId?: string;
      modifiedOption?: { type: string; description: string; costUsd?: number; inventoryId?: string };
      manualRecommendation?: { type: string; description: string; costUsd: number; inventoryId?: string };
      changesRequested?: string;
      rationale: string;
    }
  ) =>
    fetchApi<{ workflow: { id: string; status: string }; humanDecisionId: string; executionRecord: { id: string; status: string } | null }>(
      `/workflow/instances/${instanceId}/decision`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  getWorkflowExecutions: () =>
    fetchApi<Array<{
      id: string;
      workflowInstanceId: string;
      tripId: string;
      mode: string;
      actionType: string;
      provider: string;
      providerRef: string | null;
      status: string;
      costUsd: number;
      currency: string;
      dryRun: number;
      latencyMs: number;
      executedBy: string;
      executedAt: number | null;
    }>>('/workflow/executions'),
  getHumanDecisions: () =>
    fetchApi<Array<{
      id: string;
      workflowInstanceId: string;
      tripId: string;
      decisionType: string;
      actorName: string;
      actorRole: string;
      rationale: string;
      approvedAmountUsd: number | null;
      createdAt: number | null;
    }>>('/workflow/human-decisions'),
  getWorkflowFeedback: () =>
    fetchApi<Array<{
      id: string;
      tripId: string;
      actorName: string;
      actorRole: string;
      feedbackType: string;
      rating: number | null;
      rationale: string;
      validationStatus: string;
      qualityScore: number | null;
      usedInModelVersion: string | null;
      createdAt: number | null;
    }>>('/workflow/feedback'),
  submitWorkflowFeedback: (payload: {
    workflowInstanceId?: string;
    tripId: string;
    feedbackType: 'ACCEPTANCE_RATIONALE' | 'REJECTION_RATIONALE' | 'ANALYSIS_CORRECTION' | 'MODIFICATION' | 'MANUAL_RECOMMENDATION' | 'OPERATIONAL_RULE';
    rating?: number;
    rationale: string;
    humanCorrection?: Record<string, unknown>;
    proposedRule?: Record<string, unknown>;
  }) =>
    fetchApi<unknown>('/workflow/feedback', { method: 'POST', body: JSON.stringify(payload) }),
  validateWorkflowFeedback: (id: string, approved: boolean) =>
    fetchApi<unknown>(`/workflow/feedback/${id}/validate`, { method: 'POST', body: JSON.stringify({ approved }) }),
  runImprovementCycle: (promoteImmediately = false) =>
    fetchApi<{ created: boolean; reason?: string; modelVersion?: { id: string; version: string; status: string } }>('/workflow/improve', {
      method: 'POST',
      body: JSON.stringify({ promoteImmediately }),
    }),
  promoteModelVersion: (id: string) =>
    fetchApi<{ id: string; version: string; status: string }>(`/workflow/models/${id}/promote`, {
      method: 'POST',
      body: '{}',
    }),
  getWorkflowInventory: (tripId?: string, category?: string) => {
    const params = new URLSearchParams();
    if (tripId) params.set('tripId', tripId);
    if (category) params.set('category', category);
    const qs = params.toString();
    return fetchApi<{
      items: Array<{
        id: string;
        category: string;
        provider: string;
        providerRef: string;
        title: string;
        availabilityStatus: string;
        availableUnits: number;
        price: number;
        currency: string;
        cancellationPolicy: string | null;
        holdExpiresAt: number | null;
        lastVerifiedAt: number;
        stale: boolean;
        inventoryLabel: string;
      }>;
      comparisonTimeMs: number;
      availableCount: number;
      expiredCount: number;
    }>(qs ? `/workflow/inventory?${qs}` : '/workflow/inventory');
  },
  revalidateInventory: (id: string) =>
    fetchApi<{ valid: boolean; reason: string }>(`/workflow/inventory/${id}/revalidate`, { method: 'POST', body: '{}' }),
  getInventoryHistory: () =>
    fetchApi<Array<{
      id: string;
      inventoryId: string;
      changeType: string;
      previousStatus: string | null;
      newStatus: string;
      reason: string | null;
      actorId: string | null;
      createdAt: number | null;
    }>>('/workflow/inventory/history'),
  getWorkflowAnalytics: () =>
    fetchApi<{
      activeMode: { id: string; mode: 'HUMAN_CONTROLLED' | 'FULLY_AUTOMATED'; changedBy: string; reason: string; changedAt: number };
      policies: Array<{ id: string; name: string; defaultRoute: string; spendingLimitUsd: number; enabled: number }>;
      modelVersions: Array<{ id: string; version: string; status: string; trainingSamples: number; metricsJson: string; createdAt: number }>;
      baselineInfo: { baselineSource: string; baselinePeriod: string; baselineProcessingMs: number; measuredSampleCount: number };
      operationalProductivity: {
        manualTasksReduced: number;
        automatedTasksCompleted: number;
        humanInterventionFrequency: number;
        workflowCompletionRatePct: number;
        avgTasksHandledPerWorkflow: number;
        staffTimeSavedMinutes: number;
      };
      leadTimeImprovement: {
        detectionToRecommendationMs: number;
        recommendationToDecisionMs: number;
        approvalToExecutionMs: number;
        totalRecoveryCompletionMs: number;
        baselineLeadTimeMs: number;
        actualLeadTimeMs: number;
        timeSavedMs: number;
        leadTimeReductionPct: number;
        productivityImprovementPct: number;
        automationRatePct: number;
      };
      aiPerformance: {
        sampleCount: number;
        arrivalPredictionAccuracy: number;
        connectionPredictionAccuracy: number;
        riskClassificationAccuracy: number;
        brierScore: number;
        recommendationAcceptanceRatePct: number;
        recommendationQuality: number;
        falsePositiveRate: number;
        falseNegativeRate: number;
      };
      automationPerformance: {
        totalWorkflows: number;
        successfulAutomatedWorkflows: number;
        failedAutomatedWorkflows: number;
        humanEscalationFrequency: number;
        averageExecutionLatencyMs: number;
        duplicateExecutionPreventionCount: number;
        recoverySuccessRatePct: number;
      };
      inventoryPerformance: {
        totalItems: number;
        availableItems: number;
        availabilityRatePct: number;
        revalidationSuccessCount: number;
        expiredInventoryDetectedCount: number;
        bookingExecutionSuccessRatePct: number;
      };
      securityPerformance: {
        unauthorizedActionPreventedCount: number;
        failedAuthCount: number;
        totalSecurityEvents: number;
        auditCompletenessPct: number;
      };
      feedbackStats: { total: number; pending: number; validated: number; applied: number; rejected: number };
    }>('/workflow/analytics'),
  getWorkflowSecurity: () =>
    fetchApi<{
      totalSecurityEvents: number;
      blockedAttempts: number;
      unauthorizedPreventionCount: number;
      failedAuthCount: number;
      auditRecordsCount: number;
      auditCompletenessPct: number;
      secretsPosture: Record<string, unknown>;
      recentEvents: Array<{
        id: string;
        eventType: string;
        severity: string;
        actorId: string | null;
        actorRole: string | null;
        endpoint: string;
        blocked: number;
        createdAt: number;
      }>;
    }>('/workflow/security'),
  getWorkflowAudit: () =>
    fetchApi<Array<{
      id: string;
      tripId: string | null;
      workflowInstanceId: string | null;
      entityType: string;
      entityId: string;
      action: string;
      actorId: string;
      actorRole: string | null;
      actorType: string;
      signatureHash: string;
      createdAt: number;
    }>>('/workflow/audit'),

  // Research Evaluation Metrics (CPR, CFS, PLG, NRCD, Three-System Benchmarks & Experiments)
  getResearchOverview: () =>
    fetchApi<{
      metricsSummary: {
        cprPercent: number | null;
        cprEvaluationsCount: number;
        cfsPercent: number | null;
        cfsEvaluationsCount: number;
        avgPlgMinutes: number | null;
        plgEligibleCount: number;
        plgTotalCount: number;
        avgNrcdUsd: number | null;
        avgCostSavingsPct: number | null;
        nrcdEvaluationsCount: number;
      };
      latestExperiment: {
        id: string;
        name: string;
        datasetId: string;
        datasetVersion: string;
        datasetSplit: string;
        trialsPerScenario: number;
        modelVersion: string;
        ruleVersion: string;
        status: string;
        completedAt: number | null;
        summary: {
          scenariosCount: number;
          totalTrialsExecuted: number;
          bySystem: Record<string, {
            systemName: string;
            trialsCount: number;
            cpr: { mean: number; stdDev: number; ci95HalfWidth: number };
            cfsPercent: number;
            cfsFeasibleCount: number;
            plg: { mean: number; eligibleTrials: number };
            totalRecoveryCostUsd: { mean: number; stdDev: number };
            nrcdDeltaUsd: { mean: number };
            costSavingsPct: { mean: number };
          }>;
          statisticalComparison: {
            atcVsSinglePromptLlm: { cprGainPctPoints: number; cfsGainPctPoints: number; costDeltaImprovementUsd: number };
            atcVsStaticRuleBased: { cprGainPctPoints: number; cfsGainPctPoints: number; costDeltaImprovementUsd: number };
          };
        } | null;
      } | null;
      experimentsCount: number;
      scenariosCount: number;
      recentCpr: Array<{ id: string; tripId: string; systemName: string; totalUnaffectedCommitments: number; unaffectedRetained: number; unnecessaryChanges: number; cprPercent: number; evaluatedAt: number }>;
      recentCfs: Array<{ id: string; tripId: string; systemName: string; feasible: number; humanCorrectionRequired: number; hardViolationsCount: number; softViolationsCount: number; totalConstraintsChecked: number; violationsJson: string; evaluatedAt: number }>;
      recentPlg: Array<{ id: string; tripId: string; systemName: string; scenarioType: string; eligibleForPlg: number; ineligibleReason: string | null; holdState: string; plgMinutes: number | null; providerConfirmationRef: string | null; recordedAt: number }>;
      recentNrcd: Array<{ id: string; tripId: string; recoveryEventId: string; atcTotalCostUsd: number; reactiveManualCostUsd: number; netRecoveryCostDeltaUsd: number; costSavingsPct: number | null; breakdownJson: string; evaluatedAt: number }>;
      recentModifications: Array<{ id: string; tripId: string; modificationType: string; reason: string; unnecessaryChangeDetected: number; actorId: string; createdAt: number }>;
      recentExpenses: Array<{ id: string; systemName: string; category: string; originalAmount: number; originalCurrency: string; normalizedUsd: number; costType: string; description: string; createdAt: number }>;
      recentTrials: Array<{ id: string; experimentId: string; scenarioId: string; trialNumber: number; systemName: string; cprPercent: number; cfsFeasible: number; cfsHumanCorrectionRequired: number; plgEligible: number; plgMinutes: number | null; totalRecoveryCostUsd: number; nrcdDeltaUsd: number; costSavingsPct: number | null; latencyMs: number; auditChecksumSha256: string }>;
    }>('/research/overview'),
  getResearchExperiments: () =>
    fetchApi<Array<{ id: string; name: string; datasetId: string; datasetVersion: string; datasetSplit: string; trialsPerScenario: number; status: string; createdAt: number; completedAt: number | null; summary: unknown }>>('/research/experiments'),
  getResearchDatasets: () =>
    fetchApi<{
      datasets: Array<{ id: string; name: string; version: string; split: string; checksumSha256: string; createdAt: number }>;
      scenarios: Array<{ id: string; datasetId: string; datasetSplit: string; name: string; description: string; reactiveManualCostUsd: number }>;
    }>('/research/datasets'),
  runResearchExperiment: (payload: { name?: string; datasetId?: string; trialsPerScenario?: number; seedBase?: number }) =>
    fetchApi<{ experiment: { id: string; name: string; status: string }; summary: unknown }>('/research/experiments/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reproduceResearchExperiment: (id: string) =>
    fetchApi<{ originalExperimentId: string; reproducedExperimentId: string; deterministicMatch: boolean }>(`/research/experiments/${id}/reproduce`, {
      method: 'POST',
      body: '{}',
    }),
};

// ── Customer Portal Isolated API Client (/api/customer) ──────────────────────

export interface CustomerDashboardPayload {
  emptyState: boolean;
  profile: { id: string; name: string; email: string; role: string; phone: string | null };
  upcomingTrip: ApiTrip | null;
  upcomingFlight: ApiFlightLeg | null;
  weather: { temperature?: number; condition?: string; windSpeed?: number; airport?: string; city?: string; visibilityKm?: number } | null;
  trips: ApiTrip[];
  flights: ApiFlightLeg[];
  bookings: Array<{
    id: string;
    tripId: string;
    bookingReference: string;
    bookingType: string;
    provider: string;
    title: string;
    status: string;
    totalAmount: number;
    currency: string;
    detailsJson: string | null;
    createdAt: number | null;
  }>;
  hotels: ApiHotel[];
  meetings: ApiMeeting[];
  rides: Array<{
    id: string;
    tripId: string;
    type: string;
    pickupLocation: string;
    dropoffLocation: string;
    scheduledPickup: number;
    provider: string | null;
    status: string | null;
    estimatedFare: number | null;
  }>;
  notifications: Array<{
    id: string;
    tripId: string;
    type: string;
    channel: string;
    subject: string | null;
    body: string;
    status: string;
    isRead: number;
    createdAt: number | null;
  }>;
  pendingApprovals: Array<{
    id: string;
    tripId: string;
    status: string;
    options: string;
    createdAt: number | null;
  }>;
  disruptions: Array<{
    legId: string;
    tripId: string;
    flightNumber: string;
    route: string;
    status: string | null;
    delayMinutes: number;
    reason: string;
    whatHappened: string;
  }>;
  aiInsights: {
    headline: string;
    advice: string;
    tone: 'CALM' | 'CAUTION' | 'ACTION_NEEDED';
  };
}

export interface CustomerApprovalRecord {
  id: string;
  tripId: string;
  status: string;
  options: string;
  selectedOption: string | null;
  approvedAt: number | null;
  approvedBy: string | null;
  createdAt: number | null;
  parsedOptions: Array<{
    id?: string;
    title?: string;
    description?: string;
    airline?: string;
    flightNumber?: string;
    estimatedCostUsd?: number;
    timeSavedMinutes?: number;
    costDelta?: string;
  }>;
  originalFlights: ApiFlightLeg[];
  affectedMeetings: ApiMeeting[];
}

export const customerApi = {
  getDashboard: () => fetchApi<CustomerDashboardPayload>('/customer/dashboard'),
  getTrips: () => fetchApi<Array<ApiTrip & { bookings?: CustomerDashboardPayload['bookings'] }>>('/customer/trips'),
  getTrip: (id: string) => fetchApi<ApiTrip>(`/customer/trips/${id}`),
  createTrip: (payload: Record<string, unknown>) =>
    fetchApi<{ trip: ApiTrip; flightLeg: ApiFlightLeg; booking: CustomerDashboardPayload['bookings'][number] }>('/customer/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getFlights: () => fetchApi<ApiFlightLeg[]>('/customer/flights'),
  refreshFlight: (legId: string) =>
    fetchApi<{ leg: ApiFlightLeg; liveStatus: unknown }>(`/customer/flights/${legId}/refresh`, {
      method: 'POST',
      body: '{}',
    }),
  searchFlights: (origin?: string, destination?: string) => {
    const qs = new URLSearchParams();
    if (origin) qs.set('origin', origin);
    if (destination) qs.set('destination', destination);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return fetchApi<{ sandboxOnly: boolean; results: Array<{ id: string; provider: string; title: string; description: string | null; origin: string | null; destination: string | null; price: number; currency: string; availableUnits: number }> }>(`/customer/flights/search${suffix}`);
  },
  getBookings: () => fetchApi<CustomerDashboardPayload['bookings']>('/customer/bookings'),
  getHotels: () => fetchApi<ApiHotel[]>('/customer/hotels'),
  createHotel: (payload: Record<string, unknown>) =>
    fetchApi<ApiHotel>('/customer/hotels', { method: 'POST', body: JSON.stringify(payload) }),
  getMeetings: () => fetchApi<ApiMeeting[]>('/customer/meetings'),
  createMeeting: (payload: Record<string, unknown>) =>
    fetchApi<ApiMeeting>('/customer/meetings', { method: 'POST', body: JSON.stringify(payload) }),
  getRides: () => fetchApi<CustomerDashboardPayload['rides']>('/customer/rides'),
  createRide: (payload: Record<string, unknown>) =>
    fetchApi<CustomerDashboardPayload['rides'][number]>('/customer/rides', { method: 'POST', body: JSON.stringify(payload) }),
  getApprovals: () => fetchApi<CustomerApprovalRecord[]>('/customer/approvals'),
  respondApproval: (planId: string, payload: { decision: 'APPROVE' | 'REJECT' | 'MODIFY'; selectedOptionIndex?: number; reason?: string }) =>
    fetchApi<{ planId: string; status: string }>(`/customer/approvals/${planId}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getNotifications: () => fetchApi<CustomerDashboardPayload['notifications']>('/customer/notifications'),
  markNotificationRead: (id: string) =>
    fetchApi<unknown>(`/customer/notifications/${id}/read`, { method: 'PATCH', body: '{}' }),
  getExpenses: () =>
    fetchApi<{
      bookings: CustomerDashboardPayload['bookings'];
      recoveryExpenses: Array<{ id: string; tripId: string; category: string; normalizedUsd: number; costType: string; description: string; createdAt: number }>;
    }>('/customer/expenses'),
  getAssistantHistory: () =>
    fetchApi<Array<{ id: string; tripId: string | null; role: string; message: string; createdAt: number | null }>>('/customer/assistant'),
  askAssistant: (message: string, tripId?: string) =>
    fetchApi<{ id: string; role: string; message: string; createdAt: number | null }>('/customer/assistant', {
      method: 'POST',
      body: JSON.stringify({ message, tripId }),
    }),
};

// ── Admin Portal Isolated API Client (/api/admin) ────────────────────────────

export const adminApi = {
  getOverview: () =>
    fetchApi<{
      counts: {
        totalUsers: number;
        customers: number;
        activeCustomers: number;
        totalTrips: number;
        totalFlights: number;
        upcomingFlights: number;
        confirmedBookings: number;
        delayedFlights: number;
        cancelledFlights: number;
        disruptedFlights: number;
        pendingApprovals: number;
        completedRecoveries: number;
        failedRecoveries: number;
        aiRecommendations: number;
        totalApprovalsRecorded: number;
        totalNotifications: number;
        notificationsDelivered: number;
        totalBookings: number;
      };
      mlStatus?: { online: boolean; status: string };
      apiResponseMs?: number;
    }>('/admin/overview'),
  getCustomers: () =>
    fetchApi<Array<{
      id: string;
      email: string;
      name: string;
      role: string;
      travellerId: string | null;
      phone: string | null;
      tripsCount: number;
      bookingsCount: number;
      createdAt: number | null;
    }>>('/admin/customers'),
  getBookings: () =>
    fetchApi<Array<{
      id: string;
      customerId: string;
      tripId: string;
      bookingReference: string;
      bookingType: string;
      provider: string;
      title: string;
      status: string;
      totalAmount: number;
      currency: string;
      createdAt: number | null;
    }>>('/admin/bookings'),
  getUsers: () =>
    fetchApi<Array<{
      id: string;
      email: string;
      name: string;
      role: string;
      emailVerified: number;
      createdAt: number | null;
    }>>('/admin/users'),
  updateUserRole: (id: string, role: 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'VIEWER' | 'TRAVELLER' | 'CUSTOMER') =>
    fetchApi<{ id: string; email: string; role: string }>(`/admin/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  createUser: (payload: { email: string; password: string; firstName: string; lastName?: string; role: 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'VIEWER' | 'CUSTOMER' }) =>
    fetchApi<AuthUser>('/admin/users', { method: 'POST', body: JSON.stringify(payload) }),
  getAuditLogs: () =>
    fetchApi<{
      auditLogs: Array<{ id: string; action: string; entityType: string; entityId: string; actorId: string; actorRole: string | null; createdAt: number | null }>;
      securityEvents: Array<{ id: string; eventType: string; severity: string; endpoint: string | null; blocked: number; createdAt: number | null }>;
    }>('/admin/audit-logs'),
};
