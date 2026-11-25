# Requirements Traceability Matrix (Phases 1–8)

| Phase | Requirement | Source Files | Verified Tests |
| --- | --- | --- | --- |
| Phase 1 | Monorepo, Zod schemas, SQLite Drizzle ORM, CRUD APIs, Poller, React forms | `packages/shared/src/*`, `apps/server/src/db/schema.ts`, `apps/server/src/routes/*.routes.ts`, `apps/dashboard/src/pages/*` | `swagger-openapi.test.ts`, `agent-contract.test.ts` (`packages/shared`), `orchestration-e2e.test.ts` |
| Phase 2 | Agents 1–4, Google ADK tools, contract validation | `packages/agents/src/agents/*`, `packages/agents/src/adk/root-agent.ts` | `tests/unit/agents/agent-contract.test.ts`, `agent-execution.test.ts`, `shared-contract-boundary.test.ts` |
| Phase 3 | Connection Agent, Decision Policies, Ordered Queue, Decision Ledger | `packages/decision-engine/src/*`, `packages/event-system/src/*` | `policy-tests.test.ts`, `decision-integration.test.ts`, `orchestration-integration.test.ts`, `event-types.test.ts` |
| Phase 4 | 4-step Notification workflow, Calendar, Ride-hailing, RBAC Human Approval & Quorum | `packages/notification-engine/src/*`, `apps/server/src/routes/orchestration.routes.ts`, `ApprovalCenter.tsx` | `approval-quorum.test.ts`, `ApprovalCenter.test.tsx`, `orchestration-e2e.test.ts`, `playwright/app.spec.ts` |
| Phase 5 | Multi-leg dependency, Duffel alternatives, Hotel modify, GPS location | `packages/integrations/src/*`, `apps/server/src/routes/recovery.routes.ts`, `trip.routes.ts` | `orchestration-e2e.test.ts` |
| Phase 6 | 14 Independent Verifiers, Auth, RBAC, Webhook HMAC, Dry-run mode | `packages/verifiers/src/verifiers/*`, `apps/server/src/middleware/auth.ts` | `verifier-contract.test.ts`, `all-14-verifiers.test.ts`, `webhook-security.test.ts` |
| Phase 7 | Python FastAPI, Scikit-learn temporal models, DSPy 3.5, Rewards, CPU LoRA / Gemma-2 QLoRA+GRPO | `apps/ml-service/main.py`, `app/models/predictive_pipeline.py`, `app/composers/dspy_composer.py`, `app/training/dev_trainer.py` | `test_ml_pipeline.py`, `test_ml_pytest.py` (`pytest --cov`) |
| Phase 8 | Scenarios A–F E2E, OpenAPI/Swagger, CI, Evaluation & Documentation | `tests/scenarios/scenarios-a-to-f-e2e.test.ts`, `.github/workflows/ci.yml`, `docs/*` | `scenarios-a-to-f-e2e.test.ts`, `playwright/app.spec.ts`, `launch-atc.ps1 -Verify -Predict` |
