# Round 6 full audit and fix batches

Date: 2026-12-07
Branch: `audit/insurance-platform-2026-12-04`
Scope: full self-driving audit of the dirty working tree (multi-form workspace, dynamic site settings, backup/restore, form builder, dockerized deploy). Gate 1 scope and batch plan were approved by a delegated senior review (claude-opus-5-5 via antigravity); the dirty tree was first snapshotted into feature commits, then fixes landed as small commits on top.

## Baseline commits (pre-audit snapshot)

- `ca01500` chore: gitignore agent/build artifacts
- `99571c6` feat(backend): multi-form workspace, dynamic site settings, backup/restore
- `14331c3` feat(frontend): form builder, portal forms, admin ops, design tokens
- `fffccff` feat(infra): dockerized deployment
- `5f0fcff` docs: audit rounds, plans, context, design-system updates

## Fix commits

- `47d29c8` test(e2e): Batch C, isolate specs from shared settings and worker restarts
- `1230978` fix(backend): Batch A, clone-key retry, currency validation, resend rate limit
- `06be713` fix(frontend): Batch B, a11y describedby merge, currency-aware money, quote gating, profile dirty guard, restore warning
- `48f5d4b` test(backend): WMI workaround for platform.machine() hangs

## Re-audit scorecard

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | `aria-describedby` overwritten by `{...rest}` in TextField/TextareaField (error IDs lost; explicit `undefined` from DynamicFormGenerator also wiped them) | HIGH | FIXED, verified live: errored inputs and SelectField triggers expose `-error` describedby targets |
| 2 | `currency_code` site setting accepted but `formatMoney` hardcoded EUR | HIGH | FIXED, verified live: USD setting renders `US$220.00` in the quote panel; EUR restored after check |
| 3 | Quote fired on mount with empty values, showing 0.00 | MEDIUM | FIXED, verified live: quote panel shows a "choose priced options" prompt until selections exist; beforeunload also guards the dirty form |
| 4 | ProfilePage had no dirty guard | MEDIUM | FIXED, verified live: "Ke ndryshime të paruajtura" blocker dialog on navigate; password/profile forms covered |
| 5 | e2e order dependence: admin.spec writes `reference_prefix=INS`, portal.spec asserted `APP`; non-idempotent provisioning 409 cascade | MEDIUM | FIXED: portal reads prefix dynamically, provisioning accepts 200/409, settings mutations restore in `afterAll` with monotonic `reference_next` |
| 6 | e2e infra: parity config live-DB concern, admin.spec intra-file order dep | MEDIUM | PARTIAL: parity specs use `route.fulfill` mocks (disproved as DB risk); intra-file order dep remains LOW under `workers: 1` |
| 7 | Settings form lacked parity validation for `currency_code` | MEDIUM | FIXED both sides: backend schema validates `[A-Z]{3}` and normalizes case (422 on invalid); client field is `required minLength=3 maxLength=3` (verified in DOM) |
| 8 | Backup restore was destructive with no warning and a primary button | HIGH (upgraded by reviewer) | FIXED, verified live: preview shows warning `alert` and `bg-feedback-destructive` confirm button; restore itself already validated before writing |
| 9 | Clone key generation raced outside the transaction (Postgres) | MEDIUM | FIXED: `_finish_clone` retries generated `-kopje-N` keys on 409; regression test added |
| 10 | Restore holds locks across tables in one transaction | MEDIUM -> LOW | REVIEWED, no change: reviewer judged validate-first (already present in `core/backup.py`) the correct fix; splitting the transaction would break atomicity |
| 11 | Form-builder JSON undo/redo sync, conflict-overwrite re-validation, whitespace dirty false-positive | MEDIUM/LOW | DEFERRED to backlog |
| 12 | SelectField hardcoded Albanian strings bypass `messages.ts` | LOW | FIXED: uses `sq.common.search_placeholder` / `sq.common.clear_selection` |
| 13 | Approval-email resend had no rate limit | LOW (promoted by reviewer) | FIXED: 429 inside a 5-minute cooldown per admin; regression test added |
| 14 | Misc admin polish (logs pagination, clone confirm, SMTP hint, delete-dialog reference code) | LOW | DEFERRED to backlog |

Disproved during verification: OverviewPage undefined-name crash (has `?? ""` fallback), PortalShell null `maintenance_banner` (typed non-null), DynamicFormGenerator missing `form.reset` (remounts via `key={schema_version_id}`).

## Verification evidence

- `uv run pytest` - 215 passed (was 212; +3 regression tests), 29.5s
- `npx tsc --noEmit` - 0 errors; `npm run build` (vite) - clean
- `npx playwright test` (default suite) - 16/16 ok
- `npx playwright test --config playwright.forms.config.ts` - 9/9 ok
- Browser check (cloakbrowser, dev servers on 8100/5173): B1 describedby on login + dynamic form + select triggers; B2 `US$220.00` quote under USD setting; B3 gated quote prompt; B4 profile blocker dialog; B5 restore warning alert + destructive confirm; B6 currency input `required`/min/max 3. Dev `currency_code` restored to EUR afterwards.

## Environment notes

- WMI is wedged on this machine: `platform.machine()`/`platform.uname()` hang indefinitely. This froze pytest (faker plugin at load, argon2 on first hash) and the e2e backend (`database is locked` cascade after a stuck claim-admin held the SQLite write lock). Workaround committed in `48f5d4b`: `config/__init__.py` resolves architecture from `PROCESSOR_ARCHITECTURE`, and pytest disables the unused `faker` plugin. Recommend restarting the Winmgmt service or rebooting; the workaround is harmless on healthy machines.
- Playwright `webServer` teardown hangs on Windows after a green run (orphaned runserver/vite listeners on 8100/5173/8123/5183). Tests report ok; kill leftover PIDs manually if ports stay bound.
- Concurrent `playwright test` invocations collide on port 8100 (`reuseExistingServer: false` for backend): the second run's health check passes against the first run's server and tests share its database. Run one suite at a time.

## Deferred backlog

- LOW admin polish: logs pagination, clone confirm dialog, SMTP "keep password" hint when empty, delete-dialog reference code.
- Form-builder: JSON-mode undo/redo sync gaps, conflict-overwrite re-validation, whitespace-only meta false-positive.
- `FormPreviewPane` `form.reset` edge.
- Email-logs resend endpoint limit (separate from approval-email resend, which is now limited).

## Senior review follow-ups

A delegated claude-opus-5-5 review of the fix commits reported no blockers and one HIGH: the currency fix only reached portal surfaces because `useSiteConfig` was never called under the admin shell, so `formatMoney` stayed EUR there and a saved currency change never propagated. Follow-up commits:

- `adf2cbc` fix(frontend): AdminShell subscribes to `useSiteConfig`, covering every admin screen; verified live (`US$` prices in the form builder under a USD setting, EUR restored after).
- `4ae5d18` fix(backend): resend cooldown now excludes `FAILED` EmailLog rows so the retry the UI invites is not blocked by a 429; 429 declared in the endpoint response map; regression test added.

Review findings deferred to backlog (LOW): resend double-submit race (`select_for_update`), generic email-log resend endpoint limit, clone-test IntegrityError path, quote-gating touched/dirty edges, profile guard vs logout navigation, e2e finally-masking, env-var gate for the WMI patch.

Post-follow-up verification: pytest 216 passed, `tsc --noEmit` 0 errors.

## Senior review round 2 (gemini-4-carbon)

Verdict FIX. One HIGH plus three LOW:

- **HIGH**: `adf2cbc`'s approach could not work. React Router's `<Outlet />` memoizes route elements (`useMemo` on the outlet), so `AdminShell` re-renders never propagate into page components; money stayed on whatever currency was active when page data loaded. Gemini reproduced it live (`120,00 €` persisting after USD resolved).
- LOW: `frontend/openapi.json` and `src/types/api.d.ts` were stale after the 429 was added.
- LOW: `FAILED` resends were uncapped, allowing SMTP churn and EmailLog spam.
- LOW: the failed-attempt test lacked an `EmailLog` count assertion after the 429.

Fix commit `4a73d3e`:

- New `useMoney()` hook (`frontend/src/lib/useMoney.ts`) subscribes to `useSiteConfig` and returns a currency-bound formatter; every `formatMoney` call site (portal overview, new submission, submissions list/detail, admin dashboard, analytics, admin submissions list/detail, form-builder canvas/inspector/preview) now consumes it. The `setDisplayCurrency`/`activeCurrency` module global is removed; `formatMoney` falls back to EUR for non-component callers, and the now-redundant `useSiteConfig()` call in `AdminShell` is gone.
- Manual approval-email resends are capped at 5 total attempts per submission (`APPROVAL_EMAIL_RESEND_MAX_ATTEMPTS`); `FAILED` rows skip the cooldown but consume a slot, returning 409 when exhausted.
- `openapi.json` + `api.d.ts` regenerated; test asserts `EmailLog` count == 2 after 429 and a new test covers the attempt cap.

Verification: pytest 217 passed (incl. new cap test), `tsc --noEmit` 0 errors, `vite build` clean. Live check with `/api/site-config` artificially delayed 2s on `/admin/submissions`: rows rendered `€…` at t=500ms and flipped to `US$…` at t=2250ms when the query resolved — the reactivity the `<Outlet />` memoization was blocking. Currency restored to EUR after.

## Senior review round 3 (gemini-4-carbon)

Verdict **APPROVE / SHIP**, zero blocking findings. One LOW nit fixed immediately: the resend endpoint evaluated the 5-minute cooldown before the permanent attempt cap, so an exhausted submission could return a misleading 429; the cap check now runs first and returns 409 right away. pytest 52/52 in `test_submissions.py` after the reorder.

## NOT RUN

- PostgreSQL concurrency checks (clone-key race verified by code path + retry test on SQLite only).
- Design-system accuracy gates (`scripts/accuracy_report.mjs`) - not part of this audit's gate set; Batch B changes were verified in a real browser instead.
