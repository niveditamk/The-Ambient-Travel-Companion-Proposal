# System Architecture

## End-to-End Platform Data & Control Flow

```mermaid
flowchart TD
    UI["Registration & Dashboard App (React + Vite)"] -->|REST / SSE| API["Fastify Backend & Auth/RBAC Gateway"]
    API -->|Drizzle ORM| DB["Trip Store & Append-Only Decision Ledger (SQLite)"]
    API -->|GPS & Poll Triggers| POLLER["Flight / Traffic / Weather Poller & Signed Webhook Ingress"]
    POLLER -->|Ordered Enqueue| QUEUE["Per-Trip Ordered Event Queue & Worker"]
    QUEUE --> ORCH["Decision Orchestrator (NORMAL/WARNING/CRITICAL/CONNECTION)"]
    ORCH -->|Google ADK Parallel Dispatch| AGENTS["Time, Risk, Impact, Connection, Recovery, Notification & Analytics Agents"]
    AGENTS -->|Typed Contracts| MCP["Read/Write MCP Tools (Flight, Weather, Traffic, Calendar, Hotel, Ride, Booking)"]
    AGENTS <-->|HTTP JSON| ML["Python 3.11 ML Service (FastAPI, Scikit-learn, DSPy, LoRA/Gemma-2)"]
    ORCH -->|Risk / Recovery Plans| GATE{"Human Approval Gate (RBAC + Quorum + Backend Check)"}
    GATE -->|APPROVED| NOTIFY["4-Step Notification Workflow & Recovery Execution"]
    GATE -->|REJECTED / EXPIRED| DB
    MCP <-->|HTTP Flag-Gated or Simulator| EXT["External Providers (OpenWeatherMap, AeroAPI, Duffel, Twilio, Slack, Resend, TomTom)"]
    NOTIFY --> VRF["14 Independent Verifiers & Audit Log"]
    VRF --> DB
```
