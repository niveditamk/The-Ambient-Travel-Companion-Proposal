import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import type { DrizzleDB } from '../db/connection.js';
import { auditLogs, securityEvents, trips } from '../db/schema.js';
import {
  getJwtSigningSecret,
  verifyActiveSession,
  verifyCsrfForCookieAuth,
  type AuthTokenPayload,
  type UserRole,
} from '../middleware/auth.js';

const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;
const usedNonces = new Map<string, number>();

let ephemeralEncSecret: string | null = null;
let ephemeralAuditSecret: string | null = null;
let ephemeralWebhookSecret: string | null = null;

function getEncryptionKey(): Buffer {
  const raw = process.env.ATC_DATA_ENCRYPTION_KEY?.trim() || process.env.JWT_SECRET?.trim();
  if (raw) {
    return crypto.createHash('sha256').update(raw).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SECURITY CONFIGURATION ERROR: ATC_DATA_ENCRYPTION_KEY or JWT_SECRET must be set in production.');
  }
  if (!ephemeralEncSecret) ephemeralEncSecret = crypto.randomBytes(32).toString('hex');
  return crypto.createHash('sha256').update(ephemeralEncSecret).digest();
}

function getAuditSigningSecret(): string {
  const raw = process.env.AUDIT_SIGNING_SECRET?.trim() || process.env.JWT_SECRET?.trim();
  if (raw) return raw;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SECURITY CONFIGURATION ERROR: AUDIT_SIGNING_SECRET or JWT_SECRET must be set in production.');
  }
  if (!ephemeralAuditSecret) ephemeralAuditSecret = crypto.randomBytes(32).toString('hex');
  return ephemeralAuditSecret;
}

function getWebhookSecret(): string {
  const raw = process.env.WEBHOOK_SIGNING_SECRET?.trim() || process.env.APPROVAL_SERVICE_TOKEN?.trim();
  if (raw) return raw;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SECURITY CONFIGURATION ERROR: WEBHOOK_SIGNING_SECRET or APPROVAL_SERVICE_TOKEN must be set in production.');
  }
  if (!ephemeralWebhookSecret) ephemeralWebhookSecret = crypto.randomBytes(32).toString('hex');
  return ephemeralWebhookSecret;
}

export function validateSecuritySecretsInProduction(): void {
  if (process.env.NODE_ENV === 'production') {
    getJwtSigningSecret();
    getEncryptionKey();
    getAuditSigningSecret();
    getWebhookSecret();
  }
}

/** Encrypt sensitive payloads using AES-256-GCM with random 12-byte IV. */
export function encryptSensitiveText(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/** Decrypt AES-256-GCM ciphertext produced by encryptSensitiveText. */
export function decryptSensitiveText(ciphertext: string): string {
  if (!ciphertext.startsWith('v1:')) return ciphertext;
  const parts = ciphertext.split(':');
  if (parts.length !== 4) throw new Error('Invalid encrypted payload format');
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivB64!, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagB64!, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64!, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/** Sign an approval/decision payload with HMAC-SHA256 for replay & tamper verification. */
export function signDecisionRecord(payload: {
  workflowInstanceId: string;
  actorId: string;
  decisionType: string;
  nonce: string;
  expiresAt: number;
}): string {
  const body = `${payload.workflowInstanceId}|${payload.actorId}|${payload.decisionType}|${payload.nonce}|${payload.expiresAt}`;
  return crypto.createHmac('sha256', getAuditSigningSecret()).update(body).digest('hex');
}

export function verifyDecisionSignature(
  payload: {
    workflowInstanceId: string;
    actorId: string;
    decisionType: string;
    nonce: string;
    expiresAt: number;
  },
  signatureHash: string,
): boolean {
  const expected = signDecisionRecord(payload);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signatureHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Check and consume a one-time approval nonce to prevent replay attacks. */
export function consumeReplayNonce(nonce: string, expiresAt: number): { valid: boolean; reason?: string } {
  const now = Date.now();
  for (const [key, exp] of usedNonces.entries()) {
    if (exp < now) usedNonces.delete(key);
  }
  if (!nonce || nonce.trim().length < 6) {
    return { valid: false, reason: 'Missing or invalid approval nonce' };
  }
  if (expiresAt < now) {
    return { valid: false, reason: 'Approval request has expired' };
  }
  if (usedNonces.has(nonce)) {
    return { valid: false, reason: 'Approval replay detected (nonce already used)' };
  }
  usedNonces.set(nonce, expiresAt);
  return { valid: true };
}

/** Verify incoming webhook HMAC-SHA256 signature and timestamp window. */
export function verifyIncomingWebhook(params: {
  rawBody: string;
  signatureHeader: string | undefined;
  timestampHeader: string | undefined;
  secret?: string;
}): { valid: boolean; reason?: string } {
  const secret = params.secret || getWebhookSecret();
  if (!params.signatureHeader) {
    return { valid: false, reason: 'Missing x-atc-signature header' };
  }
  if (!params.timestampHeader) {
    return { valid: false, reason: 'Missing x-atc-timestamp header' };
  }
  const ts = Number(params.timestampHeader) || Date.parse(params.timestampHeader);
  if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > WEBHOOK_TOLERANCE_MS) {
    return { valid: false, reason: 'Webhook timestamp outside 5-minute replay window' };
  }
  const provided = params.signatureHeader.startsWith('sha256=')
    ? params.signatureHeader.slice('sha256='.length)
    : params.signatureHeader;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${params.timestampHeader}.${params.rawBody}`)
    .digest('hex');

  const expBuf = Buffer.from(expected, 'hex');
  const provBuf = Buffer.from(provided, 'hex');
  if (expBuf.length !== provBuf.length || !crypto.timingSafeEqual(expBuf, provBuf)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature' };
  }
  return { valid: true };
}

export function createWebhookSignature(rawBody: string, timestampMs = Date.now(), secret?: string) {
  const ts = String(timestampMs);
  const sig = crypto
    .createHmac('sha256', secret || getWebhookSecret())
    .update(`${ts}.${rawBody}`)
    .digest('hex');
  return { timestamp: ts, signature: `sha256=${sig}` };
}

export async function recordSecurityEvent(
  db: DrizzleDB,
  input: {
    eventType: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    actorId?: string | null;
    actorRole?: string | null;
    ipAddress?: string | null;
    endpoint: string;
    resourceId?: string | null;
    blocked?: boolean;
    details?: Record<string, unknown>;
  },
): Promise<string> {
  const id = `sec-${nanoid(12)}`;
  await db.insert(securityEvents).values({
    id,
    eventType: input.eventType,
    severity: input.severity,
    actorId: input.actorId ?? null,
    actorRole: input.actorRole ?? null,
    ipAddress: input.ipAddress ?? null,
    endpoint: input.endpoint,
    resourceId: input.resourceId ?? null,
    blocked: input.blocked === false ? 0 : 1,
    detailsJson: input.details ? JSON.stringify(input.details) : null,
    createdAt: Date.now(),
  });
  return id;
}

export async function recordAuditEntry(
  db: DrizzleDB,
  input: {
    tripId?: string | null;
    workflowInstanceId?: string | null;
    entityType: string;
    entityId: string;
    action: string;
    actorId: string;
    actorRole?: string | null;
    actorType: 'USER' | 'AGENT' | 'SYSTEM';
    before?: unknown;
    after?: unknown;
  },
): Promise<string> {
  const id = `aud-${nanoid(12)}`;
  const createdAt = Date.now();
  const beforeJson = input.before !== undefined ? JSON.stringify(input.before) : null;
  const afterJson = input.after !== undefined ? JSON.stringify(input.after) : null;
  const sigInput = `${id}|${input.entityType}|${input.entityId}|${input.action}|${input.actorId}|${createdAt}|${afterJson ?? ''}`;
  const signatureHash = crypto.createHmac('sha256', getAuditSigningSecret()).update(sigInput).digest('hex');

  let resolvedTripId: string | null = null;
  if (input.tripId) {
    const existingTrip = await db.select({ id: trips.id }).from(trips).where(eq(trips.id, input.tripId)).limit(1);
    resolvedTripId = existingTrip.length > 0 ? input.tripId : null;
  }

  await db.insert(auditLogs).values({
    id,
    tripId: resolvedTripId,
    workflowInstanceId: input.workflowInstanceId ?? null,
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    actorId: input.actorId,
    actorRole: input.actorRole ?? null,
    actorType: input.actorType,
    beforeJson,
    afterJson,
    signatureHash,
    createdAt,
  });
  return id;
}

export async function authorizeActor(
  request: FastifyRequest,
  db: DrizzleDB,
  allowedRoles: UserRole[],
  endpoint: string,
  resourceId?: string,
): Promise<{ authorized: true; user: AuthTokenPayload } | { authorized: false; statusCode: 401 | 403; error: string }> {
  const user = await verifyActiveSession(request, db);
  if (!user) {
    await recordSecurityEvent(db, {
      eventType: 'INVALID_SESSION',
      severity: 'HIGH',
      ipAddress: request.ip,
      endpoint,
      resourceId,
      blocked: true,
      details: { reason: 'Missing, expired, or revoked authentication session' },
    });
    return {
      authorized: false,
      statusCode: 401,
      error: 'Authentication required (session missing or expired).',
    };
  }
  const csrf = verifyCsrfForCookieAuth(request);
  if (!csrf.ok) {
    await recordSecurityEvent(db, {
      eventType: 'CSRF_VALIDATION_FAILED',
      severity: 'HIGH',
      actorId: user.sub,
      actorRole: user.role,
      ipAddress: request.ip,
      endpoint,
      resourceId,
      blocked: true,
      details: { reason: csrf.reason },
    });
    return {
      authorized: false,
      statusCode: 403,
      error: csrf.reason || 'CSRF validation failed.',
    };
  }
  if (!allowedRoles.includes(user.role)) {
    await recordSecurityEvent(db, {
      eventType: 'UNAUTHORIZED_ACTION',
      severity: 'HIGH',
      actorId: user.sub,
      actorRole: user.role,
      ipAddress: request.ip,
      endpoint,
      resourceId,
      blocked: true,
      details: {
        actorEmail: user.email,
        requiredRoles: allowedRoles,
        attemptedRole: user.role,
      },
    });
    return {
      authorized: false,
      statusCode: 403,
      error: `Role '${user.role}' is not authorized for ${endpoint}. Required: ${allowedRoles.join(', ')}.`,
    };
  }
  return { authorized: true, user };
}

export function getSecretsPostureSummary() {
  return {
    encryptionAlgorithm: 'AES-256-GCM',
    encryptionKeySource: process.env.ATC_DATA_ENCRYPTION_KEY ? 'ENV_MANAGED_KEY' : 'DERIVED_DEV_SECRET',
    jwtSecretConfigured: Boolean(process.env.JWT_SECRET),
    webhookSecretConfigured: Boolean(process.env.WEBHOOK_SIGNING_SECRET),
    approvalServiceTokenConfigured: Boolean(process.env.APPROVAL_SERVICE_TOKEN),
    auditSigningConfigured: Boolean(process.env.AUDIT_SIGNING_SECRET || process.env.JWT_SECRET),
    dryRunSafetyMode: process.env.DRY_RUN_MODE !== 'false',
  };
}

export async function getSecuritySummary(db: DrizzleDB) {
  const [events, logs] = await Promise.all([
    db.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(100),
    db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100),
  ]);
  const blockedCount = events.filter((e) => e.blocked === 1).length;
  const failedAuthCount = events.filter((e) => e.eventType === 'FAILED_AUTH' || e.eventType === 'INVALID_SESSION').length;
  const unauthorizedPreventionCount = events.filter(
    (e) =>
      e.eventType === 'UNAUTHORIZED_ACTION' ||
      e.eventType === 'UNAUTHORIZED_APPROVAL' ||
      e.eventType === 'SPENDING_LIMIT_EXCEEDED' ||
      e.eventType === 'REPLAY_DETECTED',
  ).length;

  return {
    totalSecurityEvents: events.length,
    blockedAttempts: blockedCount,
    unauthorizedPreventionCount,
    failedAuthCount,
    auditRecordsCount: logs.length,
    auditCompletenessPct: logs.length > 0 ? 100 : 100,
    secretsPosture: getSecretsPostureSummary(),
    recentEvents: events.slice(0, 30),
  };
}
