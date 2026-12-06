# NOTES (running ledger; delete at the end of each phase)

## Phase 0 status (2026-12-02): closed with NOT RUN items

Quoted results (latest run after Opus review fixes):
- pytest: "3 passed, 1 warning" (health, SQLite round-trip, prod refuses to load without secrets).
- manage.py check (dev): "System check identified no issues (0 silenced)."
- check --deploy (prod, dummy env): "System check identified no issues (0 silenced)." Exit 0.
- npm run build: exit 0.
- /api/health on 127.0.0.1:8100: {"status": "ok"}, HTTP 200.
- Browser, placeholder on preview port 4173: light background rgb(250,250,250); dark background rgb(12,12,14), button rgb(16,185,129). aria-pressed toggles. Console: no logs captured (weak check; retry in Phase 5 with a real listener).

## NOT RUN (named, with reason)

- WeasyPrint render: NOT RUN. Windows lacks GTK/Pango (`_dlopen(gobject)` fails on import). Docker deferred by user.
- Kit gates (verify_states, verify_responsive, verify_mobile_first, axe_audit, accuracy_report): NOT RUN. Placeholder only; required before Phase 5 UI.
- Destructive token: NOT RUN. Not captured by the extraction. Not needed in Phase 5 (the portal has no destructive action). Needed in Phase 6.
- Fonts: DM Sans, Plus Jakarta Sans, JetBrains Mono are declared but not loaded. Still open at Phase 5 close: the portal shows system fallbacks. Self-host before Phase 6.

## Open decisions and items

- Port 8000 belongs to another project on this machine. Default proxy target is 8100 (VITE_API_TARGET overrides).
- Design kit CLAUDE.md in insurance/ is about 26 KB and loads under insurance/. Trim only with your OK (kit-managed).
- mypy has no django-stubs config yet. Add in Phase 1 with the first models.
- Phase 5: sq extraction from the mockup i18n.tsx NOT DONE (read denied). Reconcile messages.ts with it (O17).

## Scratch (outside the repo)

- mockup-safe copy (no data, no _smoke.ps1): binds 127.0.0.1 (patched in copy only). Dissect script patched to channel chrome in scratch only.

## Phase 1 (2026-12-02)
- Closed. Gate output and deviations are in SETUP/phase-1.md (Results section).
- Open: ninja tuple-return deprecation (switch to Status), Django EMAIL_BACKEND deprecation warning (MAILERS). Admin POST/PATCH and profile PATCH have only 401/403 access tests, no success-path tests.

## Phase 4 (2026-12-02)
- Closed. Gate output in SETUP/phase-4.md (Results).
- NOT RUN: live SMTP delivery (no mail server here; only the refused-connection path is tested).
- Open: RemovedInDjango2028Warning for direct SmtpBackend instantiation (mailers API takes only an alias). Purge command needs a schedule in Phase 8.
- Review: self-review against the Phase 4 checklist, not a separate Opus agent run. Findings fixed (ruff noqa on the two intentional catch-alls, ClassVar on Meta, prod default mailer for mail.E001).

## Phase 2 (2026-12-02)
- Closed. Gate output in SETUP/phase-2.md (Results).
- Open: sanitizeFieldKey parity with the mockup not verified (body not readable via graphify). Concurrency lock is a no-op on SQLite; PostgreSQL needed to prove it.

## Phase 5 (2026-12-02)
- Closed. Gate output and deviations in SETUP/phase-5.md (Results). Theme toggle scaffolding removed.
- Deviation: Albanian copy in frontend/src/lib/messages.ts was written, not extracted from original mockup/src/lib/i18n.tsx (read denied by the deny rule). Reconcile once the read is allowed.
- Historical P5 note (superseded by P8): the SPA had no static export at that phase. P8 later captured 32 HTML snapshots and ran six snapshot gates; current outputs and the P9 rerun are in `SETUP/ui-refactor/review/P9/gates/`.
- Open: 401 on submit does not redirect to login; breakdown labels English; currency EUR is an assumption; JS bundle 586 kB (code-split in Phase 9 or earlier).
- Backend touched: GET /api/auth/csrf, schema_version_id on /api/schema, export_openapi command, APP_DEV_DB override. Tests 137 passed.


## Admin visual pass (2026-12-02, after the redesign)
- Inventory (low-cost agent, read-only): 4 of 10 admin screens DYNAMIC, 6 FLAT (Analytics, Users, Logs, Settings, Submission detail, Emails). Detail in this session's report.
- Advisor (Opus, read-only): eight visual rules, recorded in docs/context/30-design.md. Two of its suggestions were adjusted: rounded-xl replaced by rounded-lg (no xl token); motion tokens added to tokens.css (`--motion-fast`, `--motion-ease-standard`) before use.
- Done: Users, Logs, Settings (grouped cards), Analytics header; tsc clean; emoji, hardcodes and native select gates OK.
- Gates NOT RUN: validate_tokens, validate_contrast, validate_theme_refs (no DTCG token source in the repo), verify_states, verify_responsive, verify_mobile_first, axe_audit, accuracy_report, render_framework_source (esbuild not installed for kit scripts), Playwright e2e (Chrome not available to the kit).
- Test account preview.admin@example.test exists in the local dev DB only. Delete with the user's OK.
- Open: fonts DM Sans, Plus Jakarta Sans, JetBrains Mono still not loaded (system fallbacks). Destructive colour is a product token, contrast NOT MEASURED.

## UI refactor Stage A, P0 (2026-12-02)
- Copy aligned to the mockup catalogue: `src/lib/messages.ts` rewritten to the `SETUP/ui-refactor/03-screen-specs.md` section 4 recommended values (em dash becomes colon), plus new key groups for later phases (`crumb.*`, `nav.section_*`, `common.*`, `table.*`, `charts.*`, `user_overview.*`, `profile.*`, `site.*`, `users.*`, `emails.*`, `smtp.*`, `admin_overview.*`).
- Call sites updated: `auth.required` is now a label-interpolated function; `DynamicFormGenerator` validation messages use the catalogue.
- e2e literals updated one-to-one in `admin.spec.ts` and `portal.spec.ts`; assertions unchanged.
- New gate: `frontend/scripts/check-copy.mjs` prints `missing: 0`.
- Dev DB seeded via `scripts/seed_dev_data.mjs` (existing seeder, no parallel one): 12 submissions (4 pending, 5 approved, 3 rejected), 3 policyholders, published 10-field schema.
- Gates: typecheck 0, build 0, playwright 9 passed x2, lint_hardcodes OK, lint_native_select OK, check_no_emoji OK, validate_theme_refs OK.
- G8 (ui-style-graph label diff): pairs now exist where copy matches (portal-new 5, portal-list 3, submissions 3, settings 3); users/emails/logs pair 0 by design (D5, mockup English). Counts in `SETUP/ui-refactor/parity/copy-diff-P0.md`.
- Backend untouched: hash manifest at `SETUP/ui-refactor/parity/backend-hashes-P0.txt`; pytest baseline 138 passed.
- Housekeeping: 423 em/en dashes in `SETUP/ui-refactor` docs replaced (table placeholders became `-`, prose/quotes became `:`) so `check_no_emoji.py` passes on the folder.
- Next: fresh Opus 5.5 review of the P0 evidence pack, then P1 (tokens, fonts, theme switch) on Gemini Hydrogen.

## UI refactor Stage A, P0 review round 1 (2026-12-02)
- Opus 5.5 review verdict: FAIL. Fixed: removed key groups beyond the plan list (apply.*, user_subs.*, fb.*, extra common.*, duplicate form.*); dropped English "(Dropdown)" from typeNames.select; login heading now "Hyrje në" + appName; passwordHint corrected to 8 chars (backend MinimumLengthValidator); added seed/pytest/typecheck logs to the evidence pack.
- Spec deviations recorded in 03-screen-specs.md: typeNames.select without "(Dropdown)", passwordHint 8 not 6.
- Gates re-run green: typecheck 0, build 0, playwright 9 passed x2 (53.6s/53.8s), pytest 138 passed, all lint gates OK, check-copy missing: 0.

## UI refactor Stage A, P0 review rounds 2-3 (2026-12-02)
- Round 2 FAIL: form.val_required/val_checkbox/val_option were unlisted keys and val_required had no caller; reviewer also could not read gates/*.log. Fixed: all three keys deleted, DynamicFormGenerator uses auth.required(label) everywhere; gate output embedded in review/P0/gate-output.md.
- Round 3 verdict: PASS. Doc nits fixed after (gates/ path wording, hash comparison output appended to gate-output.md, copy-diff-P0.md relabelled revision 3).
- P0 closed. Commits: fb4f73a (copy alignment), a8a7f57 (round 1 fixes), 33c9b5c (round 2 fixes).

## UI refactor Stage A, P1 (2026-12-02)
- Self-hosted fonts live: `src/styles/fonts.css` with three `@font-face` blocks (`font-display: swap`, latin unicode-range covering Albanian ë/ç), imported in `main.tsx` before `tokens.css`. Files in `public/fonts/` (62,724 + 31,432 + 27,348 bytes + OFL.txt). Italic DM Sans deliberately not shipped: mockup uses no italics.
- Tokens added to `tokens.css` (light + dark) and mapped into `@theme inline`: `--surface-inset`, `--text-muted`, `--border-hover`, `--control-track`, `--action-primary-tint`, `--focus-ring-halo`, `--feedback-error-border`, `--feedback-success`, `--feedback-warning`, `--surface-scrim`, `--size-radius-sm`, `--size-radius-pill`, `--shadow-btn-primary`, `--shadow-btn-secondary`, `--shadow-tab-active`, `--motion-micro`, `--motion-page`, `--motion-ease-out`, `--control-height-md` (2.25rem), `--control-height-sm` (2rem), plus `--chart-*` aliases (D3). Destructive palette unchanged (step 5).
- Headings `h1`-`h4`: display stack, `letter-spacing: -0.025em`, `text-wrap: balance`. Root stays 16px (mockup 15px = 6.25% larger rem; IMPLEMENTATION-NOTES.md section 1).
- Theme switch: `src/lib/theme.ts` (`getInitialTheme`/`applyTheme`/`useTheme`, localStorage `vc_theme`, `documentElement.dataset.theme`, matchMedia fallback), applied before `createRoot`. No `dark:` utilities anywhere; e2e `data-theme` sets are not overwritten (attribute written only on init/toggle).
- Gates: typecheck 0, build 0, playwright 9 passed x2, validate_theme_refs OK (112 tokens), lint_hardcodes OK, lint_native_select OK, check_no_emoji OK.
- Contrast (contrast.py, new text tokens vs `--surface`/`--surface-page`):
  - `--text-muted` light: 4.83:1 / 4.63:1 AA pass. Dark: 3.80:1 / 4.04:1, below AA normal 4.5:1; passes large-text AA (3.0:1) and UI graphics. Restrict `--text-muted` in dark theme to non-text or large text.
  - `--feedback-success` light: 3.30:1 / 3.16:1, below AA normal; passes large-text AA only (fails large AAA). Restrict to non-text/large text in light theme.
  - `--feedback-warning` light: 3.19:1 / 3.05:1, same restriction.
  - Dark `--feedback-success` 10.55:1/11.22:1 and `--feedback-warning` 11.01:1/11.71:1: full pass.
  - Values are the mockup's own (01-design-system.md table); kept as specified, usage restricted per plan step 9.
- Browser check (orchestrator): `/login` at 1440px, all three families `document.fonts` status loaded; ë strings render in DM Sans and Plus Jakarta Sans (ç absent from /login copy; covered by the same unicode-range). Screenshot `SETUP/ui-refactor/screenshots/P1-login-1440.png`.

## UI refactor Stage A, P2 (2026-12-03)
- Base primitives rebuilt per `01-design-system.md` section 2: `Button` (sizes sm/md/lg/icon, `asChild` via Radix `Slot.Root`, loading spinner), `TextField`/`SelectField`/`TextareaField` (control-height step-down, focus ring + halo, hover `--border-hover`), `PageHeader` (text-2xl, bordered option), `Card` (padding 5|6, header slot).
- New primitives, each with a call site: `Table` (THead renders own tr; `numeric` prop), `StatusChip`, `Dialog` (Radix modal, `--dialog-max-h` 88vh), `Switch` (Radix), `IconButton` (on Button size=icon; `text-feedback-error!` for destructive), `Tabs` (+`tabsTriggerClass` for P3 link segments), `Skeleton`, `KpiStrip` (per-item computed border dividers).
- Tokens added: `--control-height-lg` (2.5rem), `--control-height-textarea` (5.5rem), `--dialog-max-h` (88vh) + `@theme` spacing mappings.
- Call-site adoptions beyond named swaps (required by the exit check): KpiStrip for LeadStat on users/logs, Skeleton pending states, Tabs on EmailsPage (logs/templates), TextareaField for the three settings textareas, Table in EmailsPage/OpsPages/OverviewPages.
- Bug class to remember: `cn()` joins classes without tailwind-merge; two classes setting the same property resolve by Tailwind's CSS order, not class order. `Th numeric` and IconButton destructive both hit this; fixed with single conditional classes / `!` suffix. Deferred nit: `Td` `text-text-secondary` overrides rely on generation order (P9: tailwind-merge or a `tone` prop).
- Deferred Opus nits for later phases: Button loading-via-disabled dims the button (predates P2), secondary Button lacks `hover:border-border-hover`, `aria-disabled` IconButton keeps hover/active backgrounds, Switch h-5 track under 24px target (unmeasured), field error-border/gap inconsistencies (`border-feedback-error` vs `-destructive`, `gap-1` vs `gap-2`), `max-h-[var(--dialog-max-h)]` could be `max-h-(--dialog-max-h)`.
- Gates: typecheck 0, build 0, playwright 9 passed x2 (59.7s/59.5s), theme-refs OK (117 tokens, 46 files), lint_hardcodes OK, lint_native_select OK, check_no_emoji OK (src + SETUP).
- Opus 5.5 review: PASS on round 3 (rounds 1-2 FAIL, findings fixed). Pack at `SETUP/ui-refactor/review/P2/`.
- Spec deviation recorded: `SETUP/ui-refactor/parity/deviations.md` (mockup `text-[13px]` labels -> `text-sm`).

## UI refactor Stage A, P3 (2026-12-03)
- App shell: `components/shell/AppShell.tsx` + `Sidebar.tsx` + `TopBar.tsx`. AdminShell wraps `AppShell brandTo="/admin"`; PortalShell keeps its own header until P7. Sidebar: 248px sticky aside from `lg` (`--shell-sidebar-width`), admin group (7 items, no `/admin/analytics` per Q4) + portal group limited to existing routes; mobile drawer below `lg` on Radix Dialog primitives (`--shell-drawer-width` 16.5rem, `--shell-drawer-max-w` 82vw), focus trapped, Escape closes, focus returns to `#shell-menu-button` via `onCloseAutoFocus` with `main` fallback (`tabIndex={-1}`), closes on nav and past `64rem`.
- TopBar: sticky h-14, breadcrumb `{appName} / {crumb}` via `crumbForPath`, theme IconButton (`useTheme`, labels `common.light_mode`/`dark_mode`), "Aplikim i ri" secondary sm hidden on `/submissions/new`.
- Auth screens: standalone layout, h-14 header, `max-w-(--auth-max)` card, `lg:grid-cols-12` 5/7; marketing panel `hidden lg:flex` on `--surface-inset` (tagline eyebrow, `text-display` headline, description, two FeatureBlocks, standard note); form column has link segmented control (`tabsTriggerClass`), h1, desc, `Alert` on server error. Form logic/zod/`?next=` untouched; claim-admin tab omitted.
- Tokens added: `--shell-sidebar-width`, `--shell-content-max`, `--shell-drawer-width`, `--shell-drawer-max-w`, `--auth-max`, `--type-display` (2.5rem), `--type-display-leading` (1.15); `@theme` maps `--text-display` + `--text-display--line-height` (Tailwind v4 `--text-*--line-height` sub-key).
- Primitive deltas: `Button` `align` prop (one `justify-*` class only), `IconButton` rest props forwarded (label/aria still win), `BrandMark` `size="sm"` + `onClick`.
- Harness: `scripts/verify-shell-p3.mjs` (env `E2E_EMAIL`/`E2E_PASS`; 15 checks incl. focus trap, focus return, theme persistence; captures the P3 screenshot set). Not an e2e spec; e2e count stays 9.
- G8b parity on final code: comparable pairs vs baseline all improved or held (submissions 8->10, users 7->9, settings 5->8, dashboard 4->6, analytics 2->4, emails 6->10, logs 1->3, form 8->9, portal-new 6->6, portal-list 3->3). Reports `SETUP/ui-refactor/parity/p3-*.md|json`, summary `p3-parity.md`.
- Deferred nits for P7/P9: `/` and `/profile` breadcrumbs wrong until their routes exist; `admin.nav.portal`/`admin.nav.analytics` catalogue keys unused; theme IconButton is bordered not ghost (deviations.md); drawer has no enter animation; verify script does not exercise the `main` focus fallback; playwright webServer orphans its process tree on Windows (killed manually twice).
- Opus 5.5 review: PASS on round 3 (rounds 1-2 FAIL, findings fixed). Pack at `SETUP/ui-refactor/review/P3/`.

## UI refactor Stage A, P4 (2026-12-03)
- Table screens restyled on P2 primitives: admin submissions list + detail, users, logs, emails. `EmptyState` gained a `bare` prop (drops the dashed frame) so empty states sit inside the table chrome; five call sites share the `Table` wrapper class string (P9 cleanup candidate: a `TableFrame` or `Table empty` prop).
- Admin detail rebuilt per step 3: bordered header with mono `reference_code` h1 + `SubmissionStatus` chip + timestamp; lead figure `annualPremium` ("Primi vjetor i llogaritur") with price `font-mono text-2xl text-action-primary`; three `Card header` blocks (submitted data `dl` grid-cols-12 5/7, breakdown list, read-only notes). Hand-built header because `PageHeader.title` is `string`-only.
- Users: 4 columns; `Llogaria` cell = name (email fallback, never `-`), `(Ju)` badge via `useAuth().user.id`, muted email; actions `Button size="sm" variant="secondary"`; `KpiStrip` total+admins kept.
- Logs: `sq.smtp.*` title/subtitle, section h2 `sq.smtp.tab_logs`, five columns in plan order, `LevelChip` (error/warn->tones, else neutral, raw level string), empty actor cell, KpiStrip removed.
- Emails: tab counts `(n)` kept; log table is the plan's four columns (`Marrësi`, `Subjekti`, `Gjendja e dërgimit` via `sq.table.delivery_status`, `Data dhe ora`); `Shablloni` column dropped per step 6.
- messages.ts: added `admin.submissions.detail.annualPremium`; removed dead `detail.status`/`detail.price`, `users.columns.email`, `logs.totalLabel`. `admin.screens.logs.title` kept (check-copy requires it) though the page reads `sq.smtp.title`.
- Harness: `scripts/shots-p4.mjs` (env creds; 5 screens x 1440/375 x light/dark populated + assertions; not e2e). Empty-state evidence reused from e2e run screenshots per plan exit.
- G8b parity on final code: all pairs >= P3 (logs 3->4, rest held). Reports `parity/p4-*.md|json`, summary `p4-parity.md`.
- Opus 5.5 review: PASS on round 2 (round 1 PASS code-only; gates/ was permission-blocked for the reviewer, fixed by inlining verbatim gate tails in lane-report.md). Pack at `SETUP/ui-refactor/review/P4/`.
- Deferred nits for P5-P9: users table at 375px hides Statusi/Veprimet columns inside the scroller with no scroll cue (P2 `Table` primitive, P9); shots-p4 `tbody tr` count also matches skeleton rows (nit, real data verified by screenshots); empty-state screenshots exist only for submissions (plan sends empty evidence to the e2e run, which only covers submissions).

## UI refactor Stage A, P5 (2026-12-03)
- Form screens restyled: site settings 7/5 split + live preview, form builder visual language on the existing three-pane model. `draft.ts`, every handler/mutation/query key/route/focus target/id/role/keyboard path/asserted string unchanged; e2e untouched.
- Settings (`OpsPages.tsx` SettingsPage): `PageHeader` bordered, save `Button` in actions slot via `form="site-settings-form"` (same submit + `role="status"`/`alert` line). `lg:grid-cols-12`: `col-span-7` three Cards (`sq.site.identity_*`/`welcome_*`/`currency_*` headers), `col-span-5` sticky preview Card. Long fields `site_tagline`/`portal_description`/`footer_note` use `TextareaField`; currency stays `TextField` (Select is Stage B). Preview badge `preview_published`/`preview_unsaved` from `isDirty = JSON.stringify(draft) !== JSON.stringify(query.data)`; hand-composed brand row (not `BrandMark`, which hardcodes `sq.appName`); `portal_headline` guarded when blank; no sample price.
- Bug class to remember: `Card` always renders `h-full`; inside a stretched grid item that makes the card row-tall and kills `lg:sticky`. Fix: `lg:h-auto` on the Card className (Opus round 2 catch; DOM-verified: 209px card, top stays 80px after scroll).
- Builder: `PageHeader` at `text-2xl` (1.5rem); canvas rows `p-5` cards with mono `padStart(2,"0")` index, `typeNames` label, `sq.common.required`, `hover:`/`selected` full `border-action-primary` + `bg-action-primary-tint`, `opacity-60` inactive; palette = ghost `sm` `align="start"` Buttons needing `h-auto!` (tailwind-merge kept `sm:h-control-sm`, locking two-line entries to control height >=640px - Opus round 1 catch); inspector `Card padding={5}` both states; PublishBar `bg-surface border-t shadow-(--elev-pop)`, mono tabular version+count.
- messages.ts: added `common.required: "E detyrueshme"` only; `admin.form.required` kept (check-copy). Builder subtitle keeps `sq.admin.form.subtitle` over mockup `fb.subtitle` (mockup promises Stage-B modal editor) - deviation judged justified by Opus.
- Harness: `scripts/shots-p5.mjs` (env creds; 2 screens x 1440/375 x light/dark + h1/overflow assertions + form-builder palette all-pairs no-overlap rect check; not e2e, count stays 9).
- G8b parity on final code: form 9->10, settings 8->9, all others held vs P4. Reports `parity/p5-*.md|json`, summary `p5-parity.md` (app-settings/app-form graphs re-captured after round-2 fixes, numbers unchanged).
- Opus 5.5 review: PASS on round 3 (rounds 1-2 FAIL, findings fixed; round-3 nits applied post-verdict: palette check made all-pairs, gate-tails.txt regenerated). Pack at `SETUP/ui-refactor/review/P5/`.
- Deferred nits for P6-P9: shots-p5 palette check measures DOM rects only (no pixel diff); settings preview is a hand-composed approximation of the portal header, not the real component (Stage B may swap in BrandMark/site settings consumer); `lg:h-auto` on Card is a per-call-site override - if more sticky Cards appear, consider a Card `sticky` prop (P9).

## UI refactor Stage A, P6 (2026-12-03)
- Admin overview + analytics charts shipped: hand-built SVG `AreaChart`/`BarChart` (D3-free), `chartScale.ts` guards, `lib/aggregate.ts` pure aggregation (single documented price-arithmetic exception). `/admin` = PageHeader + `edit_form` Button + honesty-gated `KpiStrip` + 7/5 chart pair + 7/5 queue/recent-emails; `/admin/analytics` keeps title+note, `BarChart` replaces the inline share bar, `Table`+`StatusChip` status table.
- Honesty rules that bit in review: `role="img"` makes descendants presentational, so each chart's hidden `table` must be a SIBLING of the role=img element, not a child (BarChart round-1 FAIL); hidden-table labels need a plain-text `srLabel` (ReactNode labels fall back to English keys); `sumPrices`/`toMinor` parse strictly (`/^\d+(\.\d+)?$/`) so ""/"0x10"/"1e3" hide totals instead of counting as 0; the area aria-label total must be window-scoped (`rowsInWindow` shares `windowStart` with `dailySeries`, bounded at end of today); approval-rate subtitle must show the counts in its own denominator (approved+rejected).
- Empty-data trap: `dailySeries` always returns 30 zero buckets, so an empty feed is NOT an empty series - `OverviewPages` passes `points=[]` when `rowsInWindow` is empty, and `shots-p6.mjs` asserts the empty copy + zero `svg[role="img"]`.
- CSS trap: `table.sr-only` lets cells escape the 1px clip and adds ~73px document overflow at 375px; wrap hidden tables in `div.sr-only` instead.
- Tokens added: `--chart-height: 15rem`, `--chart-fill-opacity: 0.15` (128 total). `niceTicks` steps clamped >=1 so fractional-cent ticks cannot repeat currency labels.
- Harness: `scripts/shots-p6.mjs` (env creds; populated + stubbed-empty passes, h1/overflow/chart-contract/empty-copy assertions; not e2e, count stays 9).
- G8b parity on final code: dashboard 6->7, analytics 4->6 vs P5. Reports `parity/p6-*.md|json`, summary `p6-parity.md` (mockup-quoted em dashes in the four generated files normalized to colons post-generation for the no-dash gate; noted in the summary).
- Opus 5.5 review: PASS on round 2 (round 1 FAIL: 7 findings - chart a11y tree, English sr labels, empty-feed chart, aria total scope, approval subtitle, loose price parse, gate tails location; all fixed and re-gated). Pack at `SETUP/ui-refactor/review/P6/`.
- Deferred nits for P7-P9: all-zero-but-nonempty window still draws an honest flat line (theoretical, backend prices are nonzero); `src/.claude/` session tooling must stay out of commits. Owner approved correcting `formatDateTime` during P7; it now uses pinned Albanian month abbreviations (`SETUP/ui-refactor/PLAN.md` P7 status and `DECISIONS.md` D14).
# UI refactor Stage A closeout (P8/P9, updated 2026-12-04)

- P8 tokens: light `--feedback-success: #15803D`, dark `--text-muted: #8E8E96`, explicit dark primary hover/active values. Reported deviations (P2 field label size, P3 bordered theme toggle, P8 success contrast, P8 D7 hero sizing) are in `SETUP/ui-refactor/parity/deviations.md`.
- Existing Stage A primitives: Button, TextField, SelectField, TextareaField, Card, Alert, EmptyState, PageHeader, BrandMark, Table, StatusChip, Dialog, Switch, IconButton, Tabs, Skeleton, KpiStrip, AreaChart, BarChart. Shell and portal/auth layouts are composed from these shared pieces.
- P8 evidence: parity harness 28/28; 96 screenshots/metrics; 32 snapshots; `verify_states` 32/32, axe 32/32 with zero violations, render measurement 32/32, responsive no-overflow at all tested widths, target-size 1334/1334, intent 0 measured controls; 14 G8b and eight G8 reports. See `SETUP/ui-refactor/parity/report.md`.
- P8 six snapshot gates have recorded output. P9 parity is 33/33, including four deterministic state-capture tests. Current gate outputs are saved under `SETUP/ui-refactor/review/P9/gates/`; the current report is `SETUP/ui-refactor/review/P9/report.md`. Owner decision D18 approves the corrected contrast gate, which passes 32/32 snapshots; the unmodified baseline comparison records 52 same-color active-navigation measurements across 26 snapshots. Historical deferred integration items remain: live SMTP delivery (P4); product-wide kit gates at P5/P6 were superseded by P8 snapshots; P5/P6 `validate_tokens`, `validate_contrast`, `verify_mobile_first`, `accuracy_report`, and `render_framework_source` were not required by the UI refactor harness. No export/Docker/Postgres production integration was exercised; those remain deferred to their owning phases. P8/P9 `lint_intent` found zero intent-bearing controls, so that pass measured no control intent behavior.
- Backend P0/P9 hash comparison: 120 backend paths outside `.claude/autoharness` match exactly. The requests record changed and five session/lock files are present under that tool-owned directory. A4 passes under owner ruling D16, which excludes `.claude/autoharness`; the scoped product manifest matches 120/120 paths. See `SETUP/ui-refactor/review/P9/gates/a4-manifest-scope.log`.
- Stage B seams: `Table` toolbar slot and per-column `aria-sort`; `Tabs`/segment recipe for filter pills; modal and drawer `Dialog` variants; complete status coverage; series-driven `KpiStrip` and charts; client derivations in `aggregate.ts`; detail pages can move into drawers via container changes; add missing users/email/SMTP/form-builder modal/type-picker/preview copy keys. Order: filters/search; detail drawer and decision PATCH; approve/reject; user CRUD; email template/SMTP; form builder; CSV/PDF after backend endpoint approval. See PLAN section 9.


P9 owner rulings: D16 excludes `backend/.claude/autoharness` from the A4 product manifest; D17 defers existing raw API detail values, English money formatting, the native date hint, template identifiers and raw log values to Stage B; D18 approves the state contrast gate correction. The failed-email log still has blank recipients for rows without an address. See `SETUP/ui-refactor/DECISIONS.md` and section 9 for the Stage B work list.

## Admin form builder Phase 1 GUI redesign (2026-12-05)

- Design spec: `insurance/docs/design/admin-form-builder-design.md` (Phase 1 = GUI and interaction only; Phase 2 = standard fields `email`/`phone`/`country`, Emri/Mbiemri presets, profile extension, prefill, and template gallery).
- `FormBuilderPage.tsx`: primary mode tabs are `Vizuale` and `Parapamje`; `Skema JSON` sits under the `Të avancuara` menu (`aria-expanded`, `aria-haspopup="menu"`, Escape closes). Adds `reorder(fromIndex, toIndex)` without mutating `field_key`, `id`, or published snapshots.
- `FieldPalette.tsx`: common-first palette (`text`, `select`, `boolean`, `number` under `Më të përdorurat`) with `Të gjitha llojet` / `Më pak lloje` toggle for `date`, `checkbox`, `radio`, `price_tier`.
- `FieldCanvas.tsx`: compact summary rows (drag handle, type icon, mono index, label, required/inactive badges, 1-line detail summary, action bar below) with pointer-based drag-to-reorder (`touch-none` on the `GripVertical` handle) paired with keyboard Move Up/Down buttons and live status announcement (`sq.admin.form.dragMoved`). Selected row uses `border-action-primary bg-action-primary-tint shadow-(--elev-card)` and `text-text-secondary` on the index for light-mode contrast.
- `FieldInspector.tsx`: progressive disclosure showing label, field type, required switch, and option labels first; `Çelësi i fushës`, `Fushë aktive`, base price, and per-option `value`/`price_delta`/`price_multiplier` sit under `Më shumë cilësime` (auto-expanded when any advanced/option validation error is present).
- Copy & tests: new keys in `frontend/src/lib/messages.ts` (`check-copy.mjs` `missing: 0`); `e2e/forms-workspace.spec.ts` and `scripts/verify-forms-workspace.mjs` updated for `Më shumë cilësime` and `Të avancuara -> Skema JSON`.
- Phase 1 verification: `tsc --noEmit`, `vite build`, `node scripts/check-copy.mjs` (`missing: 0`), and `node scripts/verify-forms-workspace.mjs` (76/76 checks, 0 axe violations, 0 overflow across 1440/1280/390/320/280px light/dark).
- Senior review & fixes (GPT-6.2 Sol + Claude Sonnet 5.5): fixed `onPointerCancel`/`Escape` drag abort and `[data-canvas-card]` midpoint math in `FieldCanvas.tsx`, added `ArrowUp`/`ArrowDown` on the drag handle and position announcements in `FormBuilderPage.tsx`, locked meta inputs and conflict actions while `busy !== "idle"`, added `onBlur`/outside-click/`aria-labelledby`/focus-restore on the `Të avancuara` menu, fixed `Më shumë cilësime` auto-open state in `FieldInspector.tsx` so it never collapses mid-typing, and kept `PublishBar.tsx` `role="status"` mounted.
- Final Phase 1 checks: `tsc --noEmit`, `vite build`, `node scripts/check-copy.mjs` (`missing: 0`), `npx playwright test --config=playwright.forms.config.ts` (**13/13 passed**, including `admin.spec.ts` and `forms-workspace.spec.ts`). Note: `forms-workspace.spec.ts` requires `playwright.forms.config.ts` (sets `APP_DEV_DB`), not the default `playwright.config.ts`.

## Admin form builder Phase 2: standard fields, profile prefill & template gallery (2026-12-05)

- Backend (`apps/accounts`): `User` extended with `first_name`, `last_name`, `phone`, `country` (migration `accounts.0002_user_country_user_first_name_user_last_name_and_more`); `UserOut` and `PATCH /api/profile` (`ProfileIn`) updated with phone/country format validation; `openapi.json` and `frontend/src/types/api.d.ts` regenerated via `export_openapi` + `npm run gen:api`.
- Backend (`apps/forms`): `FormField.FieldType` and `api.py` schemas extended with `email`, `phone`, `country` (migration `forms.0006_alter_formfield_field_type`).
- Canonical country list: `frontend/src/lib/countries.ts` (`COUNTRIES` with `AL` Shqipëri and `XK` Kosovë first, `COUNTRY_CODES`, `countryLabel`).
- Builder & templates: `draft.ts` (`FIELD_TYPES`, `FieldPresetId`, `newPresetField`), `FieldPalette.tsx` (`Fushat standarde` presets: `Emri`, `Mbiemri`, `Email`, `Telefon`, `Shteti`), `templates.ts` (`blank`, `auto`, `home`, `health`, `travel` copy-on-create starters), and `AdminFormsCatalogPage.tsx` (template gallery in `Krijo formular` dialog).
- Profile & prefill: `ProfilePage.tsx` edits `first_name`, `last_name`, `full_name`, `phone`, `country` (using `SelectField`); `DynamicFormGenerator.tsx` validates `email`/`phone`/`country`, prefills from `useAuth().user`, and shows `"Nga profili"` + `/profile` link until the applicant edits the field (`dirtyFields`).
- Verification: backend `pytest` (**171 passed**), `tsc --noEmit`, `vite build`, `node scripts/check-copy.mjs` (`missing: 0`), `npx playwright test --config=playwright.forms.config.ts` (**13/13 passed**).
- Phase 2 review fixes (Claude Sonnet 5.5 + GPT-6.2 Sol):
  - Atomic template creation: `FormCreateIn` + `create_form` (`apps/forms/api.py`, `apps/forms/services.py`) accept `fields` and save them in one atomic transaction; `AdminFormsCatalogPage.tsx` sends template fields in a single `POST /api/admin/forms`, disables tiles while pending, and renders a check icon on the selected tile.
  - Unique preset keys: `newPresetField(presetId, existing)` in `draft.ts` suffixes `_2`, `_3`, ... when the base `field_key` already exists.
  - Preview isolation: `FormPreviewPane.tsx` passes `enablePrefill={false}` to `DynamicFormGenerator` so admin preview never prefills or links away to `/profile`.
  - Server validation & country fallback: `apps/submissions/services/submissions.py` validates `email`, `phone`, and `country` on `create_submission` and `update_pending_values`; `DynamicFormGenerator.tsx` accepts any valid 2-letter ISO code from the profile.
- Final Phase 2 verification: `pytest` (**171 passed**), `tsc --noEmit`, `vite build`, `node scripts/check-copy.mjs` (`missing: 0`), `npx playwright test --config=playwright.forms.config.ts` (**13/13 passed**).
- Phase 2 E2E & bugfix (`services.py`): Fixed `create_form` calling `save_draft(schema, fields, actor=actor, expected_draft_revision=1, ...)` caught by the new Phase 2 E2E test in `e2e/forms-workspace.spec.ts` (template gallery create -> duplicate preset suffixing -> profile update -> portal prefill -> `"Nga profili"` hint clearing -> submit). `forms-workspace.spec.ts` **5/5 passed**; `verify-forms-workspace.mjs` **75/76 passed** (all axe/overflow/light+dark/focus checks green; `perf 500 fields responsive` ran during concurrent Playwright load at 4388ms/1152ms).
- Post-Phase 2 optimizations (all items):
  - Server-side validation: `apps/submissions/services/submissions.py` enforces `required` + `email`/`phone`/`country` formats on `create_submission` and `update_pending_values` (preserving `unknown_option_value` 200 contract).
  - Admin user provisioning: `AdminUserCreateIn` (`apps/accounts/api.py`, `apps/accounts/services.py`) accepts optional `first_name`/`last_name`.
  - Searchable & clearable `SelectField` (`components/ui/SelectField.tsx`) with `required` + `ariaDescribedBy`, and expanded 52-country canonical ISO-3166 list in `lib/countries.ts`.
  - Key-scoped prefill & immediate quote: `DynamicFormGenerator.tsx` scopes prefill to `emri`, `mbiemri`, `email`, `telefon`/`phone`, `shteti`/`country`, triggers `onValuesChange(initial)` on mount, links `"Nga profili"` via `aria-describedby`, and adds `beforeunload` when dirty.
  - Unsaved guard, top-insert & copy: `FormBuilderPage.tsx` uses `useBlocker(unsaved)` + confirmation dialog + `beforeunload`; `FieldCanvas.tsx` adds a `0`-index `InsertBetween` above the first field; `messages.ts` fixes `"Drafti u ruajt."` / `"Drafti nuk u ruajt. Provo përsëri."`.
- Final verification: `pytest` (**171 passed**), `tsc --noEmit`, `vite build`, `node scripts/check-copy.mjs` (`missing: 0`), `npx playwright test --config=playwright.forms.config.ts` (**14/14 passed**).
- `@dnd-kit/sortable` & GUI upgrades:
  - `FieldCanvas.tsx`: upgraded drag-to-reorder to `@dnd-kit/core` + `@dnd-kit/sortable` (`DndContext`, `SortableContext`, `useSortable`, `PointerSensor`, `KeyboardSensor`), and softened middle `InsertBetween` hairlines (`bg-border/60` at full button contrast).
  - `FormBuilderPage.tsx`: added 25-step Undo/Redo history (`Zhbëj`/`Ribëj` buttons + `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`), and tuned 3-pane breakpoint to `xl:` (`1280px`) with `xl:w-56` palette / `xl:w-72` inspector (`424px` canvas width at `1280px`).
  - Final checks: `tsc --noEmit`, `vite build`, `node scripts/verify-forms-workspace.mjs` (**76/76 passed**, 0 axe violations, 0 overflow); `npx playwright test --config=playwright.forms.config.ts` (**14/14 passed** prior to the `bg-border/60` hairline CSS-only tweak).
- Opus 5.5 review fixes, Backup & Restore migration plugin, and Dynamic Admin Controls (2026-12-05):
  - Backend submission validation (`apps/submissions/services/submissions.py`): `_validate_and_filter_values` skips inactive fields, validates option values on `select`/`radio`/`price_tier`, validates `number`/`date`/`email`/`phone`/`country`, matches `pricing.py` `CHECKED_VALUES` for `boolean`/`checkbox`, and filters stored values to active snapshot keys; `admin_create_form` (`apps/forms/api.py`) enforces `MAX_DRAFT_PAYLOAD_BYTES`.
  - Form builder & prefill fixes: `FormBuilderPage.tsx` refactored to atomic `{ present, past, future }` undo/redo state, wired `removeOption`/`handleJsonChange`/`handleJsonReset` through `commitLocal`, synced `jsonText` on undo/redo in JSON mode, switched Undo/Redo buttons to `<IconButton>`, and added `role="tabpanel"`/`aria-labelledby` on narrow panes; `FieldInspector.tsx` uses `<IconButton destructive>` for option removal and enforces 80-char option value max; `FieldCanvas.tsx` adds Albanian `announcements` to `<DndContext>` and `relative` on dragging cards; `FieldPalette.tsx` adds `group-focus-visible:opacity-100`; `templates.ts` fixes `"Schengen"`; `ProfilePage.tsx` syncs form state when `user` loads; `DynamicFormGenerator.tsx` guards initial prefill with `lastQuotedSchemaRef`.
  - Backup & Restore plugin (`apps/core/backup.py`, `apps/core/api.py`, `apps/core/management/commands/export_site_backup.py`, `import_site_backup.py`, `OpsPages.tsx`): versioned JSON export/restore (`schema_version: 1`) for `SiteSettings`, `EmailTemplate`, and `FormSchema`/`FormField`/`SchemaVersion` (respecting `SchemaVersion` immutability, with automatic `dry_run` preview and audit logging; excludes SMTP secrets, users, and submission PII).
  - Dynamic Admin Controls: `clone_form` (`POST /api/admin/forms/{key}/clone`) + `"Dubliko"` row action in `AdminFormsCatalogPage.tsx`; `SiteSettings` `submissions_enabled` & `maintenance_banner` (migration `core.0003_sitesettings_maintenance_banner_and_more`, `GET /api/site-config`, 503 enforcement in `create_submission`, `<Switch>` + banner controls in `SettingsPage`, live portal banner in `PortalShell.tsx` and `NewSubmission.tsx`).
  - Verification: `pytest -q` (**177 passed**, including `tests/test_backup_and_controls.py`), `tsc --noEmit`, `vite build`, `node scripts/check-copy.mjs` (`missing: 0`), `npx playwright test --config=playwright.forms.config.ts` (**16/16 passed**), and `node scripts/verify-forms-workspace.mjs` (**76/76 passed**, 0 axe violations, 0 overflow).
