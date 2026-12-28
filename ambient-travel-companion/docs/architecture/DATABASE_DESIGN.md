# Database Architecture & Design

All database schemas are consolidated in `packages/db/src/schema.ts` (re-exported by `apps/server/src/db/schema.ts` as `@atc/db/schema`), managed via Drizzle ORM over `@libsql/client` SQLite with versioned SQL migrations in `packages/db/drizzle/0000_minor_diamondback.sql` (`PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;`).

## Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ sessions : owns
    users ||--o{ password_reset_tokens : requests
    travellers ||--o{ trips : has
    trips ||--o{ flight_legs : contains
    trips ||--o{ meetings : protects
    meetings ||--o{ attendees : invites
    trips ||--o{ hotel_reservations : holds
    trips ||--o{ transportation : dispatches
    trips ||--o{ events : ingests
    trips ||--o{ agent_runs : executes
    trips ||--o{ decisions : evaluates
    trips ||--o{ decision_ledger : records
    trips ||--o{ recovery_plans : proposes
    recovery_plans ||--o{ recovery_actions : schedules
    recovery_plans ||--o{ approvals : collects
    trips ||--o{ workflow_instances : orchestrates
    workflow_instances ||--o{ human_decisions : records
    workflow_instances ||--o{ execution_records : executes
    trips ||--o{ verification_results : verifies
    trips ||--o{ notifications : sends
    research_datasets ||--o{ research_scenarios : defines
    research_experiments ||--o{ experiment_trial_results : measures
```

## Core Tables

| Table | Purpose |
| --- | --- |
| `users`, `sessions`, `password_reset_tokens` | RBAC accounts (`ADMIN`, `APPROVER`, `OPERATOR`, `TRAVELLER`, `VIEWER`), salted `scrypt` password hashes, session tokens, and password-reset tokens. |
| `travellers` | Executive profiles, contact metadata, and notification channel preferences. |
| `trips` | Top-level trip lifecycle (`REGISTERED`, `MONITORING`, `DISRUPTED`, `RECOVERING`, `COMPLETED`). |
| `flight_legs` | Multi-leg flight schedules, delays, cancellation flags, terminals, gates, and `is_connection`. |
| `meetings` & `attendees` | Meeting deadlines, `importance`, `flexibility`, executive weighting. |
| `hotel_reservations` & `transportation` | Hotel check-in cutoffs, late check-in status, and ground ride bookings. |
| `events` | Persistent ordered queue (`sequence_number`, `status`, `retry_count`, `max_retries`, `last_error`, `idempotency_key`, `processed`). |
| `agent_runs`, `decisions`, `decision_ledger` | Google ADK agent timings/outputs, policy decisions, and append-only ledger rows. |
| `recovery_plans`, `recovery_actions`, `approvals` | Recovery proposals, selected options, quorum votes, and approval timestamps. |
| `workflow_instances`, `human_decisions`, `human_feedback`, `execution_records`, `model_versions` | Dual-mode/manual/HITL workflows, verified feedback retraining loop, and model checkpoint registry. |
| `inventory_items`, `inventory_events` | Controlled recovery inventory lifecycle (`AVAILABLE`, `SEARCHED`, `VERIFIED`, `HELD`, `CONFIRMED`, `EXPIRED`, `UNAVAILABLE`). |
| `research_datasets`, `research_scenarios`, `research_experiments`, `experiment_trial_results` | Versioned split-isolated benchmark suites measuring `CPR`, `CFS`, `PLG`, and `NRCD`. |
| `verification_results`, `notifications`, `audit_log`, `security_events` | All 14 verifier outcomes, dispatched notifications, signed audit trails, and blocked security attempts. |
