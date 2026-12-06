# Admin dynamic refactor: locked decisions

Decision record for the interview held on 2026-12-06. Companion to the implementation plan in
[2026-12-06-admin-dynamic-refactor.md](./2026-12-06-admin-dynamic-refactor.md).

## Summary

The admin area is already closer to the request than the UI suggests: SMTP configuration, a configurable
reference sequence, automatic approval email, row and column storage in the form schema, and a design
variant manager all exist. What is missing is user lifecycle (edit name, reset password, self-service
reset), a prebuilt client identity block, a builder that can fill the right half of a half-width row,
a delete path for unused drafts, a wide submission detail with a resend action, and enough discoverability
that an administrator can find SMTP without being told where it is.

This record fixes the twelve decisions that shape the work. Each decision names the option chosen, the
ratings that produced it, and why the rejected options lost.

## Terms

- **Klient**: the non-admin role. Replaces the label "I siguruar" everywhere in the UI. Avoid: "I siguruar", "Përdorues".
- **prebuilt block**: a palette item that inserts several related fields at once instead of one field. Avoid: template, preset, group.
- **row**: a group of fields sharing a `row_key`, laid out on the 12-column grid with `col_span` widths. Avoid: line, grid row.
- **identity block**: the specific prebuilt block holding Emri, Mbiemri, Email and Telefoni, bound to the signed-in account. Avoid: profile block, personal block.

## Why

The user's own account of the problem: the admin GUI cannot manage users (they were seeded by script), text areas look bland and are used for values that are not multi-line, the reference code should be a configurable prefix plus padded counter, SMTP cannot be configured, charts feel cramped, applications should open in a wider modal with better separation and an automatic approval email plus resend, the forms list has no delete, the builder shows a duplicated "Shto fushë këtu", the right half of a half-width row accepts nothing, and a ready-made client identity block would make form building faster.

## Locked decisions

### D1. Identity block representation (q1, option B)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. New composite field type | good | mixed | mixed | mixed |
| **B. Prebuilt block inserting four ordinary fields (row_key shared, col_span 6, profile source)** | good | good | good | mixed |
| C. Palette shortcut with no marking | mixed | good | good | good |

**Decision: B.** Four ordinary fields inserted in one operation. Rejected A because a new schema type
forces branches in validation, the dynamic renderer, PDF output and published snapshots. Rejected C
because nothing then marks the fields as profile-bound, which is the property being asked for. Weakest
axis is cost: the insertion must be atomic and the group must stay coherent.

### D2. Filling a partial row (q2, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Ghost drop-slots for remaining columns, one insert control per gap** | good | good | mixed | mixed |
| B. Explicit "Shto fushë në këtë rresht" per row | good | good | good | good |
| C. Rebuild as fixed two-column grid editor | mixed | mixed | poor | poor |

**Decision: A.** The defect is the missing drop target, so A fixes the cause. The duplicated control is
removed as part of the same change. Rejected B as a workaround that leaves the row looking empty.
Rejected C because it discards the existing 1/3 and 1/4 widths. Weakest axes are risk and cost: ghost
slots must participate in drag-and-drop and in keyboard insertion, and every insert path must route
through the single new control.

### D3. Admin password reset (q3, option A plus a stated addition)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Admin types a new password in a dialog** | good | good | mixed | good |
| B. Email a one-time reset link | good | mixed | good | poor |
| C. Temporary password with forced change | mixed | mixed | good | mixed |

**Decision: A**, with an audit entry naming actor and target. The user added: clients must also be able
to reset their own password from the login screen, which is settled in D4. Rejected B at this step
because it depends on SMTP being correct. Weakest axis is risk: the admin knows the password.

### D4. Client self-service reset (q4, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. One-time emailed link, short expiry, single use, enumeration-safe replies** | good | mixed | mixed | poor |
| B. Request queue resolved by an admin | mixed | good | good | mixed |
| C. No self-service | poor | good | good | good |

**Decision: A.** Rejected B because it blocks the client on an admin being awake. Weakest axis is cost,
with risk close behind: token model, expiry, single use, a public reset screen, enumeration-safe
responses, and a refusal path when SMTP is not configured rather than a false "email sent".

### D5. Forms catalogue delete (q5, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Hard delete only for never-published drafts; published forms offer Retire** | good | good | good | mixed |
| B. One Delete that hard-deletes when no submissions exist, archives otherwise | good | mixed | mixed | good |
| C. No delete, surface Retire only | mixed | good | good | good |

**Decision: A.** Rejected B because its behaviour changes silently with submission count. Weakest axis
is cost: the row must know publish state and the API must refuse non-drafts.

### D6. Source of the improved inputs (q6, option C)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. Redesign the hand-built primitives only | good | good | good | mixed |
| B. Adopt shadcn/ui and re-skin to tokens | mixed | mixed | poor | poor |
| **C. Add Radix primitives only where behaviour is missing, keep styling in tokens** | good | good | mixed | mixed |

**Decision: C.** Rejected B because the project already has tokens, Albanian copy and tests, and
re-skinning a generic kit is high risk for a cosmetic gain. Note that C decides provenance, not
appearance: the bland-textarea problem is still solved by using the right control per value and giving
the field a shared visual shell built from tokens. Weakest axis is risk: each added primitive must pass
the project gates (states, keyboard, contrast, no native select).

### D7. Name ownership (q7, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. first_name and last_name authoritative, display name derived** | good | good | mixed | mixed |
| B. Display name only, split on first space for prefill | mixed | poor | mixed | good |
| C. Both editable independently | good | mixed | mixed | good |

**Decision: A.** Rejected B because splitting on a space is wrong for Albanian and compound names.
Rejected C because two editable sources will disagree. Weakest axis is risk: existing accounts only have
a display name, so the migration must not silently rename anyone and the identity block must fall back
gracefully when split names are empty.

### D8. Approval resend (q8, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Re-render the current status template for the current client address, new actor-attributed log** | good | good | mixed | good |
| B. Replay the exact original message, otherwise "unavailable" | mixed | mixed | mixed | mixed |
| C. Replay when possible, otherwise re-render | good | mixed | good | mixed |

**Decision: A.** Rejected B because it fails exactly when the button is needed, and requires retaining
rendered bodies indefinitely. Rejected C because two behaviours behind one button label are
unpredictable. Weakest axis is risk: the message goes to the current address, so the confirmation must
show that address.

### D9. Identity block rules (q9, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Editable and required, inserted once per form** | good | good | mixed | good |
| B. Locked and required, sourced from the account | mixed | good | good | poor |
| C. Editable and optional, repeatable | mixed | poor | poor | mixed |

**Decision: A.** Rejected B because a stale account name then blocks the applicant. Rejected C because
duplicate canonical keys make answers ambiguous. Weakest axis is risk: edited values diverge from the
profile, so the submission stores answers as given and never overwrites the profile silently.

### D10. Scope of reordering (q10, option B)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. Inside one form only, designs untouched | good | good | good | good |
| **B. Row and field composition plus a selectable, orderable list of design variants** | good | good | mixed | mixed |
| C. B plus ordering the forms catalogue | mixed | mixed | mixed | poor |

**Decision: B.** Rejected A because it leaves the existing design manager unreachable, which is the
"only one design" complaint. Rejected C because catalogue order changes what clients see and deserves
its own decision. Weakest axis is cost and risk: variant ordering needs a validated order endpoint with
stale-order protection, and editing a variant must never mutate a published form.

### D11. SMTP placement (q11, option B)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| A. Keep the Emails tab, add a link from Settings | mixed | good | good | good |
| **B. Move the SMTP card into Settings, drop the Emails tab** | good | good | mixed | mixed |
| C. Show the card in both places | good | poor | mixed | good |

**Decision: B.** Rejected A because it keeps the split that caused the confusion. Rejected C because two
live editors for one singleton invite overwrites. Weakest axis is risk: the Emails tab position and any
bookmark to it change, so the Emails page keeps a pointer and the old tab link redirects.

### D12. Submission detail surface (q12, option A)

| Option | UX | Correct | Risk | Cost |
| --- | --- | --- | --- | --- |
| **A. Wide centred modal, fixed header, separated sections, one scroll region, persistent actions** | good | good | good | good |
| B. Right-side full-height drawer | mixed | good | mixed | mixed |
| C. Full page route with the list linking to it | good | good | good | poor |

**Decision: A.** Best on every axis, so not a close call. The underlying defect is a width utility in the
shared Dialog base overriding the content width. Rejected B because a long answer table in a narrow
drawer is the same problem moved. Rejected C as the right long-term home but premature before the width
bug is fixed.

## Verified facts

- Backend suite at HEAD with the working tree applied: 192 passed, 0 failed (42.8s).
- SMTP configuration is live today as the third tab "Konfigurimi SMTP" on the Emails page: 7 inputs,
  Save enabled, test send present. This is a discoverability failure, not a missing feature.
- The admin create-user dialog renders Emri i plotë, Adresa e email-it and Fjalëkalimi fillestar.
  No reset-password endpoint or UI exists. No edit-name UI exists. `first_name` and `last_name` are
  accepted by the API but always sent as empty strings by the UI.
- The submission detail renders 512px wide with 1319px of content inside a 790px box.
- Reference prefix, separator, width and next counter are already editable in Settings and already
  allocate under a row lock. The model default still generates an unrelated `APP-` code.
- Approval already schedules a status email after the committed decision; resend exists by log id only.
- The duplicated "Shto fushë këtë" control and the missing drop target are both confirmed in
  `FieldCanvas.tsx` at lines 277, 326, 489 and 521.
- The forms catalogue offers Edit and Clone only; the backend has a one-way retire and no delete.

## Risks

- Published form versions and their submissions must keep resolving after delete, retire and variant
  edits. Any mutation that touches a published snapshot is a stop.
- The name migration must not silently rewrite existing display names.
- When no SMTP host is configured the send path captures mail instead of sending it. Every email-facing
  flow needs to distinguish captured from sent, and the self-service reset must refuse rather than claim
  success.
- The working tree already contains in-progress Stage A work in most of these files. Each phase must
  build on it rather than re-implement it.
- `Dialog.tsx` carries a width utility that overrides content width; changing it affects every dialog.

## Deferred

- Ordering the forms catalogue for admin and portal (option C of D10). Reopened when clients need a
  curated catalogue.
- Composite identity field type (option A of D1). Reopened if the block must become a single movable
  unit or needs nested answers.
- Locked identity (option B of D9). Reopened if submissions must be guaranteed to match the account.
- Guaranteed email delivery (transactional outbox with retry). Reopened if approval email must survive a
  process failure at the post-commit boundary.
- PostgreSQL concurrency verification for reference allocation. Requires a disposable database URL.
- Radix Select, Checkbox and Popover adoption. Reopened per component when a behaviour gap appears.

## Open threads

None. Every branch of the tree reached a decision.
