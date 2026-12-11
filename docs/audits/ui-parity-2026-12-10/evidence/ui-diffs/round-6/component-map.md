# Component map: UI parity

- Owners with differences: 1 | differences mapped: 2 of 2
- Shared = imported by 2 or more files. Wrappers used by 40+ files are skipped as owners.

| Owner component | Differences | Weight | Shared? | Consumers (renders) | Properties that differ | Elements | Reached through wrapper |
|---|---|---|---|---|---|---|---|
| `frontend/src/components/ui/Card.tsx` | 2 | 7368 | yes (13 files) | 13 files (33) | transitionDuration, transitionTimingFunction | uig_8de337a9; uig_acbb54e9 | - |

## Mockup elements with no app match

| Mockup element | Type | App files whose source contains its first words |
|---|---|---|
| Analytics | button | `frontend/src/App.tsx`, `frontend/src/features/admin/overview/OverviewPages.tsx`, `frontend/src/components/shell/Sidebar.tsx` |
| Applications & PDF 4 | button | none: no source text |
| Overview | button | `frontend/src/App.tsx`, `frontend/src/features/portal/OverviewPage.tsx` |
| ED | card_surface | none: no source text |
| Reset demo | disclosure | none: no source text |
| SQ | button | none: no source text |
| (no label) | button | none: no source text |
| New application | button | none: no source text |
| Operations analytics | heading | none: no source text |
| Open queue | button | none: no source text |
| Edit form | button | none: no source text |
| Written premium €4,341.75 €2,611.75 bound Under re | card_surface | none: no source text |
| 2 signup requests pending | button | none: no source text |
| Portfolio quote volume Submitted quote value versu | card_surface | none: no source text |
| Portfolio quote volume | heading | none: no source text |
| Volume (€) | button | none: no source text |
| Applications | button | `frontend/src/components/shell/Sidebar.tsx` |
| 14D 30D All | small_surface | none: no source text |
| Underwriting mix Hover a segment to inspect share  | card_surface | none: no source text |
| Queue awaiting review Click any item to open the u | card_surface | none: no source text |
| View all | disclosure | none: no source text |
| VC-309C2E6F · Driton Hoxha Travel & Medical Shield | button | none: no source text |

## Consumers per owner

### `frontend/src/components/ui/Card.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/ops/OpsPages.tsx` | Card | 8 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | Card | 4 |
| `frontend/src/features/admin/formBuilder/FormPreviewPane.tsx` | Card | 3 |
| `frontend/src/features/portal/ProfilePage.tsx` | Card | 3 |
| `frontend/src/features/submissions/SubmissionsPages.tsx` | Card | 3 |
| `frontend/src/features/admin/comms/EmailsPage.tsx` | Card | 2 |
| `frontend/src/features/admin/overview/OverviewPages.tsx` | Card | 2 |
| `frontend/src/features/portal/NewSubmission.tsx` | Card | 2 |
| `frontend/src/features/portal/OverviewPage.tsx` | Card | 2 |
| `frontend/src/features/admin/formBuilder/FormDesignManager.tsx` | Card | 1 |
| `frontend/src/features/admin/formBuilder/JsonSchemaEditor.tsx` | Card | 1 |
| `frontend/src/features/admin/forms/AdminFormsCatalogPage.tsx` | Card | 1 |
| `frontend/src/features/portal/PortalFormsPage.tsx` | Card | 1 |
