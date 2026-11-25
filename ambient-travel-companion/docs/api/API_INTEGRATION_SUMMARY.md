# API Integration Summary

## Overview
The Ambient Travel Companion enterprise platform provides a comprehensive REST API for travel disruption management, agent orchestration, and passenger notification workflows.

## Base Endpoints

### Server API (Fastify)
- **Base URL**: `http://localhost:3001/api`
- **Authentication**: Webhook signature verification (HMAC SHA256)
- **Rate Limiting**: @fastify/rate-limit middleware on sensitive routes

### Key API Routes

#### Orchestration Pipeline
- `POST /orchestrate/:tripId` - Run full agent pipeline (agents + decision + approval)
- `GET /orchestrate/:tripId` - Get latest orchestration result for a trip
- `POST /approve/:tripId` - Approve/reject a recovery plan

#### Trip Management
- `GET /api/trips/:tripId` - Retrieve trip details with flight legs and meetings
- `GET /api/trips` - List all trips

#### Approval Workflow
- `POST /approve/:tripId` - Submit approval response (APPROVED/REJECTED)
- `GET /approvals/:tripId` - Get approval status for a trip

#### Decision Ledger
- `GET /decision-ledger/:tripId` - Searchable decision history and explanations
- `GET /decision-ledger` - Get all decision ledger entries

#### ML Service Rewards
- `POST /ml/rewards` - Compute ML-based rewards for a notification
- Requires webhook signature verification

#### SSE Events
- `GET /sse/flight-events` - Server-Sent Events for real-time flight status updates
- Connection established via `/sse/connect` endpoint

## Request Validation
All API endpoints use Zod schemas for input validation. Error responses follow the format:
```json
{
  "error": true,
  "statusCode": number,
  "message": string,
  "stack": string (development only)
}
```

## Webhook Security
- **Header**: `X-Signature`
- **Algorithm**: SHA256 HMAC
- **Secret**: `WEBHOOK_SECRET` environment variable
- **Timestamp Tolerance**: 5 minutes, max age 30 minutes
- **Replay Protection**: Single-use nonce validation

## Error Handling
- Global error handler with structured error responses
- HTTP status codes mapped appropriately (404, 400, 500)
- Detailed logging without exposing sensitive information