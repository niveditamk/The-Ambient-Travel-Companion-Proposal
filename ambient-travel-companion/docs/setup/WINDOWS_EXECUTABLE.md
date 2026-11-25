# Windows Desktop Executable & Launcher Guide

## 1. Build Configuration
- **Launcher Source**: `apps/desktop/Program.cs` (C# .NET Framework WinForms + headless CLI runner supporting `--verify` and `--predict`).
- **Build Script**: `apps/desktop/build-exe.ps1` (`npm run build:exe`). Builds `@atc/shared`, `@atc/dashboard`, and `@atc/server` first, then compiles `ATC.exe` and `AmbientTravelCompanion.exe` at both the repo root and `apps/desktop/` (with optional Authenticode signing via `ATC_CERT_THUMBPRINT`).
- **Process Startup & Persistence Behavior**:
  1. Acquires a single-instance mutex (`Local\AmbientTravelCompanion_Portal_SingleInstance`) so double-clicking again focuses/opens the live portal instead of spawning duplicate backends.
  2. Stores persistent SQLite (`atc.db`) and logs under `%LOCALAPPDATA%\AmbientTravelCompanion\{data,logs}` rather than temporary extraction folders, auto-initializing schema on first boot (`ensureDatabaseSchema`).
  3. Starts the Python ML service (`uvicorn main:app`) on the first free port in `8001, 8011..8020`.
  4. Starts Fastify API + React static assets on the first free port in `3002, 3005, 3010, 3001, 3100..3120`.
  5. Polls **both** `/api/health` (`"healthy"`) and `/` (HTML `<div id="root">`) before launching the default browser URL, and cleanly terminates child process trees on exit.

## 2. Host Execution & Windows Smart App Control Note
- On Windows hosts enforcing **Smart App Control** (`VerifiedAndReputablePolicyState: 1`), unsigned locally compiled `.exe` binaries (`ATC.exe` / `AmbientTravelCompanion.exe`) are blocked at OS kernel level (`An Application Control policy has blocked this file`) unless Authenticode-signed using `$env:ATC_CERT_THUMBPRINT` or a trusted enterprise code-signing certificate (`signtool.exe`).
- **Verified Host Launcher (Trusted Signed Runtimes)**: Run `Launch-Ambient-Travel-Companion.cmd` or:
  ```powershell
  powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1
  powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1 -Verify
  powershell -ExecutionPolicy Bypass -File apps/desktop/launch-atc.ps1 -Predict
  ```
