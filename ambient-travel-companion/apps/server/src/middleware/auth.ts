import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { sessions, users } from '../db/schema.js';
import type { DrizzleDB } from '../db/connection.js';

export type UserRole = 'ADMIN' | 'APPROVER' | 'OPERATOR' | 'TRAVELLER' | 'VIEWER';

export const SESSION_COOKIE_NAME = 'atc_session';
export const DEFAULT_SESSION_TTL_SECONDS = 12 * 3600;
export const REMEMBER_ME_TTL_SECONDS = 30 * 24 * 3600;

export interface AuthTokenPayload {
  sub: string;
  sid?: string;
  email: string;
  name: string;
  role: UserRole;
  exp: number;
}

function getSecret(): string {
  return process.env.JWT_SECRET || 'atc-dev-hmac-secret-2026';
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

export function extractRawToken(request: FastifyRequest): string | null {
  const header = request.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookies = parseCookieHeader(request.headers.cookie);
  return cookies[SESSION_COOKIE_NAME] || null;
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
  rememberMe = false
): Promise<{ token: string; sessionId: string; expiresAt: number; ttlSeconds: number }> {
  const ttlSeconds = rememberMe ? REMEMBER_ME_TTL_SECONDS : DEFAULT_SESSION_TTL_SECONDS;
  const sessionId = `ses-${nanoid(16)}`;
  const expiresAt = Date.now() + ttlSeconds * 1000;
  const token = signAuthToken(
    { sub: user.id, sid: sessionId, email: user.email, name: user.name, role: user.role },
    ttlSeconds
  );
  await db.insert(sessions).values({
    id: sessionId,
    userId: user.id,
    tokenHash: hashToken(token),
    rememberMe: rememberMe ? 1 : 0,
    expiresAt,
  });
  return { token, sessionId, expiresAt, ttlSeconds };
}

/** Verify token cryptographically AND confirm non-revoked, unexpired session row exists in SQLite. */
export async function verifyActiveSession(request: FastifyRequest, db: DrizzleDB): Promise<AuthTokenPayload | null> {
  const rawToken = extractRawToken(request);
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
  return payload;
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

export function setSessionCookie(reply: FastifyReply, token: string, maxAgeSeconds: number, request?: FastifyRequest): void {
  const isHttps = request?.headers['x-forwarded-proto'] === 'https' || request?.protocol === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) parts.push('Secure');
  reply.header('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.header('Set-Cookie', `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

export function requireRoles(allowed: UserRole[], db?: DrizzleDB) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = db ? await verifyActiveSession(request, db) : extractBearerUser(request);
    if (!user) {
      return reply.code(401).send({ success: false, error: 'Authentication required (session missing or expired).' });
    }
    if (!allowed.includes(user.role)) {
      return reply.code(403).send({ success: false, error: `Role ${user.role} is not permitted. Required: ${allowed.join(', ')}.` });
    }
    return user;
  };
}

/** Seed default RBAC users if missing so executive approval & role testing work out of the box. */
export async function ensureDefaultUsers(db: DrizzleDB): Promise<void> {
  const defaults: Array<{ id: string; email: string; firstName: string; lastName: string; role: UserRole; password: string }> = [
    { id: 'usr-approver-01', email: 'approver@acme.com', firstName: 'Executive', lastName: 'Approver', role: 'APPROVER', password: 'atc-approver-2026' },
    { id: 'usr-approver-02', email: 'marcus.vance@acme.com', firstName: 'Marcus', lastName: 'Vance', role: 'APPROVER', password: 'atc-approver-2026' },
    { id: 'usr-admin-01', email: 'admin@acme.com', firstName: 'Admin', lastName: 'Approver', role: 'ADMIN', password: 'atc-admin-2026' },
    { id: 'usr-viewer-01', email: 'viewer@acme.com', firstName: 'Audit', lastName: 'Viewer', role: 'VIEWER', password: 'atc-viewer-2026' },
    { id: 'usr-trav-01', email: 'sarah.chen@acme.com', firstName: 'Sarah', lastName: 'Chen', role: 'TRAVELLER', password: 'atc-traveller-2026' },
  ];

  for (const item of defaults) {
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, item.email)).limit(1);
    if (existing.length === 0) {
      await db.insert(users).values({
        id: item.id,
        email: item.email,
        passwordHash: hashPassword(item.password),
        firstName: item.firstName,
        lastName: item.lastName,
        role: item.role,
        updatedAt: Date.now(),
      });
    }
  }
}
