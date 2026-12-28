import type { FastifyInstance } from 'fastify';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: Error & { statusCode?: number }, request, reply) => {
    const statusCode = error.statusCode ?? 500;
    const message = error.message ?? 'Internal Server Error';

    request.log.error({
      err: error,
      statusCode,
      url: request.url,
      method: request.method,
    });

    reply.status(statusCode).send({
      error: true,
      statusCode,
      message,
      ...(process.env.NODE_ENV !== 'production' && { stack: error.stack }),
    });
  });
}
