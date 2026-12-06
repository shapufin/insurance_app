# Insurance platform audit - Round 2 (Batches A, B, C)

Date: 2026-12-04  
Branch: `audit/insurance-platform-2026-12-04` (uncommitted working tree, preserving prior dirty Stage A work)  
Authorization: Gate 2 decision `decision:fa142733-94d1-45d3-8279-cd7d72f93653` (Batches A, B, C approved; user policy requires admin-only account creation with no public signups).

## 1. Executive Summary

All three approved Gate 2 batches were implemented test-first (red -> green) and verified against the current working tree:

- **Batch A (Account security & admin invariants):** Removed public registration across API (`POST /api/auth/register`), OpenAPI schema, frontend `/register` route and UI tabs, `AuthProvider.register`, Albanian copy, and E2E suites. Retained admin-only provisioning (`POST /api/admin/users`) and environment-driven bootstrap (`manage.py create_admin`). Added atomic last-active-admin protection against both demotion and deactivation in `backend/apps/accounts/services.py` using PostgreSQL `pg_advisory_xact_lock` / SQLite process-local `RLock` plus PK-ordered `select_for_update` locking, actor re-verification under lock, savepoint-safe `IntegrityError` handling in user creation, and disabled UI controls for self/sole-active-admin in `UsersPage`.
- **Batch B (Docker production readiness):** Added `GET /api/ready` database readiness probe (`SELECT 1`, returning 200 or safe 503 without leaking connection details), hardened `config/settings/prod.py` (`*_FILE` Docker/K8s secret files, `CONN_HEALTH_CHECKS=True`, `SECURE_REDIRECT_EXEMPT` for health/readiness probes, explicit session/CSRF cookie flags, container logging), and authored `.dockerignore`, multi-stage non-root `Dockerfile`, `docker-compose.yml`, `deploy/nginx/default.conf.template`, `backend/docker/migrate-and-bootstrap.sh` (LF), `backend/docker/healthcheck.py`, emptied secret defaults in `.env.example`, and operational runbook `docs/deployment.md`. Docker runtime execution remains `NOT RUN` because the `docker` CLI is absent in this environment.
- **Batch C (Measured performance optimizations):** Added route-level `React.lazy`/`Suspense` splitting in `src/App.tsx` (with extracted `src/features/auth/RequireAuth.tsx`), shrinking the initial entry JS bundle to `378.37 kB` minified (`118.91 kB` gzip, zero >500 kB chunk warnings in the fresh rerun). `GET /api/admin/users` now always returns a bounded page (default 50, maximum 100) plus global counts and `has_more`; `UsersPage` uses the pager and `DashboardPage` requests one row to read the total. `SubmissionsListPage` uses `PAGE_SIZE = 50` and `limit=51&offset=...`.

## 2. Modified and Created Files

### Backend (`insurance/backend/`)
- Created `apps/accounts/services.py`: serialized admin mutation lock (`_admin_mutation_lock`), savepoint-safe `create_user_account`, `claim_initial_admin`, `ensure_bootstrap_admin`, `update_user_by_admin`, `deactivate_user_by_admin`.
- Modified `apps/accounts/api.py`: removed `RegisterIn` and `register_view` (`/api/auth/register`), wired mutations to `apps/accounts/services.py`, added bounded `limit`/`offset` pagination and page metadata to `admin_list_users`.
- Modified `apps/accounts/management/commands/create_admin.py`: delegates to atomic `ensure_bootstrap_admin`.
- Modified `apps/core/api.py`: added `GET /api/ready` (`SELECT 1` readiness probe returning 200 or 503).
- Modified `config/settings/prod.py`: `<NAME>_FILE` secret loading, `CONN_HEALTH_CHECKS=True`, `SECURE_REDIRECT_EXEMPT`, cookie attributes, stdout `LOGGING`.
- Created `docker/migrate-and-bootstrap.sh`: LF-only one-shot migration and optional env-based `create_admin` script.
- Created `docker/healthcheck.py`: stdlib readiness check against `/api/ready` with `Host` and `X-Forwarded-Proto: https`.
- Modified `tests/test_auth.py`: replaced register test with tests for `/api/auth/register` removal (`404`), admin user creation/authz/CSRF/validation, multi-admin transitions, sole-active-admin demotion/deactivation rejection (`409`), 2-way/3-way concurrent admin demotion/deactivation under threads (`transaction=True`), PostgreSQL advisory lock SQL path, `CLAIM_ADMIN_ENABLED` defaults, and `admin/users` pagination.
- Modified `tests/test_phase5_contract.py`: replaced register CSRF flow with login + admin provisioning flow and verified `/api/auth/register` is absent from exported OpenAPI.
- Modified `tests/test_health.py`: added `/api/ready` 200 and error-sanitized 503 tests.
- Modified `tests/test_prod_settings.py`: parametrized missing-var startup failure tests and `<NAME>_FILE` + hardening checks.
- Modified `tests/test_submissions.py`: added `scope=own` pagination and unbounded default tests.
- Created `tests/test_docker_config.py`: static validation for `Dockerfile`, `.dockerignore`, `docker-compose.yml`, `deploy/nginx/default.conf.template`, `migrate-and-bootstrap.sh`, `healthcheck.py`, and `.env.example`.

### Frontend (`insurance/frontend/`)
- Modified `src/App.tsx`: removed `/register` route, added catch-all redirect to `/login`, applied route-level `React.lazy`/`Suspense`.
- Created `src/features/auth/RequireAuth.tsx`: separated auth guard from `PortalShell.tsx` so `AppShell`/`radix-ui` stay out of the main entry chunk.
- Modified `src/features/portal/PortalShell.tsx`: removed `RequireAuth`.
- Modified `src/features/auth/AuthProvider.tsx`: removed `register` mutation and state method.
- Modified `src/features/auth/AuthScreens.tsx`: removed `RegisterPage`, `registerSchema`, and `Hyrje`/`Regjistrim` tabs.
- Modified `src/features/admin/ops/OpsPages.tsx`: disabled self/sole-active-admin deactivate and demote buttons in `UsersPage`.
- Modified `src/features/submissions/SubmissionsPages.tsx` and `src/lib/queryKeys.ts`: paginated `SubmissionsListPage` (`PAGE_SIZE = 50`) using `queryKeys.submissionsPage`.
- Modified `src/lib/messages.ts` and `scripts/check-copy.mjs`: removed unused public-registration keys and updated login/site copy to reflect admin-only provisioning.
- Regenerated `openapi.json` and `src/types/api.d.ts`.
- Modified `e2e/portal.spec.ts` and `e2e/admin.spec.ts`: replaced `/register` signup steps with admin provisioning via `POST /api/admin/users` and `/login`, plus assertions that `/register` redirects to `/login` and `POST /api/auth/register` returns `404`.

### Deployment & Docs (`insurance/`)
- Created `.dockerignore`, `Dockerfile`, `docker-compose.yml`, `deploy/nginx/default.conf.template`, `docs/deployment.md`.
- Modified `.env.example`: emptied secret values and added generation/proxy comments.
- Updated `docs/context/10-backend.md`, `docs/context/20-frontend.md`, `docs/context/40-devops.md`.
- Created `docs/audits/insurance-platform-2026-12-04/round-2.md`.

## 3. Performance Measurements (Batch C)

### 3.1 Agreed Budgets
- **Frontend:** zero chunks > 500 kB minified; initial entry chunk <= 400 kB minified (<= 130 kB gzip); admin screens split out of initial login/portal entry chunk.
- **Backend list endpoints (at N=1,000 synthetic rows):** paginated response <= 64 kB, <= 50 ms, constant <= 3 SQL queries, preserving newest-first / alphabetical ordering and summary totals.

### 3.2 Frontend Bundle (Before vs After)
Command: `npx vite build --outDir <temp-dir>` (Vite v8.4.0)

| Metric / Chunk | Before | After | Change |
|---|---:|---:|---|
| Initial JS entry (`index-*.js`) | 707.86 kB (212.64 kB gzip) | 378.37 kB (118.91 kB gzip) | -46.5% min / -44.1% gzip |
| Largest lazy validation chunk (`schemas-*.js`) | Bundled in `index` | 122.02 kB (37.05 kB gzip) | Deferred to form/login routes |
| Select primitive chunk (`SelectField-*.js`) | Bundled in `index` | 45.43 kB (16.45 kB gzip) | Deferred to form routes |
| Form builder chunk (`FormBuilderPage-*.js`) | Bundled in `index` | 21.83 kB (6.45 kB gzip) | Admin `/admin/form` only |
| Admin ops/comms/overview/submissions chunks | Bundled in `index` | 6.57 kB - 12.18 kB each | Admin routes only |
| CSS bundle (`index-*.css`) | 39.92 kB (8.62 kB gzip) | 39.92 kB (8.62 kB gzip) | Unchanged |
| Vite `> 500 kB` chunk warnings | 1 warning | 0 warnings | Budget met |

### 3.3 Backend List Endpoints (Synthetic Data, In-Memory SQLite)
Methodology: in-memory SQLite (`APP_DEV_DB=:memory:`) after warm-up request, measuring response payload size, SQL query count (`CaptureQueriesContext`), and Django test client request time at N=100, N=500, and N=1,000 synthetic rows.

| Endpoint & Mode | N | Rows | Payload (bytes) | Queries | Time (ms) |
|---|---:|---:|---:|---:|---:|
| `GET /api/admin/users` (unbounded) | 100 | 100 | 9,777 | 3 | 13.21 |
| `GET /api/admin/users?limit=51&offset=0` | 100 | 51 | 4,988 | 3 | 8.11 |
| `GET /api/admin/users` (unbounded) | 500 | 500 | 50,177 | 3 | 37.98 |
| `GET /api/admin/users?limit=51&offset=0` | 500 | 51 | 5,132 | 3 | 8.27 |
| `GET /api/admin/users` (unbounded) | 1,000 | 1,000 | 100,678 | 3 | 85.39 |
| `GET /api/admin/users?limit=51&offset=0` | 1,000 | 51 | 5,132 | 3 | 10.46 |
| `GET /api/submissions?scope=own` (unbounded) | 100 | 100 | 48,858 | 3 | 34.93 |
| `GET /api/submissions?scope=own&limit=51&offset=0` | 100 | 51 | 24,923 | 3 | 18.87 |
| `GET /api/submissions?scope=own` (unbounded) | 500 | 500 | 244,725 | 3 | 124.02 |
| `GET /api/submissions?scope=own&limit=51&offset=0` | 500 | 51 | 24,973 | 3 | 19.76 |
| `GET /api/submissions?scope=own` (unbounded) | 1,000 | 1,000 | 489,559 | 3 | 224.13 |
| `GET /api/submissions?scope=own&limit=51&offset=0` | 1,000 | 51 | 24,974 | 3 | 21.81 |
| `GET /api/submissions?scope=all&limit=51&offset=0` | 1,000 | 51 | 25,472 | 3 | 26.05 |

**Scope choice for summary views:** `SubmissionsListPage` (`/submissions`) uses `limit=51&offset=...` (page size 50), cutting the N=1,000 own-submission payload about 19.6x (`489,559 B -> 24,974 B`) and measured response time about 10.3x (`224.13 ms -> 21.81 ms`). A follow-up closed the remaining unbounded user-list callers: the admin users API is always paginated with global aggregate metadata, and the dashboard reads counts from a one-row request. The N=1,001 admin users measurement on the final bounded contract was `5,474 B`, 3 SQL queries, `10.38 ms` (SQLite test client).

## 4. Checks Executed (Initial Batch Run)

- **Backend tests:** `uv run pytest -q` (from `insurance/backend`) -> `162 passed, 12 warnings in 37.16s` (exit `0`).
- **Backend lint:** `uv run ruff check apps tests` -> `All checks passed!` (exit `0`).
- **Backend types:** `uv run mypy apps config` -> `Success: no issues found in 55 source files` (exit `0`).
- **Django prod deploy check (synthetic env):** `DJANGO_SETTINGS_MODULE=config.settings.prod ... uv run python manage.py check --deploy` -> `System check identified no issues (0 silenced).` (exit `0`).
- **OpenAPI & TypeScript codegen:** `uv run python manage.py export_openapi --out ../frontend/openapi.json` and `npm run gen:api` -> exited `0`.
- **Frontend typecheck & copy gate:** `npm run typecheck` (exit `0`) and `node scripts/check-copy.mjs` (`missing: 0`, exit `0`).
- **Frontend production build:** `npx vite build --outDir $env:TEMP\app-after-dist` -> `built in 2.77s`, zero chunk warnings, `index-D9nIq77U.js` `378.25 kB` / `118.87 kB` gzip.
- **No-emoji / no-dash scan:** `python scripts/check_no_emoji.py ...` on all 16 edited/created frontend and doc files -> `OK: no emoji in UI output or taste files, and no em or en dash.` (exit `0`).
- **Isolated Playwright Chrome E2E:** ran with temporary config in `$env:TEMP` against backend on `127.0.0.1:8199` (fresh temp SQLite DB) and Vite on `127.0.0.1:5179` (`backend/e2e.sqlite3` never touched, `LastWriteTimeUtc` unchanged) -> `9 passed (1.4m)` (`admin.spec.ts` 6/6, `portal.spec.ts` 3/3, verifying `/register` redirect, `POST /api/auth/register` 404, admin provisioning, live server pricing, submission creation, deep links, states, and 360px layout).

## 5. NOT RUN Gates and Remaining Risks

`NOT RUN` runtime checks (deferred until production preparation, as requested; run them before exposing the service to production traffic):
1. **Docker image build & Compose runtime:** `docker` CLI is absent in this Windows environment.
   - Commands: `docker compose config --quiet`, `docker compose build`, `docker compose up -d`
2. **PostgreSQL live migrations, restart/volume persistence, and multi-process advisory lock verification:**
   - Commands: `docker compose ps`, `docker compose exec db pg_isready -U app -d app`, create test records -> `docker compose down && docker compose up -d` (verify persistence), and test concurrent `PATCH /api/admin/users/{id}` against PostgreSQL.
3. **WeasyPrint PDF rendering in Linux container (Albanian diacritics):**
   - WeasyPrint requires Linux GTK/Pango libraries installed in the `backend` image.
4. **Live TLS reverse-proxy routing & backup/restore drill:**
   - Commands: verify HTTPS `https://<host>/api/ready` returns `200`, HTTP `80` redirects to `443`, `pg_dump` + `pg_restore` drill as documented in `docs/deployment.md`.

### Remaining Risks
- **TLS / upstream proxy boundary:** `prod.py` trusts `X-Forwarded-Proto: https` and `deploy/nginx/default.conf.template` expects operator-supplied TLS certificates at `TLS_CERT_DIR`. Placing another CDN or load balancer ahead of Nginx requires verifying forwarding headers and `FORWARDED_ALLOW_IPS`.
- **Unbounded summary query at scale:** `GET /api/submissions?scope=own` called without `limit` by the portal overview still returns all rows for client-side aggregates. Admin users are bounded; the dashboard requests only one row plus metadata. A dedicated submissions summary endpoint remains follow-up work if volumes grow substantially.

## 6. Closeout Verification and Follow-up Changes

The initial batch report above was corrected after independent review found that the admin users screen still loaded the full directory, Compose did not mount the file-backed secrets described by the runbook, SMTP had no permitted outbound network, and Nginx reflected the request Host in redirects. These were fixed in the current working tree:

- Admin users now have bounded server pagination, global totals/admin counts, and a client pager; dashboard user totals request one row. The OpenAPI schema and TypeScript types were regenerated.
- Compose mounts Django/database secrets through file-backed secrets; Nginx redirects to the build-time canonical `PUBLIC_HOSTNAME`; only the backend web service joins a dedicated SMTP egress network. The runbook now documents these constraints.
- `backend/tests/test_docker_config.py` has 7 passing static checks, including canonical-host redirect and SMTP network topology.
- Fresh current-code checks: backend suite `163 passed, 12 warnings`; targeted Docker config tests `7 passed`; admin users pagination/performance test `1 passed` (N=1,001: 5,474 B, 3 queries, 10.38 ms); Ruff clean; mypy clean on 55 source files; production Django deploy check clean with synthetic environment; frontend typecheck clean; Vite build in 1.65s with 378.37 kB entry / 118.91 kB gzip and no oversized chunk warning; copy gate `missing: 0`; isolated Playwright E2E `9 passed (1.1m)`.
- `git diff --check` passed with only Git's LF-to-CRLF informational warnings.
- **Deferred production validation:** Docker image build/Compose runtime, live PostgreSQL migration and persistence, PostgreSQL cross-process advisory-lock test, TLS proxy test, and backup/restore drill. Docker CLI is unavailable in this Windows environment. Run these from `docs/deployment.md` when preparing the production environment; the implementation closeout does not depend on local Docker availability.
- **Pre-existing non-blocking warnings:** 12 pytest warnings (`ninja` tuple-return deprecation in `accounts/api.py`, Django 6.1 `SmtpBackend` deprecation in `comms/sending.py`).
