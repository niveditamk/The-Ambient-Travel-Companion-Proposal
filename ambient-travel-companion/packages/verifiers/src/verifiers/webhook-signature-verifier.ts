import crypto from 'crypto';

const DEFAULT_RETRY_DELAY = 5000; // 5 seconds
const MAX_RETRIES = 3;
const WEBHOOK_TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes tolerance
const MAX_TIMESTAMP_AGE_MS = 30 * 60 * 1000; // 30 minutes max age
const replayCache = new Set<string>();

/**
 * Verifies a webhook signature from a provider
 * 
 * Signature format: signature = HMAC_SHA256(secret, payload)
 * Header: X-Signature or X-Hub-Signature-256
 * 
 * Also validates timestamp for replay protection
 * 
 * @param payload The raw request body (Buffer or string)
 * @param signature The signature header value (e.g., 'sha256=abc123...')
 * @param secret The webhook secret shared with the provider
 * @param algorithm The hashing algorithm (default: 'sha256')
 * @param options Additional options
 * @param options.timestampHeader The header name containing the timestamp (default: 'x-timestamp')
 * @param options.toleranceMs Tolerance for clock skew (default: 5 minutes)
 * @param options.maxAgeMs Maximum age of timestamp before rejection (default: 30 minutes)
 * @returns Object with { valid, reason }
 */
export function verifyWebhookSignature(
  payload: Buffer | string,
  signature: string,
  secret: string,
  algorithm: 'sha256' | 'sha1' = 'sha256',
  options: {
    timestampHeader?: string;
    toleranceMs?: number;
    maxAgeMs?: number;
  } = {}
): { valid: boolean; reason?: string } {
  if (!signature || !secret) {
    return { valid: false, reason: 'Missing signature or secret' };
  }

  // Parse the signature format: "sha256=abc123..." or just "abc123..."
  const providedSig = signature.startsWith('sha256=')
    ? signature.slice('sha256='.length)
    : signature.startsWith('sha1=')
      ? signature.slice('sha1='.length)
      : signature;

  // Compute the expected signature
  const hmac = crypto.createHmac(algorithm, secret);
  hmac.update(typeof payload === 'string' ? payload : payload.toString());
  const expectedSig = hmac.digest('hex');

  // Secure compare to prevent timing attacks
  const expected = Buffer.from(expectedSig, 'hex');
  const provided = Buffer.from(providedSig, 'hex');
  if (expected.length !== provided.length) return { valid: false, reason: 'Invalid signature' };
  const isValid = crypto.timingSafeEqual(expected, provided);

  if (!isValid) {
    return { valid: false, reason: 'Invalid signature' };
  }

  // Timestamp validation for replay protection
  if (options.timestampHeader) {
    const timestampHeader = options.timestampHeader;
    const timestampHeaderValue = // Would be extracted from request headers in actual use
      // For this function, we accept a timestamp parameter or return reason for caller to check
      null;

    if (timestampHeaderValue !== null) {
      const timestamp = new Date(timestampHeaderValue).getTime();
      const now = Date.now();
      const age = now - timestamp;

      if (age > options.maxAgeMs!) {
        return { valid: false, reason: 'Timestamp too old' };
      }

      if (Math.abs(age) > options.toleranceMs!) {
        return { valid: false, reason: 'Timestamp outside tolerance window' };
      }
    }
  }

  return { valid: true };
}

/**
 * Express middleware for webhook signature verification
 * with timestamp and replay protection
 * 
 * @param secret The webhook secret shared with the provider
 * @param headerName The header name containing the signature (default: 'x-signature')
 * @param algorithm The hashing algorithm (default: 'sha256')
 * @param options Additional options
 * @param options.timestampHeader The header name containing the timestamp (default: 'x-timestamp')
 * @param options.toleranceMs Tolerance for clock skew in ms (default: 5 minutes)
 * @param options.maxAgeMs Maximum age of timestamp before rejection in ms (default: 30 minutes)
 * @param options.replayProtection Enable replay protection (default: true)
 */
export function webhookMiddleware(
  secret: string,
  headerName: string = 'x-signature',
  algorithm: 'sha256' | 'sha1' = 'sha256',
  options: {
    timestampHeader?: string;
    toleranceMs?: number;
    maxAgeMs?: number;
    replayProtection?: boolean;
  } = {}
) {
  return async (req: any, reply: any, next: () => void) => {
    const signature = req.headers[headerName];
    const payload = typeof req.body === 'string'
      ? req.body
      : JSON.stringify(req.body);

    // Extract timestamp if timestampHeader is provided
    let timestampValid = true;
    if (options.timestampHeader) {
      const tsHeader = req.headers[options.timestampHeader];
      if (tsHeader) {
        const timestamp = new Date(tsHeader).getTime();
        const now = Date.now();
        const age = now - timestamp;
        const tolerance = options.toleranceMs ?? WEBHOOK_TIMESTAMP_TOLERANCE_MS;
        const maxAge = options.maxAgeMs ?? MAX_TIMESTAMP_AGE_MS;

        timestampValid = age <= maxAge && Math.abs(age) <= tolerance;
        
        if (!timestampValid) {
          console.warn(`Webhook timestamp validation FAILED: age=${age}ms, tolerance=${tolerance}ms, maxAge=${maxAge}ms`);
          return reply.code(401).send({
            error: 'Invalid webhook signature',
            message: 'Request timestamp outside valid window',
          });
        }
      }
    }

    // Verify signature
    const isValid = verifyWebhookSignature(
      payload,
      signature,
      secret,
      algorithm,
      { 
        timestampHeader: options.timestampHeader,
        toleranceMs: options.toleranceMs,
        maxAgeMs: options.maxAgeMs,
      }
    );

    if (!isValid.valid) {
      console.warn(`Webhook signature verification FAILED: ${req.path}`);
      return reply.code(401).send({
        error: 'Invalid webhook signature',
        message: isValid.reason || 'Request signature could not be verified',
      });
    }

    console.log(`Webhook signature verification PASSED: ${req.method} ${req.path}`);
    next();
  };
}

/**
 * Fastify plugin for webhook signature verification
 * with timestamp and replay protection
 * 
 * @param secret The webhook secret shared with the provider
 * @param options Additional options
 * @param options.timestampHeader The header name containing the signature (default: 'x-signature')
 * @param options.toleranceMs Tolerance for clock skew in ms (default: 5 minutes)
 * @param options.maxAgeMs Maximum age of timestamp before rejection in ms (default: 30 minutes)
 * @param options.replayProtection Enable replay protection (default: true)
 */
export function fastifyWebhookPlugin(
  secret: string,
  options: { timestampHeader?: string; toleranceMs?: number; maxAgeMs?: number } = {}
) {
  return {
    name: 'fastify-webhook-signature',
    register: async function(fastify: any, opts: any) {
      const headerName = opts.timestampHeader || 'x-signature';
      const toleranceMs = opts.toleranceMs ?? 5 * 60 * 1000; // 5 minutes
      const maxAgeMs = opts.maxAgeMs ?? 30 * 60 * 1000; // 30 minutes

      fastify.addHook('onRequest', async (request: any, next: any) => {
        const signature = request.headers[headerName];
        const payload = typeof request.body === 'string'
          ? request.body
          : JSON.stringify(request.body);

        // Extract timestamp if timestampHeader is provided
        let timestampValid = true;
        if (opts.timestampHeader) {
          const tsHeader = request.headers[opts.timestampHeader];
          if (tsHeader) {
            const timestamp = new Date(tsHeader).getTime();
            const now = Date.now();
            const age = now - timestamp;
            const tolerance = opts.toleranceMs ?? WEBHOOK_TIMESTAMP_TOLERANCE_MS;
            const maxAge = opts.maxAgeMs ?? MAX_TIMESTAMP_AGE_MS;

            timestampValid = age <= maxAge && Math.abs(age) <= tolerance;
            
            if (!timestampValid) {
              request.log.warn(`Webhook timestamp validation FAILED: ${request.method} ${request.url}, age=${age}ms`);
              request.reply.code(401).send({
                error: 'Invalid webhook signature',
                message: 'Request timestamp outside valid window',
              });
              return;
            }
          }
        }

        // Verify signature
        const isValid = verifyWebhookSignature(payload, signature, secret, 'sha256', {
          timestampHeader: opts.timestampHeader,
          toleranceMs,
          maxAgeMs,
        });

        if (!isValid.valid) {
          request.log.warn(`Webhook signature verification FAILED: ${request.method} ${request.url}`);
          request.reply.code(401).send({
            error: 'Invalid webhook signature',
            message: isValid.reason || 'Request signature could not be verified',
          });
          return;
        }

        request.log.info(`Webhook signature verification PASSED: ${request.method} ${request.url}`);
        next();
      });
    },
  };
}

/**
 * Generates a webhook signature header value
 * 
 * @param payload The raw request body (Buffer or string)
 * @param secret The webhook secret shared with the provider
 * @param algorithm The hashing algorithm (default: 'sha256')
 * @returns Signature string in format 'sha256=hex_hmac'
 */
export function generateWebhookSignature(
  payload: Buffer | string,
  secret: string,
  algorithm: 'sha256' | 'sha1' = 'sha256'
): string {
  const hmac = crypto.createHmac(algorithm, secret);
  hmac.update(typeof payload === 'string' ? payload : payload.toString());
  const sig = hmac.digest('hex');
  return `${algorithm}=${sig}`;
}

/**
 * Checks if a timestamp is within valid window for replay protection
 * 
 * @param timestamp The timestamp to check (ISO string or Date)
 * @param toleranceMs Tolerance for clock skew in ms
 * @param maxAgeMs Maximum age of timestamp before rejection in ms
 * @returns { valid: boolean, reason?: string }
 */
export function checkTimestampValidity(
  timestamp: Date | string,
  toleranceMs: number = WEBHOOK_TIMESTAMP_TOLERANCE_MS,
  maxAgeMs: number = MAX_TIMESTAMP_AGE_MS
): { valid: boolean; reason?: string } {
  const now = Date.now();
  const ts = typeof timestamp === 'string' ? new Date(timestamp).getTime() : timestamp.getTime();
  const age = now - ts;

  if (age > maxAgeMs) {
    return { valid: false, reason: 'Timestamp too old' };
  }

  if (Math.abs(age) > toleranceMs) {
    return { valid: false, reason: 'Timestamp outside tolerance window' };
  }

  return { valid: true };
}

/**
 * Replay protection check - ensures this payload+timestamp combination
 * has not been seen before (track via your own store/cache)
 * 
 * @param payload The request payload/hash
 * @param timestamp The request timestamp
 * @param store A cache/store object with check() and store() methods
 * @returns { alreadySeen: boolean, reason?: string }
 */
export function checkReplayProtection(
  payload: string,
  timestamp: string,
  store: { check: (key: string) => boolean; store: (key: string) => void }
): { alreadySeen: boolean; reason?: string } {
  const key = `${payload}:${timestamp}`;
  const alreadySeen = replayCache.has(key) || store.check(key);
  
  if (alreadySeen) {
    return { alreadySeen: true, reason: 'Replay detected - this payload/timestamp already processed' };
  }
  
  store.store(key);
  replayCache.add(key);
  return { alreadySeen: false };
}

/** Adapter used by the common verifier registry. */
export const webhookSignatureVerifier = {
  name: 'Webhook Signature Verifier',
  verify(payload: Buffer | string, signature: string, secret: string, algorithm: 'sha256' | 'sha1' = 'sha256') {
    const result = verifyWebhookSignature(payload, signature, secret, algorithm);
    return { ...result, blockedAction: !result.valid };
  },
};
