# Admin Stage Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Ship the new backend capabilities and restyle the admin workspace to the mockup.

**Files:**
- Backend: `backend/apps/forms/` (field types, migration), new `backend/apps/ai/` (summary endpoint), `backend/apps/submissions/` (PDF quote endpoint)
- Frontend: `frontend/src/features/admin/**` (overview/OverviewPages, forms/AdminFormsCatalogPage, formBuilder/*, submissions/AdminSubmissions, comms/EmailsPage, ops/OpsPages for users, logs, settings), `frontend/src/components/ui/**` and `frontend/src/components/shell/**` (mockup tokens)

**Review focus:** (1) unauthenticated AI call returns 401 and never calls the model; (2) PDF total equals the stored price after a price change; (3) unknown field type returns 400 and is not stored; (4) non-admin hitting an admin route is refused by the server, not only hidden; (5) a retired form cannot take a new submission.

**Steps:**

- [ ] **Task 1: Field types in backend.** Test: create form with each new type (country, phone, signature); assert round-trip. Add types to `apps/forms` schema plus migration. Expected: new types stored and returned; unknown type 400.
- [ ] **Task 2: AI summary endpoint.** Test: anonymous call 401; authenticated call returns summary; response has no API key. Implement in `apps/ai`, key read from server env. Expected: summary JSON, no key leaked.
- [ ] **Task 3: PDF quote endpoint.** Test: PDF built from stored price; after price change new PDF shows new total. Implement in `apps/submissions`. Expected: PDF bytes, total matches DB.
- [ ] **Task 4: Mockup tokens and shell.** Port mockup colours, type scale, and sidebar/top bar from Refactor insurance into `components/ui` and `components/shell`. Test: typecheck; screenshot of the shell at 1440 px. Expected: shell renders with no console errors.
- [ ] **Task 5: Dashboard and Analytics.** Restyle the dashboard and analytics views in `features/admin/overview/OverviewPages.tsx` to the mockup layout. Test: vitest render test; e2e loads both. Expected: both pages render with data.
- [ ] **Task 6: Form designer (3 pane).** Rebuild `features/admin/formBuilder/FormBuilderPage.tsx` (with FieldCanvas, FieldInspector, AddFieldDialog) as palette, canvas, inspector using the Task 1 field types. Test: e2e adds a country field and publishes. Expected: published form shows the field.
- [ ] **Task 7: Submissions review.** Restyle `features/admin/submissions/AdminSubmissions.tsx` detail with a review drawer, a "Summarise" button that calls Task 2, and a PDF button that calls Task 3. Test: e2e clicks both; mocked endpoints return data. Expected: summary and PDF shown.
- [ ] **Task 8: Users, Logs, Settings, Emails.** Restyle the four pages to the mockup. Test: e2e per page. Expected: each page loads for an admin and refuses a client.
- [ ] **Task 9: Admin gate.** Run typecheck, vitest, pytest for touched apps, and admin e2e on dev. Expected: all green; record counts.
