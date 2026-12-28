import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.env.DATABASE_URL = path.resolve(__dirname, '../../database/atc-test.db');

describe('Server OpenAPI / Swagger & Health Contract', () => {
  let app: any;

  beforeAll(async () => {
    const { buildApp } = await import('../src/index.js');
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('serves live OpenAPI 3.0 schema at /documentation/json and health endpoint', async () => {
    const specRes = await app.inject({ method: 'GET', url: '/documentation/json' });
    expect(specRes.statusCode).toBe(200);
    const spec = specRes.json();
    expect(spec.openapi).toMatch(/^3\./);
    expect(spec.info.title).toBe(
      'ATC — Agentic AI-Based Travel Disruption Prediction & Automated Itinerary Rescheduling System'
    );
    expect(Object.keys(spec.paths).length).toBeGreaterThan(10);

    const health = await app.inject({ method: 'GET', url: '/api/health' });
    expect(health.statusCode).toBe(200);
    expect(health.json().status).toBe('healthy');
  });
});
