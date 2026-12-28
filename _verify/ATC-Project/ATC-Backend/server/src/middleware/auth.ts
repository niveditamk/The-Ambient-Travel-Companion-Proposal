import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { sessions, travellers, trips, users } from '../db/schema.js';
import type { DrizzleDB } from '../db/connection.js';

export type UserRole = 'CUSTOMER' | 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'TRAVELLER' | 'VIEWER';
export type PortalScope = 'customer' | 'admin' | 'legacy';

export const ADMIN_PORTAL_ROLES: UserRole[] = ['ADMIN', 'APPROVER', 'OPERATOR', 'VIEWER'];
export const ADMIN_ACTION_ROLES: UserRole[] = ['ADMIN', 'APPROVER', 'OPERATOR'];
export const CUSTOMER_PORTAL_ROLES: UserRole[] = ['CUSTOMER', 'TRAVELLER'];

export function isCustomerRole(role?: string | null): boolean {
  return role === 'CUSTOMER' || role === 'TRAVELLER';
}

export function isAdminRole(role?: string | null): boolean {
  return role === 'ADMIN' || role === 'APPROVER' || role === 'OPERATOR' || role === 'VIEWER';
}

export const SESSION_COOKIE_NAME = 'atc_session';
export const CSRF_COOKIE_NAME = 'atc_csrf';
export const CUSTOMER_SESSION_COOKIE_NAME = 'atc_customer_session';
export const CUSTOMER_CSRF_COOKIE_NAME = 'atc_customer_csrf';
export const ADMIN_SESSION_COOKIE_NAME = 'atc_admin_session';
export const ADMIN_CSRF_COOKIE_NAME = 'atc_admin_csrf';
export const DEFAULT_SESSION_TTL_SECONDS = 12 * 3600;
export const REMEMBER_ME_TTL_SECONDS = 30 * 24 * 3600;

export interface AuthTokenPayload {
  sub: string;
  sid?: string;
  email: string;
  name: string;
  role: UserRole;
  portalScope?: PortalScope;
  exp: number;
}

let ephemeralJwtSecret: string | null = null;

export function getJwtSigningSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 12) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SECURITY CONFIGURATION ERROR: JWT_SECRET environment variable must be configured (min 12 chars) in production.');
  }
  if (configured) return configured;
  if (!ephemeralJwtSecret) {
    ephemeralJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralJwtSecret;
}

function getSecret(): string {
  return getJwtSigningSecret();
}

/** Hash passwords using Node.js scrypt KDF with per-user 16-byte random salt. */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAuthToken(payload: Omit<AuthTokenPayload, 'exp'>, ttlSeconds = DEFAULT_SESSION_TTL_SECONDS): string {
  const fullPayload: AuthTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', getSecret()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function resolveRequestPortalScope(request: FastifyRequest): PortalScope | undefined {
  const hdr = typeof request.headers['x-atc-portal'] === 'string' ? request.headers['x-atc-portal'].toLowerCase() : '';
  if (hdr === 'customer' || hdr === 'admin') return hdr;
  const url = request.url || '';
  if (url.startsWith('/api/auth/customer') || url.startsWith('/api/customer')) return 'customer';
  if (url.startsWith('/api/auth/admin') || url.startsWith('/api/admin')) return 'admin';
  return undefined;
}

export function extractRawToken(request: FastifyRequest, scopeHint?: PortalScope): string | null {
  const header = request.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookieHeader(request.headers.cookie);
  const scope = scopeHint ?? resolveRequestPortalScope(request);
  if (scope === 'customer') {
    return cookies[CUSTOMER_SESSION_COOKIE_NAME] || cookies[SESSION_COOKIE_NAME] || null;
  }
  if (scope === 'admin') {
    return cookies[ADMIN_SESSION_COOKIE_NAME] || cookies[SESSION_COOKIE_NAME] || null;
  }
  return (
    cookies[SESSION_COOKIE_NAME] ||
    cookies[ADMIN_SESSION_COOKIE_NAME] ||
    cookies[CUSTOMER_SESSION_COOKIE_NAME] ||
    null
  );
}

export function extractBearerUser(request: FastifyRequest): AuthTokenPayload | null {
  const token = extractRawToken(request);
  if (!token) return null;
  return verifyAuthToken(token);
}

/** Create persisted DB session + signed token for cookie & Bearer auth. */
export async function createUserSession(
  db: DrizzleDB,
  user: { id: string; email: string; name: string; role: UserRole },
  rememberMe = false,
  portalScope: PortalScope = 'legacy'
): Promise<{ token: string; sessionId: string; expiresAt: number; ttlSeconds: number; portalScope: PortalScope }> {
  const ttlSeconds = rememberMe ? REMEMBER_ME_TTL_SECONDS : DEFAULT_SESSION_TTL_SECONDS;
  const sessionId = `ses-${nanoid(16)}`;
  const expiresAt = Date.now() + ttlSeconds * 1000;
  const token = signAuthToken(
    { sub: user.id, sid: sessionId, email: user.email, name: user.name, role: user.role, portalScope },
    ttlSeconds
  );
  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    tokenHash: hashToken(token),
    portalScope,
    rememberMe: rememberMe ? 1 : 0,
    expiresAt,
  });
  return { token, sessionId, expiresAt, ttlSeconds, portalScope };
}

/** Verify token cryptographically AND confirm non-revoked, unexpired session row + matching portal scope in SQLite. */
export async function verifyActiveSession(
  request: FastifyRequest,
  db: DrizzleDB,
  requiredScope?: PortalScope
): Promise<AuthTokenPayload | null> {
  const resolvedScope = requiredScope ?? resolveRequestPortalScope(request);
  const rawToken = extractRawToken(request, resolvedScope);
  if (!rawToken) return null;
  const payload = verifyAuthToken(rawToken);
  if (!payload) return null;

  const [row] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.tokenHash, hashToken(rawToken)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, Date.now())
      )
    )
    .limit(1);

  if (!row) return null;
  const effectiveScope = (row.portalScope as PortalScope) || payload.portalScope || 'legacy';
  if (resolvedScope === 'customer' && effectiveScope === 'admin') return null;
  if (resolvedScope === 'admin' && effectiveScope === 'customer') return null;
  return { ...payload, portalScope: effectiveScope };
}

export async function revokeSessionByToken(rawToken: string, db: DrizzleDB): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: Date.now() })
    .where(and(eq(sessions.tokenHash, hashToken(rawToken)), isNull(sessions.revokedAt)));
}

export async function revokeAllUserSessions(userId: string, db: DrizzleDB): Promise<void> {
  await db
    .update(sessions)
    .set({ revokedAt: Date.now() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}

function getCookieNamesForScope(scope: PortalScope = 'legacy'): { sessionName: string; csrfName: string } {
  if (scope === 'customer') {
    return { sessionName: CUSTOMER_SESSION_COOKIE_NAME, csrfName: CUSTOMER_CSRF_COOKIE_NAME };
  }
  if (scope === 'admin') {
    return { sessionName: ADMIN_SESSION_COOKIE_NAME, csrfName: ADMIN_CSRF_COOKIE_NAME };
  }
  return { sessionName: SESSION_COOKIE_NAME, csrfName: CSRF_COOKIE_NAME };
}

export function setSessionCookie(
  reply: FastifyReply,
  token: string,
  maxAgeSeconds: number,
  request?: FastifyRequest,
  portalScope: PortalScope = 'legacy'
): void {
  const isHttps = request?.headers['x-forwarded-proto'] === 'https' || request?.protocol === 'https';
  const { sessionName, csrfName } = getCookieNamesForScope(portalScope);
  const parts = [
    `${sessionName}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const csrfParts = [
    `${csrfName}=${csrfToken}`,
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) csrfParts.push('Secure');
  reply.header('Set-Cookie', [parts.join('; '), csrfParts.join('; ')]);
}

export function clearSessionCookie(reply: FastifyReply, portalScope?: PortalScope): void {
  const scopes: PortalScope[] = portalScope ? [portalScope] : ['legacy', 'customer', 'admin'];
  const clears: string[] = [];
  for (const s of scopes) {
    const { sessionName, csrfName } = getCookieNamesForScope(s);
    clears.push(`${sessionName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    clears.push(`${csrfName}=; SameSite=Lax; Path=/; Max-Age=0`);
  }
  reply.header('Set-Cookie', clears);
}

export function hasBearerAuthorization(request: FastifyRequest): boolean {
  const header = request.headers.authorization;
  return Boolean(header && header.startsWith('Bearer ') && header.slice(7).trim().length > 0);
}

export function isAllowedPortalOrigin(originHost: string, requestHost: string): boolean {
  if (originHost === requestHost) return true;
  const defaults = new Set([
    'localhost:5173',
    '127.0.0.1:5173',
    'localhost:5174',
    '127.0.0.1:5174',
    'localhost:3000',
    '127.0.0.1:3000',
    'localhost:3001',
    '127.0.0.1:3001',
    'localhost:3115',
    '127.0.0.1:3115',
  ]);
  const extra = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => {
      try {
        return new URL(s.trim()).host;
      } catch {
        return s.trim();
      }
    })
    .filter(Boolean);
  for (const h of extra) defaults.add(h);
  return defaults.has(originHost);
}

/**
 * Validates CSRF protection when a state-changing request authenticates solely
 * via browser cookie (`atc_session` / `atc_customer_session` / `atc_admin_session`)
 * without an explicit Bearer Authorization header.
 */
export function verifyCsrfForCookieAuth(request: FastifyRequest): { ok: boolean; reason?: string } {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true };
  }
  if (hasBearerAuthorization(request)) {
    return { ok: true };
  }
  const cookies = parseCookieHeader(request.headers.cookie);
  const scope = resolveRequestPortalScope(request);
  const { sessionName, csrfName } = getCookieNamesForScope(scope ?? 'legacy');
  const activeCookie =
    cookies[sessionName] ||
    (scope ? undefined : cookies[ADMIN_SESSION_COOKIE_NAME] || cookies[CUSTOMER_SESSION_COOKIE_NAME]);
  if (!activeCookie) {
    return { ok: true };
  }

  // Reject untrusted cross-origin requests
  const origin = typeof request.headers.origin === 'string' ? request.headers.origin : '';
  const host = typeof request.headers.host === 'string' ? request.headers.host : '';
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (!isAllowedPortalOrigin(originHost, host)) {
        return { ok: false, reason: `Cross-origin state-changing request rejected (${originHost} !== ${host})` };
      }
    } catch {
      return { ok: false, reason: 'Invalid Origin header' };
    }
  }

  const headerToken =
    (typeof request.headers['x-csrf-token'] === 'string' ? request.headers['x-csrf-token'] : undefined) ||
    (typeof request.headers['x-xsrf-token'] === 'string' ? request.headers['x-xsrf-token'] : undefined);
  const cookieCsrf =
    cookies[csrfName] ||
    (cookies[ADMIN_SESSION_COOKIE_NAME] ? cookies[ADMIN_CSRF_COOKIE_NAME] : undefined) ||
    (cookies[CUSTOMER_SESSION_COOKIE_NAME] ? cookies[CUSTOMER_CSRF_COOKIE_NAME] : undefined);
  if (!cookieCsrf || !headerToken || headerToken !== cookieCsrf) {
    return { ok: false, reason: 'Missing or invalid CSRF token for cookie-authenticated request' };
  }
  return { ok: true };
}

export function requireRoles(allowed: UserRole[], db?: DrizzleDB) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = db ? await verifyActiveSession(request, db) : extractBearerUser(request);
    if (!user) {
      return reply.code(401).send({ success: false, error: 'Authentication required (session missing or expired).' });
    }
    const csrf = verifyCsrfForCookieAuth(request);
    if (!csrf.ok) {
      return reply.code(403).send({ success: false, error: csrf.reason || 'CSRF validation failed' });
    }
    if (!allowed.includes(user.role)) {
      return reply.code(403).send({ success: false, error: `Role ${user.role} is not permitted. Required: ${allowed.join(', ')}.` });
    }
    return user;
  };
}

export async function authenticateRequest(
  db: DrizzleDB,
  request: FastifyRequest,
  reply: FastifyReply,
  allowedRoles?: UserRole[],
): Promise<AuthTokenPayload | null> {
  const user = await verifyActiveSession(request, db);
  if (!user) {
    await reply.code(401).send({ success: false, error: 'Authentication required (session missing or expired).' });
    return null;
  }
  const csrf = verifyCsrfForCookieAuth(request);
  if (!csrf.ok) {
    await reply.code(403).send({ success: false, error: csrf.reason || 'CSRF validation failed' });
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    await reply.code(403).send({
      success: false,
      error: `Role '${user.role}' is not authorized for ${request.url}. Required: ${allowedRoles.join(', ')}.`,
    });
    return null;
  }
  // Portal isolation safeguard: block customer-scoped tokens from any admin-restricted route
  if (
    allowedRoles &&
    allowedRoles.every((r) => isAdminRole(r)) &&
    user.portalScope === 'customer'
  ) {
    await reply.code(403).send({
      success: false,
      error: 'Customer website session is not permitted on Administrative APIs.',
    });
    return null;
  }
  return user;
}

/**
 * Enforce resource ownership for trip-scoped operations:
 * - ADMIN, APPROVER, OPERATOR have cross-trip operational authority.
 * - VIEWER is restricted to read-only access (write=false).
 * - TRAVELLER may only access or update trips belonging to their own email identity.
 */
export async function assertTripOwnership(
  db: DrizzleDB,
  user: AuthTokenPayload,
  tripId: string,
  reply: FastifyReply,
  writeAction = false,
): Promise<boolean> {
  if (writeAction && user.role === 'VIEWER') {
    await reply.code(403).send({
      success: false,
      error: 'VIEWER role is read-only and cannot modify trips or itinerary resources.',
    });
    return false;
  }
  if (user.role === 'ADMIN' || user.role === 'APPROVER' || user.role === 'OPERATOR') {
    return true;
  }

  const [trip] = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
  if (!trip) {
    // Reject CUSTOMER/TRAVELLER if trip doesn't exist for them
    if (isCustomerRole(user.role)) {
      await reply.code(403).send({
        success: false,
        error: `Access denied: trip ${tripId} does not belong to ${user.email}.`,
      });
      return false;
    }
    return true;
  }

  if (isCustomerRole(user.role)) {
    if (trip.customerId && trip.customerId === user.sub) {
      return true;
    }
    const [owner] = await db.select().from(travellers).where(eq(travellers.id, trip.travellerId)).limit(1);
    const matchesUser = Boolean(owner?.userId && owner.userId === user.sub);
    const matchesEmail = Boolean(owner?.email && owner.email.trim().toLowerCase() === user.email.trim().toLowerCase());
    if (!owner || (!matchesUser && !matchesEmail)) {
      await reply.code(403).send({
        success: false,
        error: `Ownership check failed: customer ${user.email} cannot access trip ${tripId}.`,
      });
      return false;
    }
  }
  return true;
}

/**
 * Seed default RBAC users ONLY in non-production dev/test environments, unless disabled.
 * Production deployments must provision users via ATC_BOOTSTRAP_ADMIN_* or /api/auth/bootstrap-admin.
 */
export async function ensureDefaultUsers(db: DrizzleDB): Promise<void> {
  const bootstrapEmail = process.env.ATC_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const bootstrapPassword = process.env.ATC_BOOTSTRAP_ADMIN_PASSWORD?.trim();
  if (bootstrapEmail && bootstrapPassword && bootstrapPassword.length >= 8) {
    const existingAdmin = await db.select({ id: users.id }).from(users).where(eq(users.email, bootstrapEmail)).limit(1);
    if (existingAdmin.length === 0) {
      await db.insert(users).values({
        id: `usr-admin-${nanoid(8)}`,
        email: bootstrapEmail,
        passwordHash: hashPassword(bootstrapPassword),
        firstName: 'Enterprise',
        lastName: 'Administrator',
        role: 'ADMIN',
        updatedAt: Date.now(),
      });
    }
  }

  if (process.env.NODE_ENV === 'production' || process.env.ATC_DISABLE_DEMO_SEED === 'true') {
    return;
  }

  const defaults: Array<{ id: string; email: string; firstName: string; lastName: string; role: UserRole; password: string }> = [
    { id: 'usr-approver-01', email: 'approver@acme.com', firstName: 'Executive', lastName: 'Approver', role: 'APPROVER', password: process.env.ATC_DEV_APPROVER_PASSWORD || 'atc-approver-2026' },
    { id: 'usr-approver-02', email: 'marcus.vance@acme.com', firstName: 'Marcus', lastName: 'Vance', role: 'APPROVER', password: process.env.ATC_DEV_APPROVER_PASSWORD || 'atc-approver-2026' },
    { id: 'usr-admin-01', email: 'admin@acme.com', firstName: 'Admin', lastName: 'Approver', role: 'ADMIN', password: process.env.ATC_DEV_ADMIN_PASSWORD || 'atc-admin-2026' },
    { id: 'usr-viewer-01', email: 'viewer@acme.com', firstName: 'Audit', lastName: 'Viewer', role: 'VIEWER', password: process.env.ATC_DEV_VIEWER_PASSWORD || 'atc-viewer-2026' },
    { id: 'usr-customer-01', email: 'customer@acme.com', firstName: 'Aarav', lastName: 'Mehta', role: 'CUSTOMER', password: process.env.ATC_DEV_CUSTOMER_PASSWORD || 'atc-customer-2026' },
    { id: 'usr-trav-01', email: 'sarah.chen@acme.com', firstName: 'Sarah', lastName: 'Chen', role: 'TRAVELLER', password: process.env.ATC_DEV_TRAVELLER_PASSWORD || 'atc-traveller-2026' },
  ];

  for (const item of defaults) {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, item.email)).limit(1);
    let userId = existing[0]?.id;
    if (!userId) {
      userId = item.id;
      await db.insert(users).values({
        id: userId,
        email: item.email,
        passwordHash: hashPassword(item.password),
        firstName: item.firstName,
        lastName: item.lastName,
        role: item.role,
        updatedAt: Date.now(),
      });
    }
    if (isCustomerRole(item.role)) {
      const existingTrav = await db
        .select({ id: travellers.id, userId: travellers.userId })
        .from(travellers)
        .where(eq(travellers.email, item.email))
        .limit(1);
      if (existingTrav.length === 0) {
        await db.insert(travellers).values({
          id: item.role === 'CUSTOMER' ? 'trav-customer-01' : `trav-${nanoid(8)}`,
          userId,
          firstName: item.firstName,
          lastName: item.lastName,
          email: item.email,
          updatedAt: Date.now(),
        });
      } else if (!existingTrav[0]!.userId) {
        await db.update(travellers).set({ userId }).where(eq(travellers.id, existingTrav[0]!.id));
      }
    }
  }
}
