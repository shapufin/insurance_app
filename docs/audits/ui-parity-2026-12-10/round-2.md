# UI Parity Re-Audit Scorecard (Round 2)

Date: 2026-12-10
Branch: `audit/insurance-platform-2026-12-04` (HEAD `8e748ac` + working tree overhaul)
Plan: [plan.md](./plan.md)

## Scorecard

| Severity | Round 1 | Resolved | Remaining / Deferred |
|---|---:|---:|---|
| CRITICAL | 0 | 0 | 0 |
| HIGH | 16 | 14 | 2 (D3 backend-new field types deferred: `section_divider`, `date_range`, `number_stepper`, `formula`, `repeatable_group`, `file_upload`) |
| MEDIUM | 9 | 8 | 1 (4-role RBAC matrix deferred; backend uses 2 roles `admin`/`user`) |
| LOW | 3 | 3 | 0 |

## Resolved in this cycle

- **Batch 1 (Shell & primitives)**: 24px `h1` across admin & portal, `Sidebar` labels/order/inline counts, `SubmissionStatus` reads `useMessages()` (no Albanian leak in EN), `BrandMark` & `TopBar` read live `site_name`, `check-copy.mjs` repaired (`missing: 0`).
- **Batch 2 (Analytics & Applications)**: KPI strip with sparkline, dual-series `AreaChart` (submitted vs approved + avg line + legend + active days), `DonutChart` + product bars, queue & email deliveries cards; `AdminSubmissions` filter tabs with counts, search, form filter, applicant/form/review columns, CSV export.
- **Batch 3 (Review sheet)**: Right-hand `Dialog.Content position="right"` with two-line metadata header, `Submission & decision` / `Live PDF quote preview` tabs, `Print / Save PDF` action, and `ReviewPdfCertificate` A4 printable schedule.
- **Batch 4 (Form designer)**: `FieldInspector` renders `Form configuration` (title, description, slug, settings button) at rest when no field is selected.
- **Batch 6 (Users & Emails)**: `EmailsPage` opens on `Dynamic templates` list + editor + rendered preview; `UsersPage` adds search & role filter above the table; `SettingsPage` keeps 12-col settings + live previews.
- **Batch 7–9 (Client portal & EN/SQ)**: `PortalShell` mounts `LocaleProvider`; `OverviewPage`, `PortalFormsPage`, `SubmissionsPages`, `ProfilePage`, `DynamicFormGenerator`, `NewSubmission` all read `useMessages()` and `useDateTime()`; `OverviewPage` renders hero + 3-KPI strip + recent submissions; `SubmissionsListPage` adds PDF column; `messages.en.ts` completes full `typeof sq` parity.

## Verification gates

- `npm run typecheck`: 0 errors
- `npx vitest run`: 17 test files, 93 tests passed
- `node scripts/check-copy.mjs`: `missing: 0`
- `uv run pytest -q`: 248 passed, 14 warnings
- Overflow sweep (`1440x900` and `1280x900` across all 10 admin & portal routes): 0 horizontal overflows

## NOT RUN

- Docker / PostgreSQL production validation and server-side WeasyPrint PDF rendering tests (deferred per standing user decision).
