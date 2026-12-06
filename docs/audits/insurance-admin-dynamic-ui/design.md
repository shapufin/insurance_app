# Insurance admin and dynamic form decisions

Date: 2026-12-05
Branch: `audit/insurance-platform-2026-12-04`
Base observed: `01baac9cf3634b58cf332b0f91ae08f07155dabd`
Scope: the seven concerns from the Insurance App admin and dynamic-form review. This records the settled product choices and the audit evidence found in the existing dirty tree. No implementation changes were made during this resumed audit turn.

## Terms

| Term | Meaning | Avoid |
|---|---|---|
| Form layout | Arrangement of configured fields into responsive, orderable rows and columns. | Form theme, template |
| Reference counter | Next number allocated for a submission reference code. | Submission ID |

## Why

Admins should be able to manage accounts, email delivery, reference codes, form layouts, and submission review from clear interfaces. The form and reference behavior must remain predictable as admins change configuration, while the shared controls and charts should feel intentional and fit the existing application.

## Locked decisions

All durable decisions from the grill are listed below. Ratings use the axes **UX**, **correctness**, **risk**, and **cost**. A dash means the choice was unrated because it was a taste decision.

### Responsive form layout

Use responsive rows and columns with drag-to-reorder and field-width controls. Stack fields on narrow screens. Keep validation, pricing, and published-version behavior independent of layout.

| Option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| **A. Responsive rows and columns** | **good** | **good** | **mixed** | **mixed** |
| B. Small set of layout presets | mixed | good | good | good |
| C. Freeform canvas | good | mixed | poor | poor |

B was rejected because it cannot express the requested field combinations as directly. C was rejected because arbitrary placement expands validation and accessibility risk.

### Admin-created accounts

Admins send one-time invitation links. Recipients choose their own passwords. Do not send or assign a permanent password from the admin screen.

| Option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| A. Admin supplies a temporary password | good | mixed | mixed | good |
| **B. One-time invitation link** | **good** | **good** | **good** | **mixed** |
| C. Admin selects a permanent password | mixed | mixed | poor | good |

A and C were rejected because admins would handle another person's credential. Invitation delivery depends on working SMTP, which is the accepted cost.

Invitation links expire after 24 hours. Resending invalidates the previous link. Store pending invitations separately and create the account only after acceptance; show pending invitations to admins and support revocation. An active admin may invite either a user or admin account. Record the inviter, role, issue/expiry/acceptance/revocation events, and apply the role only after the invite is accepted.

| Invite record option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| A. Create an inactive user at invite time | good | mixed | good | good |
| **B. Store invitation separately; create user on acceptance** | **mixed** | **good** | **good** | **mixed** |
| C. Create active account and send a temporary password | mixed | mixed | poor | good |

A was rejected because expired invitations leave inactive user records and complicate re-invites. C was rejected because it reintroduces credential handling. Admin invitations are allowed to support staffing; their broader impact is mitigated through active-admin authorization and audit history, not by silently changing requested roles.

### Reference codes

Use one monotonically increasing counter. Changing prefix, separator, or digit width does not reset the counter, and issued reference codes remain unchanged. Admins may advance the next number but may not lower it or reuse an issued number.

| Option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| **A. One increasing counter; format edits do not reset** | **good** | **good** | **good** | **good** |
| B. Reset after prefix or width changes | mixed | mixed | poor | good |
| C. Separate counter per prefix | mixed | mixed | mixed | poor |

B was rejected because a format change can reuse numbers unexpectedly. C was rejected because it makes sequence behavior depend on prior prefixes. The admin settings screen should expose prefix, separator, width, and next number, plus a live example of the next code.

| Next-number control | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| **A. Allow advancing, never lowering or reusing** | **good** | **good** | **good** | **good** |
| B. Allow any value and reject collisions at allocation time | good | mixed | mixed | good |
| C. Allow an initial value only, then lock it | mixed | good | good | good |

B was rejected because collision errors would occur during issuance and reusing historical numbers would violate the chosen monotonic sequence. C was rejected because controlled upward corrections remain useful.

### SMTP configuration

Place SMTP configuration in a tab beside the email templates under email administration. Keep audit/system logs on their separate page. Preserve the secret handling contract: never return or render the stored password; an empty password field keeps the current password unless the admin explicitly chooses a clear action.

| Option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| A. Keep SMTP settings on logs and make the section prominent | mixed | good | good | good |
| **B. SMTP tab beside email templates** | **good** | **good** | **good** | **mixed** |
| C. New standalone email-delivery page | good | good | good | poor |

A was rejected because delivery settings remain mixed with system logs. C was rejected because it adds another destination when email templates already have a natural home.

### Shared UI and charts

Use shadcn-style composition around the existing Radix primitives and token system. Apply it first to the shared textarea and chart layouts identified in the report. Keep current behavior and accessibility contracts; do not migrate unrelated admin or portal components in this batch.

| Option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| A. Refine the current shared controls and charts | — | — | — | — |
| **B. Adopt shadcn patterns around existing Radix** | — | — | — | — |
| C. Migrate to a different component library | — | — | — | — |

A was not chosen because the user asked to adopt better component patterns. C was not chosen because a second component library would add migration and maintenance cost. Start with the textarea and chart layouts only.

### New form designs

Let admins create new token-based design variants with safe controls and a preview. Avoid arbitrary per-form CSS. Keep every design preset within the shared spacing, color, typography, responsiveness, and accessibility rules.

| Option | UX | Correctness | Risk | Cost |
|---|---|---|---|---|
| A. Keep three curated designs | mixed | good | good | good |
| **B. Admin-created token-based variants with preview** | **good** | **good** | **mixed** | **poor** |
| C. Unrestricted CSS per form | good | mixed | poor | poor |

A was rejected because a new design would require a code deployment. C was rejected because arbitrary CSS could break published form usability and accessibility. B costs more to build, but keeps dynamic design choices constrained and reviewable.

## Routine choices

- Keep reference codes already issued unchanged when formatting settings change.
- When a submission's schema is published, preserve its immutable schema version and server-authoritative pricing behavior.
- Preserve direct submission detail links while using the list-to-detail modal for faster review.

## Verified facts

- The current dirty tree already contains a create-user dialog in `frontend/src/features/admin/ops/OpsPages.tsx`; the existing admin E2E spec provisions users through the API and does not cover that dialog.
- The same frontend file renders the SMTP configuration card in `LogsPage` at `/admin/logs`. The card includes host, port, security, username, sender email, admin notification email, password preservation semantics, save, and test-send controls.
- Site settings UI currently exposes only `reference_prefix` in the reference-code section. `backend/apps/core/models.py` and `backend/apps/core/schemas.py` also support `reference_separator`, `reference_width`, and `reference_next`; `messages.ts` contains a next-code format label that is not rendered there.
- Submission details already open in a modal with a reload-safe query-string link and a standalone detail route; `frontend/e2e/admin.spec.ts` covers that behavior.
- The form builder has three code-defined design presets (`classic`, `compact`, and `editorial`), field row/column controls, and reordering. Existing E2E coverage does not assert GUI user creation or the design/layout behavior.
- A shared token-based `TextareaField` is already used by settings and form screens. The admin charts are custom SVG components. Their current appearance could not be confirmed at 1440px and 280px in an authenticated browser during this audit.
- The available Graphify index is rooted at the `veridian-cover` mockup, not this `insurance` product tree. The product source review therefore used targeted file searches and reads.

## Risks

- Invitation tokens must be single-use, unguessable, expiring, revocable, and invalidated on resend. Acceptance must create the user and consume the token atomically, enforce password policy, prevent role tampering, and record the accepting event.
- Admin role invitations grant privileged access. Enforce active-admin authorization on create, resend, revoke, and acceptance; retain last-active-admin protections for later deactivation or demotion.
- Reference allocation must remain transactional under concurrent submissions. Configuration validation and monotonic updates must not permit reuse or duplicate codes.
- Form design metadata must be validated and included in immutable published snapshots. Dynamic style choices must not affect server-side pricing or input validation.
- SMTP configuration and test-send responses must not reveal stored secrets. A blank password must not overwrite an existing secret.
- Browser appearance findings for charts and textareas remain unverified until the authenticated pages are rendered at required widths.

## Deferred

- Confirm the chart spacing and textarea appearance at 1440px and 280px with rendered screenshots before making visual changes.
- Add behavior coverage for creating an account through the GUI, inviting and accepting a user/admin invitation, reference setting validation and preview, SMTP configuration tab/save/test, and publishing/previewing dynamic form design and field layout.
- Re-audit authentication, role authorization, invitation lifecycle, SMTP secret handling, concurrent reference allocation, and immutable form-version behavior after implementation.
- Production PostgreSQL migration and live SMTP delivery checks remain environment-dependent and are not established by local source review.

## Open threads

None. The grill decisions are complete. The full-audit Gate 2 batch approval remains a separate prerequisite before implementation.
