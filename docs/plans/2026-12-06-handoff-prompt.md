# Handoff prompt (copy into a new chat)

Continue work on the Veridian Cover insurance app. You are picking up a refactor whose design decisions are
already approved by the user. Do not re-interview, do not re-plan from scratch.

## Where things are

- Repo: `C:\Users\EDEMNUSHIW\Desktop\Insurance_App\insurance` (Django + django-ninja in `backend/`,
  React 19 + TypeScript + Vite + Tailwind v4 in `frontend/`).
- Branch `audit/insurance-platform-2026-12-04`, HEAD `01baac9`. The working tree is deliberately dirty with
  in-progress Stage A work. Treat those edits as the user's: never revert, reformat or "clean them up".
- Read first, in this order:
  1. `docs/plans/2026-12-06-admin-dynamic-refactor-decisions.md` (12 locked decisions plus rejected options)
  2. `docs/plans/2026-12-06-admin-dynamic-refactor.md` (6 phases with files, contracts, tests, verify commands)
- Baseline measured 2026-12-06: from `backend/`, `uv run pytest -q` = **192 passed, 0 failed in 42.8s**.
  Frontend `npm run build` passes. Every later "still passing" claim is measured against 192.
- Dev servers: backend `127.0.0.1:8100`, frontend `127.0.0.1:5173`. The backend needs its venv:
  `.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8100` (system Python lacks `axes` and the rest).
- Dev logins: `preview.admin@example.test` / `Vertet-Portal-E2E-2026` (admin),
  `arta.krasniqi@example.test` / same password (client).
- `graphify-out/graph.json` was built on `../veridian-cover` (the mockup), not on the app. Do not use
  `graphify query` for app code. Use `rg` and targeted reads.

## Status of the eight requested outcomes

1. User management: PARTIAL. Create with role, activate/deactivate and promote/demote exist. Missing edit
   name, admin reset password, self-service reset, and the label "Klient".
2. Inputs: PARTIAL. Nine `TextareaField` usages, only three are genuinely multi-line.
3. Reference codes: PARTIAL. Prefix, separator, width and counter already editable and allocated under a row
   lock. Missing live preview, length validation, and removal of the `APP-` model default.
4. SMTP: EXISTS-BUT-BURIED. Works today as the third tab on the Emails page (verified live: 7 inputs, Save,
   test send). Needs to move into Settings.
5. Charts: PARTIAL. Padding and tick thinning already improved. Needs gutters fitted to real label widths.
6. Submission detail: PARTIAL. 512px box with 1319px of content. Approval email is already automatic.
   Missing wide sectioned layout and a resend action.
7. Forms catalogue: MISSING delete. Only one-way retire exists.
8. Form builder: PARTIAL. Rows and spans persist. Missing ghost drop-slots, single insert control, the
   client identity block, and orderable design variants.

## Locked decisions (approved 2026-12-06)

1. Identity block = four ordinary profile-bound fields (Emri, Mbiemri, Email, Telefoni) as two span-6 pairs,
   editable, required, inserted once per form.
2. Partial rows = ghost drop-slots for remaining columns, one insert control per gap, duplicate removed.
3. Admin password reset = admin types a new password in a dialog, audited.
4. Client self-service reset = one-time emailed link, short expiry, single use, enumeration-safe replies,
   explicit refusal when SMTP is not configured.
5. Forms delete = hard delete only for never-published drafts; published forms offer Retire.
6. Input provenance = Radix primitives only where behaviour is missing; all styling stays on tokens. The
   field shell redesign still applies.
7. Names = `first_name` and `last_name` authoritative, display name derived; legacy display-only records are
   never silently renamed.
8. Approval resend = always render the current status template for the current client address and write a new
   actor-attributed log. Must work when no original log exists.
9. Catalogue ordering is deferred. Design variant ordering is in scope.
10. SMTP card moves into Settings; the Emails tab becomes a pointer and the old `?tab=smtp` link redirects.
11. Submission detail = wide centred modal, fixed header, separated sections, one scroll region, persistent
    actions.
12. Reordering = row and field composition inside a form, plus a selectable and orderable list of design
    variants.

## Approved work order

Batch A accounts (Phase 1 plus Phase 1b), Batch B submission detail (Phase 3), Batch C settings surface
(Phase 6), Batch D reference plus delete (Phases 2 and 4), Batch E builder (Phase 5). The user has approved
starting. Begin Batch A without asking again.

## Non-negotiables

- Read `insurance/CLAUDE.md` before any UI work. Tokens only, no hardcoded hex/px/ms, no emoji, no em or en
  dash, no native `<select>`, never wrap Button in Link (use `Button href`), eight states per control,
  mobile-first, 4px spacing rhythm.
- Albanian copy lives in `frontend/src/lib/messages.ts`. The non-admin role label must read "Klient"; the
  persisted and API value stays `user`.
- Preserve: server-authoritative pricing, immutable published form versions, submission-to-version linkage,
  admin-only mutations, CSRF, explicit save-then-confirmed-publish, and the absence of public signup.
- One conventional commit per logical fix, and never commit without the user's word. Nothing has been
  committed yet in this refactor.
- Tests first: write the failing behaviour test, then fix. Never weaken or skip a test to get green.

## Traps confirmed by evidence

- The SMTP send path silently captures mail when no host is configured (`backend/apps/comms/sending.py`
  routes to the captured mailer). Every email flow must distinguish sent, captured and failed, and refuse
  rather than claim success.
- `frontend/src/components/ui/Dialog.tsx` carries a width utility that overrides content width. That is why
  the submission detail renders 512px wide. Fixing the base affects every dialog.
- `backend/apps/submissions/models.py:12-13` still defaults references to `APP-` plus a random token while
  `SiteSettings` owns the real sequence. Remove the bypass with a migration and keep history readable.
- `frontend/src/features/admin/formBuilder/FieldCanvas.tsx`: the duplicated "Shto fushë këtu" comes from
  `:521` (standalone field) plus `:326` (row group) at the same index; `:277` renders only existing row items
  so the empty half has no drop target; `:489` gates the join control on `!inRow`.
- `frontend/src/features/admin/ops/OpsPages.tsx:119-120` hardcodes `first_name` and `last_name` to empty
  strings on create.
- No reset-password endpoint, no forms delete endpoint, no resend UI and no edit-name UI exist today.
- `frontend/scripts/tmp-audit-probe.mjs` is a throwaway probe created during this analysis. Delete it before
  any commit.

## Delegation policy

- Send heavy exploration, evidence capture and mechanical edits to low-cost models (`swe-2-flash-medium`,
  `claude-haiku-5-5`, `gemini-4-hydrogen`). The plan and architecture are already done, so do not re-plan.
- Reserve Opus 5.5 and Gemini Carbon for reviewing finished batches only. If a review finds problems, send the
  fix back to a cheaper model and re-review.
- Reasoning effort `medium` everywhere, never high or above.
- Children return a short summary with file:line evidence, not full files.

## Definition of done per batch

- Backend: full `pytest -q` at or above 192 with new behaviour tests, and `makemigrations --check --dry-run`
  clean.
- Frontend: `npm run typecheck`, `npm run build`, `node scripts/check-copy.mjs`.
- Browser: verify changed screens at 1440 and 375, both themes, keyboard focus, no horizontal overflow, and
  capture before and after screenshots.
- Report honestly, with a `NOT RUN:` line for anything not executed.

## First action

Read the two plan documents, then `backend/apps/accounts/{api,models,services}.py` and the admin users screen,
then write the failing tests for edit-name and admin reset-password before touching implementation.
