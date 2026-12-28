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
const TOKEN_KEY = 'atc_customer_token';
const USER_KEY = 'atc_customer_user';

export interface CustomerUser {
  id: string;
  email: string;
  name: string;
  role: 'TRAVELLER' | 'CUSTOMER';
  phone?: string | null;
  emailVerified?: boolean;
}

export function getCustomerToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getStoredCustomer(): CustomerUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as CustomerUser) : null;
  } catch {
    return null;
  }
}

export function setCustomerSession(token: string, user: CustomerUser): void {
  try {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearCustomerSession(): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.clear();
  } catch {
    // ignore storage errors
  }
}

function getCustomerCsrfCookie(): string | null {
  try {
    const match =
      document.cookie.match(/(?:^|;\s*)atc_customer_csrf=([^;]+)/) ||
      document.cookie.match(/(?:^|;\s*)atc_csrf=([^;]+)/);
    return match ? decodeURIComponent(match[1]!) : null;
  } catch {
    return null;
  }
}

async function fetchCustomerApi<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getCustomerToken();
  const csrf = getCustomerCsrfCookie();
  const headers: Record<string, string> = {
    'X-ATC-Portal': 'customer',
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
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || err.message || `Request failed (${res.status})`);
  }
  const json = await res.json();
  if (json && typeof json === 'object' && 'success' in json && 'data' in json) {
    return json.data as T;
  }
  return json as T;
}

export interface FlightOffer {
  id: string;
  flightNumber: string;
  airline: string;
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  stops: number;
  cabinClass: string;
  baggage: string;
  price: number;
  currency: string;
  expiresAt: number;
  availableUnits: number;
  sandboxMode: boolean;
  source: string;
}

export interface CustomerBookingRecord {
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
}

export interface CustomerFlightLeg {
  id: string;
  tripId: string;
  flightNumber: string;
  airline: string | null;
  departureAirport: string;
  arrivalAirport: string;
  scheduledDeparture: number;
  scheduledArrival: number;
  status: string | null;
  delayMinutes: number | null;
  delayReason?: string | null;
  gate?: string | null;
  terminal?: string | null;
}

export interface CustomerHotel {
  id: string;
  tripId: string;
  hotelName: string;
  address: string | null;
  checkIn: number;
  checkOut: number;
  confirmationNumber: string | null;
  roomType: string | null;
}

export interface CustomerMeeting {
  id: string;
  tripId: string;
  title: string;
  location: string | null;
  scheduledStart: number;
  scheduledEnd: number;
  importance: string;
}

export interface CustomerRide {
  id: string;
  tripId: string;
  type: string;
  pickupLocation: string;
  dropoffLocation: string;
  scheduledPickup: number;
  provider: string | null;
  status: string | null;
  estimatedFare: number | null;
}

export interface CustomerTrip {
  id: string;
  title: string;
  description: string | null;
  status: string;
  startDate: number | null;
  endDate: number | null;
  flightLegs?: CustomerFlightLeg[];
  hotelReservations?: CustomerHotel[];
  meetings?: CustomerMeeting[];
  transportation?: CustomerRide[];
  bookings?: CustomerBookingRecord[];
}

export interface CustomerDashboardData {
  emptyState: boolean;
  profile: { id: string; name: string; email: string; role: string; phone: string | null };
  upcomingTrip: CustomerTrip | null;
  upcomingFlight: CustomerFlightLeg | null;
  weather: { temperature?: number; condition?: string; city?: string; airport?: string } | null;
  trips: CustomerTrip[];
  flights: CustomerFlightLeg[];
  bookings: CustomerBookingRecord[];
  hotels: CustomerHotel[];
  meetings: CustomerMeeting[];
  rides: CustomerRide[];
  notifications: Array<{
    id: string;
    tripId: string;
    subject: string | null;
    body: string;
    status: string;
    isRead: number;
    createdAt: number | null;
  }>;
  pendingApprovals: Array<{ id: string; tripId: string; status: string; options: string; createdAt: number | null }>;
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
  aiInsights: { headline: string; advice: string; tone: 'CALM' | 'CAUTION' | 'ACTION_NEEDED' };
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
    estimatedCostUsd?: number;
    timeSavedMinutes?: number;
  }>;
  originalFlights: CustomerFlightLeg[];
  affectedMeetings: CustomerMeeting[];
}

export const customerPortalApi = {
  // Public Flight Search (No PII exposed, Duffel test-mode / sandbox inventory)
  publicSearchFlights: (params: {
    origin?: string;
    destination?: string;
    departureDate?: string;
    cabin?: string;
    tripType?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params.origin) qs.set('origin', params.origin);
    if (params.destination) qs.set('destination', params.destination);
    if (params.departureDate) qs.set('departureDate', params.departureDate);
    if (params.cabin) qs.set('cabin', params.cabin);
    if (params.tripType) qs.set('tripType', params.tripType);
    return fetchCustomerApi<{ sandboxOnly: boolean; tripType: string; results: FlightOffer[] }>(
      `/customer/public/flights/search?${qs.toString()}`
    );
  },

  // Customer Portal Auth (/api/auth/customer/*)
  login: async (email: string, password: string, rememberMe = false) => {
    const res = await fetchCustomerApi<{ token: string; expiresAt: number; user: CustomerUser }>(
      '/auth/customer/login',
      { method: 'POST', body: JSON.stringify({ email, password, rememberMe }) }
    );
    setCustomerSession(res.token, res.user);
    return res;
  },
  register: async (payload: {
    fullName: string;
    email: string;
    mobile?: string;
    password: string;
    confirmPassword: string;
    acceptTerms: boolean;
  }) => {
    const res = await fetchCustomerApi<{
      message: string;
      token: string;
      user: CustomerUser;
      verificationToken?: string;
    }>('/auth/customer/register', { method: 'POST', body: JSON.stringify(payload) });
    if (res.token && res.user) setCustomerSession(res.token, res.user);
    return res;
  },
  verifyEmail: (token: string) =>
    fetchCustomerApi<{ message: string; email: string }>('/auth/customer/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),
  getMe: () => fetchCustomerApi<CustomerUser>('/auth/customer/me'),
  logout: async () => {
    try {
      await fetchCustomerApi<{ message: string }>('/auth/customer/logout', { method: 'POST', body: '{}' });
    } catch {
      // ignore offline logout error
    } finally {
      clearCustomerSession();
    }
  },
  forgotPassword: (email: string) =>
    fetchCustomerApi<{ message: string; resetToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { token: string; newPassword: string; confirmPassword: string }) =>
    fetchCustomerApi<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
    fetchCustomerApi<{ message: string; token: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProfile: (payload: { firstName?: string; lastName?: string; phone?: string }) =>
    fetchCustomerApi<CustomerUser>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Customer Portal Domain APIs (/api/customer/*)
  getDashboard: () => fetchCustomerApi<CustomerDashboardData>('/customer/dashboard'),
  getTrips: () => fetchCustomerApi<CustomerTrip[]>('/customer/trips'),
  getTrip: (id: string) => fetchCustomerApi<CustomerTrip>(`/customer/trips/${id}`),
  createTrip: (payload: Record<string, unknown>) =>
    fetchCustomerApi<{ trip: CustomerTrip; flightLeg: CustomerFlightLeg; booking: CustomerBookingRecord }>(
      '/customer/trips',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getFlights: () => fetchCustomerApi<CustomerFlightLeg[]>('/customer/flights'),
  refreshFlight: (legId: string) =>
    fetchCustomerApi<{ leg: CustomerFlightLeg; liveStatus: unknown }>(`/customer/flights/${legId}/refresh`, {
      method: 'POST',
      body: '{}',
    }),
  getBookings: () => fetchCustomerApi<CustomerBookingRecord[]>('/customer/bookings'),
  bookFlightSandbox: (payload: Record<string, unknown>) =>
    fetchCustomerApi<{
      sandboxOnly: boolean;
      providerReadbackVerified: boolean;
      trip: CustomerTrip;
      flightLeg: CustomerFlightLeg;
      booking: CustomerBookingRecord;
    }>('/customer/bookings/book', { method: 'POST', body: JSON.stringify(payload) }),
  cancelBooking: (id: string) =>
    fetchCustomerApi<CustomerBookingRecord>(`/customer/bookings/${id}/cancel`, { method: 'POST', body: '{}' }),
  getHotels: () => fetchCustomerApi<CustomerHotel[]>('/customer/hotels'),
  createHotel: (payload: Record<string, unknown>) =>
    fetchCustomerApi<CustomerHotel>('/customer/hotels', { method: 'POST', body: JSON.stringify(payload) }),
  getMeetings: () => fetchCustomerApi<CustomerMeeting[]>('/customer/meetings'),
  createMeeting: (payload: Record<string, unknown>) =>
    fetchCustomerApi<CustomerMeeting>('/customer/meetings', { method: 'POST', body: JSON.stringify(payload) }),
  getRides: () => fetchCustomerApi<CustomerRide[]>('/customer/rides'),
  createRide: (payload: Record<string, unknown>) =>
    fetchCustomerApi<CustomerRide>('/customer/rides', { method: 'POST', body: JSON.stringify(payload) }),
  getApprovals: () => fetchCustomerApi<CustomerApprovalRecord[]>('/customer/approvals'),
  respondApproval: (
    planId: string,
    payload: { decision: 'APPROVE' | 'REJECT' | 'MODIFY'; selectedOptionIndex?: number; reason?: string }
  ) =>
    fetchCustomerApi<{ planId: string; status: string }>(`/customer/approvals/${planId}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getNotifications: () => fetchCustomerApi<CustomerDashboardData['notifications']>('/customer/notifications'),
  markNotificationRead: (id: string) =>
    fetchCustomerApi<unknown>(`/customer/notifications/${id}/read`, { method: 'PATCH', body: '{}' }),
  getExpenses: () =>
    fetchCustomerApi<{
      bookings: CustomerBookingRecord[];
      recoveryExpenses: Array<{
        id: string;
        tripId: string;
        category: string;
        normalizedUsd: number;
        costType: string;
        description: string;
      }>;
    }>('/customer/expenses'),
  getPreferences: () =>
    fetchCustomerApi<{ automationMode: 'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED'; preferences: Record<string, unknown> }>(
      '/customer/preferences'
    ),
  updatePreferences: (payload: { automationMode: 'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED'; preferences?: Record<string, unknown> }) =>
    fetchCustomerApi<{ automationMode: 'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED' }>('/customer/preferences', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getAssistantHistory: () =>
    fetchCustomerApi<
      Array<{ id: string; tripId: string | null; role: string; message: string; metadataJson?: string | null; createdAt: number | null }>
    >('/customer/assistant'),
  askAssistant: (message: string, tripId?: string) =>
    fetchCustomerApi<{
      id: string;
      role: string;
      message: string;
      recommendedPlan?: { planId: string; status: string; title: string; estimatedCostUsd: number; timeSavedMinutes: number } | null;
      createdAt: number | null;
    }>('/customer/assistant', { method: 'POST', body: JSON.stringify({ message, tripId }) }),
};
