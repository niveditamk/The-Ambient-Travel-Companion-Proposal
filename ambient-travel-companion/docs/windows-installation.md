# Windows Installation & Dual Executable Guide

Ambient Travel Companion builds two dedicated native Windows executables from `apps/desktop/Program.cs` via `apps/desktop/build-exe.ps1`:

- **`ATC-Customer.exe`**: Compiles & verifies `@atc/customer-portal`, initializes SQLite under `%LOCALAPPDATA%\AmbientTravelCompanion\data\atc.db`, launches Fastify with `PORTAL_DIST_DIR=apps/customer-portal/dist`, waits for `/api/health` and `/`, and opens the Customer Website homepage in your default browser.
- **`ATC-Admin.exe`** (with `ATC.exe` alias): Compiles & verifies `@atc/admin-portal`, launches Fastify + Python FastAPI ML service, waits for `/api/health`, `/api/auth/setup-status`, and `/login`, and opens the Admin Operations Login portal.

## PowerShell Build Commands
```powershell
npm run build:exe:customer
npm run build:exe:admin
```

## Headless Startup Verification Flags
```powershell
.\ATC-Customer.exe --verify
.\ATC-Admin.exe --verify --predict
```
