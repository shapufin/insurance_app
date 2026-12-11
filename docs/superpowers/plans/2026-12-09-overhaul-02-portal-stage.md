# Client Portal Stage Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Restyle the client portal to the mockup and wire the new fields and PDF download into the submission flow.

**Files:**
- Frontend: `frontend/src/features/portal/**` (OverviewPage, PortalFormsPage, NewSubmission, ProfilePage, PortalShell, DynamicFormGenerator), `frontend/src/features/submissions/**` (SubmissionsPages, SubmissionStatus), `frontend/src/components/shell/**` (portal variant)

**Review focus:** (1) a client cannot open another client's submission (server refuses, UI shows not found); (2) a retired form disappears from the catalogue and a stale tab cannot submit; (3) a new field value is sent, not dropped; (4) the PDF button is disabled while the quote is stale; (5) profile edit with an empty required field shows the error, does not save.

**Steps:**

- [ ] **Task 1: Portal shell.** Apply the 01 Task 4 tokens to the portal shell. Test: typecheck; 1440 px screenshot. Expected: portal shell matches the mockup layout.
- [ ] **Task 2: Overview and Profile.** Restyle `features/portal/OverviewPage.tsx` and `features/portal/ProfilePage.tsx`. Test: vitest render test; e2e loads both. Expected: both render with the user's data.
- [ ] **Task 3: Forms catalogue.** Restyle `PortalFormsPage`. Test: e2e lists published forms only. Expected: retired forms absent.
- [ ] **Task 4: New submission with new fields.** Update `DynamicFormGenerator` to render country, phone, and signature. Test: vitest for each field; e2e submits a form with each. Expected: values sent and stored.
- [ ] **Task 5: Submissions list and detail.** Restyle `features/submissions/SubmissionsPages.tsx`; add the PDF download using the 01 Task 3 endpoint. Test: e2e downloads a PDF. Expected: PDF saved; button disabled when stale.
- [ ] **Task 6: Portal gate.** Run typecheck, vitest, and portal e2e on dev. Expected: all green; record counts.
