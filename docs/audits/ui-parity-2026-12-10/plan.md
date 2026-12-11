# UI parity plan: Refactor insurance mockup to production app

Date: 2026-12-10
Surface: entire frontend (`insurance/frontend`), all admin and client portal screens
Method: ui-style-graph dissect and diff on the running mockup and the running app, then full-audit fix batches
Status: Complete across rounds 5-16 (preserved dirty worktree). All admin and client portal routes verified at 1440px/1280px in light and dark themes with ui-style-graph diffs and screenshots. Deferred product contracts: 4-role RBAC expansion, Docker/PostgreSQL production validation, live ClamAV, and production PDF rendering.

## 1. Preflight (measured this session)

| Item | Result |
|---|---|
| Mockup dev server | already running on http://localhost:3000 (PID 22496) |
| App backend | http://127.0.0.1:8100, `/api/health` returns ok |
| App frontend | started on http://127.0.0.1:5173 |
| Typecheck | `npm run typecheck` exits 0 |
| Unit tests | vitest 17 files, 93 tests passed |
| Backend tests | full suite `uv run pytest -q`: 248 passed, 14 warnings |
| Git | branch `audit/insurance-platform-2026-12-04`, HEAD 8e748ac, working tree dirty (uncommitted 2026-12-09 overhaul) |

The dirty tree contains the in-progress overhaul this plan completes. No commits will be made to `main`. Each batch gets its own branch and commit series, and nothing in the tree is deleted without listing it first.

Harness added (kept, reusable): `scripts/parity-auth.mjs` (login storage state), `scripts/parity-shots.mjs` (1440 and 1280 screenshots), `scripts/parity-measure.mjs` (shell and typography metrics), `scripts/parity-drawer.mjs` (review overlay capture). The mockup is dissected through a temp copy that accepts `?view=<nav id>`; the mockup source itself is untouched.

## 2. How parity is measured

Each screen pair is dissected at 1440x900, light theme, with probes on, into `ui-graph.json`. `diff_ui_graphs.mjs` and `component_map.mjs` then produce `ui-diff.json`. Evidence for this plan: `docs/audits/ui-parity-2026-12-10/evidence` (11 diffs, 10 screenshots).

"Exact" is defined as:
1. Same geometry: sidebar 256, topbar 56, content gutter 32, card radius 14, row height 42, control heights, tab track.
2. Same composition: same sections in the same order and the same grid spans.
3. Same type: one 24px h1 per screen, 14px body, 12px labels, tabular mono figures.
4. Same states and overlays: drawer, menus, tabs, empty, loading, error.
5. Same copy keys: English and Albanian, no locale leak.

Measured baseline: shell geometry already matches (aside 256, header 56, padding 32, root 16px, nav item 32). The gap is composition and type scale, not the shell frame.

## 3. Findings (verified against the diff and screenshots)

Severity follows the audit rule: no CRITICAL (no data loss, security, or wrong money math in scope).

### Cross-cutting

| ID | Finding | Severity | Evidence | Fix target |
|---|---|---|---|---|
| X1 | Every page title renders 48px (36px on mobile) against the mockup's 24px | HIGH | `ui-diff analytics`, screenshot pair 01 | `OverviewPages.tsx` overview header, `portal/OverviewPage.tsx`, `portal/ProfilePage.tsx`; use `PageHeader` |
| X2 | Admin in English still prints Albanian statuses (`Miratuar`, `Në shqyrtim`) | HIGH | screenshot 02 app, `SubmissionStatus` imports `sq` | `features/submissions/SubmissionStatus.tsx` reads locale context |
| X3 | Portal has no language switch; mockup has SQ on every screen | HIGH (product decision) | shell diff, screenshots 04 | `PortalShell`, `TopBar` `localeSwitch`, portal English catalogue |
| X4 | Sidebar labels and order differ from mockup; missing inline counts (review 4, signups 2) | MEDIUM | sidebar diff | `components/shell/Sidebar.tsx` |
| X5 | App adds Dashboard (index) and System logs; mockup has 6 admin items | MEDIUM (product decision) | sidebar diff | see decision D1 |
| X6 | Brand reads "App" instead of "Veritas Cover" | LOW | screenshot pair 01 | dev seed site identity |
| X7 | Review opens a full-height modal; mockup opens a right sheet with tabs | HIGH | screenshot pair 05 | see decision D4 |
| X8 | `scripts/check-copy.mjs` is broken: it fails to parse `messages.ts` and points at a removed `SETUP/ui-refactor/03-screen-specs.md` | LOW | run output this session | repair in batch 1 and compare against the mockup i18n keys |

### Admin screens

| Screen | Finding | Severity |
|---|---|---|
| Analytics | KPI cells show total value/review/approved/rejected instead of written premium with sparkline, review, approval rate, signups | HIGH |
| Analytics | Portfolio chart is single series; mockup has submitted vs approved series, dashed average, legend, active-day note | HIGH |
| Analytics | `Volume (€)` mode label and Applications stacked-bar mode missing | MEDIUM |
| Analytics | Underwriting mix donut with hover share and volume-by-product bars missing | HIGH |
| Analytics | Bottom row (queue awaiting review, recent email deliveries) missing | HIGH |
| Analytics | Extra full-width status table not in mockup | MEDIUM |
| Applications | Filter tabs with counts (All/Under review/Approved/Rejected), search, form filter missing | HIGH |
| Applications | Applicant and Form columns and the Review action column missing | HIGH |
| Applications | Export CSV action missing | MEDIUM |
| Applications | Pagination present; mockup shows a single 10-row list | LOW |
| Form designer | Toolbar card (form select, version, undo/redo, Save draft, Publish now, mode tabs) replaced by a different header and rows | HIGH |
| Form designer | Palette has 3 groups and 14 types in mockup; app exposes 12 flat types, missing section divider, date range, number stepper, formula, repeatable group, file upload | HIGH |
| Form designer | Canvas lacks row headers (ROW 12/12, Split row, Pair with next) and side-by-side pairs; single column with "Add field here" | HIGH |
| Form designer | Right pane shows nothing at rest; mockup shows Form configuration (title EN/SQ, slug, base fee) | HIGH |
| Form designer | Payload v3 schema tab missing (app has an Advanced menu) | MEDIUM |
| Site and identity | Mockup composition: identity fields plus live preview surfaces and colour swatches; app composition differs | HIGH |
| Users | KPI cells differ (privileged staff, active staff, pending signups) | MEDIUM |
| Users | Directory tabs, search, role filter, and columns Role/Status/Last active missing | HIGH |
| Users | Four-role RBAC matrix vs app's two-role card | MEDIUM |
| Emails | Mockup is template list, editor, rendered preview; app is delivery checks and logs | HIGH |

### Portal screens

| Screen | Finding | Severity |
|---|---|---|
| Overview | Hero is a card with eyebrow, 24px headline, CTA inside; app is a 48px greeting with CTA outside | HIGH |
| Overview | Three KPI cells (my applications, approved policies, available forms) vs app's four cells | HIGH |
| Overview | Recent submissions list missing; app shows chart, status card, and empty state | HIGH |
| Forms | Card grid close; version and field-count metadata wording differs | LOW |
| Apply | App renders the old seeded 8-field schema; mockup has profile auto-fill, grouped sections, date range with day count, quote card, upload, signature, declaration | HIGH |
| Applications | Mockup table has PDF column; app shows empty state for the preview admin | MEDIUM |
| Profile | Mockup is one identity card; app adds security and appearance sections | Resolved in round 11: the screen now follows the mockup's four-field identity form; theme remains in the shell. |
| All portal | English copy absent (portal is Albanian-only) while mockup is English with SQ switch | HIGH |

## 4. Decisions needed at Gate 1

| ID | Decision | Recommended |
|---|---|---|
| D1 | Information architecture | Adopt the mockup's 6 admin items exactly: Analytics, Applications & PDF, Form designer, Site & identity, Users & access, Emails & templates. `/admin` opens Analytics; System logs stays as a route reachable from Settings |
| D2 | Portal language | Add the EN/SQ switch to the portal and a full English portal catalogue, so both locales match the mockup |
| D3 | Designer field types | Ship all mockup types, extending the backend schema for section divider, date range, number stepper, formula, repeatable group, file upload (Q7 B). Alternative: palette-only entries mapped to existing types |
| D4 | Review surface | Replace the submission modal with the mockup right sheet (tabs: submission and decision, live PDF; print action) |
| D5 | Dev data | Seed the dev database with realistic applications, users, signups, and the 14-field published form so parity screenshots show the same states as the mockup |

## 5. Batches (after approval)

Every batch: one branch, behavior tests first where behavior changes, screenshots at 1440 and 1280, both themes, ui-diff re-run, then the gates in section 6. Backend batches touch no CSS; UI batches touch no backend code.

| Batch | Scope | Key files | Acceptance |
|---|---|---|---|
| 1 | Shell and primitives: 24px h1 everywhere, sidebar labels and counts, status i18n, table and tab track parity | `components/ui/PageHeader.tsx`, `components/shell/*`, `features/submissions/SubmissionStatus.tsx` | shell measurements equal on all screens; admin EN shows no Albanian status |
| 2 | Admin Analytics and Applications: KPI strip with sparkline, dual series chart, donut and product bars, queue and deliveries, filters and columns, CSV | `features/admin/overview/OverviewPages.tsx`, `features/admin/submissions/AdminSubmissions.tsx` | ui-diff on both screens leaves only data-driven items |
| 3 | Review sheet: right sheet, tabs, quote breakdown, fields, PDF, decision actions | new `features/admin/submissions/ReviewSheet.tsx`, `components/ui/Sheet.tsx` | overlay role, size, tabs, and restore behavior match mockup probes |
| 4 | Form designer: toolbar card, grouped palette, row and pair canvas, inspector form configuration, schema tab | `features/admin/formBuilder/*` | 14 palette entries render; rows, pairs, and undo behave; diff leaves data items only |
| 5 | Backend field types and draft mapping (only if D3 full) | `backend/apps/forms/models.py`, migrations, `services.py`, `draft.ts`, `DynamicFormGenerator.tsx` | new types save, publish, render, price, and export; pytest green |
| 6 | Site and identity, Users, Emails: composition and previews, directory tabs and filters, template editor and preview | `features/admin/ops/OpsPages.tsx`, `features/admin/comms/EmailsPage.tsx` | ui-diff per screen, no hardcoded values |
| 7 | Portal: overview hero, KPI trio, recent list; forms; applications table; profile | `features/portal/*`, `features/submissions/SubmissionsPages.tsx` | screens match mockup composition at both widths |
| 8 | Portal apply: profile auto-fill, grouped sections, date range and quote card, upload, signature, declaration | `features/portal/NewSubmission.tsx`, `DynamicFormGenerator.tsx`, `SignaturePad` | apply screen matches mockup; pricing totals equal server |
| 9 | Portal language switch and English catalogue (if D2) | `lib/messages.en.ts`, `lib/locale.tsx`, `PortalShell`, `TopBar` | switching changes every label; no mixed language |
| 10 | Re-audit: re-dissect all screens, diff, scorecard, docs | `docs/audits/ui-parity-2026-12-10/round-2.md` | resolved findings do not reappear |

## 6. Gates per batch and at the end

| Gate | Command or check | Pass rule |
|---|---|---|
| Types | `npm run typecheck` | exit 0 |
| Unit | `npx vitest run` | 93 or more passing, 0 failing |
| Backend | `uv run pytest -q` | no regression against the captured baseline |
| E2E | `npx playwright test` on a free port set | default and forms suites pass |
| Copy | `node scripts/check-copy.mjs` | 0 findings (script repaired in batch 1) |
| Visual | `dissect_ui` plus `diff_ui_graphs` per screen at 1440 and 1280 | no layout or type deltas; missing items are data-driven only |
| Overflow | measure `scrollWidth` against the wrapper at both widths | no horizontal scroll; actions column visible |
| Themes | screenshots in light and dark | both match mockup tokens |
| A11y | axe pass and keyboard path per new control | no new violations |
| Responsive | 280 to 1440 sweep on shell and tables | no overflow, target sizes 24px or more |

NOT RUN by design until production: Docker and PostgreSQL validation, and PDF rendering tests, per the standing user decision.

## 7. Deferred

- Auth screens: the mockup has no login flow, so they keep the design language without a pixel diff.
- Reset demo control: mockup-only demo affordance, not product UI.
- Chart micro-animations and Framer-motion equivalents: verify present, not frame-matched.
- Mail delivery internals: layout only, no SMTP change.

## 8. Evidence index

- `evidence/ui-diffs/*.json`: screen diffs; rounds 11 and 12 have dedicated subdirectories.
- `evidence/ui-diffs/round-11`: Profile mockup/app graphs, source links, and the 1440px diff; 1280px reference screenshots were clicked into Profile and reviewed side by side.
- `evidence/screens/round-11`: Profile light screenshots at 1280/1440 and app dark screenshot at 1440.
- `evidence/ui-diffs/round-12`: Portal Apply mockup/app graphs, source links, and refreshed diff.
- `evidence/screens/round-12`: Portal Apply screenshots at 1280/1440.
- `evidence/screens/01-analytics-*`: KPI, chart, and donut gaps.
- `evidence/screens/02-applications-*`: filters, columns, export.
- `evidence/screens/03-designer-*`: toolbar, palette, canvas, inspector.
- `evidence/screens/04-portal-overview-*`: hero, KPI, recent list.
- `evidence/screens/05-review-*`: sheet vs modal.
