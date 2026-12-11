# Component map: UI parity

- Owners with differences: 6 | differences mapped: 7 of 7
- Shared = imported by 2 or more files. Wrappers used by 40+ files are skipped as owners.

| Owner component | Differences | Weight | Shared? | Consumers (renders) | Properties that differ | Elements | Reached through wrapper |
|---|---|---|---|---|---|---|---|
| `frontend/src/components/shell/Sidebar.tsx` | 1 | 32256 | no | 1 files (1) | boxShadowNorm, focusDiff, openedOverlay, layout.offsetX | All published forms | - |
| `frontend/src/components/ui/SelectField.tsx` | 1 | 28620 | yes (6 files) | 6 files (18) | itemCount | Overlay for All published forms | - |
| `frontend/src/components/ui/Table.tsx` | 2 | 9881 | yes (5 files) | 5 files (134) | layout.offsetX | Reference; Premium | - |
| `frontend/src/components/ui/Tabs.tsx` | 1 | 1764 | yes (5 files) | 5 files (20) | - | All (10) | - |
| `frontend/src/components/ui/Button.tsx` | 1 | 0 | yes (25 files) | 25 files (128) | layout.offsetY | Export CSV | - |
| `frontend/src/App.tsx` | 1 | 0 | no | 1 files (1) | layout.offsetX | Search reference or applicant... | - |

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
| Under review (4) | button | none: no source text |
| Reference Applicant Form Status Premium Submitted  | card_surface | none: no source text |
| Premium | button | `frontend/src/features/submissions/SubmissionsPages.tsx`, `frontend/src/features/admin/submissions/AdminSubmissions.tsx` |
| VC-AF81650B Arta Krasniqi arta.krasniqi@example.te | table_row | none: no source text |

## Consumers per owner

### `frontend/src/components/shell/Sidebar.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/components/shell/AppShell.tsx` | Sidebar | 1 |

### `frontend/src/components/ui/SelectField.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/formBuilder/FieldInspector.tsx` | SelectField | 5 |
| `frontend/src/features/admin/formBuilder/FormDesignManager.tsx` | SelectField | 5 |
| `frontend/src/features/admin/ops/OpsPages.tsx` | SelectField | 4 |
| `frontend/src/features/portal/DynamicFormGenerator.tsx` | SelectField | 2 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | SelectField | 1 |
| `frontend/src/features/portal/ProfilePage.tsx` | SelectField | 1 |

### `frontend/src/components/ui/Table.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/ops/OpsPages.tsx` | Table, TBody, Td, THead, Th, Tr | 44 |
| `frontend/src/features/admin/comms/EmailsPage.tsx` | Table, TBody, Td, THead, Th, Tr | 25 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | Table, TBody, Td, THead, Th, Tr | 25 |
| `frontend/src/features/admin/forms/AdminFormsCatalogPage.tsx` | Table, TBody, Td, THead, Th, Tr | 24 |
| `frontend/src/features/submissions/SubmissionsPages.tsx` | Table, TBody, Td, THead, Th, Tr | 16 |

### `frontend/src/components/ui/Tabs.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/features/admin/overview/OverviewPages.tsx` | Tabs, TabsList, TabsTrigger | 9 |
| `frontend/src/features/admin/comms/EmailsPage.tsx` | Tabs, TabsContent, TabsList, TabsTrigger | 6 |
| `frontend/src/features/admin/submissions/AdminSubmissions.tsx` | SegmentedControl, Tabs, TabsList, TabsTrigger | 5 |
| `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx` | tabsTriggerClass | 0 |
| `frontend/src/features/admin/forms/AdminFormsCatalogPage.tsx` | tabsTriggerClass | 0 |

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

### `frontend/src/App.tsx`

| File | Imported | Renders |
|---|---|---|
| `frontend/src/main.tsx` | App | 1 |
