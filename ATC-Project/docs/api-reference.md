# REST & SSE API Reference (Port 3000)

## Authentication (`/api/auth/*`)
- `POST /api/auth/customer/register` — Registers a public customer (`role: 'TRAVELLER'`), hashes password with scrypt, creates customer session & CSRF token.
- `POST /api/auth/customer/verify-email` — Validates token and marks customer `emailVerified = 1`.
- `POST /api/auth/customer/login` — Issues `atc_customer_session` (`portalScope: 'customer'`). Blocks admin accounts.
- `POST /api/auth/customer/logout` & `GET /api/auth/customer/me`
- `POST /api/auth/admin/login` — Issues `atc_admin_session` (`portalScope: 'admin'`). Rejects `TRAVELLER` / `CUSTOMER` accounts with `403 Forbidden`.
- `POST /api/auth/admin/logout`, `GET /api/auth/admin/me`, `GET /api/auth/admin/setup-status`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `POST /api/auth/change-password`, `PATCH /api/auth/profile`

## Customer Domain (`/api/customer/*`)
- `GET /api/customer/public/flights/search` — Unauthenticated sandbox offer lookup (no PII).
- `GET /api/customer/dashboard` — Authenticated traveller's upcoming flight, hotels, meetings, rides, notifications, pending approvals, and AI advice.
- `GET/POST /api/customer/trips`, `GET /api/customer/trips/:id`
- `GET /api/customer/flights`, `POST /api/customer/flights/:id/refresh`
- `GET /api/customer/bookings`, `POST /api/customer/bookings/book` (Duffel test-mode + readback verification + SSE), `POST /api/customer/bookings/:id/cancel`
- `GET/POST /api/customer/hotels`, `GET/POST /api/customer/meetings`, `GET/POST /api/customer/rides`
- `GET /api/customer/approvals`, `POST /api/customer/approvals/:planId/respond` (backend role & ownership check + expiry guard + SSE broadcast)
- `GET/PATCH /api/customer/preferences`, `GET/POST /api/customer/assistant`, `GET /api/customer/expenses`, `GET /api/customer/notifications`

## Admin Domain (`/api/admin/*`)
- `GET /api/admin/overview` — Live database metrics (customers, trips, flights, bookings, pending approvals, disruptions), ML service health check, and API response timing.
- `GET /api/admin/customers`, `GET /api/admin/bookings`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `GET /api/admin/audit-logs`
- Existing `/api/trips`, `/api/approvals`, `/api/agents`, `/api/ml`, `/api/research`, `/api/verifiers`, and `/sse` streams remain active.
