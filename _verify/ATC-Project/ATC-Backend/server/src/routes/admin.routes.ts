import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  approvals,
  auditLogs,
  bookings,
  decisions,
  executionRecords,
  flightLegs,
  notifications,
  recoveryPlans,
  securityEvents,
  travellers,
  trips,
  users,
} from '../db/schema.js';
import {
  ADMIN_PORTAL_ROLES,
  authenticateRequest,
  hashPassword,
  isCustomerRole,
  type UserRole,
} from '../middleware/auth.js';
import { recordAuditEntry } from '../services/security.service.js';

async function probeMlHealth(): Promise<{ online: boolean; status: string }> {
  const baseUrl = (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(1500) });
    return { online: res.ok, status: res.ok ? 'healthy' : `HTTP_${res.status}` };
  } catch {
    return { online: false, status: 'offline' };
  }
}

const adminCreateUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  firstName: z.string().min(1),
  lastName: z.string().optional().default(''),
  role: z.enum(['ADMIN', 'APPROVER', 'OPERATOR', 'VIEWER', 'CUSTOMER']),
});

export async function adminRoutes(app: FastifyInstance) {
  // Enforce Admin Portal authorization on every /api/admin route
  app.addHook('preHandler', async (request, reply) => {
    const user = await authenticateRequest(app.db, request, reply, ADMIN_PORTAL_ROLES);
    if (!user) return reply;
  });

  // GET /api/admin/overview — Live system summary for Operations Command Overview
  app.get('/overview', async () => {
    const t0 = Date.now();
    const [allUsers, allTrips, allLegs, allPlans, allApprovals, allNotifs, allBookings, allExecs, allDecs, mlHealth] =
      await Promise.all([
        app.db.select().from(users),
        app.db.select().from(trips),
        app.db.select().from(flightLegs),
        app.db.select().from(recoveryPlans),
        app.db.select().from(approvals),
        app.db.select().from(notifications),
        app.db.select().from(bookings),
        app.db.select().from(executionRecords),
        app.db.select().from(decisions),
        probeMlHealth(),
      ]);

    const customers = allUsers.filter((u) => isCustomerRole(u.role));
    const customerTripIds = new Set(allTrips.map((t) => t.customerId).filter(Boolean));
    const upcomingFlights = allLegs.filter((l) => l.status === 'SCHEDULED' || l.status === 'ON_TIME');
    const delayedFlights = allLegs.filter((l) => l.status === 'DELAYED' || (l.delayMinutes ?? 0) >= 15);
    const cancelledFlights = allLegs.filter((l) => l.status === 'CANCELLED');
    const pendingApprovals = allPlans.filter((p) => p.status === 'PROPOSED' || p.status === 'AWAITING_APPROVAL');
    const completedRecoveries = allPlans.filter((p) => p.status === 'APPROVED' || p.status === 'EXECUTED').length +
      allExecs.filter((e) => e.status === 'VERIFIED').length;
    const failedRecoveries = allPlans.filter((p) => p.status === 'REJECTED').length +
      allExecs.filter((e) => e.status === 'FAILED').length;

    return {
      success: true,
      data: {
        counts: {
          totalUsers: allUsers.length,
          customers: customers.length,
          activeCustomers: customerTripIds.size,
          totalTrips: allTrips.length,
          totalFlights: allLegs.length,
          upcomingFlights: upcomingFlights.length,
          confirmedBookings: allBookings.filter((b) => b.status === 'CONFIRMED').length,
          delayedFlights: delayedFlights.length,
          cancelledFlights: cancelledFlights.length,
          disruptedFlights: delayedFlights.length + cancelledFlights.length,
          pendingApprovals: pendingApprovals.length,
          completedRecoveries,
          failedRecoveries,
          aiRecommendations: allDecs.length,
          totalApprovalsRecorded: allApprovals.length,
          totalNotifications: allNotifs.length,
          notificationsDelivered: allNotifs.filter((n) => n.status === 'SENT').length,
          totalBookings: allBookings.length,
        },
        mlStatus: mlHealth,
        apiResponseMs: Math.max(1, Date.now() - t0),
      },
    };
  });

  // GET /api/admin/customers — Enumerate registered customer accounts with trip/booking telemetry
  app.get('/customers', async () => {
    const [allUsers, allTravellers, allTrips, allBookings] = await Promise.all([
      app.db.select().from(users).orderBy(desc(users.createdAt)),
      app.db.select().from(travellers),
      app.db.select().from(trips),
      app.db.select().from(bookings),
    ]);

    const travByEmail = new Map(allTravellers.map((t) => [t.email.toLowerCase(), t]));
    const customerList = allUsers
      .filter((u) => isCustomerRole(u.role))
      .map((u) => {
        const trav = travByEmail.get(u.email.toLowerCase());
        const userTrips = allTrips.filter(
          (t) => t.customerId === u.id || (trav && t.travellerId === trav.id),
        );
        const userBookings = allBookings.filter((b) => b.customerId === u.id);
        return {
          id: u.id,
          email: u.email,
          name: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email,
          role: u.role ?? 'CUSTOMER',
          travellerId: trav?.id ?? null,
          phone: trav?.phone ?? null,
          tripsCount: userTrips.length,
          bookingsCount: userBookings.length,
          createdAt: u.createdAt,
        };
      });

    return { success: true, data: customerList };
  });

  // POST /api/admin/users — Administrator-controlled provisioning of privileged or customer accounts
  app.post('/users', async (request, reply) => {
    const caller = await authenticateRequest(app.db, request, reply, ['ADMIN']);
    if (!caller) return;

    const parsed = adminCreateUserSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid user creation payload.',
      });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await app.db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return reply.code(409).send({ success: false, error: 'Account email already exists.' });
    }

    const id = `usr-${nanoid(10)}`;
    const now = Date.now();
    await app.db.insert(users).values({
      id,
      email,
      passwordHash: hashPassword(parsed.data.password),
      firstName: parsed.data.firstName.trim(),
      lastName: parsed.data.lastName.trim(),
      role: parsed.data.role as UserRole,
      createdAt: now,
      updatedAt: now,
    });

    if (parsed.data.role === 'CUSTOMER') {
      await app.db.insert(travellers).values({
        id: `trav-${nanoid(10)}`,
        userId: id,
        firstName: parsed.data.firstName.trim(),
        lastName: parsed.data.lastName.trim() || parsed.data.firstName.trim(),
        email,
        createdAt: now,
        updatedAt: now,
      });
    }

    await recordAuditEntry(app.db, {
      entityType: 'USER_ACCOUNT',
      entityId: id,
      action: 'ADMIN_USER_PROVISIONED',
      actorId: caller.sub,
      actorRole: caller.role,
      actorType: 'USER',
      after: { id, email, role: parsed.data.role },
    });

    return reply.code(201).send({
      success: true,
      data: {
        id,
        email,
        name: `${parsed.data.firstName} ${parsed.data.lastName}`.trim(),
        role: parsed.data.role,
      },
    });
  });

  // GET /api/admin/audit-logs — Full audit trail + security event feed
  app.get('/audit-logs', async () => {
    const [audits, sec] = await Promise.all([
      app.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(150),
      app.db.select().from(securityEvents).orderBy(desc(securityEvents.createdAt)).limit(100),
    ]);
    return { success: true, data: { auditLogs: audits, securityEvents: sec } };
  });

  // GET /api/admin/bookings — All customer bookings synchronized with trips
  app.get('/bookings', async () => {
    const rows = await app.db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(200);
    return { success: true, data: rows };
  });

  // GET /api/admin/users & PATCH /api/admin/users/:id/role — Staff & role governance
  app.get('/users', async () => {
    const rows = await app.db
      .select({
        id: users.id,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));
    return {
      success: true,
      data: rows.map((r) => ({
        ...r,
        name: `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim() || r.email,
      })),
    };
  });

  app.patch<{ Params: { id: string } }>('/users/:id/role', async (request, reply) => {
    const caller = await authenticateRequest(app.db, request, reply, ['ADMIN']);
    if (!caller) return;
    const parsed = z
      .object({ role: z.enum(['ADMIN', 'APPROVER', 'OPERATOR', 'VIEWER', 'TRAVELLER', 'CUSTOMER']) })
      .safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ success: false, error: 'Invalid role assignment.' });

    const [target] = await app.db.select().from(users).where(eq(users.id, request.params.id)).limit(1);
    if (!target) return reply.code(404).send({ success: false, error: 'User not found.' });

    await app.db
      .update(users)
      .set({ role: parsed.data.role, updatedAt: Date.now() })
      .where(eq(users.id, target.id));

    await recordAuditEntry(app.db, {
      entityType: 'USER_ROLE',
      entityId: target.id,
      action: 'ROLE_UPDATED',
      actorId: caller.sub,
      actorRole: caller.role,
      actorType: 'USER',
      before: { role: target.role },
      after: { role: parsed.data.role },
    });

    return { success: true, data: { id: target.id, email: target.email, role: parsed.data.role } };
  });
}
