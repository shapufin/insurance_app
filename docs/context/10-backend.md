# Backend

last_verified: 2026-12-10
verified_by: backend pytest -> 257 passed (with inline PDF framing regression test); mypy apps config -> clean across 68 source files; makemigrations --check --dry-run -> no changes; ruff on touched files clean (1 pre-existing I001 in unchanged tests/test_reference_codes.py:1). Docker/PostgreSQL/ClamAV/WeasyPrint runtime NOT RUN.

- Location: `backend/`. Python version is pinned in `backend/.python-version`. Run with `uv run`, never the system Python.
- Settings: `config/settings/{base,dev,prod}.py`. manage.py and pytest default to dev. asgi.py and wsgi.py default to prod.
- prod reads its required variables through `_required()` in `prod.py` (supports `<NAME>_FILE` or env var). Never add a fallback value (defect 14.3). A test proves prod refuses to load without each required key.
- API: django-ninja at /api. `apps/core/api.py` exposes `GET /api/health` (liveness) and `GET /api/ready` (`SELECT 1` DB readiness returning 200 or safe 503).
- Time zone and USE_TZ are set in base.py. Do not change them without a DST test (D5).
- Not yet created (Phase 7): reporting. audit, submissions (Phase 3) and comms (Phase 4) exist.
- Invariants: money as strings; soft delete; SystemLog append-only; PROTECT on Submission.user (Phase 2).
- Dev servers bind 127.0.0.1 only.

## Accounts (Phase 1, complete 2026-12-02)
- Custom User (email login, role user|admin, deactivate not delete). Public `/api/auth/register` is removed; accounts are created by admins via `POST /api/admin/users` (or bootstrap `manage.py create_admin`).
- Auth in apps/accounts/api.py; permission checks only in apps/accounts/access.py; atomic last-active-admin and bootstrap guards in apps/accounts/services.py (`pg_advisory_xact_lock` on PostgreSQL, in-process `RLock` on SQLite, plus PK-ordered `select_for_update`).
- `GET /api/admin/users` is always bounded to a page (`limit` defaults to 50, max 100) and returns `items`, global user/admin counts, and `has_more`; rows are ordered by `email, id`. Window counts keep the normal page path to one list query plus auth queries.
- CSRF is enforced in code via enforce_csrf() on every mutating view (ninja views are csrf_exempt).
- Lockout: django-axes, AXES_FAILURE_LIMIT=6 (measured), 429 on the sixth attempt, keyed by email + IP.
- Prod boot refuses without SECRET_KEY, FIELD_ENCRYPTION_KEY, ALLOWED_HOSTS, CSRF_TRUSTED_ORIGINS, DATABASE_URL (tests/test_prod_settings.py), enables `CONN_HEALTH_CHECKS=True`, and exempts `api/health` and `api/ready` from `SECURE_SSL_REDIRECT`.

## Forms and submissions (Phase 2, complete 2026-12-02)
- apps/forms: FormSchema (one row per form; the seeded form has key "default", more forms exist since the 2026-12-04 workspace), FormField (draft, keys fixed on create), SchemaVersion (immutable: save, delete, queryset update and delete all raise SchemaVersionImmutable).
- Publish and draft save hold select_for_update; numbers are max+1 under the lock.
- Endpoints: GET /api/schema (logged in, latest version), GET/PUT /api/schema/manage (admin), POST /api/schema/manage/publish (admin). These legacy routes stay bound to the "default" form for compatibility; the multi-form routes below supersede them for new work.
- apps/submissions: Submission pinned to SchemaVersion (PROTECT), user (PROTECT), values JSONB, soft delete. No API yet.
- Invariant: a user with submissions cannot be hard-deleted (ProtectedError).

## Pricing and submissions (Phase 3, complete 2026-12-02)
- Pricing: apps/submissions/services/pricing.py, one pure function calculate_quote(fields, values). Every price goes through quote_for() in services/submissions.py. Nothing else does price arithmetic.
- Money: Decimal from strings; ROUND_HALF_UP to 2 dp (C2); multipliers are factors, not rounded; totals above 99,999,999.99 are 422.
- Quote and submit take schema_version_id; either returns 409 if it is not the latest published version (O11). Submit ignores any client price.
- Field types now include select, radio, checkbox, price_tier; FormField has options, price_delta, is_active; snapshots carry money as strings.
- Endpoints: POST /api/quote; GET/POST /api/submissions (scope=all admin only); GET/PATCH /api/submissions/{id} (non-owner 404; PATCH owner and pending only, repriced on the pinned version); PATCH/DELETE /api/admin/submissions/{id} (admin, soft delete); GET /api/admin/logs; GET/PUT /api/admin/site-settings.
- apps/audit: SystemLog is append-only (app-level guard). Users are PROTECTed from deletion by their log entries.
- apps/core: SiteSettings singleton (pk=1), read through services.get_settings().
- Open: Postgres lock and migration 0002 untested (NOT RUN); reference_code collision retry; values not filtered to snapshot keys. See SETUP/phase-3.md.

## Communications (Phase 4, complete 2026-12-02)
- apps/comms: EmailTemplate (3 keys, seeded by migration 0002 with Albanian copy), SmtpSettings (singleton pk=1), EmailLog (status sent|captured|failed).
- Placeholders are {{field_key}} plus reserved keys (reference_code, status, status_label, total, applicant_email). Reserved keys win over a field with the same name. Values are stored raw and HTML-escaped at render (templating.py). Subjects strip line breaks.
- Sending (sending.py): no SMTP host = captured (MAILERS alias "captured", never a network send). Host set = SMTP connection built per send from SmtpSettings (O7); password decrypted with AES-GCM (crypto.py). Any failure = status failed. Nothing in sending raises to the caller.
- SMTP password: write-only. GET /api/admin/smtp returns has_password only. Audit entries record changed field names, never values.
- Submission emails: apps/comms/tasks.py, a django.tasks @task taking ids only. Enqueued by schedule_submission_emails() through transaction.on_commit. Called from submissions/services create_submission (created) and review_submission (status_changed). An enqueue failure is logged and the submission still saves. Call sites never name a backend: TASKS is in settings only.
- Endpoints (all admin, CSRF on mutations): GET/PUT /api/admin/email-templates[/{key}], GET /api/admin/email-logs, POST /api/admin/email-logs/{id}/resend, GET/PUT /api/admin/smtp, POST /api/admin/smtp/test.
- Resend sends the stored rendered_body again and writes a new EmailLog row.
- Personal data: EmailLog.rendered_body holds applicant PII. Admin-only. Retention 365 days (services.RETENTION_DAYS). Purge: `manage.py purge_email_logs [--days N]`. Run it on a schedule in Phase 8 (not automated yet).
- Admin notification goes to SmtpSettings.admin_notify_email. If empty, that row is logged failed with "Nuk ka adresë marrësi."
- Permission checks stay in apps/accounts/access.py (no comms/access.py), per the accounts rule.
- Known deprecations (Django 6.1, RemovedInDjango2028): SMTP connections are built with the SmtpBackend class directly because mailers.create_connection takes only an alias. Warning is visible in tests.
- Open: live SMTP delivery NOT RUN (no mail server here; only the refused-connection path is tested). provider_response field from HANDOVER 7 is not stored; error_message holds the SMTP error.

## Phase 5 additions (2026-12-02)
- `GET /api/auth/csrf` sets the CSRF cookie for the SPA (returns `{"ok": true}`).
- `GET /api/schema` now includes `schema_version_id` (the id quote and submit require). `version` stays the display number.
- `manage.py export_openapi [--out PATH]` writes the OpenAPI schema to `frontend/openapi.json` (no server needed; feeds `npm run gen:api`).
- `APP_DEV_DB` env overrides the dev SQLite file. Playwright uses `e2e.sqlite3`. Unset, it is `db.sqlite3`.
- Tests: `tests/test_phase5_contract.py` (4). Full suite: 137 passed.
- Open: the breakdown `selection` text ("Included") is English (review O17). Submissions carry values keyed by field key, not labels.

## Forms workspace (2026-12-04, under the D4 amendment in SETUP/ui-refactor/DECISIONS.md)

- Model: `FormSchema` gained `description`, `draft_revision` (optimistic token), `retired_at` (terminal lifecycle flag), `updated_at` (indexed). Migration `forms/0004_formschema_workspace_fields.py` is strictly additive. Migration `0005_schema_version_display_metadata.py` adds published title/description to immutable version metadata and backfills existing versions; it preserves the default row/key, version ids and ordinals, snapshot JSON, and submission foreign keys.
- Admin endpoints (all CSRF-checked on mutations, admin-only): `GET/POST /api/admin/forms` (search/status/limit/offset; summary rows only, no field payloads), `GET/PATCH /api/admin/forms/{key}`, `PUT /api/admin/forms/{key}/draft`, `POST /api/admin/forms/{key}/publish`, `POST /api/admin/forms/{key}/retire`.
- Portal endpoints (signed-in): `GET /api/forms` lists non-retired forms that have a published version; `GET /api/forms/{key}` returns the current published snapshot, 404 when retired or unpublished. Drafts never leave the admin routes.
- Lifecycle: `retired_at` is terminal in v1 (no un-retire). Retirement blocks draft save, metadata patch, publish, new quote and new submit (409), removes the form from the portal catalogue immediately, and keeps every submission, historical version and pending-edit behavior pinned to its `SchemaVersion`.
- Concurrency: `services.lock_form_schema()` serializes draft save, metadata patch, publish, retire and submission create per form (`select_for_update`; an in-process `RLock` plus atomic on SQLite). Draft saves and publishes carry `draft_revision`; publish also carries `expected_latest_version`; a mismatch is 409 with the Albanian conflict copy. Quotes use a read-only availability/version check and do not queue behind draft writes; submission rechecks under the form lock.
- Validation: one scoped transactional lookup owns field ownership, duplicate ids and duplicate field keys; bounds are 512 KB payload, 500 fields, 100 options, 150-char labels/titles, 500-char description, money `<= 99999999.99` at 2 dp, multiplier `(0, 1000]` up to 6 dp. Keys are normalized and immutable; duplicate display titles are allowed; duplicate keys return 409.
- Quote/submit take `form_key` plus `schema_version_id`; an unknown key is 404, a retired or stale version is 409, and a version belonging to another form is 422. The version must belong to that key and be the latest for new submissions. Pricing stays server-side; audit `record()` calls and post-commit email scheduling are unchanged. Portal catalogue and historical submission labels use the published metadata pinned to the selected version.
- Fresh checks (2026-12-04): full backend suite 171 passed, 12 warnings; `ruff check apps tests` clean; `mypy apps config` clean (55 source files); `makemigrations --check --dry-run` found no drift; frontend `tsc --noEmit --incremental false` exited 0; browser harness 76/76 checks passed; independent senior review PASS. Targeted browser artifacts are in `SETUP/ui-refactor/review/forms-workspace/`.
- Docker/PostgreSQL multi-process locking, live ClamAV scanning (`PRIVATE_UPLOAD_ROOT`, `CLAMD_HOST`, `CLAMD_PORT`), TLS proxy, and backup/restore remain NOT RUN on this host.

## UI parity & PDF/CSV/SiteSettings additions (2026-12-10)
- Form types & pricing (`apps/forms`, `apps/submissions/services/pricing.py`): supports section divider, date range, number stepper, formula display, repeatable group, file upload (`SubmissionUpload` staged private uploads), consent checkbox (`consent_evidence` JSON recording text, locale, version, timestamp), visibility rules, and localized EN/SQ field copy.
- Quote PDF (`apps/submissions/services/pdf.py`, `GET /api/submissions/{id}/quote.pdf`): pure-Python A4 policy schedule using stored `calculated_price` and `_money(value, symbol)` formatting (`€` folds to ASCII `EUR`). Sections are built from the pinned snapshot: brand header, policyholder/product blocks, itemized premium table, total rule, signature/issuer, submitted answers and consent evidence. `?locale=sq|en` selects the label catalogue (default `sq`). Inline preview (`?inline=1`) returns `Content-Disposition: inline` and `X-Frame-Options: SAMEORIGIN` (matching `deploy/nginx/default.conf.template` `/quote.pdf` location `frame-ancestors 'self'`); attachment downloads keep `X-Frame-Options: DENY`.
- SiteSettings & Admin Users (`apps/core`, `apps/accounts`): `SiteSettings` includes `brand_accent` swatches and `currency_symbol`/`currency_code`; `GET /api/admin/users` includes nullable `last_login`.

