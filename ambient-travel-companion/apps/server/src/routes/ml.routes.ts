import type { FastifyInstance } from 'fastify';

async function proxyMl(path: string, method: 'GET' | 'POST', payload: unknown, reply: any) {
  const baseUrl = (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');
  try {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(payload ?? {}) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
    const body = await res.json();
    return reply.code(res.status).send({ success: res.ok, data: body });
  } catch (err) {
    return reply.code(503).send({
      success: false,
      error: err instanceof Error ? err.message : 'Python ML service unavailable on port 8000',
    });
  }
}

export async function mlRoutes(app: FastifyInstance) {
  app.get('/models', async (_request, reply) => proxyMl('/analytics/models', 'GET', undefined, reply));
  app.post('/retrain', async (request, reply) => proxyMl('/analytics/retrain', 'POST', request.body, reply));
  app.post('/predict-disruption', async (request, reply) => proxyMl('/predict/disruption', 'POST', request.body, reply));
  app.post('/predict-arrival', async (request, reply) => proxyMl('/predict/arrival', 'POST', request.body, reply));
  app.post('/predict-risk', async (request, reply) => proxyMl('/predict/risk', 'POST', request.body, reply));
  app.post('/predict-connection', async (request, reply) => proxyMl('/predict/connection', 'POST', request.body, reply));
  app.post('/compose-notification', async (request, reply) => proxyMl('/compose-notification', 'POST', request.body, reply));
  app.post('/evaluate', async (request, reply) => proxyMl('/evaluate', 'POST', request.body, reply));
  app.post('/feedback-evaluate', async (request, reply) => proxyMl('/feedback/evaluate', 'POST', request.body, reply));
  app.post('/research-evaluate', async (request, reply) => proxyMl('/research/evaluate-metrics', 'POST', request.body, reply));
}
