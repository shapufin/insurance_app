# Round 4 audit - approved focused fix batch

Date: 2026-12-06  
Branch: `audit/insurance-platform-2026-12-04`  
Scope: editable reference format and monotonic counter, SMTP navigation, admin GUI coverage, and token based form designs with immutable version snapshots. Existing working tree changes were preserved.

## Findings addressed

| Finding | Change | Verification |
|---|---|---|
| Only the reference prefix was editable | Added separator, numeric width, next number, and a live formatted preview to site settings. The API rejects decreases; the counter row is locked while saving. Backup restore applies the same monotonic rule. | Backend regression tests; reference settings E2E. |
| SMTP configuration was placed on the system logs page | Moved the existing settings card to an SMTP tab beside email templates. `/admin/logs` now contains system audit logs only; password remains blank on read and is not exposed. | SMTP navigation E2E checks tab visibility, existing fields and secret behavior, plus logs page separation. |
| Custom form designs were limited to three hardcoded presets | Added admin-managed variants with a bounded token palette, an editor preview, selection in form drafts, and styling in the local and portal form renderers. Draft tokens persist with the selected design. Publishing copies the tokens into the immutable `SchemaVersion`; later variant edits do not alter published versions. Backup export/restore includes custom variants and snapshots. | Backend snapshot test; form editor E2E creates a variant, previews it, saves, publishes, and checks portal tokens. The preview screenshot was inspected for text contrast. |
| GUI create-user and form row/design behavior lacked coverage | Added E2E coverage for admin GUI user creation and for form rows plus custom design creation, preview, save, and publish. | Admin user creation E2E and complete forms workspace E2E. |

## Verification

- `insurance/backend/.venv/Scripts/python.exe -m pytest insurance/backend/tests -x -q` — 192 passed.
- `npm --prefix insurance/frontend exec -- playwright test --config=insurance/frontend/playwright.forms.config.ts` — 8 passed.
- Admin Playwright tests for GUI user creation, reference settings, and SMTP navigation — each passed.
- `npm --prefix insurance/frontend run typecheck` — passed.
- `npm --prefix insurance/frontend run build` — passed.
- Django system check and `makemigrations --check --dry-run` — passed.

## Remaining limits

- Charts and textarea appearance were not visually verified or changed in this batch.
- The backend suite uses SQLite; production database locking behavior was not exercised against PostgreSQL.
- The expanded form design palette is intentionally constrained to named tokens; arbitrary CSS is not accepted.
- Admin user provisioning remains the existing immediate-create flow. This batch adds GUI coverage and does not implement the separate invitation flow discussed in the grill.
