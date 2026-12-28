/**
 * Webhook Signature Verification Regression Tests
 * 
 * Tests for HMAC signature verification, constant-time comparison,
 * timestamp validation, and replay protection.
 * 
 * @see verifyWebhookSignature
 * @see webhookMiddleware
 * @see fastifyWebhookPlugin
 * @see checkTimestampValidity
 * @see checkReplayProtection
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { verifyWebhookSignature, generateWebhookSignature, checkTimestampValidity, checkReplayProtection } from '../src/verifiers/webhook-signature-verifier.js';
import crypto from 'crypto';

const TEST_SECRET = 'test-webhook-secret-key';
const TEST_PAYLOAD = JSON.stringify({ test: 'payload', tripId: 'trip-901' });

describe('Webhook Signature Verification', () => {
  describe('verifyWebhookSignature', () => {
    it('should return valid for correct HMAC SHA256 signature', () => {
      const signature = generateWebhookSignature(TEST_PAYLOAD, TEST_SECRET, 'sha256');
      const result = verifyWebhookSignature(TEST_PAYLOAD, signature, TEST_SECRET, 'sha256');
      expect(result.valid).toBe(true);
    });

    it('should return invalid for wrong signature', () => {
      const result = verifyWebhookSignature(TEST_PAYLOAD, 'sha256=wrongsignature12345', TEST_SECRET, 'sha256');
      expect(result.valid).toBe(false);
      expect(result.reason).toBe('Invalid signature');
    });

    it('should return invalid for missing signature', () => {
      const result = verifyWebhookSignature(TEST_PAYLOAD, '', TEST_SECRET, 'sha256');
      expect(result.valid).toBe(false);
    });

    it('should return invalid for missing secret', () => {
      const signature = generateWebhookSignature(TEST_PAYLOAD, TEST_SECRET, 'sha256');
      const result = verifyWebhookSignature(TEST_PAYLOAD, signature, '', 'sha256');
      expect(result.valid).toBe(false);
    });

    it('should work with SHA1 algorithm', () => {
      const signature = generateWebhookSignature(TEST_PAYLOAD, TEST_SECRET, 'sha1');
      const result = verifyWebhookSignature(TEST_PAYLOAD, signature, TEST_SECRET, 'sha1');
      expect(result.valid).toBe(true);
    });

    it('should handle Buffer payload', () => {
      const bufferPayload = Buffer.from(TEST_PAYLOAD);
      const signature = generateWebhookSignature(bufferPayload, TEST_SECRET, 'sha256');
      const result = verifyWebhookSignature(bufferPayload, signature, TEST_SECRET, 'sha256');
      expect(result.valid).toBe(true);
    });
  });

  describe('generateWebhookSignature', () => {
    it('should generate correct SHA256 signature', () => {
      const signature = generateWebhookSignature(TEST_PAYLOAD, TEST_SECRET, 'sha256');
      // Verify it can be validated
      const result = verifyWebhookSignature(TEST_PAYLOAD, signature, TEST_SECRET, 'sha256');
      expect(result.valid).toBe(true);
    });

    it('should generate correct SHA1 signature', () => {
      const signature = generateWebhookSignature(TEST_PAYLOAD, TEST_SECRET, 'sha1');
      const result = verifyWebhookSignature(TEST_PAYLOAD, signature, TEST_SECRET, 'sha1');
      expect(result.valid).toBe(true);
    });
  });

  describe('checkTimestampValidity', () => {
    let originalNow: number;

    beforeEach(() => {
      // Mock Date.now() by patching
      originalNow = Date.now;
    });

    afterEach(() => {
      // Restore Date.now()
      ;(Date as any).now = originalNow;
    });

    it('should return valid for recent timestamp', () => {
      const recentMs = Date.now();
      const result = checkTimestampValidity(new Date(recentMs));
      expect(result.valid).toBe(true);
    });

    it('should return invalid for very old timestamp', () => {
      const oldDate = new Date(Date.now() - 31 * 60 * 1000);
      const result = checkTimestampValidity(oldDate);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('too old');
    });

    it('should return valid for timestamp within tolerance', () => {
      const tolerance = 5 * 60 * 1000; // 5 minutes
      ;(Date as any).now = () => 1000000;
      const recentMs = 1000000 + tolerance / 2; // Within tolerance
      ;(Date as any).now = () => 1000000; // Reset
      const result = checkTimestampValidity(new Date(recentMs), tolerance);
      expect(result.valid).toBe(true);
    });

    it('should return invalid for timestamp outside tolerance', () => {
      const tolerance = 5 * 60 * 1000; // 5 minutes
      ;(Date as any).now = () => 1000000;
      const oldMs = 1000000 + tolerance * 2; // Outside tolerance
      ;(Date as any).now = () => 1000000; // Reset
      const result = checkTimestampValidity(new Date(oldMs), tolerance);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('outside tolerance');
    });

    it('should return invalid for max-age exceeded timestamp', () => {
      const maxAge = 30 * 60 * 1000; // 30 minutes
      ;(Date as any).now = () => 1000000;
      const oldMs = 1000000 - maxAge - 1000; // Beyond max age
      ;(Date as any).now = () => 1000000; // Reset
      const result = checkTimestampValidity(new Date(oldMs), undefined, maxAge);
      expect(result.valid).toBe(false);
      expect(result.reason).toContain('too old');
    });
  });

  describe('checkReplayProtection', () => {
    let store: { check: (key: string) => boolean; store: (key: string) => void };

    beforeEach(() => {
      store = {
        check: () => false,
        store: () => {},
      };
    });

    it('should accept first submission (not already seen)', () => {
      const result = checkReplayProtection('payload1', '2026-01-01T00:00:00Z', store);
      expect(result.alreadySeen).toBe(false);
    });

    it('should reject replayed submission', () => {
      // First submission
      checkReplayProtection('payload1', '2026-01-01T00:00:00Z', store);
      // Replay should be detected
      const result = checkReplayProtection('payload1', '2026-01-01T00:00:00Z', store);
      expect(result.alreadySeen).toBe(true);
      expect(result.reason).toContain('Replay detected');
    });

    it('should accept different payload with same timestamp', () => {
      // First payload
      checkReplayProtection('payload1', '2026-01-01T00:00:00Z', store);
      // Different payload should be accepted
      const result = checkReplayProtection('payload2', '2026-01-01T00:00:00Z', store);
      expect(result.alreadySeen).toBe(false);
    });

    it('should accept same payload with different timestamp', () => {
      // First payload+timestamp
      checkReplayProtection('payload1', '2026-01-01T00:00:00Z', store);
      // Same payload but different timestamp should be accepted
      const result = checkReplayProtection('payload1', '2026-01-02T00:00:00Z', store);
      expect(result.alreadySeen).toBe(false);
    });
  });
});
