# Dual-Website Verification & Testing Report

All verification commands below were executed on **2026-12-27** directly inside `ambient-travel-companion/`.

## 1. Monorepo Build & Strict TypeScript Checks
- Command: `npm run build` + `tsc --noEmit` (`apps/customer-portal`, `apps/admin-portal`, `apps/server`)
- Result: **Passed (exit code 0)** across `@atc/shared`, `@atc/db`, `@atc/agents`, `@atc/event-system`, `@atc/mcp-servers`, `@atc/notification-engine`, `@atc/verifiers`, `@atc/ml-service`, `@atc/customer-portal` (`dist/assets/index-C3KtNsEU.js`), `@atc/admin-portal`, and `@atc/server`.

## 2. Automated Test Suites
| Suite | Command | Result | Scope |
| :--- | :--- | :--- | :--- |
| Vitest + RTL Suite | `npm run test` | **28/28 files passed (182/182 tests passed, 0 failed)** | Shared contracts, ADK integration, 14 independent verifiers, Scenarios A–F, security & auth revocation, audit regressions, Customer & Admin RBAC, Customer Portal RTL (`CustomerPortal.test.tsx`), Admin Portal RTL (`AuthFlow.test.tsx`, `ApprovalCenter.test.tsx`, `PortalIsolation.test.tsx`). |
| Python ML (`pytest`) | `npm run test:ml` | **11/11 passed (exit code 0)** | Delay/arrival/risk/connection inference, DSPy + LoRA dev trainer & inference, evaluation endpoint, research novelty metric formulas. |
| Frontend ESLint | `npx eslint apps/customer-portal apps/admin-portal --quiet` | **Passed (0 errors)** | Zero lint errors across both independent React websites. (Note: repo-wide `npm run lint` still reports legacy `no-useless-assignment` / `prefer-const` rules in older backend service files.) |
| Playwright Dual-Website E2E | `npx playwright test --reporter=list` | **1/1 passed (24.2s, 0 console errors)** | Launches Server (`3000`), Customer Website (`5173`), and Admin Website (`5174`) simultaneously. Verifies `#FFF9F1` public homepage, Duffel sandbox flight search & readback booking, Customer registration (`TRAVELLER` without role selector), AI Assistant, Approval Centre, Automation Mode toggle, cross-portal API rejection (`401`/`403`) & Admin login block (`403`), real-time customer & booking sync in Admin Website, and back-button session protection after logout. |

## 3. Windows Launchers & Executables
- Build commands: `npm run build:exe:customer` (`ATC-Customer.exe`) and `npm run build:exe:admin` (`ATC-Admin.exe`, `ATC.exe`) -> **Built cleanly (exit code 0)**.
- Runtime verification:
  - `powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1 -Verify -Mode customer` -> **LAUNCHER VERIFY OK (customer): apiPort=3002, hasRoot=True**.
  - `powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1 -Verify -Predict -Mode admin` -> **LAUNCHER VERIFY OK (admin): apiPort=3002, hasRoot=True** + ML predictions returned for arrival, risk, and connection.
- Windows Application Control note: Direct double-click execution of unsigned `.exe` binaries (`NotSigned`) is blocked by the host's Windows Application Control policy until signed with an authorized Authenticode certificate (`ATC_CERT_THUMBPRINT` / `ATC_PFX_PATH`). `apps/desktop/launch-atc.ps1` / `Launch-Ambient-Travel-Companion.cmd` provides verified local execution on locked-down hosts.
