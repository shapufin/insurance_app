# Backend

last_verified: 2026-12-02
verified_by: uv run pytest -> 133 passed; ruff check -> All checks passed!; mypy -> no issues in 61 files; check --deploy (prod dummy env) -> no issues

- Location: `backend/`. Python version is pinned in `backend/.python-version`. Run with `uv run`, never the system Python.
- Settings: `config/settings/{base,dev,prod}.py`. manage.py and pytest default to dev. asgi.py and wsgi.py default to prod.
- prod reads its required variables through `_required()` in `prod.py`. Never add a fallback value (defect 14.3). A test proves prod refuses to load without them.
- API: django-ninja at /api. Phase 0 has only the health route (apps/core).
- Time zone and USE_TZ are set in base.py. Do not change them without a DST test (D5).
- Not yet created (Phase 7): reporting. audit, submissions (Phase 3) and comms (Phase 4) exist.
- Invariants: money as strings; soft delete; SystemLog append-only; PROTECT on Submission.user (Phase 2).
- Dev servers bind 127.0.0.1 only.

## Accounts (Phase 1, complete 2026-12-02)
- Custom User (email login, role user|admin, deactivate not delete). Auth in apps/accounts/api.py; permission checks only in apps/accounts/access.py.
- CSRF is enforced in code via enforce_csrf() on every mutating view (ninja views are csrf_exempt).
- Lockout: django-axes, AXES_FAILURE_LIMIT=6 (measured), 429 on the sixth attempt, keyed by email + IP.
- Prod boot refuses without SECRET_KEY, FIELD_ENCRYPTION_KEY, ALLOWED_HOSTS, CSRF_TRUSTED_ORIGINS, DATABASE_URL (tests/test_prod_settings.py).

## Forms and submissions (Phase 2, complete 2026-12-02)
- apps/forms: FormSchema (one row, key "default"), FormField (draft, keys fixed on create), SchemaVersion (immutable: save, delete, queryset update and delete all raise SchemaVersionImmutable).
- Publish and draft save hold select_for_update; numbers are max+1 under the lock.
- Endpoints: GET /api/schema (logged in, latest version), GET/PUT /api/schema/manage (admin), POST /api/schema/manage/publish (admin).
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
- `VERIDIAN_DEV_DB` env overrides the dev SQLite file. Playwright uses `e2e.sqlite3`. Unset, it is `db.sqlite3`.
- Tests: `tests/test_phase5_contract.py` (4). Full suite: 137 passed.
- Open: the breakdown `selection` text ("Included") is English (review O17). Submissions carry values keyed by field key, not labels.

