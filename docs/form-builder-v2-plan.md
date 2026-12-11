# Form designer v2: interaction, i18n, chrome

Status: Batches 1 to 5 done (1 to 4 on 2026-12-08, 5 on 2026-12-09). Batch 5: unit 49/49, tsc clean, build ok, forms e2e 20/20 with 4 new render gates (axe, hover and focus contrast, 280px reflow, focus traps), default e2e 16/16; three findings fixed; measured and unmeasured items are listed in `docs/audits/insurance-form-builder-2026-12-08/round-2.md`. Batch 4 (D8, D9 recommendations taken): unit 49/49, build ok, forms e2e 16/16, default e2e 16/16. Dates and money follow the admin switch, the generic API error and loading text are translated, the preview is wrapped as an Albanian client view. Country labels unchanged (admin shows them only inside that preview). Server validation text stays Albanian (D5). The English marker scan covers the builder, add dialog, card menu, form settings, publish confirm and create dialog, not the other admin pages. Batch 3 evidence: unit 46/46, build ok, forms e2e 15/15, default e2e 16/16; screens viewed in light, dark and phone widths. Batch 3 deviations: pane tabs removed (below lg the field settings open in a sheet); only the toolbar row is sticky, the title row scrolls; canvas stays inside the 75rem shell, so it does not reach 928px at 2xl; width choices stay buttons, not a menu. Not run for batch 3: axe, measured contrast, target size, retired-state render, a final look at the phone toolbar after its last spacing change. Batch 2 evidence: unit 46/46, tsc 0, build ok, forms e2e 14/14, default e2e 16/16. Fixed with it: row number in the add dialog, diacritic search, Ctrl+Z behind the dialog, duplicate and widen splitting a row. Deviation from the batch 2 text: @dnd-kit/sortable is removed; every field and row is a plain draggable, a drop away from a target snaps a plain field or row to the nearest gap, and a row handle moves a whole row. Not yet tested: drag while retired or busy, 409 after a drag, portal render after a drag join, keyboard drag. Written 2026-12-08 from three read-only audits (drag/layout, EN leaks, design), a direct code read, and a senior review (Claude Opus 5.5, verdict REVISE; corrections applied below). Branch `audit/insurance-platform-2026-12-04`, HEAD `8e748ac`, with the uncommitted batch A-D work present.

Verified now: formBuilder unit tests 24/24 pass, `tsc --noEmit` clean, forms-workspace e2e 13/13 pass (including the new add-field dialog test), admin e2e 12/13 with the settings character-count test passing in isolation (unrelated ordering flake). (Batch 1 snapshot; render gates ran in batch 5, see Status.)

## Outcome

Make the builder fast at its three jobs: add a field, compose a row, publish. Every add path uses one searchable modal, half rows become a drag target, the English admin chrome is English while client content stays honest, and the page adopts a compact canvas-first layout in the spirit of Payload CMS. The Django backend is untouched: `services.py:118-151` already accepts spans 1 to 12.

## Success criteria

1. `FieldCanvas` contains no inline type grid. E2E opens the modal from the canvas toolbar, the empty canvas, an insert divider, and a row half, and the chosen field lands at the named target.
2. E2E drags a 12/12 field onto a 6/12 row slot and gets spans 6 and 6; drags a row member to a gap and gets `row_key ""` plus span 12; a full row rejects with a visible reason; one undo restores the previous state. Keyboard parity comes from the Add, Join, Split, and Move buttons, not from keyboard drag.
3. In EN, an automated marker scan over rendered builder chrome returns zero Albanian strings, excluding user-entered content and the client preview (decisions D8, D9). A manual pass covers builder, modal, create dialog, and publish confirm.
4. Baseline holds: unit 24 or more, tsc 0, builder e2e green. Every new regression test fails before its fix.
5. Gates pass: axe on the builder, modal focus trap and Escape, no horizontal overflow at 280px, contrast in default, hover and focus in light and dark, WCAG 2.4.11 scroll padding under the sticky bar, target size 24px.

## Keep, do not rebuild

- Batch A-D work already present: one divider per boundary, add-to-row, row-block move, split confirmation, presets plus standard group, palette type dedupe, EN switcher.
- dnd-kit sensors, keyboard coordinates, live-region announcements (`FieldCanvas.tsx:143-203`).
- Undo/redo with 25 states (`FormBuilderPage.tsx:406` slices the last 24 plus present), unsaved guard, conflict reconciliation, publish confirmation that lists each change.
- Inspector progressive disclosure, with errors auto-opening the advanced section.
- Retire flow, status chip, form key display, and the `role="status"` message region.

## Confirmed defects

| # | Defect | Evidence | Severity |
|---|---|---|---|
| 1 | Row add and insert divider expand into inline type grids, pushing the canvas | `FieldCanvas.tsx:289-324`, `:586-603` | high |
| 2 | No custom droppables: row members are sortables under `verticalListSortingStrategy` inside a 12-column grid, and `closestCenter` is the only detector | `FieldCanvas.tsx:224-230` | high |
| 3 | `joinWithNext` can overwrite the next row's first member; the UI shows Join only on standalone fields | `FormBuilderPage.tsx:587-610`, `FieldCanvas.tsx:503` | high |
| 4 | Row header "split" detaches only the anchor field, not the row | `FieldCanvas.tsx:256-264`, `FormBuilderPage.tsx:612-616` | medium |
| 5 | Drag end sends render-time indices and applies them to a newer state | `FieldCanvas.tsx:152-155` | medium |
| 6 | Changing a span can push a row past 12 columns, leaving a layout error | `FormBuilderPage.tsx:631-643` | medium |
| 7 | EN chrome leaks Albanian through shared content and helpers (details in batch 4) | `draft.ts:219,738,748,761-765`, `templates.ts:41-220`, `countries.ts`, `format.ts:10-41`, `api.ts:37` | high |
| 8 | Page leads with meta and design cards, fixed publish bar covers the canvas, six icon actions per card, canvas title is 1.25x body | `FormBuilderPage.tsx:728-861`, `PublishBar.tsx:76-94`, `FieldCanvas.tsx:215,482-532` | medium |
| 9 | Options use a split editor: label inline, value and price under More settings | `FieldInspector.tsx:218-236`, `:303-352` | medium |
| 10 | Loading is a sentence, empty canvas is hand-rolled, neither uses Skeleton or EmptyState | `FormBuilderPage.tsx:373-375`, `FieldCanvas.tsx:159-180` | medium |

## Batch 1: one add-field modal, no permanent palette

Scope: one add surface for every path, and the width that the canvas needs.

- New `AddFieldDialog.tsx` on the existing `Dialog` primitive (max-height scroll, wide size already supported). The current `FieldPalette` list markup becomes the modal body; its pane is removed from `FormBuilderPage.tsx:1053-1067`.
- Triggers: canvas toolbar "Add field", empty canvas, insert divider, row half.
- Content: autofocused search; groups "Standard fields" and "Field types"; used presets disabled with a reason; a target line ("after field 3", "row 2, 6 of 12"); no-results state; footer Cancel.
- Keyboard: type to filter, Up/Down, Enter adds, Escape closes, focus returns to the trigger.
- Delete `openInsertIdx` and `openRowKey` and their markup. Delete the palette pane, keep its data.
- E2E migration: rewrite the row test (`forms-workspace.spec.ts:738-776`, which clicks the inline grid and counts `insert-trigger-*`), the "Shto fushë këtu" step at `:279`, and the palette add at `:752`. Add focus-trap and no-results tests.

## Batch 2: drag existing fields into and out of rows

Scope: join, detach, and move by drag, with buttons as the accessible path.

- `DndContext` stays inside the canvas. Palette drag is out of scope because the palette is gone.
- Only group anchors stay sortable. Row members become `useDraggable` on the existing handle, so no transform fights the grid.
- Pure functions in `draft.ts`: `rowLeftSpan`, `joinFieldToRow`, `detachFromRow`, `moveFieldTo`, and an extracted `joinWithNext` that refuses a foreign row member.
- Droppable ids `gap:<boundary>`, `slot:<rowKey>`; gap hit area at least 16px with a 2px visual line. Field uid stays the draggable id.
- Collision: `pointerWithin` first, `closestCenter` fallback. Slot wins over the card under it.
- Rules: join when the row has room, new span is `min(current, left)`; a full row rejects with a reason; a member dropped on a gap detaches and moves in one commit; a member dropped on another row's slot detaches and joins in one commit. Detach only on a gap drop, never on pointer exit.
- Inactive members count toward the row sum, matching `rowUsedSpan` and `validate`. Detaching from a two-member row normalizes the survivor to 12/12. Cross-row changes are one `commitLocal`. Every handler checks `isRetired` and `busy`.
- Fix defects 3, 4, 5, 6. Normalize `rowGroups` with `trim().toLowerCase()` to match validation.
- Tests: extend `draft.layout.test.ts` with join 6/12, join 4/4, refuse 4/4/4, refuse full, cross-row join keeps both rows contiguous, detach validates clean, `moveFieldTo` never splits a row, random sequences keep length and contiguity, inactive member math, lone survivor normalization. E2E: drag 12/12 onto a half slot, drag out to a gap, full-row rejection, one-step undo, retired and busy disabled, 409 conflict after a drag keeps local edits.

## Batch 3: canvas-first chrome

Scope: layout and card anatomy. No data changes.

- Top bar: back link, editable title, status chip, form key, undo/redo, Visual and Preview switch, More (JSON), Retire, Save, Publish. Publish state becomes one line; the `role="status"` region moves with it. Remove the fixed bottom bar and the 224px reserve.
- Place the retired banner and conflict Alert directly under the top bar. Add `scroll-padding-top` equal to the sticky bar height.
- Move form title, description, and design variants into a "Form settings" dialog. Meta stays outside undo history; say so in the dialog.
- Widths: no palette. Canvas 688px at xl and 928px at 2xl after the 288/320px inspector and gaps; inspector 288px at lg, 320px at xl, 360px at 2xl.
- Field card: handle, type icon, index, label, Required chip, one-line summary, overflow menu (up, down, duplicate, split, join, delete). Selected uses a full ring; inactive stays dashed plus text.
- Add `Menu` and `Sheet` wrappers over the installed `radix-ui` package, with all eight states and an arrow-key model. Do not reuse the hand-rolled `role="menu"` at `FormBuilderPage.tsx:953-976`.
- Inspector: one options editor (label, value, price, multiplier together); span menu 12/9/8/6/4/3 plus join and split.
- Empty, loading, saving use EmptyState, Skeleton, button spinners.
- Narrow: pane tabs stay; inspector becomes a sheet; the modal is full-screen.
- E2E migration: keep the h1 text stable if possible; otherwise update the three `forms-workspace` uses and `admin.spec`. Audit the 14 `getByRole("status").last()` calls.

## Batch 4: EN chrome, honest content

Scope: UI chrome and shared helpers. Depends on D8 and D9.

- UI chrome follows the locale: generic API error becomes a code turned into catalogue text (`api.ts:37` cannot use hooks), `formatDateTime(iso, locale)` and `formatMoney` take a locale, country labels use `Intl.DisplayNames` only for `en` so portal output is unchanged, loading fallbacks read the stored locale.
- `formatDateTime` is used on five admin pages outside the builder; the locale argument is applied there too, which is the explicit D7 exception.
- Inserted content follows D8: either the portal language (recommended: Albanian, because the portal is Albanian-only) or the admin language. The palette always shows the admin-language name; the saved label follows the decision.
- The preview follows D9. Recommended: render the client truth in Albanian and label the pane "Client view (Albanian)", so no `form` or `auth` sections need English and the preview cannot mislead.
- If D8 chooses English content, extend `AdminMessages` with `form` and `auth`, translate both, and key the zod memo on messages.
- Tests: extend the EN switcher test (`forms-workspace.spec.ts:778-796`) into the builder and create dialog; assert the marker list is absent; publish from EN and confirm the portal still renders Albanian; create from a template in EN and assert the expected ASCII key. Marker list for the scan: Shto, Ruaj, Fshi, Anulo, Zgjidh, Kërko, Emri, Mbiemri, Telefon, Shteti, Rresht, Fushë, Publiko, Arkivo, Parapamje, Cilësime, Gabim.

## Batch 5: verification and docs

- Full unit suite, tsc, builder e2e, EN e2e. Report real counts.
- Render gates with `DS_REQUIRE_BROWSER=1`: axe, focus trap, 280px responsive, contrast light and dark in default, hover, focus, target size.
- Update `docs/audits/insurance-form-builder-2026-12-08/` with round 2 evidence and a scorecard.

## Decisions

| # | Decision | Recommendation |
|---|---|---|
| D1 | Permanent palette or modal only | Modal only. Width math leaves under 600px for the canvas with a 224px palette and a 320px inspector |
| D2 | Drop on a full row | Reject with a visible reason; never insert silently |
| D3 | Drag a member out | Detach only on a gap drop; undo available; keep the explicit split action |
| D4 | Span choices | Add 8 and 9; clamp to the row's remaining room |
| D5 | Server validation text | Stays Albanian; record that `FormBuilderPage.tsx:388` shows raw server detail |
| D6 | Default form key migration (prior plan q2 A) | Needs explicit approval before running; link to the template slug issue |
| D7 | Redesign scope | Builder only; the locale argument on shared formatters is the stated exception |
| D8 | Language of inserted content (presets, templates, duplicate suffix) | Keep Albanian, because the portal is Albanian-only; English admin chrome only |
| D9 | Preview language | Client truth in Albanian, labelled as such; no English form and auth catalogue now |

## Acceptance tests added after review

- EN admin edits and publishes, portal still renders Albanian.
- Create from a template in EN yields the expected key.
- Drag is blocked while retired or busy.
- A 409 conflict after a drag keeps local edits.
- Legacy schema: a lone row member and a row with an inactive member.
- A joined 6/6 row renders side by side in the portal after publish.
- One undo restores a drop.

## Deferred

- Backend validation and email template translation.
- A Payload migration; the Django backend stays.
- Whole-admin shell redesign.
- Form content language as a per-form setting (only if D8 later changes).
- PDF and Docker validation (standing deferral).

## Risks

- Batch 1 removes the palette pane, so every add flow changes at once. Land the modal with all four triggers and their tests in one PR.
- Drag math with inactive members and lone survivors is easy to get wrong. Pure functions and property-style tests come first.
- The chrome batch touches every builder file. Land it after batches 1 and 2 so the tests exist.
- Removing the fixed publish bar changes the focus order and the status live region. Re-test keyboard and screen-reader announcements.

## Review record

Senior review (Claude Opus 5.5, medium effort) returned REVISE. Applied: added D8 and D9, narrowed defect 3 and 9, corrected the title ratio and undo depth, specified shared-module mechanisms, width math, top-bar omissions, e2e migration, dnd-kit limits (keyboard drag dropped), inactive-member math, lone-row normalization, and the missing acceptance tests. Open items are D6 and the user's call on D8 and D9.
