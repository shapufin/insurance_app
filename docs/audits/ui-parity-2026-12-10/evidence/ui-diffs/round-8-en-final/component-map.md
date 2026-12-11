# Component map: UI parity

- Owners with differences: 2 | differences mapped: 2 of 2
- Shared = imported by 2 or more files. Wrappers used by 40+ files are skipped as owners.

| Owner component | Differences | Weight | Shared? | Consumers (renders) | Properties that differ | Elements | Reached through wrapper |
|---|---|---|---|---|---|---|---|
| `Desktop/Insurance_App/insurance/frontend/src/components/ui/Card.tsx` | 1 | 663040 | yes (13 files) | 13 files (33) | boxShadowNorm, paddingTop, paddingRight, gap, layout.height, layout.offsetX | Veritas Cover · Client portal Fast, tran | - |
| `Desktop/Insurance_App/insurance/frontend/src/components/ui/KpiStrip.tsx` | 1 | 0 | yes (3 files) | 3 files (3) | layout.offsetX, layout.offsetY | My applications 2 Approved policies 0 Av | - |

## Mockup elements with no app match

| Mockup element | Type | App files whose source contains its first words |
|---|---|---|
| Analytics | button | `Desktop/Insurance_App/insurance/frontend/src/App.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/admin/overview/OverviewPages.tsx`, `Desktop/Insurance_App/insurance/frontend/src/components/shell/Sidebar.tsx` |
| Overview | button | `Desktop/Insurance_App/insurance/frontend/src/App.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/portal/OverviewPage.tsx` |
| Forms | button | `Desktop/Insurance_App/insurance/frontend/src/App.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/portal/NewSubmission.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/portal/OverviewPage.tsx` |
| ED | card_surface | none: no source text |
| Reset demo | disclosure | none: no source text |
| SQ | button | none: no source text |
| (no label) | button | none: no source text |
| New application | button | none: no source text |
| Fast, transparent policy underwriting. | heading | none: no source text |
| New application | disclosure | none: no source text |
| Recent submissions View all VC-3A4ECEEE · Travel & | card_surface | none: no source text |
| View all | button | none: no source text |
| VC-3A4ECEEE · Travel & Medical Shield 5 Dec 2026,  | button | none: no source text |

## Consumers per owner

### `Desktop/Insurance_App/insurance/frontend/src/components/ui/Card.tsx`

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

### `Desktop/Insurance_App/insurance/frontend/src/components/ui/KpiStrip.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/ops/OpsPages.tsx` | KpiStrip | 1 |
| `frontend/src/features/admin/overview/OverviewPages.tsx` | KpiStrip | 1 |
| `frontend/src/features/portal/OverviewPage.tsx` | KpiStrip | 1 |
