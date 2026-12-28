# Testing & Quality Assurance Guide

All tests run without `--passWithNoTests` and verify real code paths across TypeScript, React, Fastify, SQLite, Python ML, and headless browser E2E.

| Suite | Tooling | Command |
| --- | --- | --- |
| Full TypeScript Unit, Integration, E2E-API, Scenarios A-F, 14 Verifiers & RTL | Vitest + Fastify `inject()` + React Testing Library | `npm test` |
| TypeScript Code Coverage | Vitest + V8 (`@vitest/coverage-v8`) | `npm run test:coverage` |
| Browser End-to-End Flow | Playwright + Microsoft Edge / Chromium | `npm run test:e2e` |
| Python ML, Scikit-learn, DSPy 3.5 & CPU LoRA | `pytest` + `pytest-cov` | `npm run test:ml` |
| TypeScript & Python Linting | ESLint + Ruff | `npm run lint` / `npm run lint:py` |
| CI Pipeline | GitHub Actions | `.github/workflows/ci.yml` |
