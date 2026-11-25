# Database Design

Database definitions live in `apps/server/src/db/schema.ts` and `packages/db/src/schema/`, managed via Drizzle ORM over `@libsql/client` SQLite (`apps/server/data/atc.db`) with PostgreSQL-compatible relational column layouts and `PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`.

## Core Tables

| Table | Purpose |
| --- | --- |
| `users` | RBAC accounts (`ADMIN`, `APPROVER`, `OPERATOR`, `TRAVELLER`, `VIEWER`) with salted SHA-256 credentials. |
| `travellers` | Executive profiles, contact metadata, and communication channel preferences. |
| `trips` | Top-level trip lifecycle (`REGISTERED`, `MONITORING`, `DISRUPTED`, `RECOVERING`, `COMPLETED`). |
| `flight_legs` | Multi-leg flight schedules, delays, cancellation flags, terminals, gates, and `is_connection`. |
| `meetings` & `attendees` | Meeting deadlines, `importance`, `flexibility`, executive weighting. |
| `hotel_reservations` & `transportation` | Hotel check-in cutoffs, late check-in status, and ground ride bookings. |
| `events` | Ordered event store (`idempotency_key`, `processed`, JSON payloads including `TRAVELLER_LOCATION_UPDATED`). |
| `agent_runs` | Per-agent execution telemetry, timings, inputs, and validated outputs. |
| `decisions` & `decision_ledger` | Policy outputs and immutable sequential ledger rows. |
| `recovery_plans`, `recovery_actions`, `approvals` | Recovery proposals, selected options, quorum votes, and audit timestamps. |
| `notifications`, `verification_results`, `audit_log` | Dispatched channel logs, 14-verifier results, and compliance snapshots. |
