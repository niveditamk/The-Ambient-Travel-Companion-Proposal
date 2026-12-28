# Database Design (`@atc/db`)

Canonical Drizzle schema: `packages/db/src/schema.ts` with SQLite migrations under `packages/db/drizzle/` and idempotent runtime column reconciliation in `apps/server/src/db/ensure-schema.ts`.

## Core Tables & Ownership Links
- **`users`:** `id`, `email`, `passwordHash`, `name`, `role` (default `'TRAVELLER'`), `phone`, `emailVerified`, `verificationTokenHash`, `createdAt`.
- **`sessions`:** `id`, `userId`, `tokenHash`, `portalScope` (`'customer' | 'admin' | 'legacy'`), `expiresAt`, `revokedAt`, `createdAt`.
- **`password_reset_tokens`:** Hashed single-use expiring tokens.
- **`travellers`:** Linked to `customerId`, includes `automationMode` (`'MANUAL' | 'AI_ASSISTED' | 'AUTOMATED'`).
- **`trips`, `flight_legs`, `hotel_reservations`, `meetings`, `transportation`:** Linked by `customerId` and `tripId` so all customer queries enforce `customerId = req.user.id`.
- **`bookings`:** Tracks Duffel Test Mode / Sandbox PNRs (`bookingReference`), `status` (`CONFIRMED | CANCELLED | PENDING`), `totalAmount`, `provider`, and JSON receipt details.
- **`recovery_plans` & `approval_votes`:** Pending options, quorum counts, expiry timestamps, and immutable decision status.
- **`ai_conversations`:** Customer-scoped AI assistant history with structured `recommendedPlan` metadata.
- **`decision_ledger`, `disruption_events`, `event_queue`, `audit_logs`:** Append-only workflow trace, retries/dead-letter queue, and security audit trail.
