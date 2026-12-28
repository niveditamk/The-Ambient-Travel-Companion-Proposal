# Authentication & Portal Session Isolation

Both websites share the Fastify authentication core (`apps/server/src/middleware/auth.ts` & `apps/server/src/routes/auth.routes.ts`) while strictly isolating sessions and tokens:

- **Portal-Scoped Cookies:**
  - Customer Website (`http://localhost:5173`): `atc_customer_session` (HttpOnly) + `atc_customer_csrf`.
  - Admin Website (`http://localhost:5174`): `atc_admin_session` (HttpOnly) + `atc_admin_csrf`.
- **Database Session Scope Enforcement:** Each session row in `sessions.portalScope` stores `'customer'` or `'admin'`. Every API request resolves `X-ATC-Portal` / route group and rejects cross-portal token reuse:
  - Sending a customer token or session cookie to `/api/auth/admin/me` or `/api/admin/*` returns **HTTP 403 Forbidden**.
  - Sending customer credentials to `POST /api/auth/admin/login` returns **HTTP 403 Forbidden** and records `CUSTOMER_ADMIN_LOGIN_BLOCKED` in `audit_logs`.
- **CSRF & CORS:** State-changing cookie-authenticated requests verify the double-submit `X-CSRF-Token` header against the portal-specific CSRF cookie and enforce strict allowed portal origins (`http://localhost:5173`, `http://localhost:5174`, `http://localhost:3000`).
- **Logout Invalidation:** Logging out marks the database session row revoked (`revokedAt = now`), clears the portal cookies, and wipes client storage so browser back navigation cannot read protected views.
