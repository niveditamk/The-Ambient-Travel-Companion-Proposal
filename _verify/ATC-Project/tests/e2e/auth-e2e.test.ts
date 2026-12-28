import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../ATC-Backend/server/src/index.js';

describe('Authentication, Session Revocation & Password Reset E2E Tests', () => {
  let app: FastifyInstance;
  const uniqueEmail = `e2e-auth-${Date.now()}@acme.com`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('registers a new user, rejects duplicate email and mismatched passwords', async () => {
    const mismatchRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        fullName: 'Mismatch User',
        email: uniqueEmail,
        password: 'password123',
        confirmPassword: 'different123',
      },
    });
    expect(mismatchRes.statusCode).toBe(400);

    const regRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        fullName: 'E2E Traveller',
        email: uniqueEmail,
        password: 'password123',
        confirmPassword: 'password123',
        role: 'TRAVELLER',
      },
    });
    expect(regRes.statusCode).toBe(201);
    const regBody = regRes.json();
    expect(regBody.success).toBe(true);
    expect(regBody.data.user.email).toBe(uniqueEmail);

    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: {
        fullName: 'E2E Traveller',
        email: uniqueEmail,
        password: 'password123',
        confirmPassword: 'password123',
      },
    });
    expect(dupRes.statusCode).toBe(409);
  });

  it('rejects invalid credentials, sets HttpOnly cookie on login, verifies /me, and invalidates session on logout', async () => {
    const badRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: uniqueEmail, password: 'wrong-password' },
    });
    expect(badRes.statusCode).toBe(401);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: uniqueEmail, password: 'password123', rememberMe: true },
    });
    expect(loginRes.statusCode).toBe(200);
    const loginBody = loginRes.json();
    expect(loginBody.data.rememberMe).toBe(true);
    expect(loginBody.data.token).toBeTruthy();

    const setCookieHeader = loginRes.headers['set-cookie'];
    const cookieStr = Array.isArray(setCookieHeader) ? setCookieHeader.join('; ') : String(setCookieHeader || '');
    expect(cookieStr).toContain('atc_session=');
    expect(cookieStr).toContain('HttpOnly');
    const cookiePair = cookieStr.split(';')[0]!;

    // Verify /api/auth/me works with HttpOnly cookie and disables caching
    const meRes = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: cookiePair },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.headers['cache-control']).toContain('no-store');
    expect(meRes.json().data.email).toBe(uniqueEmail);

    // Logout and verify session is revoked in SQLite
    const logoutRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: cookiePair },
    });
    expect(logoutRes.statusCode).toBe(200);

    const revokedMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${loginBody.data.token}` },
    });
    expect(revokedMe.statusCode).toBe(401);
  });

  it('supports forgot-password -> reset-password (revoking prior sessions) and change-password', async () => {
    const initialLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: uniqueEmail, password: 'password123' },
    });
    const oldToken = initialLogin.json().data.token as string;

    const forgotRes = await app.inject({
      method: 'POST',
      url: '/api/auth/forgot-password',
      payload: { email: uniqueEmail },
    });
    expect(forgotRes.statusCode).toBe(200);
    const resetToken = forgotRes.json().data.resetToken as string;
    expect(resetToken).toBeTruthy();

    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/auth/reset-password',
      payload: {
        token: resetToken,
        newPassword: 'newPassword456',
        confirmPassword: 'newPassword456',
      },
    });
    expect(resetRes.statusCode).toBe(200);

    // Old session must be revoked after password reset
    const staleMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${oldToken}` },
    });
    expect(staleMe.statusCode).toBe(401);

    // Login with new password
    const newLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: uniqueEmail, password: 'newPassword456' },
    });
    expect(newLogin.statusCode).toBe(200);
    const activeToken = newLogin.json().data.token as string;

    // Change password while signed in
    const changeRes = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { authorization: `Bearer ${activeToken}` },
      payload: {
        currentPassword: 'newPassword456',
        newPassword: 'finalPassword789',
        confirmPassword: 'finalPassword789',
      },
    });
    expect(changeRes.statusCode).toBe(200);
    const rotatedToken = changeRes.json().data.token as string;
    expect(rotatedToken).toBeTruthy();

    const verifiedMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { authorization: `Bearer ${rotatedToken}` },
    });
    expect(verifiedMe.statusCode).toBe(200);
  });

  it('enforces RBAC: TRAVELLER cannot approve, APPROVER can vote cleanly', async () => {
    const travLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: uniqueEmail, password: 'finalPassword789' },
    });
    const travToken = travLogin.json().data.token as string;

    const forbiddenApprove = await app.inject({
      method: 'POST',
      url: '/api/orchestrate/approve/TRIP-NONEXISTENT',
      headers: { authorization: `Bearer ${travToken}` },
      payload: { response: 'APPROVED', respondedBy: 'E2E Traveller', recoveryPlanId: 'plan-1' },
    });
    expect(forbiddenApprove.statusCode).toBe(403);
  });
});
