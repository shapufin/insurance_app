# Form builder, standard fields, type dedupe and admin i18n: design plan

Source: `docs/audits/insurance-form-builder-2026-12-08/`. Branch `audit/insurance-platform-2026-12-04`, HEAD `8e748ac` at audit time. Decided in grill session `20261208-104143` (16 questions, all answered). This document is the build spec. Nothing in it is implemented yet.

Batches run in this locked order, one PR each (q1): **A builder layout, B standard fields and prefill, C type dedupe, D admin English and switcher.** Each batch starts with behavior tests written first.

## Why

The form builder has three defects that block the core action. One field shows three insert dividers. A half-width field leaves its right half unusable. Prefill silently does nothing for the live default form. The admin UI is Albanian only, and the palette duplicates types. The user wants a prebuilt standard-field set so that forms are fast to build.

## Terms

None defined by the grill. "Standard field" means a profile-linked preset (name, surname, email, phone, country). "Legacy key" means a stored field key that predates the canonical profile keys.

## Locked decisions (durable)

Each table rates options on four axes: ux (how it feels to the person using it), correct (technically right, fits the system, not a burden), risk (what can go wrong and how badly), cost (recurring money, tokens, latency).

### q2: Default form's name and phone fields (chosen: A, data migration)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. Rename keys to canonical emri and telefon; phone field type phone (chosen)** | good | good | mixed | good |
| B. Keep stored keys; map legacy keys to profile fields in code (recommended) | good | mixed | good | good |

Rejected: B. Note: the recommendation was B. The user chose A on the page, which changes live form data. **Confirm this approval before running the migration.** Saved submissions keep their old keys, so the read path must still handle the legacy keys.

### q3: Palette choice types (chosen: A)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. Palette keeps one choice type, price_tier, with optional pricing; select and radio removed from palette, still rendered for existing schemas (chosen)** | good | mixed | mixed | good |
| B. Keep all three; fix radio label and render real radio buttons | mixed | good | good | good |

Backend enum and published schemas are unchanged. Weakest axis of A: correct. An unpriced choice list uses price_tier at zero price.

### q1 (chosen A), q4, q5, q6: not durable, recorded below.

### q7: Half-width row neighbour (chosen: A)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. Empty-half drop zone plus add-to-this-row button in each half-width row (chosen)** | good | good | mixed | good |
| B. Add-to-this-row button only | mixed | good | good | good |
| C. Keep current layout | poor | mixed | good | good |

Weakest axis of A: risk. The drop zone is one more interaction path and needs its own tests.

### q8: Dragging inside a row (chosen: A)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. Dragging moves the whole row as one block (chosen)** | good | good | good | good |
| B. Dragging a row member detaches it | mixed | mixed | poor | good |

Weakest axis of A: ux. A row cannot be split by dragging; splitting uses the explicit split action.

### q9: Boolean and checkbox (chosen: A)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. One checkbox type with optional price; boolean removed from palette, still rendered for existing schemas (chosen)** | good | good | mixed | good |
| B. Keep both, identical widgets | mixed | poor | mixed | good |

Note: q9 was asked as skim and is not marked durable, but it is included here because it changes the palette model. Weakest axis of A: risk. Existing boolean fields need a rendering test.

### q11: Duplicate profile keys (chosen: A)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. Block adding a field whose profile key already exists in the form (chosen)** | mixed | good | good | good |
| B. Allow with a warning | good | poor | poor | good |

Weakest axis of A: ux. A legitimate second field is refused and must be renamed first.

### q13: Five-field standard layout (chosen: A)

| Option | ux | correct | risk | cost |
|---|---|---|---|---|
| **A. Row 1: name | surname. Row 2: phone | country. Row 3: email, full width (chosen)** | good | good | good | good |
| B. Row 1: name | surname. Row 2: phone | country. Row 3: country, full width | mixed | poor | mixed | good |

Source: the q10 text answer ("name surname 2 halfs, phone and country w halfs and 1 full row"). The user named no field for the full row; email is the only profile field left, so the grill confirmed it.

## Routine choices

- **q1:** One PR per batch, merged A, B, C, D. Each with its own tests and gates.
- **q4:** Admin language is Albanian by default. English is available through an admin-only switcher, saved per browser, the same way the theme is stored. Portal users keep Albanian.
- **q5:** Server validation text stays Albanian in batch D. Translating the about 164 backend lines is a separate later batch.
- **q6:** One messages file per locale, both exported from the existing catalogue module. Converted imports change by one line each.
- **q10:** A group action adds the five standard profile fields in one step as the layout in q13 (two 6/12 rows and a full-width email row). The action shows a clear summary of what it added.
- **q12:** Setting full width on a row member asks for confirmation, then splits the row. Nothing changes without consent.
- **q14:** The insert picker groups types by palette group and hides types the presets already cover.
- **q15:** The inspector shows a profile-link badge and the prefill key for each linked field.
- **q16:** Email, phone and country appear once, as presets. Once a unique-key profile field is in the form, its palette entry is hidden. This is q11's rule applied to the palette.

## Build specification

### Batch A: builder layout (`frontend/src/features/admin/formBuilder/`)

1. One insert divider per boundary. A standalone field no longer renders its own inner divider (audit A1: `FieldCanvas.tsx:305`, `:325`, `:481`). DOM ids are unique.
2. Row-aware insert: an empty-half drop zone and an "add to this row" button in each half-width row (q7 A). The new field lands inside the row. Test: 6/12 row plus add-to-row yields 12/12.
3. Drag: moving a row member moves the whole row as one block (q8 A). `reorder` in `FormBuilderPage.tsx:529` moves row blocks, like `move()` does. Test: after a drag, rows stay contiguous and `draft.ts` validation passes.
4. Setting full width on a row member asks first, then splits (q12 B). `setSpan` (`FormBuilderPage.tsx:595`) is unchanged until confirmed.
5. Behavior tests first: N+1 dividers for N standalone fields; unique ids; half-width fill reaches 12/12; drag keeps contiguity.

### Batch B: standard fields and prefill (`draft.ts`, `DynamicFormGenerator.tsx`, `FieldInspector.tsx`)

1. Canonical preset registry: name, surname, email, phone, country, with the keys and types from q13. `PRESET_SPECS` (`draft.ts:748`) and `newPresetField` (`draft.ts:759`) use it.
2. Group action: adds the five presets in the q13 layout (q10 A).
3. Duplicate block: `newPresetField` refuses a key already in the form (q11 A). The palette hides a unique-key preset once it is in the form (q16).
4. Inspector badge plus prefill key (q15 A).
5. Default-form migration (q2 A, **data change**): rename `emri_i_plote` to `emri`, `numri_i_telefonit` to `telefon`, type phone. Run as an explicit migration with a reverse step. Saved submissions keep their stored keys, so the read path must still resolve the legacy keys. **Confirm before running.**
6. `prefillForField` (`DynamicFormGenerator.tsx:22`) matches on key and type for the canonical set.

### Batch C: type dedupe (`FieldPalette.tsx`, `DynamicFormGenerator.tsx`, `messages.ts`, `pricing.py`)

1. Palette shows one choice type (`price_tier`) and one checkbox type (q3 A, q9 A). `select`, `radio`, and `boolean` are removed from the palette but still render for existing schemas.
2. Radio label fix is moot in the palette; the portal render path for legacy `radio` is kept.
3. Email, phone and country appear once, as presets (q16 A). Remove the duplicates under "All types".
4. Remove dead `textarea` entry from `messages.ts` (audit C4), if nothing else uses it. Verify with search first.
5. Backend enum, model choices, and published snapshots are untouched.

### Batch D: admin English and switcher (`messages.ts`, `index.html`, `TopBar.tsx`, 32 files that import `sq`)

1. Add an English catalogue beside `sq` (q6 A). Convert the 32 files that import `sq` to a `useMessages()` hook. `Sidebar.tsx:33` and `AppShell.tsx:9` move labels into components so they respond to the locale.
2. Admin-only switcher in `TopBar.tsx` on admin routes (q4 A). Saved in localStorage as `vc_locale`, mirroring `theme.ts`.
3. Set `document.documentElement.lang` on switch (audit D3). Localize `<title>` (audit D5).
4. Server messages stay Albanian (q5 A). Known limitation: an English admin still sees Albanian server errors until a later batch.
5. Tests: switch persists across reload; `lang` updates; portal stays Albanian.

## Verified facts

- Audit repro: one standalone field yields three insert dividers, and clicking the duplicate opens two pickers. Half-width 6/12 leaves the inserted field outside the row.
- `prefillForField` matches only the five canonical keys with matching type. The live default form uses `emri_i_plote` and `numri_i_telefonit` as text fields, so prefill never fills them.
- `messages.ts` has 880 lines; the admin block is about 758 lines. About 164 backend lines contain Albanian text.
- Test baseline at audit time: pytest 221 passed; tsc 0 errors. E2E was not run at this HEAD in the audit session.
- The audit left no residue: the temporary audit admin is deactivated, test forms were deleted, and repro scripts were removed. The evidence folder `docs/audits/insurance-form-builder-2026-12-08/evidence/` holds one screenshot (`01-duplicate-insert.png`) after the second was removed.

## Risks

- Batch B changes live form data (q2 A). It is the only step that touches stored data. It needs approval and a reverse migration.
- Batch A adds an interaction path (drop zone). It needs tests across both layouts and drag.
- Hiding palette types (batch C) must not hide a type a published form still uses. Rendering stays for existing schemas.
- Batch D converts 32 files. Missed `sq` usages break at build time, which the type checker catches.

## Deferred

- Backend type removal, model choices, and published-snapshot changes (needs migration and back-compat decision).
- Translating backend validation strings and email templates (q5 later batch).
- PDF and Docker validation (standing user deferral; Docker/PostgreSQL production validation waits for the production environment).
- Full 280px and visual-regression sweep beyond the two builder flows.

## Open threads

- q2 approval: the user picked option A on the page, which changes live data. Confirm this before batch B step 5 runs.
- q13 confirmation: the "1 full row" reading (email) came from the user's text, and the user confirmed it by choosing option A.
