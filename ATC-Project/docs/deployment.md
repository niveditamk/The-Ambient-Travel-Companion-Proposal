# Production & Multi-Domain Deployment

## Environment Configuration
Set environment variables following `.env.example`:
- Backend API: `PORT=3000`, `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `ATC_DATA_ENCRYPTION_KEY`, `AUDIT_SIGNING_SECRET`, `WEBHOOK_SIGNING_SECRET`
- CORS: `CORS_ORIGIN=https://www.example.com,https://admin.example.com` (locally defaults to allow `http://localhost:5173` and `http://localhost:5174`)
- Frontends: `VITE_API_BASE_URL=https://api.example.com/api`

## Independent Builds
```powershell
npm run build:server
npm run build:customer
npm run build:admin
```

Each portal produces an isolated static bundle (`apps/customer-portal/dist` and `apps/admin-portal/dist`) suitable for independent CDN / reverse-proxy hosting, while Fastify (`apps/server/dist/index.js`) handles REST/SSE traffic on port `3000` and forwards ML inference to Python FastAPI (`apps/ml-service`) on port `8000`.
