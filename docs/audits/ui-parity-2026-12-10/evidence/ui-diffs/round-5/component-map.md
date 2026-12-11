# Component map: UI parity

- Owners with differences: 4 | differences mapped: 6 of 6
- Shared = imported by 2 or more files. Wrappers used by 40+ files are skipped as owners.

| Owner component | Differences | Weight | Shared? | Consumers (renders) | Properties that differ | Elements | Reached through wrapper |
|---|---|---|---|---|---|---|---|
| `frontend/src/features/admin/formBuilder/FieldCanvas.tsx` | 2 | 1278552 | no | 1 files (1) | gap, layout.widthShare, layout.height | Travel & Medical Shield 14 fields · Base; Travel & Medical Shield | - |
| `frontend/src/components/ui/Button.tsx` | 2 | 2944 | yes (25 files) | 25 files (128) | layout.offsetX, layout.offsetY, layout.widthShare | Publish now; Form settings | - |
| `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx` | 1 | 1896 | no | 0 files (0) | layout.offsetX, layout.offsetY | Visual | - |
| `frontend/src/features/admin/formBuilder/FieldInspector.tsx` | 1 | 0 | no | 1 files (1) | layout.widthShare, layout.offsetX | Form configuration | - |

## Mockup elements with no app match

| Mockup element | Type | App files whose source contains its first words |
|---|---|---|
| Analytics | button | `frontend/src/App.tsx`, `frontend/src/features/admin/overview/OverviewPages.tsx`, `frontend/src/components/shell/Sidebar.tsx` |
| Form designer | button | `frontend/src/components/shell/Sidebar.tsx` |
| Overview | button | `frontend/src/App.tsx`, `frontend/src/features/portal/OverviewPage.tsx` |
| ED | card_surface | none: no source text |
| Reset demo | disclosure | none: no source text |
| SQ | button | none: no source text |
| (no label) | button | none: no source text |
| New application | button | none: no source text |
| Travel & Medical Shield · v3 New form Visual Live  | card_surface | none: no source text |
| Travel & Medical Shield · v3 | select_trigger | none: no source text |
| Field palette Click any block to append it to your | card_surface | none: no source text |
| Field palette | heading | none: no source text |
| Short text Single-line applicant text or plate num | button | none: no source text |
| (no label) | card_surface | none: no source text |
| ROW 12/12 Split row 01 First name Short text · Req | card_surface | none: no source text |
| Split row | button | none: no source text |
| (no label) | disclosure | none: no source text |
| 01 First name Short text · Required · Synced: firs | button | none: no source text |
| (no label) | card_surface | none: no source text |
| 05 Email address Email · Required · Synced: email | button | none: no source text |
| Form configuration Select any field on the canvas  | card_surface | none: no source text |
| (no label) | input | none: no source text |
| (no label) | input | none: no source text |
| Overlay for Travel & Medical Shield · v3 | dropdown_menu | none: no source text |

## Consumers per owner

### `frontend/src/features/admin/formBuilder/FieldCanvas.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx` | FieldCanvas | 1 |

### `frontend/src/components/ui/Button.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/forms/AdminFormsCatalogPage.tsx` | Button | 18 |
| `frontend/src/features/admin/ops/OpsPages.tsx` | Button | 18 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | Button | 17 |
| `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx` | Button | 10 |
| `frontend/src/features/auth/AuthScreens.tsx` | Button | 7 |
| `frontend/src/features/submissions/SubmissionsPages.tsx` | Button | 7 |
| `frontend/src/features/admin/formBuilder/FieldCanvas.tsx` | Button | 6 |
| `frontend/src/features/admin/formBuilder/FieldInspector.tsx` | Button | 5 |
| `frontend/src/features/admin/formBuilder/PublishBar.tsx` | Button | 4 |
| `frontend/src/features/admin/overview/OverviewPages.tsx` | Button | 4 |
| `frontend/src/features/portal/PortalFormsPage.tsx` | Button | 4 |
| `frontend/src/features/portal/ProfilePage.tsx` | Button | 4 |
| `frontend/src/features/portal/DynamicFormGenerator.tsx` | Button | 3 |
| `frontend/src/features/portal/OverviewPage.tsx` | Button | 3 |
| `frontend/src/components/shell/TopBar.tsx` | Button | 2 |
| `frontend/src/features/admin/comms/EmailsPage.tsx` | Button | 2 |
| `frontend/src/features/admin/formBuilder/AddFieldDialog.tsx` | Button | 2 |
| `frontend/src/features/admin/formBuilder/FormDesignManager.tsx` | Button | 2 |
| `frontend/src/features/admin/formBuilder/FormSettingsDialog.tsx` | Button | 2 |
| `frontend/src/features/admin/formBuilder/JsonSchemaEditor.tsx` | Button | 2 |
| `frontend/src/features/portal/NewSubmission.tsx` | Button | 2 |
| `frontend/src/components/shell/Sidebar.tsx` | Button | 1 |
| `frontend/src/components/ui/IconButton.tsx` | Button | 1 |
| `frontend/src/components/ui/SignaturePad.tsx` | Button | 1 |
| `frontend/src/features/admin/formBuilder/FieldPalette.tsx` | Button | 1 |

### `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx`

_No importers found in the source folder._

### `frontend/src/features/admin/formBuilder/FieldInspector.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx` | FieldInspector | 1 |
