# Round 7 full audit and fix batches

Date: 2026-12-07
Branch: `audit/insurance-platform-2026-12-04` (fixes on stacked branches `audit/round-7-a-backend`, `audit/round-7-b-ui`)
Scope: full platform, custom code deepest. Gate 1 (scope) and Gate 2 (batch composition) were approved by the owner in-session. Prior rounds 1-6 are unchanged.

## Baseline (fresh, before any change)

| Check | Result |
|---|---|
| `uv run pytest -q` | 217 passed, 14 warnings |
| `npx playwright test` | 16/16 passed |
| `npx playwright test --config playwright.forms.config.ts` | 9/9 passed |
| `npx tsc --noEmit` | 0 errors |
| `node scripts/check-copy.mjs` | missing 0 |
| `uv run ruff check apps tests` | 4 pre-existing I001 (`apps/core/api.py`, `apps/core/backup.py`, `apps/forms/api.py`, `tests/test_reference_codes.py`) |
| `uv run mypy apps config` | 3 pre-existing errors (`apps/core/backup.py:250`, `:276`, `apps/submissions/api.py:305`) |

The ruff and mypy failures were present before this round and were not introduced by it.

## Findings and fixes

| # | Finding | Severity | Status |
|---|---|---|---|
| A1 | Duplicate custom form-design key reached `FormDesign.objects.create` unchecked; the unique constraint raised an unhandled `IntegrityError` and the admin got a generic 500 that retrying could never clear | MEDIUM | FIXED: `admin_create_form_design` catches `IntegrityError` and returns 409 with a named message; 409 declared in the response map. Verified by test-first: the new test failed with `UNIQUE constraint failed: forms_formdesign.key` and now passes; the manager already renders `ApiError.message`, so the cause is visible in the UI |
| A2 | Custom design create/update were the only admin mutations with no `SystemLog` entry, while settings, SMTP, templates and every form lifecycle action were audited | LOW | FIXED: `form_design.created` / `form_design.updated` recorded with the design key; regression test asserts both |
| A3 | `/api/auth/password-reset/request` had no cooldown or cap: any unauthenticated caller could repeatedly email a provisioned address, invalidating the previous link each time and burning SMTP quota | MEDIUM | FIXED: 60 s per-account cooldown (failed sends excluded so a retry still works) and 5 attempts/hour per account, counted from `EmailLog`; response stays the generic 200 and a throttled call leaves the existing token valid. Regression tests cover the cooldown and the hourly cap |
| B1 | Admin design preview wrote `data-surface`/`data-accent`/`data-density`/`data-corners` while the CSS only matched `data-form-*`, so surface, corners and accent never previewed; the e2e asserted the attribute and passed anyway | MEDIUM | FIXED: swatch uses the real contract and paints an accent sample and density gap from the tokens; e2e now asserts computed background colours. Verified by test-first: pre-fix run failed with `Expected "night", Received ""` |
| B2 | A chosen night form surface recoloured text but not surfaces: in light theme inputs kept a white background under near-white text (1.05:1), error text sat at 2.39:1 and the profile link at 2.88:1 | HIGH (a11y) | FIXED: the night form is now a scoped theme (surfaces, text, borders, action, focus and feedback variables plus `color-scheme`). Measured with `scripts/contrast.py`: input text 13.03:1, secondary 6.67:1, muted 6.80:1, border 4.11:1, error 8.29:1, link/focus 12.48:1. New e2e computes rendered contrast in the browser; pre-fix it measured the error at 2.3936 and failed |

## Fix commits

Batch A, branch `audit/round-7-a-backend`:

- `0e2cba2` fix(backend): reject duplicate custom form design keys with 409
- `b8cd3a4` fix(backend): throttle password reset emails per account
- `21dbfd2` feat(backend): audit custom form design create and update

Batch B, branch `audit/round-7-b-ui`:

- `316d771` fix(frontend): render the design swatch from the real form tokens
- `1d4c742` fix(frontend): keep night form surfaces readable and AA compliant

## Re-audit scorecard

All five findings are FIXED and covered by regression tests; nothing was downgraded or disputed.

| Area | Re-check | Result |
|---|---|---|
| Duplicate design key | API test (201 then 409) and UI error path | OK |
| Reset throttle | cooldown test keeps the first token usable; cap test sends nothing at six attempts in an hour | OK |
| Design audit | both actions present with `design_key` in details | OK |
| Swatch | computed background `rgb(23, 37, 42)`, accent `rgb(164, 91, 20)` | OK |
| Night surface | rendered error and input contrast both >= 4.5:1 in the browser | OK |

## Verification evidence (after all commits)

- `uv run pytest -q` - 221 passed (baseline 217, +4 tests), 35.26s
- `npx playwright test` - 16/16 ok, 1.6m
- `npx playwright test --config playwright.forms.config.ts` - 10/10 ok (baseline 9, +1 test), 1.5m
- `npx tsc --noEmit` - 0 errors
- `node scripts/check-copy.mjs` - missing 0
- `uv run ruff check apps tests` - same 4 pre-existing I001, no new finding
- `uv run mypy apps config` - same 3 pre-existing errors, no new finding
- Ports 8100/5173/8123/5183 verified free after the suites

Test-first evidence: the duplicate-key test failed with the `IntegrityError` traceback before A1; the swatch test failed with `data-form-surface` absent before B1; the night test measured error contrast 2.3936 and an input background that was not the dark surface before B2. Each test is in the commit that fixes it.

## Dismissed during this round

- Published design immutability: versions pin `design_tokens` at publish, so editing the library cannot restyle historical forms.
- CSRF coverage on all 34 mutation routes, form-key/version mismatch (422/409), backup including and restoring `form_designs`, restore field preservation for retired forms: all verified in prior rounds and unchanged.
- `FormDesignManager` already surfaces `ApiError.message`, so A1 needed no UI change.

## New residual notes (not fixed this round)

- Night accent blue (#286b7e) and violet (#6947a5) give a checked checkbox fill only 2.62:1 and 2.28:1 against the night panel, under the 3:1 UI threshold; the white check mark itself is 4.9:1 or better. Amber and teal pass. A per-accent night palette is a design decision, not a regression.
- The Radix select popover is portaled outside the form, so in a night form it stays on the light popover theme. It remains readable; only the panel is themed.
- Password-reset throttle reads `EmailLog` without a lock: two truly concurrent requests could both pass the cooldown check. The same race existed before; closing it needs a per-account lock like the admin mutation lock.
- Failed reset sends consume an hourly slot by design, so five failed sends in an hour suppress further attempts even though nothing was delivered.

## Deferred backlog (unchanged unless noted)

- LOW admin polish: logs pagination, clone confirm dialog, SMTP "keep password" hint, delete-dialog reference code.
- Form builder: JSON-mode undo/redo sync, conflict-overwrite re-validation, whitespace-only meta false-positive, `FormPreviewPane` reset edge.
- Email resend: double-submit race, generic email-log resend limit.
- Profile dirty guard versus logout navigation; e2e `finally` masking; env-var gate for the WMI patch.
- Product gaps, not bugs: custom designs cannot be deleted; the design library has no import/export.

## Environment notes

- WMI remains wedged on this machine, so `platform.machine()`/`platform.uname()` hang. The committed workarounds stay: `backend/config/__init__.py` reads `PROCESSOR_ARCHITECTURE`, and pytest disables the unused `faker` plugin. Recommend restarting Winmgmt or rebooting.
- Playwright `webServer` teardown can hang on Windows after a green run; orphan listeners on 8100/5173/8123/5183 must be killed manually. Run one suite at a time: `reuseExistingServer: false` means a second suite can attach to the first server and share its database.

## NOT RUN

- PostgreSQL concurrency checks (no Docker/Postgres in this round; the duplicate-key and reset-throttle races are reasoned from code and covered on SQLite only).
- Design-system accuracy gates (`scripts/accuracy_report.mjs`): the suite scans the design-kit `examples/` tree, not the app, and is not part of this audit's gate set. Batch B was verified in a real browser instead.
