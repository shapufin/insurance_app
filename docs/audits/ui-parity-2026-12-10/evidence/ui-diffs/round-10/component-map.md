# Component map: UI parity

- Owners with differences: 1 | differences mapped: 1 of 1
- Shared = imported by 2 or more files. Wrappers used by 40+ files are skipped as owners.

| Owner component | Differences | Weight | Shared? | Consumers (renders) | Properties that differ | Elements | Reached through wrapper |
|---|---|---|---|---|---|---|---|
| `Desktop/Insurance_App/insurance/frontend/src/components/ui/PageHeader.tsx` | 1 | 0 | yes (8 files) | 8 files (13) | layout.widthShare | My applications | - |

## Mockup elements with no app match

| Mockup element | Type | App files whose source contains its first words |
|---|---|---|
| Analytics | button | `Desktop/Insurance_App/insurance/frontend/src/App.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/admin/overview/OverviewPages.tsx`, `Desktop/Insurance_App/insurance/frontend/src/components/shell/Sidebar.tsx` |
| Overview | button | `Desktop/Insurance_App/insurance/frontend/src/App.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/portal/OverviewPage.tsx` |
| My applications | button | none: no source text |
| ED | card_surface | none: no source text |
| Reset demo | disclosure | none: no source text |
| SQ | button | none: no source text |
| (no label) | button | none: no source text |
| New application | button | none: no source text |
| New application | button | none: no source text |
| Reference Product Status Premium Submitted PDF VC- | card_surface | none: no source text |
| Reference Product Status Premium Submitted PDF VC- | table | none: no source text |
| Reference Product Status Premium Submitted PDF | table_header | none: no source text |
| Reference | table_header | none: no source text |
| Premium | table_header | `Desktop/Insurance_App/insurance/frontend/src/features/submissions/SubmissionsPages.tsx`, `Desktop/Insurance_App/insurance/frontend/src/features/admin/submissions/AdminSubmissions.tsx` |
| VC-3A4ECEEE Travel & Medical Shield Under review € | table_row | none: no source text |
| Quote PDF | button | none: no source text |

## Consumers per owner

### `Desktop/Insurance_App/insurance/frontend/src/components/ui/PageHeader.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/overview/OverviewPages.tsx` | PageHeader | 4 |
| `frontend/src/features/admin/ops/OpsPages.tsx` | PageHeader | 3 |
| `frontend/src/features/admin/comms/EmailsPage.tsx` | PageHeader | 1 |
| `frontend/src/features/admin/forms/AdminFormsCatalogPage.tsx` | PageHeader | 1 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | PageHeader | 1 |
| `frontend/src/features/portal/NewSubmission.tsx` | PageHeader | 1 |
| `frontend/src/features/portal/PortalFormsPage.tsx` | PageHeader | 1 |
| `frontend/src/features/submissions/SubmissionsPages.tsx` | PageHeader | 1 |
