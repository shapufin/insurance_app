# Insurance platform audit - Round 1

Date: 2026-12-04  
Reviewed snapshot: `main` at `01baac9cf3634b58cf332b0f91ae08f07155dabd`, with the owner's approved dirty Stage A checkout. `.claude/autoharness` artifacts are excluded from product findings.  
Scope: custom portal/admin, shared shell, Django API/data integrity, security, measured performance and Docker production readiness. Signup UX is excluded; admin-only provisioning is in scope.

## Findings

| Surface | Issue and evidence | Type | Severity | Fix sketch |
|---|---|---|---|---|
| Auth / account creation | `register_view` at `backend/apps/accounts/api.py:122-125` only enforces CSRF, then `_create_user(..., "user")` and logs the account in. `frontend/src/App.tsx:17` exposes `/register`; `AuthProvider.tsx:43-46` calls the endpoint. CSRF is not authorization. The route is unconditional in `backend/config/api.py:12-16`; `CLAIM_ADMIN_ENABLED=False` does not disable it. | Security / policy / unbounded growth | **CRITICAL** | Remove public registration UI and API. Keep account creation behind `require_admin`; replace signup-based E2E with admin-created user flow. Test anonymous create rejection and admin create success. |
| Admin user management | `admin_patch_user` at `backend/apps/accounts/api.py:206-216` only blocks self-demotion/deactivation; `admin_deactivate_user` at `:223-230` only blocks self-deactivation. Neither protects the last active admin. The seed command can recover through server access, but an admin-only operator is locked out until then. | Authorization / lockout | **HIGH** | Enforce at least one active admin inside a serialized transaction. Cover demotion and deactivation, including concurrent changes under PostgreSQL. |
| Production deployment | No Dockerfile, Compose, reverse-proxy config or `.dockerignore` exists; `docker` is unavailable. `prod.py:31` trusts `X-Forwarded-Proto` from a TLS proxy. `/api/health` at `core/api.py:55-57` is liveness-only and does not check DB readiness. No upload model fields were found, so production media routing is not currently required. | Operations / security | **HIGH** | Add a non-root production image and Compose topology with private app/DB networking, PostgreSQL persistence, injected secrets, one-shot migrations, readiness, static routing and a backup/restore procedure. Validate proxy-header trust and TLS assumptions. |
| Portal / admin list performance | `submissions/api.py:84-97` returns all owner submissions when `limit` is omitted; `accounts/api.py:185-188` returns all users. Current local seed has 12 submissions and 5 users, so no present latency defect is proven. | Performance / scalability | **MEDIUM candidate** | Benchmark payload, query count and latency at representative growth. Add cursor/limit pagination only if measured budgets fail; preserve portal totals and ordering. |
| Shared frontend loading | Production Vite build produced a 707.86 kB minified main JS chunk (212.64 kB gzip) and the configured 500 kB warning. | Performance | **MEDIUM** | Split route-level admin/portal code, then compare initial transfer and route navigation against agreed budgets. |

## Cross-cutting controls observed

- `current_user` rejects anonymous and inactive users; `require_admin` checks the current database role (`backend/apps/accounts/access.py:9-26`).
- State-changing endpoints call `enforce_csrf`; admin mutators additionally call `require_admin`.
- Submission reads are owner-scoped and return 404 for inaccessible IDs (`backend/apps/submissions/access.py:16-45`).
- Quote and submit use server-side `quote_for`; creation pins the current schema version in a transaction (`services/submissions.py:26-67`). Existing pricing tests cover quote/submit agreement and ignore client-supplied totals.
- Login lockout is configured for six failures and a 15-minute cool-off (`settings/base.py:91-92`); auth tests cover 429 behavior.
- Production settings require secrets/hosts and enable secure cookies, HTTPS redirect and HSTS (`settings/prod.py:18-40`). These settings alone do not prove a working proxy or container deployment.

## Verification record

- Backend tests: 138 passed, 12 warnings in 16.34s. Ruff passed; frontend typecheck passed; production Vite build passed with the chunk warning. `check --deploy` passed using synthetic audit-only settings.
- An earlier isolated default E2E run passed 9/9 on this dirty checkout (recorded in task history; its raw log was not retained). Two reruns here did not complete: first reused a backend on 8100 with a different database; second found a retained active admin in the disposable DB, and the idempotent seed command skipped creating the new run-specific admin. They failed 2/9, with 7 not run. Logs are `evidence/frontend-e2e.log` and `evidence/frontend-e2e-isolated-retry.log`.
- GOAT browser preview confirmed public registration at 1440px and 280px. Screenshots: `evidence/register-1440.png`, `evidence/register-280.png`. Admin/portal overviews are saved at 1440px and 320px in the same evidence folder.
- Product database aggregate counts only: 5 users, 12 submissions, 32 email logs and 20 system logs. This is a small local seed, not a production load test.
- Graphify query ran against the existing 363-node `original mockup` mockup graph. It is not product-code evidence. Trace is indexed to that mockup too. Local Playwright Chromium and Docker are unavailable; no Docker build, PostgreSQL smoke, live SMTP, real TLS proxy or production-volume benchmark ran.

## Gate 2 proposal

Approve these bounded batches before implementation:

1. **Batch A - security/integrity:** remove public signup route, screen and handler; retain admin-only account creation; protect the last active admin atomically. Write behavioral tests first and rerun auth/submission suites.
2. **Batch B - production deployment:** add a non-root Docker image, PostgreSQL Compose stack, secret/env contract, one-shot migration job, health/readiness, static asset routing, persistence and documented backup/restore. Require image build, migration, restart/persistence and proxy smoke checks on a Docker-capable Linux host before claiming production-ready.
3. **Batch C - performance:** introduce route-level code splitting and measure representative list payload/query/latency. Implement pagination or other backend changes only where those measurements exceed agreed budgets; record the budgets in the plan.

Public signup UX changes are limited to removing the unsupported route as required by the account-provisioning policy. Framework-generated pages receive a lighter review. No product code has been changed by this audit.
