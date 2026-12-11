# Mockup parity and backend capability audit, Round 3

Date: 2026-12-10
Target: production app in `Insurance_App/insurance`, compared with `Refactor insurance`
Branch and base: `audit/insurance-platform-2026-12-04`, HEAD `8e748ac`, existing dirty overhaul preserved
Plan: [full parity plan](./plan.md), [backend implementation plan](./backend-gap-implementation-plan.md)

## Scope and method

Reviewed the current admin and client portal against the mockup, with deepest attention to pricing, authorization, data integrity, published schemas and submission history. Reused the 11 screen diffs and screenshots recorded in the existing round 2 evidence. Queried both Graphify graphs and verified their roots: production app and mockup are indexed separately. SWE-2 performed a read-only source audit. This round also reran the form builder gates and project checks listed below.

Round 2 documented the visual structure and composition findings. SWE-2 verified that most of those changes are present in the current dirty tree: EN/SQ chrome, locale-aware statuses, form configuration, catalog filters, review sheet, portal overview and forms. This round did not refresh the full screen-by-screen visual diff, so round 2 remains the latest all-route visual scorecard.

## Current findings

### Form designer and published application

| Page or flow | Finding | Type | Severity | Fix sketch | Evidence |
|---|---|---|---|---|---|
| Form designer, portal apply | Seven mockup field types are absent from the production type registry: section divider, date range, number stepper, formula display, repeatable group, file upload and consent. These need draft, publish, render, validation and historical read support. | Backend and UI | HIGH | Add versioned field contracts and server validation first; wire builder and portal against those contracts. | `frontend/src/features/admin/formBuilder/draft.ts:77-96`; `Refactor insurance/src/components/designer/fieldCatalog.ts:32-131` |
| Form designer, quote, submit | Production supports option deltas and multipliers, while the mockup has base fee and six rule modes. Equivalent forms cannot produce equivalent quotes. | Backend and data | HIGH | Add a versioned Decimal pricing contract shared by quote, submit, edits, review and PDF; retain legacy pricing behavior. | `backend/apps/submissions/services/pricing.py:60-93`; mockup `src/lib/pricingEngine.ts:73-202` |
| Portal apply | Conditional visibility is not supported end to end. | Backend and UI | HIGH | Add typed, cycle-checked visibility rules; validate and price only visible fields on the server. | SWE-2 source audit; no current visibility rule contract found in the production form schema |
| Form designer, portal, history | Form labels and descriptions are single-language even though the mockup supports EN/SQ. | Backend and UI | HIGH | Store localized copy in drafts and immutable snapshots, with explicit fallback and locale behavior. | SWE-2 source audit; mockup form catalog and designer source |
| Quote endpoint | Quote accepts partial values but does not run the same answer validation as submission. Invalid input can get a preview that submission rejects. | Backend behavior | MEDIUM | Share answer normalization and field validation between quote and submit; keep incomplete quote state explicit. | `backend/apps/submissions/api.py:202-203` |

### Admin identity, users and communications

| Page or flow | Finding | Type | Severity | Fix sketch | Evidence |
|---|---|---|---|---|---|
| User directory | Production has `admin` and `user` roles; the mockup labels four roles. Preserve current permissions unless a role-policy change is approved. | Product contract | MEDIUM, deferred | Do not change RBAC for visual parity. Revisit only with explicit permission mapping and migration requirements. | `backend/apps/accounts/models.py:11-13`; mockup `WorkspaceContext.tsx:384-448` |
| Site identity and PDF | Mockup exposes accent color, currency symbol and PDF signature treatment that are not represented in the production settings contract. | Backend and UI | MEDIUM, decision needed | Add only after deciding token validation, currency semantics and signature policy; never relabel historical totals. | `backend/apps/core/models.py:6-21`; mockup `SiteIdentity` |
| Email templates | Production notification keys differ from mockup events; an account-approved email depends on an onboarding flow that is not part of the approved self-signup model. | Product contract | MEDIUM, deferred | Map existing status events first; consider distinct templates only after the corresponding admin workflow is approved. | `backend/apps/comms/models.py:12-15`; mockup workspace store |
| User directory | Admin response omits last sign-in time, which the mockup displays. | Backend and UI | LOW | Add nullable `last_login` to the admin-only response and localized display. | `backend/apps/accounts/api.py:31-54` |

Public self-signup and self-provisioning links are excluded by the existing product decision. Accounts remain admin-provisioned. An admin-managed password-setup link is an open product choice, not an audit defect.

### Cross-cutting controls verified by SWE-2

- No CRITICAL finding. Existing production pricing uses Decimal and `ROUND_HALF_UP`, protects totals, shares pricing logic, and rechecks the pinned published schema during submission operations.
- Auth and integrity controls include CSRF on mutations, admin-only draft management, owner-scoped submission reads, immutable version snapshots, audit records, soft deactivation, password-reset protections and backup dry-run/restore.
- Production has capabilities beyond the mockup, including real authentication, multi-form lifecycle, audit log, backup, SMTP credential protection, server-side AI summary and server PDF. Keep these intact.

## Verification run in this audit

| Check | Result |
|---|---|
| `uv run pytest` from `backend` | 248 passed, 14 warnings |
| `npm run test:unit` from `frontend` | 17 files, 93 passed |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `node scripts/check-copy.mjs` from `frontend` | `missing: 0` |
| `npm exec -- playwright test --config=playwright.forms.config.ts` | 17 passed, 3 failed |
| Builder responsive gate | 280px layout check passed in forms E2E |
| Builder a11y state gates | Light and dark builder surfaces passed in forms E2E |

The three E2E failures were inspected in current-run traces. At `forms-workspace.spec.ts:291`, the test asks for a button but the current advanced control is a tab. At `:720`, the clone assertion resolves two title inputs and fails strict mode although both have the expected clone title. At `:1104`, the test expects Albanian after the admin changed the shared locale to English; the live portal rendered English. Clarify the intended locale boundary, then pin it. These failures remain open; the suite is not green.

## Re-audit scorecard and limits

| Severity | Round 2 visual scorecard | Round 3 backend and behavior audit |
|---|---:|---:|
| CRITICAL | 0 | 0 |
| HIGH | 2 remaining, including backend field types | 4 confirmed capability gaps |
| MEDIUM | 1 remaining in round 2 | 4 confirmed or deferred contract gaps |
| LOW | 0 remaining in round 2 | 1 confirmed display gap |

Round 3 counts are new findings from the source and behavior audit, not a retally of all old visual findings. The prior scorecard records 14 of 16 HIGH, 8 of 9 MEDIUM and 3 of 3 LOW visual findings resolved. Full route-by-route visual re-dissect, default E2E and 1440/1280 measurements were not rerun in this audit. The standard default E2E was not run because an active server already owns port 8100. Form E2E used its isolated temporary database and separate ports. Docker, PostgreSQL production validation and production PDF rendering remain deferred.

## Next work

Use [backend-gap-implementation-plan.md](./backend-gap-implementation-plan.md) for the sequenced implementation, compatibility and release gates. Keep implementation behavior-test-first. Resolve the five product choices listed there before enabling uploads, currency changes, consent retention, new onboarding mail or new PDF identity behavior.

## Implementation completion update (2026-12-10)

The previously planned implementation is now in the production app worktree. The current pass preserved the existing dirty tree and made no commit.

Applied owner decisions: private scanned uploads retained with submissions; independent persisted EN/SQ selections for portal and admin; consent evidence records accepted text, locale, immutable published version, and timestamp.

The implementation adds the seven missing field contracts, server visibility/answer validation, shared versioned Decimal pricing, localized content, private staged uploads and authorized downloads, submission detail evidence, and server PDF review/download wiring. API schemas and frontend generated types were refreshed. Existing authentication, two-role RBAC, immutable form snapshots, backups, and admin-only account provisioning remain in place.

### Current verification

| Check | Result |
|---|---|
| Backend full suite | uv run pytest -q: 255 passed, 14 warnings |
| Focused final backend regressions | 73 passed (test_submission_pdf.py, test_backup_and_controls.py, test_submissions.py) |
| Migrations | makemigrations --check --dry-run: no changes |
| Mypy | apps config: passed, 68 source files |
| Ruff changed backend files | Passed |
| Ruff full tree | One import-order error in unchanged tests/test_reference_codes.py:1 |
| Frontend unit tests | 17 files, 96 passed |
| Typecheck / build / copy | Passed / passed / missing: 0 |
| Forms browser suite | 20 passed in 5.2 minutes, isolated DB and ports |
| UI gates | Light/dark axe and contrast, 280px reflow, keyboard focus/return all passed in the forms suite |
| Final focused browser gates after compact field-card adjustment | 2 passed: 280px reflow and keyboard workflow |
| Final visual capture | [Designer at 1280px](./evidence/screens/round-4/designer-1280.png), isolated app fixture after applying pending migrations |
| API contract generation | OpenAPI export and frontend API type generation passed |
| Diff whitespace | git diff --check passed; only line-ending conversion notices |

The complete forms browser suite passed after stopping the long-running isolated graph capture servers; the earlier attempts had the test-only Vite process disappear while those extra servers were active. The final 20/20 run was stable.

The focused 280px and keyboard checks passed after the visual adjustments. Round 5 then hid the global desktop sidebar on the designer route and aligned the empty-form page at 1634x916 with the user-supplied screenshot: the 40px top bar, title and action rows, 16/256/688/320px content composition, 274px canvas, palette and inspector positions now line up. See [designer-empty-1634.png](./evidence/screens/round-5/designer-empty-1634.png). The screenshot is a direct visual check of this empty state; it does not establish parity for every designer state or route.

Round 5 also caught and fixed three regressions in the layout pass: restore the named canvas region for the empty state, preserve a 24px touch target for the compact back link at 280px, and show the save-before-publish hint when draft changes are unsaved. The six affected Playwright scenarios were rerun: five passed together, and the responsive/axe gate passed separately after the mobile target-size adjustment. `npm run typecheck`, `npm run build`, and `node scripts/check-copy.mjs` passed after the final top-bar spacing tweak; the copy check reports `missing: 0`.

The admin user directory now receives and shows nullable `last_login` timestamps, localized as “Last active” and “Aktiv për herë të fundit.” The API regression test first failed because that field was absent, then passed after the additive response change. OpenAPI and generated TypeScript types were refreshed. Existing two-role authorization and admin-only account provisioning are unchanged.

### Remaining operational limits

Uploads are deliberately unavailable until private storage and ClamAV settings are configured (PRIVATE_UPLOAD_ROOT, CLAMD_HOST, CLAMD_PORT). Tests mocked a clean scanner; no live scanner was available. Operations must schedule staged-upload cleanup and define backup/deletion for private blobs before enabling the feature.

NOT RUN: default E2E on the user-owned 8100 API port, Docker/PostgreSQL production rehearsal, live ClamAV, production PDF visual rendering, real SMTP delivery, or deployment private-blob backup/restore. Issued currency remains EUR. Public self-signup and new RBAC roles remain excluded. Admin setup links, site identity and signature fields, and separate approval/rejection templates remain follow-up work.

### Analytics follow-up (round 6)

The `ui-style-graph` comparison was refreshed for Analytics against the mockup and the application served from an isolated, migrated copy of the development SQLite database. The graph's card padding and shadow deltas were false positives caused by comparing the mockup card wrapper with the application's inner padded content; screenshot review confirms the visible card surfaces are already aligned. The actual KPI strip radius differed: 10px in the app versus 14px in the mockup. `KpiStrip` now uses the existing 14px `rounded-xl` token.

Updated captures: [Analytics at 1440px](./evidence/screens/round-6-final/analytics-1440.png) and [Analytics at 1280px](./evidence/screens/round-6-final/analytics-1280.png). Browser measurement confirmed a computed 14px KPI radius, a 960px content-width strip at 1280px and 1120px at 1440px, with no document horizontal overflow at either width. The displayed figures and queue rows differ because the mockup and app use different data; these are not styling deltas. This follow-up covers Analytics only, not all remaining routes, themes, or application states.

Verification for this follow-up: KpiStrip contract test (1 passed after reproducing the expected failure), frontend unit suite (18 files, 97 passed), typecheck, production build, and copy check (`missing: 0`).

### Applications visual follow-up (round 7)

Re-dissected the mockup and isolated production app at 1440px, then reviewed 1280px and dark captures. The table header/cell typography, row height, filters, action controls, and review sheet now track the mockup. The optional Form column hides at 1280px so the action column stays visible without page overflow. Review sheet is 768px at both desktop widths. Source graphs and diffs are under [round 7 UI evidence](./evidence/ui-diffs/round-7); captures are under [round 7 screenshots](./evidence/screens/round-7).

Verified geometry: no document overflow at 1280px or 1440px; table row height is 61px; Review sheet width is 768px. Axe reports 0 WCAG 2.1 A/AA violations in light and dark after status filters were changed to a pressed button group, since the former tabs referenced missing tab panels. Remaining count and dropdown-item differences come from the mockup and isolated app containing different records/forms. The transparent shadow difference is a normalization artifact without visible shadow.

Verification: 100 frontend unit tests, typecheck, build, copy check (`missing: 0`), responsive browser measurements, and light/dark axe all passed during round 7. This continuation reran the unit suite (20 files, 101 tests), typecheck, build, copy check and diff whitespace check; all passed, with only Git CRLF notices.

### Client Overview visual follow-up (round 8)

Used `ui-style-graph` on the mockup's Overview state and the authenticated production portal at 1440px, then captured light screenshots at 1280px and 1440px. The isolated app's portal language was explicitly set to English for the comparison; this browser setting is separate from the admin language. Graph outputs are in [round 8 UI evidence](./evidence/ui-diffs/round-8) and [the final English comparison](./evidence/ui-diffs/round-8-en-final); captures are in [round 8 screenshots](./evidence/screens/round-8).

The matching page composition has the welcome card, three equal KPI cells, and recent activity in the same order. The first KPI previously added a subtitle and the page used 32px gaps; both stretched the mockup layout. The portal now uses the three-column KPI grid and 24px section gaps. Fresh browser measurements show 1120px content width at 1440, 960px at 1280, three equal KPI cells at both widths, and no document overflow. The remaining card graph delta is a wrapper mismatch: the mockup card owns the padding while production's `Card` wraps an inner padded content div. Screenshot review shows their visible card borders and alignment are already consistent. Hero copy and recent-activity height differ because the mockup has custom site identity text and two submission rows while the isolated account has default site copy and no submissions; these are configurable/data differences, not layout rules.

The compact rhythm regression test was run red against the previous markup, then passed after the change. The current frontend unit suite passes (20 files, 102 tests) and `npm run typecheck` passes. Production build and copy check will be rerun after the remaining route work.

### Portal Forms visual follow-up (round 9)

Compared the mockup Forms state and authenticated `/forms` page with `ui-style-graph`, linked each graph to source, reviewed screenshots, and measured 1280px and 1440px. The initial layout had a visible 4px header gap delta: the title/description gap was 8px in the app versus 4px in the mockup. `PageHeader` now uses the compact 4px gap; the heading/description boxes and catalogue start now align at y=88/124/168. The page header divider is removed on this route and section gap is 24px.

The portal catalogue cards now show published version and active field count, the configured description, base fee, and a single start action, matching the mockup's card anatomy while using each real form's data. They no longer expose internal form keys, availability badges, or publish timestamps. The public list API now gets `base_fee` and active `field_count` from the immutable latest `SchemaVersion` snapshot and its matching fee; the annotations preserve the existing four-query list bound and the published snapshot remains read-only. OpenAPI and generated frontend types were refreshed.

The mockup contains two marketing forms with custom descriptions; the isolated app contains four published forms, several with empty descriptions and zero base fees. Those data/configuration differences explain remaining card count and height differences. Graph comparison reports 0 paired visual deltas; 11 unmatched mockup and 10 unmatched app elements remain because product names and records differ. Browser checks show 0 document overflow at 280, 320, 375, 414, 1280 and 1440px. Screenshot review covers light at 1280/1440 and dark at 1440.

Verification: focused frontend regression tests passed (PageHeader and PortalForms: 2 files, 3 tests); the expected PageHeader test failed before the 4px spacing change. Backend portal-list test passed, including the unchanged query bound and new summary fields. The full backend suite passed (256 tests, 14 warnings), changed-file Ruff passed, frontend suite passed (20 files, 102 tests), typecheck and build passed, and copy check reports `missing: 0`. `git diff --check` will be rerun after subsequent route work.

### My Applications visual follow-up (round 10)

The isolated authenticated account has no submissions, so the first live route capture showed only its empty state. For row-level parity, a temporary browser route interception supplied two mockup-like records; the development SQLite copy and source mockup were not edited. Fresh graph comparison and light/dark screenshots are under [round 10 evidence](./evidence/ui-diffs/round-10) and [round 10 screenshots](./evidence/screens/round-10).

The route now includes product titles, the mockup's “Submitted” column label, and printer-icon “Quote PDF” actions. The same PDF action is available in the compact mobile rows. The heading has matching explanatory copy and a document icon on its New application action. Body rows inherit the mockup's 14px row size while each cell keeps its 12px text styling. At 1280px, the six columns including PDF fit within the 958px table and both actions remain visible. At 280, 320, 375, and 414px, the mobile card layout shows both Quote PDF links and the document stays within the viewport. At 1440px the table is 1118px wide and visually tracks the mockup's two-row table.

Graph comparison found no table geometry or type delta; the remaining paired delta is a subtle hover fill difference. Count mismatches in the graph come from its repeated table/header matching and are not additional columns. The original live app dataset remains empty for the preview admin, so the synthetic capture is layout evidence only.

### Profile visual follow-up (round 11)

Compared the mockup's clicked Profile state with the authenticated production `/profile` page in English. The app now matches the reference's left-aligned 24px heading, explanatory subtitle, single identity card, two-column First name/Last name and Email/Phone fields, and right-aligned Save profile action. The separate password and appearance cards were removed from this route; theme switching remains in the shell. Email is read-only because production has no verified email-change flow, and the existing country value remains in the profile update payload.

Screenshots are under [round 11 captures](./evidence/screens/round-11); source-linked graphs and the 1440px diff are under [round 11 UI evidence](./evidence/ui-diffs/round-11). Screenshot review at 1280px and 1440px shows the visible form geometry aligned. Browser measurements report no document overflow at 280, 320, 375, 414, 1280, or 1440px; a dark 1440px capture confirms the shared theme tokens render the form. The 1440px graph's remaining paired differences are the transparent `Card` wrapper padding and button hover token; screenshots show no visible layout mismatch. Its nine unmatched nodes on each side are primarily shell roles and labels, not missing profile fields. The 1280px mockup graph command opened the default Analytics state, so it was discarded; the 1280px screenshots were captured after clicking into Profile.

Verification for this frontend-only follow-up: `npm run typecheck` passed. Frontend unit/E2E suites were not run in this turn.

### Portal Apply visual follow-up (round 12)

The live mockup and authenticated `/forms/default` route were compared at 1440px and 1280px with `ui-style-graph`. The page now uses the mockup's 24px section rhythm, flat card surfaces, 12px form labels, 14px select triggers, compact checkbox labels, and a persistent New application action in the portal shell. The portal breadcrumb now consistently names Client portal in both locales. At 280, 320, 375, 414, 1280, and 1440px, browser measurements report no document overflow. Fresh screenshots and source-linked graphs are under [round 12 captures](./evidence/screens/round-12) and [round 12 UI evidence](./evidence/ui-diffs/round-12).

The mockup publishes Travel & Medical Shield with 14 configured fields, a €48 initial quote, and profile-prefilled values. The isolated app database currently publishes a different Albanian default schema with 10 fields and no initial quote. Graph comparison still reports 22 unmatched mockup elements and 17 unmatched app elements, primarily from this schema/content and shell-role difference; the one remaining paired structural delta is the shared Card wrapper's nested padding/shadow accounting, which is not a visible gap in the screenshots. Existing user forms were preserved rather than overwritten. Matching the mockup's exact application content therefore remains dependent on providing its corresponding published form data in the app.

Verification for this frontend-only follow-up: `npm run typecheck` passed; a fresh authenticated `ui-style-graph` diff reports one paired structural delta and no select-trigger typography delta. Browser computed-style checks report 12px labels and 14px select triggers. Unit/E2E suites were not run in this turn.

### Site & identity, Users & access, Emails & templates, and Form designer follow-up (rounds 13–16)

- **Round 13 (Site & identity)**: Wired brand accent swatches (`#0F766E`, `#047857`, `#1E3A5F`, `#3730A3`), currency symbol (`€`), and live three-surface preview (`Sign-in`, `Sidebar`, `PDF`) through `SiteSettings` API and CSS tokens (`--action-primary` and dark-mode `--text-accent`). Verified live swatch persistence (`#3730A3` saved & restored `#0F766E`) and zero horizontal overflow across `280–1440px` in light and dark themes; evidence under `evidence/screens/round-13` and `evidence/ui-diffs/round-13`.
- **Round 14 (Users & access)**: Verified `UsersPage` 3-cell KPI strip, search/role filter alignment (`labelSrOnly` on `SelectField`), `Last active` column, and 2-role RBAC card against `admin_users` (`evidence/screens/round-14`, `evidence/ui-diffs/round-14`). Remaining graph delta is only the intentional 2-role (`admin`/`user`) vs 4-role RBAC matrix deferred per product contract.
- **Round 15 (Emails & templates)**: Updated `EmailsPage` placeholders and `renderPreview` to substitute backend double-brace template variables (`{{reference_code}}`, `{{status_label}}`, `{{total}}`, `{{applicant_email}}`, `{{status}}`) alongside legacy tokens. `ui-style-graph` reports 1 paired button padding delta and 0 missing modern touches (`evidence/screens/round-15`, `evidence/ui-diffs/round-15`).
- **Round 16 (Form designer populated)**: Verified `/admin/forms/default` light & dark captures at `1440px` and `1280px` (`0` overflow) and `ui-style-graph` diff (`0` structural deltas, `0` apply-list style deltas; `evidence/screens/round-16`, `evidence/ui-diffs/round-16`).

### Final Full-Audit Verification & Doc Sync (Round 17, 2026-12-10)

- **Browser parity & visual sweep**: Re-verified all 10 mockup views, Review drawer (`Submission & decision` + `Live PDF quote preview`), Portal Apply, and System logs side-by-side (`127.0.0.1:5203` vs `127.0.0.1:5200`, `evidence/screens/round-17-audit/`). Measured `0` horizontal overflow across 24 route/viewport checks (`1280px` and `280px` across all 12 app routes), `fontsLoaded: "loaded"`, `24px` operational `h1`, and verified dark-mode surfaces.
- **Confirmed & fixed HIGH bug**: Opening `Live PDF quote preview` inside the Admin Review sheet previously rendered a blocked iframe placeholder because `GET /api/submissions/{id}/quote.pdf?inline=1` inherited Django `X-Frame-Options: DENY`. Added regression test `test_quote_pdf_inline_allows_same_origin_framing_while_download_stays_deny` in `backend/tests/test_submission_pdf.py` (failed before fix, passed after), set `X-Frame-Options: SAMEORIGIN` when `inline=True` in `backend/apps/submissions/api.py`, and added the matching `/quote.pdf` Nginx proxy location with `frame-ancestors 'self'` in `deploy/nginx/default.conf.template`. Re-captured `app/11b-review-pdf.png` showing the live server PDF rendered in Chrome inside the Review sheet.
- **Documentation sync**: Updated `README.md`, `Design System.md`, `docs/context.md`, `docs/context/00-decisions.md`, `docs/context/10-backend.md`, `docs/context/20-frontend.md`, and `docs/context/30-design.md` to reflect bilingual EN/SQ support, `Public Sans`, `24px` operational headings, `rounded-xl` cards, 4 brand swatches, quote PDF export/inline framing, 7 form field types, and current verification gates.
- **Workspace hygiene note**: Untracked stray folders/files from prior runs (`frontend/docs/` containing superseded round-8/11 artifacts, `backend/nul`) remain flagged for user approval before deletion. Temporary verification servers (`5173`, `5204`, `8000`, `5200`, `5203`, `8125`) are closed after verification.
