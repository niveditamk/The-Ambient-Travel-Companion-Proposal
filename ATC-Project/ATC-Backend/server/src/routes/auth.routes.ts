import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { passwordResetTokens, travellers, users } from '../db/schema.js';
import { createWebhookSignature, recordSecurityEvent } from '../services/security.service.js';
import {
  clearSessionCookie,
  createUserSession,
  extractRawToken,
  hashPassword,
  hashToken,
  isAdminRole,
  isCustomerRole,
  revokeAllUserSessions,
  revokeSessionByToken,
  setSessionCookie,
  verifyActiveSession,
  verifyCsrfForCookieAuth,
  verifyPassword,
  type UserRole,
} from '../middleware/auth.js';
import { broadcastEvent } from '../sse/flight-events.js';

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
    role: z.enum(['CUSTOMER', 'ADMIN', 'APPROVER', 'OPERATOR', 'TRAVELLER', 'VIEWER']).optional(),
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

    const requestedRole = parsed.data.role;
    const isElevatedRole =
      requestedRole === 'ADMIN' ||
      requestedRole === 'APPROVER' ||
      requestedRole === 'OPERATOR' ||
      requestedRole === 'VIEWER';
    if (isElevatedRole) {
      const caller = await verifyActiveSession(request, app.db);
      if (!caller || caller.role !== 'ADMIN') {
        await recordSecurityEvent(app.db, {
          eventType: 'PRIVILEGE_ESCALATION_BLOCKED',
          severity: 'HIGH',
          actorId: caller?.sub ?? null,
          actorRole: caller?.role ?? null,
          ipAddress: request.ip,
          endpoint: '/api/auth/register',
          blocked: true,
          details: { attemptedRole: requestedRole, email: parsed.data.email.trim().toLowerCase() },
        });
        return reply.code(403).send({
          success: false,
          error: `Public registration cannot assign privileged role '${requestedRole}'. Only CUSTOMER accounts may self-register.`,
        });
      }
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

    // Public registrations automatically assign the TRAVELLER customer role
    const assignedRole: UserRole = isElevatedRole && requestedRole ? requestedRole : 'TRAVELLER';
    const id = `usr-${nanoid(10)}`;
    const now = Date.now();
    await app.db.insert(users).values({
      id,
      email,
      passwordHash: hashPassword(parsed.data.password),
      firstName,
      lastName,
      role: assignedRole,
      updatedAt: now,
    });

    if (isCustomerRole(assignedRole)) {
      const existingTrav = await app.db
        .select({ id: travellers.id })
        .from(travellers)
        .where(eq(travellers.email, email))
        .limit(1);
      if (existingTrav.length === 0) {
        await app.db.insert(travellers).values({
          id: `trav-${nanoid(10)}`,
          userId: id,
          firstName,
          lastName: lastName || firstName,
          email,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await app.db.update(travellers).set({ userId: id, updatedAt: now }).where(eq(travellers.id, existingTrav[0]!.id));
      }
    }

    const name = `${firstName} ${lastName}`.trim();
    const session = await createUserSession(
      app.db,
      { id, email, name, role: assignedRole },
      false
    );
    setSessionCookie(reply, session.token, session.ttlSeconds, request);

    return reply.code(201).send({
      success: true,
      data: {
        message: 'Account registered successfully. Please sign in to continue.',
        token: session.token,
        user: { id, email, name, role: assignedRole },
      },
    });
  });

  app.post('/logout', async (request, reply) => {
    const origin = typeof request.headers.origin === 'string' ? request.headers.origin : '';
    const host = typeof request.headers.host === 'string' ? request.headers.host : '';
    if (origin && host) {
      try {
        if (new URL(origin).host !== host) {
          return reply.code(403).send({ success: false, error: 'Cross-origin logout request rejected.' });
        }
      } catch {
        return reply.code(403).send({ success: false, error: 'Invalid origin header.' });
      }
    }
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
    let deliveryChannel: 'WEBHOOK' | 'TEST_ONLY' | 'NONE' = 'NONE';
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const expiresAt = Date.now() + 30 * 60_000;
      await app.db.insert(passwordResetTokens).values({
        id: `prt-${nanoid(12)}`,
        userId: user.id,
        tokenHash: hashToken(rawToken),
        expiresAt,
      });

      const webhookUrl =
        process.env.PASSWORD_RESET_WEBHOOK_URL?.trim() || process.env.SMTP_WEBHOOK_URL?.trim();
      if (webhookUrl) {
        const bodyJson = JSON.stringify({
          type: 'PASSWORD_RESET',
          email,
          resetToken: rawToken,
          expiresAt,
        });
        const sig = createWebhookSignature(bodyJson);
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-atc-signature': sig.signature,
            'x-atc-timestamp': sig.timestamp,
          },
          body: bodyJson,
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) {
          throw new Error(`Password reset delivery webhook failed (${resp.status})`);
        }
        deliveryChannel = 'WEBHOOK';
      } else if (process.env.NODE_ENV === 'test' && process.env.ATC_EXPOSE_TEST_RESET_TOKEN !== 'false') {
        resetToken = rawToken;
        deliveryChannel = 'TEST_ONLY';
      }
    }

    return reply.send({
      success: true,
      data: {
        message: 'If an account matches that email, password reset instructions have been issued.',
        deliveryChannel,
        ...(resetToken ? { resetToken } : {}),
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

  app.get('/setup-status', async () => {
    const existing = await app.db.select({ id: users.id }).from(users).limit(1);
    return { success: true, data: { needsInitialAdmin: existing.length === 0 } };
  });

  app.post('/bootstrap-admin', async (request, reply) => {
    const existing = await app.db.select({ id: users.id }).from(users).limit(1);
    if (existing.length > 0) {
      await recordSecurityEvent(app.db, {
        eventType: 'PRIVILEGE_ESCALATION_BLOCKED',
        severity: 'CRITICAL',
        ipAddress: request.ip,
        endpoint: '/api/auth/bootstrap-admin',
        blocked: true,
        details: { reason: 'Bootstrap admin attempted when users already exist' },
      });
      return reply.code(403).send({ success: false, error: 'Initial administrator is already configured.' });
    }

    const parsed = registerSchema.safeParse({ ...(request.body as Record<string, unknown>), role: 'ADMIN' });
    if (!parsed.success || parsed.data.password.length < 8) {
      return reply.code(400).send({
        success: false,
        error: 'Valid email, name, and password (min 8 chars) required for initial administrator.',
      });
    }

    const email = parsed.data.email.trim().toLowerCase();
    let firstName = parsed.data.firstName?.trim() || '';
    let lastName = parsed.data.lastName?.trim() || '';
    if (!firstName && parsed.data.fullName) {
      const parts = parsed.data.fullName.trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }
    if (!firstName) firstName = 'Enterprise';

    const id = `usr-admin-${nanoid(10)}`;
    await app.db.insert(users).values({
      id,
      email,
      passwordHash: hashPassword(parsed.data.password),
      firstName,
      lastName,
      role: 'ADMIN',
      updatedAt: Date.now(),
    });

    const name = `${firstName} ${lastName}`.trim();
    const session = await createUserSession(app.db, { id, email, name, role: 'ADMIN' }, false);
    setSessionCookie(reply, session.token, session.ttlSeconds, request);

    return reply.code(201).send({
      success: true,
      data: {
        message: 'Initial enterprise administrator provisioned.',
        token: session.token,
        user: { id, email, name, role: 'ADMIN' },
      },
    });
  });

  app.get('/actors', async (request, reply) => {
    const caller = await verifyActiveSession(request, app.db);
    if (!caller) {
      return reply.code(401).send({ success: false, error: 'Authentication required to list system actors.' });
    }
    if (caller.role !== 'ADMIN' && caller.role !== 'APPROVER' && caller.role !== 'OPERATOR') {
      return reply.code(403).send({ success: false, error: 'Role not authorized to enumerate system accounts.' });
    }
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
        role: r.role ?? 'CUSTOMER',
      })),
    };
  });

  app.patch('/profile', async (request, reply) => {
    const caller = await verifyActiveSession(request, app.db);
    if (!caller) {
      return reply.code(401).send({ success: false, error: 'Authentication required.' });
    }
    const csrf = verifyCsrfForCookieAuth(request);
    if (!csrf.ok) {
      return reply.code(403).send({ success: false, error: csrf.reason || 'CSRF validation failed.' });
    }
    const schema = z.object({
      firstName: z.string().min(1).max(80).optional(),
      lastName: z.string().max(80).optional(),
      phone: z.string().max(40).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ success: false, error: 'Invalid profile update payload.' });
    }
    const now = Date.now();
    const updates: Record<string, unknown> = { updatedAt: now };
    if (parsed.data.firstName !== undefined) updates.firstName = parsed.data.firstName.trim();
    if (parsed.data.lastName !== undefined) updates.lastName = parsed.data.lastName.trim();
    await app.db.update(users).set(updates).where(eq(users.id, caller.sub));

    const [updatedUser] = await app.db.select().from(users).where(eq(users.id, caller.sub)).limit(1);
    if (updatedUser) {
      const [trav] = await app.db.select().from(travellers).where(eq(travellers.email, updatedUser.email)).limit(1);
      if (trav) {
        await app.db
          .update(travellers)
          .set({
            firstName: updatedUser.firstName ?? trav.firstName,
            lastName: updatedUser.lastName ?? trav.lastName,
            ...(parsed.data.phone !== undefined ? { phone: parsed.data.phone.trim() } : {}),
            updatedAt: now,
          })
          .where(eq(travellers.id, trav.id));
      }
    }
    const fullName = updatedUser
      ? `${updatedUser.firstName ?? ''} ${updatedUser.lastName ?? ''}`.trim() || updatedUser.email
      : caller.name;
    return reply.send({
      success: true,
      data: {
        id: caller.sub,
        email: caller.email,
        name: fullName,
        role: caller.role,
        phone: parsed.data.phone,
      },
    });
  });

  // ── Independent Customer Website Auth (/api/auth/customer/*) ───────────────
  const customerRegisterSchema = z
    .object({
      fullName: z.string().min(1, 'Full name is required.'),
      email: z.string().email(),
      phone: z.string().min(6).max(40).optional(),
      mobile: z.string().min(6).max(40).optional(),
      password: z.string().min(6, 'Password must be at least 6 characters.'),
      confirmPassword: z.string().min(6),
      acceptTerms: z.boolean().optional().default(true),
    })
    .refine((d) => d.password === d.confirmPassword, {
      message: 'Passwords do not match.',
      path: ['confirmPassword'],
    });

  app.register(
    async (customerAuth) => {
      customerAuth.post('/register', async (request, reply) => {
        const body = request.body as Record<string, unknown> | undefined;
        // Never allow privileged role injection via customer registration
        if (body && typeof body.role === 'string' && !isCustomerRole(body.role)) {
          await recordSecurityEvent(app.db, {
            eventType: 'PRIVILEGE_ESCALATION_BLOCKED',
            severity: 'HIGH',
            ipAddress: request.ip,
            endpoint: '/api/auth/customer/register',
            blocked: true,
            details: { attemptedRole: body.role },
          });
          return reply.code(403).send({
            success: false,
            error: 'Customer registration cannot assign administrative or staff privileges.',
          });
        }
        const parsed = customerRegisterSchema.safeParse(body);
        if (!parsed.success) {
          return reply.code(400).send({
            success: false,
            error: parsed.error.issues[0]?.message || 'Invalid registration data.',
          });
        }
        if (parsed.data.acceptTerms === false) {
          return reply.code(400).send({ success: false, error: 'You must accept the terms to register.' });
        }

        const email = parsed.data.email.trim().toLowerCase();
        const existing = await app.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
        if (existing.length > 0) {
          return reply.code(409).send({ success: false, error: 'An account with this email already exists.' });
        }

        const parts = parsed.data.fullName.trim().split(/\s+/);
        const firstName = parts[0] || 'Customer';
        const lastName = parts.slice(1).join(' ') || '';
        const phone = (parsed.data.phone || parsed.data.mobile || '').trim() || null;
        const rawVerifyToken = crypto.randomBytes(20).toString('hex');
        const id = `usr-${nanoid(10)}`;
        const now = Date.now();

        await app.db.insert(users).values({
          id,
          email,
          passwordHash: hashPassword(parsed.data.password),
          firstName,
          lastName,
          phone,
          role: 'TRAVELLER',
          emailVerified: 0,
          verificationTokenHash: hashToken(rawVerifyToken),
          createdAt: now,
          updatedAt: now,
        });

        await app.db.insert(travellers).values({
          id: `trav-${nanoid(10)}`,
          userId: id,
          firstName,
          lastName: lastName || firstName,
          email,
          phone,
          automationMode: 'AI_ASSISTED',
          createdAt: now,
          updatedAt: now,
        });

        const name = `${firstName} ${lastName}`.trim();
        const session = await createUserSession(
          app.db,
          { id, email, name, role: 'TRAVELLER' },
          false,
          'customer'
        );
        setSessionCookie(reply, session.token, session.ttlSeconds, request, 'customer');

        broadcastEvent('customer-registered', { userId: id, email, name, role: 'TRAVELLER', timestamp: now });

        return reply.code(201).send({
          success: true,
          data: {
            message: 'Customer account registered cleanly.',
            token: session.token,
            user: { id, email, name, role: 'TRAVELLER', phone, emailVerified: false },
            ...(process.env.NODE_ENV !== 'production' ? { verificationToken: rawVerifyToken } : {}),
          },
        });
      });

      customerAuth.post('/verify-email', async (request, reply) => {
        const schema = z.object({ token: z.string().min(8) });
        const parsed = schema.safeParse(request.body);
        if (!parsed.success) {
          return reply.code(400).send({ success: false, error: 'Verification token is required.' });
        }
        const [u] = await app.db
          .select()
          .from(users)
          .where(eq(users.verificationTokenHash, hashToken(parsed.data.token.trim())))
          .limit(1);
        if (!u) {
          return reply.code(400).send({ success: false, error: 'Invalid or already used verification token.' });
        }
        await app.db
          .update(users)
          .set({ emailVerified: 1, verificationTokenHash: null, updatedAt: Date.now() })
          .where(eq(users.id, u.id));
        return reply.send({ success: true, data: { message: 'Email address verified cleanly.', email: u.email } });
      });

      customerAuth.post('/login', async (request, reply) => {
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
            eventType: 'FAILED_CUSTOMER_AUTH',
            severity: 'MEDIUM',
            actorId: user?.id ?? null,
            ipAddress: request.ip,
            endpoint: '/api/auth/customer/login',
            blocked: true,
          });
          return reply.code(401).send({ success: false, error: 'Invalid email or password.' });
        }

        if (!isCustomerRole(user.role)) {
          return reply.code(403).send({
            success: false,
            error: 'Administrative staff accounts must sign in through the Admin Operations Website.',
          });
        }

        const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;
        const role = (user.role as UserRole) || 'TRAVELLER';
        const session = await createUserSession(
          app.db,
          { id: user.id, email: user.email, name, role },
          parsed.data.rememberMe,
          'customer'
        );
        setSessionCookie(reply, session.token, session.ttlSeconds, request, 'customer');
        reply.header('Cache-Control', 'no-store');
        return reply.send({
          success: true,
          data: {
            token: session.token,
            expiresAt: session.expiresAt,
            user: {
              id: user.id,
              email: user.email,
              name,
              role,
              phone: user.phone ?? null,
              emailVerified: Boolean(user.emailVerified),
            },
          },
        });
      });

      customerAuth.post('/logout', async (request, reply) => {
        const rawToken = extractRawToken(request, 'customer');
        if (rawToken) {
          await revokeSessionByToken(rawToken, app.db);
        }
        clearSessionCookie(reply, 'customer');
        reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        return reply.send({ success: true, data: { message: 'Customer logged out cleanly.' } });
      });

      customerAuth.get('/me', async (request, reply) => {
        reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        const sessionUser = await verifyActiveSession(request, app.db, 'customer');
        if (!sessionUser || !isCustomerRole(sessionUser.role)) {
          return reply.code(401).send({ success: false, error: 'Customer authentication required.' });
        }
        const [u] = await app.db.select().from(users).where(eq(users.id, sessionUser.sub)).limit(1);
        return reply.send({
          success: true,
          data: {
            id: sessionUser.sub,
            email: sessionUser.email,
            name: sessionUser.name,
            role: sessionUser.role,
            phone: u?.phone ?? null,
            emailVerified: Boolean(u?.emailVerified),
          },
        });
      });
    },
    { prefix: '/customer' }
  );

  // ── Independent Admin Website Auth (/api/auth/admin/*) ─────────────────────
  app.register(
    async (adminAuth) => {
      adminAuth.post('/login', async (request, reply) => {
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
            eventType: 'FAILED_ADMIN_AUTH',
            severity: 'MEDIUM',
            actorId: user?.id ?? null,
            ipAddress: request.ip,
            endpoint: '/api/auth/admin/login',
            blocked: true,
          });
          return reply.code(401).send({ success: false, error: 'Invalid administrator credentials.' });
        }

        // Strict RBAC barrier: Customer credentials MUST be rejected on the Admin Website
        if (!isAdminRole(user.role)) {
          await recordSecurityEvent(app.db, {
            eventType: 'CUSTOMER_ADMIN_LOGIN_BLOCKED',
            severity: 'HIGH',
            actorId: user.id,
            actorRole: user.role ?? 'TRAVELLER',
            ipAddress: request.ip,
            endpoint: '/api/auth/admin/login',
            blocked: true,
            details: { email: user.email },
          });
          return reply.code(403).send({
            success: false,
            error: 'Access denied: Customer credentials cannot sign in to the Administrative Portal.',
          });
        }

        const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;
        const role = user.role as UserRole;
        const session = await createUserSession(
          app.db,
          { id: user.id, email: user.email, name, role },
          parsed.data.rememberMe,
          'admin'
        );
        setSessionCookie(reply, session.token, session.ttlSeconds, request, 'admin');
        reply.header('Cache-Control', 'no-store');
        return reply.send({
          success: true,
          data: {
            token: session.token,
            expiresAt: session.expiresAt,
            user: { id: user.id, email: user.email, name, role },
          },
        });
      });

      adminAuth.post('/logout', async (request, reply) => {
        const rawToken = extractRawToken(request, 'admin');
        if (rawToken) {
          await revokeSessionByToken(rawToken, app.db);
        }
        clearSessionCookie(reply, 'admin');
        reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        return reply.send({ success: true, data: { message: 'Administrator logged out cleanly.' } });
      });

      adminAuth.get('/me', async (request, reply) => {
        reply.header('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        const sessionUser = await verifyActiveSession(request, app.db, 'admin');
        if (!sessionUser) {
          return reply.code(401).send({ success: false, error: 'Administrator authentication required.' });
        }
        if (!isAdminRole(sessionUser.role)) {
          return reply.code(403).send({ success: false, error: 'Administrative permissions required.' });
        }
        return reply.send({
          success: true,
          data: {
            id: sessionUser.sub,
            email: sessionUser.email,
            name: sessionUser.name,
            role: sessionUser.role,
          },
        });
      });

      adminAuth.get('/setup-status', async () => {
        const existing = await app.db.select({ id: users.id }).from(users).limit(1);
        return { success: true, data: { needsInitialAdmin: existing.length === 0 } };
      });
    },
    { prefix: '/admin' }
  );
}
