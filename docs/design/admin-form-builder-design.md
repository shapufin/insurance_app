# Admin form builder redesign

Design decisions from the grill-with-ui session on 2026-12-05. Topic: form builder redesign for beginner admins. Intent: make the `/admin/forms/` builder feel modern and beginner-friendly with drag-and-drop assembly, and design pre-filled standard fields such as name, surname, email and country in Albanian. The grill settles the interaction and GUI design first, before implementation.

No visual was requested in this session, so this document is the only artifact.

## Terms

| Term | Definition | Avoid |
| --- | --- | --- |
| Document canvas | The center surface that shows fields the way the applicant will see them, instead of an abstract numbered list. | preview pane, field list |
| Field preset | A ready-made field (name, surname, email, country, phone) that already has a label, key, type and validation. | template field, smart field |
| Prefill | Values the portal fills from the signed-in user's profile before the applicant edits them. | autofill, default values |
| Slide-over | A panel that slides over the canvas for advanced settings without leaving the editing surface. | modal, popup |

## Why

In the user's words, the builder is "kind of bland" and "bad for a beginner user", and it is missing many fields such as name, surname, email and country (in Albanian), which are supposed to be pre-populated from the user side. The request is to optimize the GUI first, step by step, before adding the fields.

The current screen is three permanent zones: a palette of field types, a numbered list of fields, and an inspector full of technical settings. A beginner has to learn all three before adding one question. The palette gives eight types equal weight, the canvas shows a type badge and a generated key, and the inspector opens with label, key, type, required, active, price and every option value and multiplier. The visual result is flat, and the first decision is wide.

## Locked decisions

These are the durable decisions: hard to reverse, surprising without context, or a real trade-off. Ratings use the grill axes: UX (how it feels to the person using it), Correct (works as intended and fits the system), Risk (what can go wrong, including lock-in), Cost (the recurring bill each time it runs; never build effort). `n/a` means the axis does not apply.

### Q1. Core editing surface

Decision: **B. Modernized three panes.** Keep the palette, canvas and inspector side by side, restyle them, and add drag handles for reordering.

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. Document canvas with inline editing | good | mixed | mixed | n/a |
| **B. Modernized three panes (chosen)** | **mixed** | **good** | **good** | **n/a** |
| C. Two panes with a drawer | good | good | mixed | n/a |

Rejected options:

- **A lost on risk and correctness.** Inline editing of options and prices is cramped, and drag on touch screens needs careful work. It is the largest rewrite and the largest surface for regressions. It was the highest-upside option for a true beginner, but the user chose the familiar three zones.
- **C lost on risk.** The drawer adds a second navigation model and focus-trap work on mobile, while it still hides the inspector behind an action. It reduces permanent zones but does not remove the learning cost.

Consistency note: B is not the best on UX. It won because it is the lowest-risk path that still adds modern drag handles, and it preserves the editor model that already exists. The trade-off is honest: beginners still meet three zones. Q5 (progressive disclosure), Q7 (common-first palette) and Q12 (compact rows) are what make those zones approachable.

### Q2. Phase boundary

Decision: **A. GUI and interaction only.** Redesign layout, add drag-and-drop and beginner guidance now, keep the current eight field types and no prefill in this phase.

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. GUI and interaction only (chosen)** | **good** | **good** | **good** | **n/a** |
| B. GUI plus standard fields and prefill in one phase | good | mixed | mixed | n/a |
| C. Visual polish only | poor | good | good | n/a |

Rejected options:

- **B lost on correctness and risk.** Migrations and profile changes in the same phase as a layout rewrite make failures hard to isolate. It also spends the risk budget twice at once.
- **C lost on UX.** Visual polish leaves the click-and-arrow interaction and the beginner friction intact. It is the current problem with a new coat of paint.

A is best or tied on every axis. The only give-up is scope: the standard fields wait for phase two. That sequencing is a risk, see the Risks section.

### Q4. Add and reorder interaction

Decision: **C. Click to add, drag to reorder.** Click a type to append it, drag cards by a handle to reorder, and a small "Shto fushë" button between rows opens the type picker.

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. Full drag and drop | mixed | mixed | mixed | n/a |
| B. Arrows and click only | poor | good | good | n/a |
| **C. Click to add, drag to reorder (chosen)** | **good** | **good** | **good** | **n/a** |

Rejected options:

- **A lost on correctness and risk.** Drop targets are easy to miss, and touch drag plus focus handling is where builders usually break. It delivers the showpiece but at the highest failure cost.
- **B lost on UX.** Arrows only is not the modern drag the user asked for.

C is best on every axis. It gives up only the thrill of dragging a type out of the palette, which is the most fumbled gesture for newcomers. The per-gap insert button covers precise placement without drag hit-testing.

### Q8. Standard fields in the schema

Decision: **C. Hybrid.** New types only where behavior is needed (email validation, phone, country list), and presets for Emri and Mbiemri as plain text.

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. First-class types for all five | good | good | mixed | n/a |
| B. Presets over text | mixed | poor | good | n/a |
| **C. Hybrid (chosen)** | **good** | **good** | **mixed** | **n/a** |

Rejected options:

- **A lost on risk and scope.** Every new type touches the schema, the portal renderer, validation and pricing. It is clean but wider than the behavior needs.
- **B lost on correctness.** Free-text email and country let bad data through, and prefill becomes a label guess instead of a real source.

C and A tie on risk, but C is narrower and does not add types that carry no behavior. C's weakest axis is risk because two mechanisms have to stay in sync: type behavior on one side, preset mapping on the other.

Concrete shape for phase two:

- New field types: `email`, `phone`, `country`.
- Presets: `Emri` and `Mbiemri` insert a `text` field with a preset label and a stable key.
- `email` validates with the existing email validator used by auth and comms.
- `phone` validates a permissive international format and stores a string, not a number.
- `country` renders the Listbox or Combobox pattern, never a native `<select>`, and reads from one canonical country list. The house rule against native selects applies.

### Q9. Prefill behavior for the applicant

Decision: **A. Editable with a subtle "Nga profili" hint.** Values arrive filled, the applicant can change any of them, and changes are what gets submitted.

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Editable with hint (chosen)** | **good** | **good** | **mixed** | **n/a** |
| B. Read-only | poor | good | mixed | n/a |
| C. Confirm then edit | mixed | good | good | n/a |

Rejected options:

- **B lost on UX.** Read-only blocks anyone whose profile is incomplete and prevents an in-place correction of a stale value.
- **C lost on UX.** An extra confirmation step on every application adds friction to the exact moment the applicant wants to finish.

A is the friendliest and keeps the applicant in control. Its weakest axis is risk: a stale profile value can be submitted without the applicant noticing. The "Nga profili" hint and a link to edit the profile must be visible, and the hint must disappear once the applicant edits the value.

### Q13. Source of prefilled values

Decision: **A. Extend the profile.** Add first name, last name, country and phone to the user profile with an edit screen, and prefill reads them directly.

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Extend the profile (chosen)** | **good** | **good** | **mixed** | **n/a** |
| B. Derive what we can | mixed | mixed | mixed | n/a |
| C. Prefill only the email | poor | good | good | n/a |

Rejected options:

- **B lost on correctness and UX.** Splitting a full name is fragile for middle names, order and particles, and it produces wrong first and last names for many applicants.
- **C lost on UX.** Only the email prefill gives up almost all of the benefit the user asked for.

A is best on the axes that matter. Its weakest axis is risk, because it is a migration plus a profile edit screen. The profile edit screen must be reachable from the application form and from the account area.

## Routine choices

- **Q3. A. Template gallery first.** "Krijo formular" opens a gallery of insurance starters (auto, home, health, travel, blank), each already containing name, surname, email and country. The user chose the gallery over a guided blank canvas, so a separate guided empty form is not in scope. A blank starter still needs in-form hints, otherwise a beginner can freeze on it.
- **Q5. A. Progressive disclosure in the inspector.** Show label, required and type first, and put key, active, pricing and option details behind a "Më shumë cilësime" expander.
- **Q6. B. Keep Visual and Parapamje as tabs, move JSON under "Të avancuara".** JSON stays reachable for admins who use it, but it stops advertising itself to beginners. The full-form preview stays a first-class tab.
- **Q7. B. Common-first palette.** A short row of the most used types (Tekst, Email, Zgjedhje, Po ose jo), with "Të gjitha llojet" expanding the full list. In phase one, "Email" is a preset over text if the email type is not shipped yet, or the row uses only current types and adds Email in phase two.
- **Q10. A. Copy on create.** A template seeds a new draft, then the form is fully independent. No live link, and no destructive "Rikthe te shablloni" action.
- **Q11. A. Calm and confident visual direction.** Keep the app's neutral surfaces, use one strong accent for the selected field, larger type for the form title, real elevation on the active card, and generous spacing. Use the existing tokens only. Do not introduce a second palette. Respect the app type scale: page titles stay at the house size, and a tool page does not invent a display hero.
- **Q12. A. Compact summary rows.** Each canvas card is a drag handle, icon, label, type, a required marker and one line of detail. Selection highlights the row and the inspector edits it. The user chose the compact row over an expanding live preview, so the canvas stays scannable; the Parapamje tab and the inspector carry the "what will it look like" job.

## Verified facts

These were established by reading the code, not by asking:

- The builder is three panes in `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx`: palette, canvas, inspector. The modes are `visual`, `json`, `preview`.
- The field types are eight: `text`, `number`, `date`, `boolean`, `checkbox`, `select`, `radio`, `price_tier`. This is in both `frontend/src/features/admin/formBuilder/draft.ts` and `backend/apps/forms/models.py` (`FormField.FieldType`).
- Reordering today is up and down arrow buttons. Adding is click-to-add from the palette, plus an "insert here" picker between rows.
- A canvas card shows a type badge, the `field_key`, the label, a required marker, an inactive badge and a static preview. It does not show a live control.
- The inspector shows label, generated key, type select, required and active switches, price, and one block per option with value, label, price and multiplier.
- The profile stores `full_name` and `email` only (`frontend/src/features/portal/ProfilePage.tsx`). There is no first name, last name, country or phone.
- The portal form starts blank: `DynamicFormGenerator.defaultValues` returns empty strings and false booleans. There is no prefill path today.
- `messages.ts` declares a `textarea` type name, but `draft.ts` and the backend do not include `textarea` in the field types. A textarea field is therefore not actually available; this is a stale label to clean up or a type to add deliberately.
- The frontend dev server for this app is on `127.0.0.1:5200` and the backend on `127.0.0.1:8100`.
- The house design rules apply: token by intent, one theme source, eight states, no native select, no emoji, no em dash or en dash in output files.

## Risks

- **Phase sequencing conflict.** Q3 templates are supposed to contain name, surname, email and country, but Q2 defers those fields to phase two. Ship the gallery in phase two together with the fields, or ship a phase one gallery that uses only the current eight types and add the standard fields later. Do not ship a gallery that claims fields the schema cannot store.
- **Drag accessibility.** Handle drag must have a keyboard path (move up, move down, move to position) and screen reader announcements. HTML5 drag and drop is unreliable on touch; use a pointer based approach or pair drag with the move menu.
- **Compact rows lose context.** Q12 chose summary rows, so the inspector must be clear enough on its own. If validation errors only appear in the canvas, a beginner may not connect them to the inspector.
- **JSON demotion.** Moving JSON under "Të avancuara" must not remove the only bulk-edit path. Keep it reachable, keep the existing validation and reset behavior, and do not hide it on a state where it is the only way out of a conflict.
- **Common-first palette defaults.** Picking the "common" four is a content guess. If the app's real usage differs, the row hides the type people need. Track which types are added most often or start with a sensible set and revisit.
- **Prefill data quality.** Q9 allows editable values, so a stale profile can be submitted. The hint and the profile edit link are not decoration; they are the mitigation. Q13 adds a migration and a profile edit screen, which must ship before prefill is enabled.
- **Country data.** A country list needs one canonical source and a decision on Albania and Kosovo naming and ordering. This is not settled.
- **Two mechanisms in Q8.** New types and presets must not drift. A preset that claims to be an email but inserts a plain text field would defeat the validation the type exists for.
- **Existing invariants must survive.** Server-authoritative pricing, immutable published versions, historical submission linkage, admin-only drafts and mutations, CSRF, explicit save-then-confirmed-publish, and stale-tab retirement blocking. The GUI work is frontend only in phase one, but the drag and reorder code must not change `field_key` or reorder published snapshots.

## Deferred

No question was deferred. The following work is deferred by the Q2 phase decision, with the condition that reopens it:

- Standard field types (`email`, `phone`, `country`), Emri and Mbiemri presets: reopen when phase one GUI ships.
- Profile extension and the profile edit screen: reopen with the prefill work.
- Template gallery content (the exact field list per insurance template): reopen when phase two content is authored.
- Country list source and Albania/Kosovo naming: reopen when the `country` type is implemented.
- Simplifying the publish bar: not asked in this grill. Treat it as an implementation review item, not a settled decision.

## Open threads

None. No discussion threads were opened in this session.
