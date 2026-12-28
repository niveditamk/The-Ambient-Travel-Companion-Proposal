# Administrator Website (`apps/admin-portal`)

- **Default Local URL:** `http://localhost:5174`
- **Workspace Package:** `@atc/admin-portal`
- **Design System:** Crisp White & Warm Neutral (`#FFFFFF` / `#FAF8FB`), Light Lavender Sidebar (`#F4E8FC`), Graphite Typography (`#302B36`), Orchid Accent (`#762197`), Golden-Yellow Primary Actions (`#FFBC12`).

## Security & Isolation
- **Staff-Only Login (`/login`):** Authenticates via `/api/auth/admin/login` and rejects any `TRAVELLER` or `CUSTOMER` account with **HTTP 403** + an explicit audit log entry (`CUSTOMER_ADMIN_LOGIN_BLOCKED`).
- **No Public Registration:** Registration links and public sign-up pages are removed from the Admin Website. New staff/admin accounts can only be promoted or created by an authenticated `ADMIN`.

## Preserved & Upgraded Modules
- Executive Aviation Operations Dashboard (`/dashboard`)
- Customer Management, Bookings & Role Governance (`/customers`)
- Trip, Flight, Hotel, Ride & Meeting Operations (`/trips`, `/flights`, `/bookings`, `/register`)
- Google ADK Agent Activity & Risk Monitoring (`/agents`)
- Hybrid Workflow Control & Human Approval Quorum Monitoring (`/hybrid-workflow`, `/approvals`, `/decisions`)
- Research Novelty Evaluation (`CPR`, `CFS`, `PLG`, `NRCD` & A/B/C benchmarks) (`/evaluation`)
- Python FastAPI ML Service & Continuous Retraining (`/ml`)
- 14 Independent Verifiers & Security Audit Logs (`/verifiers`, `/analytics`, `/settings`)
