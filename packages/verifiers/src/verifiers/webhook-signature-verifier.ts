/**
 * Webhook Signature Verifier
 * 
 * Prevents unauthorized external actions by verifying webhook signatures
 * using SHA256 HMAC. Critical for external provider callbacks (MCP servers,
 * OAuth providers, etc.) must be backend-enforced (frontend-only checks
 * insufficient).
 * 
 * Signature format: signature = HMAC_SHA256(secret, payload)
 * Header: X-Signature or X-Hub-Signature-256
 */

import crypto from 'crypto';

/**
 * Verifies a webhook signature from a provider
 * 
 * @param payload The raw request body (Buffer or string)
 * @param signature The signature header value (e.g., 'sha256=abc123...')
 * @param secret The webhook secret shared with the provider
 * @param algorithm The hashing algorithm (default: 'sha256')
 * @returns Whether the signature is valid
 */
export function verifyWebhookSignature(
  payload: Buffer | string,
  signature: string,
  secret: string,
  algorithm: 'sha256' | 'sha1' = 'sha256'
): boolean {
  if (!signature || !secret) {
    console.warn('Webhook signature verification failed: missing signature or secret');
    return false;
  }

  // Parse the signature format: "sha256=abc123..." or just "abc123..."
  const providedSig = signature.startsWith('sha256=') 
    ? signature.slice('sha256'.length) 
    : signature.startsWith('sha1=') 
      ? signature.slice('sha1'.length) 
      : signature;

  // Compute the expected signature
  const hmac = crypto.createHmac(algorithm, secret);
  hmac.update(typeof payload === 'string' ? payload : payload.toString());
  const expectedSig = hmac.digest('hex');

  // Secure compare to prevent timing attacks
  const isValid = crypto.timingSafeEqual(
    Buffer.from(expectedSig, 'hex'),
    Buffer.from(providedSig, 'hex')
  );

  return isValid === 1;
}

/**
 * Express middleware for webhook signature verification
 * 
 * @param secret The webhook secret shared with the provider
 * @param headerName The header name containing the signature (default: 'x-signature')
 * @param algorithm The hashing algorithm (default: 'sha256')
 */
export function webhookMiddleware(
  secret: string,
  headerName: string = 'x-signature',
  algorithm: 'sha256' | 'sha1' = 'sha256'
) {
  return async (req: any, reply: any, next: () => void) => {
    const signature = req.headers[headerName];
    const payload = req.body || '';

    const isValid = verifyWebhookSignature(payload, signature, secret, algorithm);

    if (!isValid) {
      console.warn(`Webhook signature verification FAILED for ${req.path}`);
      reply.code(401).send({
        error: 'Invalid webhook signature',
        message: 'Request signature could not be verified',
      });
      return;
    }

    console.log(`Webhook signature verification PASSED for ${req.path}`);
    next();
  };
}

/**
 * Fastify plugin for webhook signature verification
 * 
 * @param secret The webhook secret shared with the provider
 * @param options Additional options
 * @param options.headerName The header name containing the signature (default: 'x-signature')
 * @param options.bodyParser Skip body parsing (default: false)
 */
export function fastifyWebhookPlugin(
  secret: string,
  options: { headerName?: string; algorithm?: 'sha256' | 'sha1' } = {}
) {
  return {
    name: 'fastify-webhook-signature',
    register: async function(fastify, opts) {
      const headerName = options.headerName || 'x-signature';
      const algorithm = options.algorithm || 'sha256';

      fastify.addHook('onRequest', async (request, next) => {
        const signature = request.headers[headerName];
        const payload = typeof request.body === 'string' 
          ? request.body 
          : JSON.stringify(request.body);

        const isValid = verifyWebhookSignature(payload, signature, secret, algorithm);

        if (!isValid) {
          request.log.warn(`Webhook signature verification FAILED: ${request.method} ${request.url}`);
          request.reply.code(401).send({
            error: 'Invalid webhook signature',
            message: 'Request signature could not be verified',
          });
          return;
        }

        request.log.info(`Webhook signature verification PASSED: ${request.method} ${request.url}`);
        next();
      });
    },
  };
}

export { } from 'crypto'; // Type support for crypto module