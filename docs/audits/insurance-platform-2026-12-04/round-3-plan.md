# Round 3 audit plan - Gate 1

Date: 2026-12-05
Branch: `audit/insurance-platform-2026-12-04`
HEAD: `01baac9` (Stage A P6)
Baseline: backend `178 passed` (`uv run pytest -q`, 30.42s), frontend typecheck clean.
Working tree: 193 dirty entries. Stage A and multi-form work is uncommitted and is treated as the base.
Tooling: backend listening on 8100; frontend 5173 not running; graphify graph covers the `veridian-cover` mockup, not this product, so product findings come from source and browser evidence.

## 1. Preflight decisions

- Proceed on the dirty checkout without discarding any file. New work lands on a new branch created from the current tree at Gate 2.
- Record pre-existing failures before touching code. Baseline is green, so any failure after a batch is ours.
- Framework-rendered areas (Radix primitives, React Router, TanStack Query) get a light pass; the product code above them gets the deep pass.
- Risk ranking: reference numbering and published form layout touch persisted data and immutable snapshots (deepest); submission review and admin provisioning touch roles and workflow (deep); SMTP credentials touch secrets (deep); textareas and charts are presentational (light).

## 2. Scope map

| Area | Routes / files | Type |
|---|---|---|
| Admin users | `/admin/users`, `OpsPages.tsx`, `accounts/api.py` | Custom |
| SMTP and templates | `/admin/logs`, `/admin/emails`, `EmailsPage.tsx`, `comms/api.py` | Custom |
| Reference numbering | `SiteSettings`, `core/*`, `submissions/services` | Custom |
| Submissions | `/admin/submissions`, detail route, `AdminSubmissions.tsx` | Custom |
| Form design and rows | `/admin/forms/:key`, `DynamicFormGenerator.tsx`, `forms/*` | Custom |
| Shared controls | `TextareaField`, `PageHeader`, `Card`, `Dialog`, `Table` | Custom |
| Charts | `AreaChart`, `BarChart`, overview and analytics | Custom |
| Auth and routing | `RequireAdmin`, `App.tsx` | Framework-rendered, light |

## 3. Findings - admin users

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| No create-user UI | UX | HIGH | `UsersPage` has only a PATCH mutation (`OpsPages.tsx:64`); API `POST /api/admin/users` exists (`accounts/api.py:263`) | Add a Dialog form with email, password, name, role |
| Wrong total shown | Correctness | MEDIUM | KPI uses `rows.length` (`OpsPages.tsx:125`), capped at 50; API returns `total_count` (`accounts/api.py:92`) | Bind `total_count` and `active_admin_count` |
| Copy promises deletion | Copy | LOW | Subtitle says accounts are deleted (`messages.ts:137`); backend soft-deactivates only | Reword to activate and deactivate |
| No search or filter | UX | LOW | List has pagination only (`OpsPages.tsx:57`) | Add server `search` query and a search field |
| Role/status actions lack confirmation | UX | LOW | One-click promote and deactivate (`OpsPages.tsx:168`) | Confirm dialog for demote and deactivate |

## 4. Findings - SMTP, templates, logs

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| No SMTP configuration UI | UX | HIGH | `GET/PUT /api/admin/smtp` and `POST /api/admin/smtp/test` exist (`comms/api.py:146-175`); no frontend caller | SMTP card on the SMTP and logs screen |
| Logs screen misnamed | UX | MEDIUM | Page header uses `sq.smtp.title` but renders only audit rows (`OpsPages.tsx:208`) | Render the SMTP card above the audit table |
| Templates are read-only | UX | HIGH | Table only (`EmailsPage.tsx:106-151`); `PUT /api/admin/email-templates/{key}` exists (`comms/api.py:112`) | Edit dialog with subject, body, active switch, counters |
| Password state not explained | UX | LOW | API exposes `has_password` (`comms/api.py:43`) but no UI | Status chip plus "leave blank to keep" hint |
| No delivery test | UX | MEDIUM | Test endpoint exists, never called | "Send test email" button with status result |

## 5. Findings - reference numbering

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| Codes are random hex | Requirement gap | MEDIUM | `_new_reference` uses `secrets.token_hex(4)` (`submissions/services/submissions.py:87`); model default same (`models.py:12`) | Add sequential counter on `SiteSettings` |
| Only the prefix is configurable | Requirement gap | MEDIUM | `reference_prefix` max 8 (`core/models.py:15`, `schemas.py:56`) | Add separator, width, next number |
| Lifecycle not visible | UX | LOW | Settings shows the prefix alone (`OpsPages.tsx:455`) | Live preview of the next code |
| Collision path unclear | Integrity | MEDIUM | Unique column (`models.py:34`), no retry or counter | Lock settings row, increment, retry on collision |

## 6. Findings - submissions

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| No review actions in the UI | Breakage | HIGH | No frontend caller of `PATCH /api/admin/submissions/{id}` (`submissions/api.py:151`) | Approve, reject, notes, delete inside the detail |
| Detail shows raw keys | Correctness | HIGH | Renders `Object.entries(row.values)` keys and raw values (`AdminSubmissions.tsx:184`) | API returns labeled values from the pinned snapshot |
| List opens a full page | UX | MEDIUM | Row links to `/admin/submissions/:id` (`AdminSubmissions.tsx:96`) | Query-param Dialog, route kept as fallback |
| No owner identity | UX | MEDIUM | `SubmissionOut` has `owner_id` only (`submissions/api.py:56`) | Add owner email and name |
| No delete surface | UX | MEDIUM | Delete API exists (`submissions/api.py:162`) | Confirm delete in the detail, soft delete |
| Field order depends on dict order | Correctness | LOW | Values are JSON object order (`AdminSubmissions.tsx:184`) | Use snapshot order |

## 7. Findings - form design and rows

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| No design selection | Feature gap | HIGH | `FormSchema` has key, title, description only (`forms/models.py:24-33`) | Add a design preset to schema and snapshot |
| No row or column composition | Feature gap | HIGH | Canvas sorts one vertical list (`FieldCanvas.tsx:88`); portal stacks one column (`DynamicFormGenerator.tsx:210`) | Add `row_key` and `col_span` |
| Snapshot has no layout | Data contract | HIGH | Publish copies fields without layout (`forms/services.py`) | Persist layout per version, default for old snapshots |
| Cards in a row look identical | Taste | LOW | Templates build flat lists (`templates.ts`) | Templates use paired rows where it reads better |
| Canvas has no row affordance | UX | MEDIUM | Drag handle is per field only (`FieldCanvas.tsx:231`) | Row containers with their own handle |

## 8. Findings - shared controls and charts

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| Textarea has no counter or resize affordance | Polish | LOW | Plain textarea (`TextareaField.tsx:26`) | Counter when maxLength is set, resize-y, auto-grow option |
| Hint and error spacing differs from TextField | Polish | LOW | Gap 2 plus 2 (`TextareaField.tsx:22`) | Share field anatomy constants |
| Area chart is cramped | Polish | LOW | Padding 8/12/24/52 (`AreaChart.tsx:17`) | Wider padding, tick spacing, label baseline |
| Every point draws a dot | Polish | LOW | `coords.map` renders all dots (`AreaChart.tsx:114`) | Dots only for sparse series and the last point |
| Bar rows are tight | Polish | LOW | Gap 3, fixed 8px bars (`BarChart.tsx:41-51`) | Token gap, 10px bars, aligned value column |
| Charts have no interaction | Polish | LOW | `role="img"` only (`AreaChart.tsx:75`) | Optional hover and focus readout, table stays |

## 9. Cross-cutting findings

| Issue | Type | Severity | Evidence | Fix sketch |
|---|---|---|---|---|
| Two message trees drift | DX | MEDIUM | `sq.admin.screens.*` and top-level `sq.users/smtp/settings` both live in `messages.ts` | Consolidate admin copy under `sq.admin` |
| New settings fields must reach backup | Integrity | HIGH | Backup uses `SETTING_FIELDS` (`core/schemas.py:10`) | Add fields to model, schema, export, restore defaults |
| Generated types lag API changes | DX | MEDIUM | `src/types/api.d.ts` is generated | Run `export_openapi` then `npm run gen:api` after backend edits |
| Character limits invisible | UX | LOW | Caps exist (`TextareaField` callers) but no counter | Counter in the shared textarea |
| Review copy is missing | UX | LOW | No approve or reject strings | Add Albanian copy in one place |

## 10. Top 10 prioritized

1. Add submission review actions and labeled values (HIGH, workflow blocked).
2. Add the SMTP configuration card and test send (HIGH, feature promised but absent).
3. Add template editing (HIGH, feature promised but absent).
4. Add the admin create-user dialog and fix the total (HIGH backend exists).
5. Add configurable sequential reference codes (MEDIUM, data and concurrency).
6. Add design presets and row composition to forms and snapshots (HIGH effort, data contract).
7. Convert submission detail to a deep-linkable modal with a route fallback (MEDIUM).
8. Polish textareas and shared field anatomy (LOW, visible quality).
9. Polish chart padding, density, and labels (LOW, visible quality).
10. Consolidate admin copy and regenerate types (MEDIUM, prevents drift).

## 11. Proposed batches

| Batch | Contents | Risk | Owner model |
|---|---|---|---|
| A1 | Reference numbering backend, migration, settings API, tests | High, money-adjacent identifiers | `gemini-4-carbon` (medium) |
| A2 | Submission labeled values, owner identity, snapshot defaults, tests | High, read contract | `swe-2-flash-medium` with A1 review |
| A3 | Form design and layout fields, publish snapshot, validation, tests | High, immutable versions | `gemini-4-hydrogen` (medium) |
| B1 | Create-user dialog, total fix, copy | Low | `claude-haiku-5-5` |
| B2 | SMTP card, test send, template editor | Medium, secrets | `swe-2-flash-medium` |
| B3 | Submission modal, review actions, labeled detail | Medium | `swe-2-flash-medium` |
| B4 | Builder design picker and row canvas, portal grid | High, UI complexity | `gemini-4-carbon` (medium) |
| B5 | Textarea, field anatomy, copy consolidation | Low | `claude-haiku-5-5` |
| B6 | Chart polish and screenshots | Low | `swe-2-flash-medium` |
| C | OpenAPI and type regeneration, e2e, gates, round-3 report | Verification | Main thread |

Review rule: `claude-opus-5-5` reviews A3 and B4, then the full diff before any merge. Every child returns a short summary with files, commands, and results, never a transcript.

## 12. Reference code design

- Add `reference_separator` (default `-`, allowed empty or one of `-`, `/`, `.`), `reference_width` (4 to 10, default 7), `reference_next` (non-negative, default 0) to `SiteSettings`.
- Format is prefix plus separator plus zero-padded number, for example `INS-0000000` at start 0. The live preview uses the same function as the server.
- Generation runs inside the submission transaction: lock the settings row, format the number, increment and save, create the submission, retry up to 3 times on unique collision.
- Enforce prefix length 1 to 8, separator length 0 to 1, and prefix plus separator plus width at most 20, matching the column limit.
- Saving a `reference_next` that would collide with an existing code returns 422 with the first free number.
- Existing random codes stay valid and unchanged. Backup bundles without the new fields restore with defaults.
- Tests: padding, increment, start value, collision retry, 3-thread concurrency, settings validation, OpenAPI presence.

## 13. Submission detail and review design

- Extend `SubmissionOut` with `owner_email`, `owner_name`, and `field_values` as an ordered list of key, label, type, raw value, display value. Display resolves option labels from the pinned snapshot, booleans to Po or Jo, and country codes through the shared country map.
- Frontend detail becomes one `SubmissionDetailPanel` used by the Dialog and the legacy route.
- The list row is a button that sets `?submission=<id>`. The Dialog reads that param, so deep links and back and forward work. Closing clears the param.
- Panel sections: header with reference, status, owner, created date; labeled answers; price breakdown; admin notes; actions.
- Actions: approve and reject with confirm, save notes, soft delete with confirm. Only pending submissions can be reviewed; the API still enforces this.
- Dialog is wide on desktop and full-height on mobile, with a title, description, focus trap, Escape, overlay close, and focus return.
- Tests: backend labeled values and owner identity, review and delete auth; e2e opens the modal, approves, saves notes, reloads a deep link.

## 14. Form design and row design

- `FormSchema` gains `design` with presets `classic`, `compact`, `editorial`; default `classic`.
- `FormField` gains `row_key` (short opaque string, empty means own row) and `col_span` (1 to 12, default 12).
- The published snapshot records design and both field attributes. Reads of old snapshots default to `classic`, empty row key, span 12, so existing versions render unchanged.
- Validation: contiguous fields with the same non-empty row key form one row; their spans sum to at most 12; a row key appears in one contiguous block; a field with span 12 cannot share a row.
- Builder: the visual canvas groups contiguous same-row fields into one bordered row with a single drag handle; "Bashko në rresht" joins a field with the one after it; the inspector sets full, half, third, quarter. Reordering rows moves every field in the row.
- Templates: name and surname share a row at 6 plus 6; email and country share 6 plus 6 where the template includes them.
- Portal and preview share a `FormFieldsGrid`: 12-column grid at `sm` and up, one column below `sm`, gap from the design preset.
- Design presets change density, label weight, and section separators only. They never change validation, pricing, or accessibility.
- Tests: publish stores layout and design; validation rejects bad sums and split rows; old snapshot defaults; e2e builds a paired row, publishes, checks 2-up at 1440 and stacked at 360.

## 15. SMTP and template design

- SMTP card on `/admin/logs`, above the audit table: host, port, security SelectField, username, from email, admin notify email, password with keep-or-clear semantics, `has_password` chip, save, send test.
- Test send shows the returned log status, sent or captured, and the error message when failed.
- Template editor is a Dialog per row on `/admin/emails`: subject and body with counters, active switch, placeholder help, save.
- Add copy keys under one `sq.admin.smtp` and `sq.admin.emails` tree.
- Secrets never render; the password input starts empty and the API never returns it.

## 16. Verification plan

| Gate | Command | Pass condition |
|---|---|---|
| Backend tests | `uv run pytest -q` | At least 178 passing, zero failures |
| Backend lint | `uv run ruff check apps tests` | Clean |
| Backend types | `uv run mypy apps config` | Clean |
| OpenAPI | `uv run python manage.py export_openapi`, `npm run gen:api` | No diff after generation |
| Frontend types | `npm run typecheck` | Clean |
| Frontend build | `npm run build` | No oversized chunk warning |
| Copy gate | `node scripts/check-copy.mjs` | missing 0 |
| Emoji and dash scan | project no-emoji script | Clean |
| E2E | `npx playwright test` | Baseline 9 plus new specs pass |
| Browser | 1440 and 360 screenshots per changed screen | No horizontal overflow, states visible |

- Docker, PostgreSQL live migration, TLS, and PDF remain NOT RUN, as in round 2.
- Every fix gets a regression test that fails before and passes after. No test is weakened.

## 17. Deferred

- Dark theme toggle and full design-token theming pass.
- Nested row layouts beyond contiguous spans, per-field styling, and drag between non-adjacent rows.
- PDF layout changes tied to the new design presets.
- Full-text admin user search and bulk actions.
- Chart tooltips beyond an accessible hover and focus readout.

## 18. Gate 1 questions

1. Approve all seven groups in batches A1 to C, or trim to the four HIGH items first?
2. Row model: flat `row_key` plus `col_span` (recommended) or nested row objects?
3. Design presets: three (recommended) or one configurable density only?
4. Reference format: `INS-0000000` with configurable separator (recommended) or `INS0000000` fixed?
5. Include the missing approve, reject, notes, and delete actions in the submission modal (recommended), or keep the modal read-only?
6. Proceed on the current dirty tree (recommended) or create a clean worktree from HEAD first?
