# Veritas Cover

Veritas Cover is a bilingual (Albanian and English) insurance quote and application portal. Applicants can calculate live quotes, create and track their own submissions, and export quote PDFs. Administrators manage users, application forms, pricing and visibility rules, reviews, email templates and logs, and site settings. Accounts are provisioned by an administrator; public sign-up is not available.

## Contents

- [Features](#features)
- [Technology](#technology)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Run locally](#run-locally)
- [Checks](#checks)
- [End-to-end CI direction](#end-to-end-ci-direction)
- [Production deployment](#production-deployment)

## Features

- Bilingual (EN/SQ, independently persisted for admin and client portal) applicant portal for live quotes, applications, status tracking, profile management, and quote PDF downloads.
- Admin portal for analytics, user provisioning, multi-form catalogue management, visual/JSON/preview form editing with versioned publishing, submission review sheet with inline PDF preview, CSV/PDF export, email templates and logs, and site settings (including brand accent swatches and currency symbol).
- Server-side quote calculation with decimal money values, conditional visibility validation, consent evidence, and published form-version checks.
- Session authentication, CSRF protection, login throttling, role checks, and protection against deactivating or demoting the last active administrator.
- Transactional email delivery with a captured mode when SMTP is not configured.

## Technology

| Area | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query |
| Backend | Python 3.14, Django 6.1, Django Ninja |
| Development database | SQLite |
| Production database | PostgreSQL |
| Browser tests | Playwright with Chrome |
| Production runtime | Docker Compose, Uvicorn, Nginx, TLS termination |

## Repository layout

```text
backend/       Django project, API, database models, and backend tests
frontend/      React application, API types, and Playwright tests
deploy/        Nginx configuration and deployment secret/certificate locations
docs/          Deployment runbook, audit records, and engineering context
Dockerfile     Multi-stage frontend and backend/proxy images
docker-compose.yml
```

## Requirements

- Python 3.14 and [uv](https://docs.astral.sh/uv/)
- Node.js 24 and npm
- Google Chrome for the current Playwright configuration

The backend dependency versions are locked in `backend/uv.lock`; frontend versions are locked in `frontend/package-lock.json`.

## Run locally

### 1. Install dependencies

From the repository root:

```powershell
cd backend
uv sync --dev
uv run python manage.py migrate
```

In a second terminal:

```powershell
cd frontend
npm ci
```

### 2. Create the first local administrator

The development server does not expose public registration. Create the initial administrator through Django's management command:

```powershell
cd backend
$env:ADMIN_EMAIL = Read-Host "Admin email"
$securePassword = Read-Host -AsSecureString "Admin password"
$env:ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
uv run python manage.py create_admin
Remove-Item Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

After the first admin exists, create other accounts from the admin portal. The local development database defaults to `backend/db.sqlite3`.

### 3. Start the backend and frontend

In a backend terminal:

```powershell
cd backend
uv run python manage.py runserver 127.0.0.1:8100
```

In a frontend terminal:

```powershell
cd frontend
npm run dev
```

Open <http://127.0.0.1:5173> and sign in with the local administrator account. Vite proxies API requests to `http://127.0.0.1:8100` by default. To use another backend URL, set `VITE_API_TARGET` before starting Vite.

Local settings use SQLite and development-only keys. Do not use them for production or store real applicant data in the development database.

## Checks

Run backend checks from `backend/`:

```powershell
uv run pytest -q
uv run ruff check apps tests
uv run mypy apps config
```

Run frontend checks from `frontend/`:

```powershell
npm run typecheck
npm run build
node scripts/check-copy.mjs
npm run test:e2e
npx playwright test --config playwright.forms.config.ts
```

The default Playwright config (`playwright.config.ts`) starts the backend on port 8100 and Vite on port 5173 and recreates `backend/e2e.sqlite3` for each run; keep working development data in `backend/db.sqlite3`, not the E2E database. The forms-workspace config (`playwright.forms.config.ts`) runs on isolated ports 8123 and 5183 with `e2e/forms-global-teardown.mjs` for clean listener shutdown on Windows. Playwright uses the installed Chrome browser.

## End-to-end CI direction

There is no GitHub Actions workflow in this repository yet. The browser E2E coverage currently spans two suites: the default suite (`playwright.config.ts`, 9 tests across `admin.spec.ts` and `portal.spec.ts`) and the forms-workspace suite (`playwright.forms.config.ts`, 13 tests in `forms-workspace.spec.ts`), both running serially (`fullyParallel: false`). Four-way sharding and a browser container would add setup and maintenance cost without a meaningful speedup today.

When the suite grows enough for E2E time to affect PR feedback, benchmark the complete job first. A suitable first step is dependency/browser caching on a standard runner with Python 3.14 and Node 24. If sharding becomes worthwhile, keep one worker per job and give each shard its own checkout, database, backend, and frontend; the current `fullyParallel: false` setup can split by spec file. Use unique artifact names and an aggregate required check if branch protection needs one stable status.

The supplied generic Playwright-container example should not be copied unchanged: its `v1.62.1` tag does not match this repo's locked Playwright `1.65.1`, Playwright images do not provide this backend's required Python 3.14 toolchain by default, and this project's config requests the Chrome channel. If using a container later, pin the image to the lockfile version, ensure Python 3.14 is available, and either install matching Chrome or configure the suite to use the image's bundled Chromium. If enabling retries, keep flaky retries visible in CI instead of letting a retry silently turn a flaky test green.

## Production deployment

Production uses PostgreSQL, file-backed secrets, a non-root Django/Uvicorn service, and an Nginx TLS proxy. Start with the [deployment and operations runbook](docs/deployment.md) and `.env.example`. Create accounts through the admin portal or the one-time deployment bootstrap; never enable public sign-up.

The Docker and Compose implementation is in place. Image build, live PostgreSQL persistence/concurrency, TLS routing, PDF rendering in Linux, and backup/restore checks are deferred until production preparation. Follow the runbook's pre-production checklist before exposing the service to production traffic.

## Project notes

- API schema: `frontend/openapi.json`; generated TypeScript API types: `frontend/src/types/api.d.ts`.
- Backend API routes are under `/api/`; readiness and liveness are `/api/ready` and `/api/health`.
- Secrets belong in a secret manager or protected files, never in source control or image build arguments.
