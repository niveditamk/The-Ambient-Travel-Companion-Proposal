import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { passwordResetTokens, users } from '../db/schema.js';
import { recordSecurityEvent } from '../services/security.service.js';
import {
  clearSessionCookie,
  createUserSession,
  extractRawToken,
  hashPassword,
  hashToken,
  revokeAllUserSessions,
  revokeSessionByToken,
  setSessionCookie,
  verifyActiveSession,
  verifyPassword,
  type UserRole,
} from '../middleware/auth.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  rememberMe: z.boolean().optional().default(false),
});

const registerSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(6, 'Password must be at least 6 characters.'),
    confirmPassword: z.string().optional(),
    fullName: z.string().min(1).optional(),
    firstName: z.string().min(1).optional(),
    lastName: z.string().optional(),
    role: z.enum(['ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER', 'VIEWER']).default('TRAVELLER'),
  })
  .refine((d) => !d.confirmPassword || d.password === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

const resetPasswordSchema = z
  .object({
    token: z.string().min(8),
    newPassword: z.string().min(6, 'Password must be at least 6 characters.'),
    confirmPassword: z.string().min(6),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6, 'New password must be at least 6 characters.'),
    confirmPassword: z.string().min(6),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

export async function authRoutes(app: FastifyInstance) {
  app.post('/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: 'Valid email and password are required.' });
    }
    const [user] = await app.db
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email.trim().toLowerCase()))
      .limit(1);

    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      await recordSecurityEvent(app.db, {
        eventType: 'FAILED_AUTH',
        severity: 'MEDIUM',
        actorId: user?.id ?? null,
        actorRole: user?.role ?? null,
        ipAddress: request.ip,
        endpoint: '/api/auth/login',
        blocked: true,
        details: { email: parsed.data.email.trim().toLowerCase() },
      });
      return reply.code(401).send({ success: false, error: 'Invalid email or password.' });
    }

    const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;
    const role = (user.role as UserRole) || 'VIEWER';
    const session = await createUserSession(
      app.db,
      { id: user.id, email: user.email, name, role },
      parsed.data.rememberMe
    );

    setSessionCookie(reply, session.token, session.ttlSeconds, request);
    reply.header('Cache-Control', 'no-store');
    return reply.send({
      success: true,
      data: {
        token: session.token,
        expiresAt: session.expiresAt,
        rememberMe: parsed.data.rememberMe,
        user: { id: user.id, email: user.email, name, role },
      },
    });
  });

  app.post('/register', async (request, reply) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Invalid registration data.';
      return reply.code(400).send({ success: false, error: msg, issues: parsed.error.flatten() });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await app.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return reply.code(409).send({ success: false, error: 'An account with this email already exists.' });
    }

    let firstName = parsed.data.firstName?.trim() || '';
    let lastName = parsed.data.lastName?.trim() || '';
    if (!firstName && parsed.data.fullName) {
      const parts = parsed.data.fullName.trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }
    if (!firstName) {
      return reply.code(400).send({ success: false, error: 'Full name is required.' });
    }

    const id = `usr-${nanoid(10)}`;
    const now = Date.now();
    await app.db.insert(users).values({
      id,
      email,
      passwordHash: hashPassword(parsed.data.password),
      firstName,
      lastName,
      role: parsed.data.role,
      updatedAt: now,
    });

    const name = `${firstName} ${lastName}`.trim();
    const session = await createUserSession(
      app.db,
      { id, email, name, role: parsed.data.role },
      false
    );

    return reply.code(201).send({
      success: true,
      data: {
        message: 'Account registered successfully. Please sign in to continue.',
        token: session.token,
        user: { id, email, name, role: parsed.data.role },
      },
    });
  });

  app.post('/logout', async (request, reply) => {
    const rawToken = extractRawToken(request);
    if (rawToken) {
      await revokeSessionByToken(rawToken, app.db);
    }
    clearSessionCookie(reply);
    reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    return reply.send({
      success: true,
      data: { message: 'Logged out successfully.' },
    });
  });

  app.get('/me', async (request, reply) => {
    reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const sessionUser = await verifyActiveSession(request, app.db);
    if (!sessionUser) {
      return reply.code(401).send({ success: false, error: 'Not authenticated' });
    }
    return reply.send({
      success: true,
      data: {
        id: sessionUser.sub,
        sub: sessionUser.sub,
        email: sessionUser.email,
        name: sessionUser.name,
        role: sessionUser.role,
        exp: sessionUser.exp,
      },
    });
  });

  app.post('/forgot-password', async (request, reply) => {
    const parsed = forgotPasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: 'Valid email address is required.' });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const [user] = await app.db.select().from(users).where(eq(users.email, email)).limit(1);

    let resetToken: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      await app.db.insert(passwordResetTokens).values({
        id: `prt-${nanoid(12)}`,
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt: Date.now() + 30 * 60_000,
      });
      if (process.env.NODE_ENV !== 'production') {
        resetToken = rawToken;
      }
    }

    return reply.send({
      success: true,
      data: {
        message: 'If an account matches that email, password reset instructions have been issued.',
        ...(resetToken ? { resetToken, note: 'Development token exposed because SMTP email delivery is inactive.' } : {}),
      },
    });
  });

  app.post('/reset-password', async (request, reply) => {
    const parsed = resetPasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Valid reset token and matching passwords are required.';
      return reply.code(400).send({ success: false, error: msg });
    }

    const tokenHash = hashToken(parsed.data.token.trim());
    const [record] = await app.db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, Date.now())
        )
      )
      .limit(1);

    if (!record) {
      return reply.code(400).send({ success: false, error: 'Invalid or expired password reset token.' });
    }

    const now = Date.now();
    await app.db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: now })
      .where(eq(users.id, record.userId));

    await app.db
      .update(passwordResetTokens)
      .set({ usedAt: now })
      .where(eq(passwordResetTokens.id, record.id));

    await revokeAllUserSessions(record.userId, app.db);
    clearSessionCookie(reply);

    return reply.send({
      success: true,
      data: { message: 'Password updated successfully. Please sign in with your new password.' },
    });
  });

  app.post('/change-password', async (request, reply) => {
    const sessionUser = await verifyActiveSession(request, app.db);
    if (!sessionUser) {
      return reply.code(401).send({ success: false, error: 'Authentication required to change password.' });
    }

    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Invalid password change request.';
      return reply.code(400).send({ success: false, error: msg });
    }

    const [user] = await app.db.select().from(users).where(eq(users.id, sessionUser.sub)).limit(1);
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      return reply.code(401).send({ success: false, error: 'Current password is incorrect.' });
    }

    await app.db
      .update(users)
      .set({ passwordHash: hashPassword(parsed.data.newPassword), updatedAt: Date.now() })
      .where(eq(users.id, user.id));

    await revokeAllUserSessions(user.id, app.db);
    const freshSession = await createUserSession(
      app.db,
      {
        id: user.id,
        email: user.email,
        name: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email,
        role: (user.role as UserRole) || 'TRAVELLER',
      },
      false
    );
    setSessionCookie(reply, freshSession.token, freshSession.ttlSeconds, request);

    return reply.send({
      success: true,
      data: {
        message: 'Password changed successfully.',
        token: freshSession.token,
      },
    });
  });

  app.get('/actors', async () => {
    const rows = await app.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
      })
      .from(users);
    return {
      success: true,
      data: rows.map((r) => ({
        id: r.id,
        email: r.email,
        name: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || r.email,
        role: r.role ?? 'VIEWER',
      })),
    };
  });
}
