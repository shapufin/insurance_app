# Insurance platform full audit plan

Date: 2026-12-04  
Branch/base: `main` at `01baac9cf3634b58cf332b0f91ae08f07155dabd`  
Scope approval: Gate 1 approved on the current dirty checkout.  
Gate 2 approval: batches A, B and C approved by `decision:fa142733-94d1-45d3-8279-cd7d72f93653`.  
Advisor: GPT-6.2 Sol, medium reasoning.

## Scope and priority

1. Deepest: authentication, roles, admin provisioning, ownership, submissions and server-side pricing.
2. High: API validation, transaction integrity, audit data, SMTP credentials and side effects.
3. High: production deployment, Docker, PostgreSQL, secrets, migration ownership, TLS proxy, static assets and persistence.
4. Medium: measured browser bundle and request costs; pagination and rendering at representative data volume.
5. Cover custom portal/admin routes and shared shells; give framework-generated pages a lighter pass.
6. Exclude public signup UX. Enforce the owner's rule that admins create every account.

## Baseline and evidence

- Backend: `uv run pytest --reuse-db -q` - 138 passed, 12 warnings; saved in `evidence/backend-pytest.log`.
- Frontend: `npm run typecheck` passed; production Vite build passed to a temp output directory.
- Bundle: main JS 707.86 kB minified / 212.64 kB gzip; Vite emitted its 500 kB chunk warning.
- Backend lint: `uv run ruff check apps tests` passed. Production Django `check --deploy` passed with isolated audit-only settings.
- Earlier isolated browser baseline was 9/9. Two new reruns failed at test-admin login because the E2E harness reused/retained an incompatible DB; see both logs. No product change was implicated.
- Browser preview confirmed `/register` at 1440px and 280px. Stage A dashboard captures cover 1440px and 320px.
- Local seed counts: 5 users, 12 submissions, 32 email logs, 20 system logs; not production-scale evidence.

## Findings and proposed batches

- Critical: public `POST /api/auth/register` creates and logs in users without admin authorization; remove public provisioning and signup route.
- High: other admins can demote/deactivate the final active admin; preserve at least one active admin atomically.
- High: no Docker/Compose/reverse-proxy deployment files or Docker CLI; production path and proxy trust are unverified.
- Medium: 707.86 kB initial JS bundle and unbounded portal-submission/admin-user list responses; measure route and data-volume impact before optimization.
- Batch A: admin-only account creation plus last-admin protections, with behavior and PostgreSQL concurrency tests.
- Batch B: non-root production image, PostgreSQL Compose, secret injection, one-shot migrations, readiness, static serving, persistence and backup/restore smoke path.
- Batch C: route-level bundle splitting and paginated/large-data performance only where measured budgets fail.

## Limits and next gate

- Graphify query ran, but its 363-node graph resolves to the `original mockup` mockup, not the product; source evidence comes from the Django/React checkout.
- Docker validation is NOT RUN: no Docker CLI or container manifests. Real proxy/TLS and PostgreSQL integration remain unverified.
- A fresh 9-test Playwright rerun is NOT green because of the documented harness DB mismatch; local Playwright Chromium is absent. GOAT preview supplied the signup visual evidence.
- The optional six-dimension design-review score is NOT RUN because its required shared design kit is absent; visual spot checks are recorded instead.
- Gate 2 approved batches A-C. Implementation is underway on `audit/insurance-platform-2026-12-04`; preserve the original dirty work and autoharness artifacts.
