# Component map: UI parity

- Owners with differences: 1 | differences mapped: 4 of 4
- Shared = imported by 2 or more files. Wrappers used by 40+ files are skipped as owners.

| Owner component | Differences | Weight | Shared? | Consumers (renders) | Properties that differ | Elements | Reached through wrapper |
|---|---|---|---|---|---|---|---|
| `Desktop/Insurance_App/insurance/frontend/src/components/ui/Table.tsx` | 4 | 147958 | yes (5 files) | 5 files (136) | fontSize, hoverDiff, layout.offsetX, layout.height | VC-3A4ECEEE Travel & Medical Shield Unde; Reference; Premium; Reference Product Status Premium Submitt | - |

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
| Quote PDF | button | none: no source text |

## Consumers per owner

### `Desktop/Insurance_App/insurance/frontend/src/components/ui/Table.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/ops/OpsPages.tsx` | Table, TBody, Td, THead, Th, Tr | 44 |
| `frontend/src/features/admin/comms/EmailsPage.tsx` | Table, TBody, Td, THead, Th, Tr | 25 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | Table, TBody, Td, THead, Th, Tr | 25 |
| `frontend/src/features/admin/forms/AdminFormsCatalogPage.tsx` | Table, TBody, Td, THead, Th, Tr | 24 |
| `frontend/src/features/submissions/SubmissionsPages.tsx` | Table, TBody, Td, THead, Th, Tr | 18 |
