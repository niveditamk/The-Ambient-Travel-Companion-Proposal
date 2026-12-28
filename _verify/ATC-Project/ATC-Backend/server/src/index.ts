import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

for (const envCandidate of [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../.env'),
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'),
]) {
  if (fs.existsSync(envCandidate)) {
    dotenv.config({ path: envCandidate, override: false });
  }
}
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { createDatabase, initializeDatabase } from './db/connection.js';
import { ensureDefaultUsers } from './middleware/auth.js';
import { ensureSampleTripData } from './db/ensure-sample-data.js';
import { ensureDefaultWorkflowState } from './services/hybrid-workflow.service.js';
import { authRoutes } from './routes/auth.routes.js';
import { travellerRoutes } from './routes/traveller.routes.js';
import { tripRoutes } from './routes/trip.routes.js';
import { meetingRoutes } from './routes/meeting.routes.js';
import { hotelRoutes } from './routes/hotel.routes.js';
import { flightLegRoutes } from './routes/flight-leg.routes.js';
import { systemRoutes } from './routes/system.routes.js';
import { orchestrationRoutes } from './routes/orchestration.routes.js';
import { eventRoutes } from './routes/event.routes.js';
import { notificationRoutes } from './routes/notification.routes.js';
import { recoveryRoutes } from './routes/recovery.routes.js';
import { verificationRoutes } from './routes/verification.routes.js';
import { mlRoutes } from './routes/ml.routes.js';
import { analyticsRoutes } from './routes/analytics.routes.js';
import { hybridWorkflowRoutes } from './routes/hybrid-workflow.routes.js';
import { researchRoutes } from './routes/research.routes.js';
import { customerRoutes } from './routes/customer.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { initSSE } from './sse/flight-events.js';
import { PersistentEventWorker } from './services/event-worker.service.js';
import { validateSecuritySecretsInProduction } from './services/security.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    db: ReturnType<typeof createDatabase>;
    eventWorker: PersistentEventWorker;
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

export async function buildApp() {
  validateSecuritySecretsInProduction();
  const db = createDatabase();
  await initializeDatabase(db);
  await ensureDefaultUsers(db);
  if (process.env.NODE_ENV !== 'production' && process.env.ATC_DISABLE_DEMO_SEED !== 'true') {
    await ensureSampleTripData(db);
  }
  await ensureDefaultWorkflowState(db);

  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
    },
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      const allowed = new Set([
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',
        'http://127.0.0.1:5174',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:3001',
        'http://127.0.0.1:3001',
        'http://127.0.0.1:3115',
        ...(process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
      ]);
      if (allowed.has(origin)) return cb(null, true);
      return cb(new Error(`Origin ${origin} not permitted by ATC CORS policy`), false);
    },
    credentials: true,
  });
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(rateLimit, {
    max: Number(process.env.RATE_LIMIT_MAX || '5000'),
    timeWindow: '1 minute',
    skipOnError: true,
  });
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'ATC — Agentic AI-Based Travel Disruption Prediction & Automated Itinerary Rescheduling System',
        description: 'Enterprise Agentic AI Travel Disruption Management Platform (Fastify + Drizzle SQLite + ADK + Python ML)',
        version: '0.1.0',
      },
      servers: [{ url: 'http://127.0.0.1:3000', description: 'Local ATC Server' }],
    },
  });
  await app.register(swaggerUi, {
    routePrefix: '/documentation',
    uiConfig: { docExpansion: 'list', deepLinking: false },
  });
  app.decorate('db', db);
  const eventWorker = new PersistentEventWorker(db, Number(process.env.EVENT_WORKER_POLL_MS || '1000'));
  app.decorate('eventWorker', eventWorker);

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(travellerRoutes, { prefix: '/api/travellers' });
  await app.register(tripRoutes, { prefix: '/api/trips' });
  await app.register(meetingRoutes, { prefix: '/api/meetings' });
  await app.register(hotelRoutes, { prefix: '/api/hotels' });
  await app.register(flightLegRoutes, { prefix: '/api/flight-legs' });
  await app.register(systemRoutes, { prefix: '/api' });
  await app.register(orchestrationRoutes, { prefix: '/api/orchestrate' });
  await app.register(eventRoutes, { prefix: '/api/events' });
  await app.register(notificationRoutes, { prefix: '/api/notifications' });
  await app.register(recoveryRoutes, { prefix: '/api/recovery' });
  await app.register(verificationRoutes, { prefix: '/api/verifications' });
  await app.register(mlRoutes, { prefix: '/api/ml' });
  await app.register(analyticsRoutes, { prefix: '/api/analytics' });
  await app.register(hybridWorkflowRoutes, { prefix: '/api/workflow' });
  await app.register(researchRoutes, { prefix: '/api/research' });
  await app.register(customerRoutes, { prefix: '/api/customer' });
  await app.register(adminRoutes, { prefix: '/api/admin' });

  initSSE(app, db);

  await eventWorker.recoverOnStartup();
  const autoStartWorker =
    process.env.DISABLE_EVENT_WORKER !== 'true' &&
    (process.env.VITEST !== 'true' || process.env.ENABLE_EVENT_WORKER === 'true');
  if (autoStartWorker) {
    eventWorker.start();
    const startupTrigger = setTimeout(() => {
      void eventWorker.trigger();
    }, 100);
    app.addHook('onClose', async () => {
      clearTimeout(startupTrigger);
    });
  }
  app.addHook('onClose', async () => {
    eventWorker.stop();
  });

  // Serve built portal assets when present (used in standalone / desktop .exe mode)
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const portalDistCandidates = [
    process.env.PORTAL_DIST_DIR,
    process.env.DASHBOARD_DIST_DIR,
    process.env.ADMIN_DIST_DIR,
    path.resolve(__dirname, '../../../ATC-Admin-Website/dist'),
    path.resolve(__dirname, '../../../ATC-Customer-Website/dist'),
  ].filter(Boolean) as string[];
  const portalDist =
    portalDistCandidates.find((dir) => fs.existsSync(path.join(path.resolve(dir), 'index.html'))) ||
    path.resolve(__dirname, '../../../ATC-Admin-Website/dist');

  if (fs.existsSync(path.join(path.resolve(portalDist), 'index.html'))) {
    const resolvedPortalDist = path.resolve(portalDist);
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api')) {
        return reply.code(404).send({ success: false, error: 'API endpoint not found' });
      }
      const cleanPath = request.url.split('?')[0] || '/';
      const candidate = path.normalize(path.join(resolvedPortalDist, cleanPath));
      if (candidate.startsWith(resolvedPortalDist) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate);
        return reply.type(MIME_TYPES[ext] || 'application/octet-stream').send(fs.createReadStream(candidate));
      }
      return reply.type('text/html; charset=utf-8').send(fs.createReadStream(path.join(resolvedPortalDist, 'index.html')));
    });
  }

  app.setErrorHandler((error: Error & { statusCode?: number; issues?: unknown }, request, reply) => {
    const statusCode = error.statusCode ?? (error.name === 'ZodError' ? 400 : 500);
    request.log.error({ err: error, statusCode, url: request.url, method: request.method });
    reply.status(statusCode).send({
      success: false,
      error: error.message || 'Internal Server Error',
      statusCode,
      ...(error.issues ? { details: error.issues } : {}),
    });
  });

  return app;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();

if (isDirectRun) {
  const start = async () => {
    const app = await buildApp();
    const port = parseInt(process.env.PORT || '3000', 10);
    const address = await app.listen({ port, host: process.env.HOST || '0.0.0.0' });
    console.log(`ATC Server listening at ${address}`);

    const shutdown = async () => {
      await app.close();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  };

  start().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
