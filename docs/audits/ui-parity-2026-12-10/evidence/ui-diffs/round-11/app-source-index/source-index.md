# Source Index (App Mode)

- **Source:** `C:\Users\EDEMNUSHIW\Desktop\Insurance_App\insurance\frontend\src` (81 files scanned, tests/stories excluded)
- **Unique raw colours:** 53 (84 literals in 2 .css/.tsx files)
- **Near-duplicate colour clusters:** 8 (RGB distance <= 20)

## Shared UI primitives (components/ui)

| File | Exports | cva variants | Call sites | Importing files | Top call sites |
| --- | --- | --- | ---: | ---: | --- |
| `components/ui/Table.tsx` | Table, THead, TBody, Tr, Th, Td | — | 136 | 5 | `features/admin/comms/EmailsPage.tsx:183`, `features/admin/comms/EmailsPage.tsx:184`, `features/admin/comms/EmailsPage.tsx:186`, `features/admin/comms/EmailsPage.tsx:187`, `features/admin/comms/EmailsPage.tsx:188` |
| `components/ui/Button.tsx` | Button | — | 129 | 25 | `components/shell/Sidebar.tsx:171`, `components/shell/TopBar.tsx:55`, `components/shell/TopBar.tsx:79`, `components/ui/IconButton.tsx:16`, `components/ui/SignaturePad.tsx:178` |
| `components/ui/TextField.tsx` | TextField | — | 62 | 11 | `components/ui/SignaturePad.tsx:189`, `features/admin/comms/EmailsPage.tsx:310`, `features/admin/formBuilder/AddFieldDialog.tsx:178`, `features/admin/formBuilder/FieldInspector.tsx:138`, `features/admin/formBuilder/FieldInspector.tsx:145` |
| `components/ui/Alert.tsx` | Alert | — | 45 | 15 | `features/admin/comms/EmailsPage.tsx:197`, `features/admin/comms/EmailsPage.tsx:251`, `features/admin/comms/EmailsPage.tsx:349`, `features/admin/formBuilder/FormBuilderPage.tsx:447`, `features/admin/formBuilder/FormBuilderPage.tsx:996` |
| `components/ui/Skeleton.tsx` | Skeleton | — | 37 | 9 | `features/admin/comms/EmailsPage.tsx:187`, `features/admin/comms/EmailsPage.tsx:188`, `features/admin/comms/EmailsPage.tsx:189`, `features/admin/comms/EmailsPage.tsx:190`, `features/admin/comms/EmailsPage.tsx:242` |
| `components/ui/Card.tsx` | Card | — | 33 | 13 | `features/admin/comms/EmailsPage.tsx:296`, `features/admin/comms/EmailsPage.tsx:352`, `features/admin/formBuilder/FormDesignManager.tsx:104`, `features/admin/formBuilder/FormPreviewPane.tsx:50`, `features/admin/formBuilder/FormPreviewPane.tsx:55` |
| `components/ui/Tabs.tsx` | Tabs, TabsList, SegmentedControl, TabsTrigger, TabsContent | — | 20 | 3 | `features/admin/comms/EmailsPage.tsx:167`, `features/admin/comms/EmailsPage.tsx:168`, `features/admin/comms/EmailsPage.tsx:169`, `features/admin/comms/EmailsPage.tsx:173`, `features/admin/comms/EmailsPage.tsx:179` |
| `components/ui/SelectField.tsx` | SelectField | — | 18 | 6 | `features/admin/formBuilder/FieldInspector.tsx:198`, `features/admin/formBuilder/FieldInspector.tsx:380`, `features/admin/formBuilder/FieldInspector.tsx:399`, `features/admin/formBuilder/FieldInspector.tsx:417`, `features/admin/formBuilder/FieldInspector.tsx:425` |
| `components/ui/EmptyState.tsx` | EmptyState | — | 15 | 10 | `features/admin/comms/EmailsPage.tsx:205`, `features/admin/comms/EmailsPage.tsx:259`, `features/admin/formBuilder/AddFieldDialog.tsx:201`, `features/admin/formBuilder/FieldCanvas.tsx:163`, `features/admin/forms/AdminFormsCatalogPage.tsx:517` |
| `components/ui/StatusChip.tsx` | StatusChip | — | 14 | 5 | `features/admin/comms/EmailsPage.tsx:222`, `features/admin/comms/EmailsPage.tsx:283`, `features/admin/formBuilder/FormBuilderPage.tsx:109`, `features/admin/formBuilder/FormBuilderPage.tsx:116`, `features/admin/formBuilder/FormBuilderPage.tsx:122` |
| `components/ui/PageHeader.tsx` | PageHeader | — | 13 | 8 | `features/admin/comms/EmailsPage.tsx:151`, `features/admin/forms/AdminFormsCatalogPage.tsx:311`, `features/admin/ops/OpsPages.tsx:213`, `features/admin/ops/OpsPages.tsx:647`, `features/admin/ops/OpsPages.tsx:881` |
| `components/ui/IconButton.tsx` | IconButton | — | 11 | 9 | `components/shell/Sidebar.tsx:143`, `components/shell/TopBar.tsx:33`, `components/shell/TopBar.tsx:67`, `components/ui/Sheet.tsx:33`, `features/admin/formBuilder/AddFieldDialog.tsx:173` |
| `components/ui/TextareaField.tsx` | TextareaField | — | 9 | 6 | `features/admin/comms/EmailsPage.tsx:331`, `features/admin/formBuilder/FormSettingsDialog.tsx:65`, `features/admin/formBuilder/FormSettingsDialog.tsx:74`, `features/admin/formBuilder/FormSettingsDialog.tsx:82`, `features/admin/formBuilder/JsonSchemaEditor.tsx:55` |
| `components/ui/Switch.tsx` | Switch | — | 6 | 4 | `features/admin/comms/EmailsPage.tsx:343`, `features/admin/formBuilder/FieldInspector.tsx:215`, `features/admin/formBuilder/FieldInspector.tsx:409`, `features/admin/formBuilder/FieldInspector.tsx:480`, `features/admin/ops/OpsPages.tsx:967` |
| `components/ui/KpiStrip.tsx` | KpiStrip | — | 3 | 3 | `features/admin/ops/OpsPages.tsx:271`, `features/admin/overview/OverviewPages.tsx:230`, `features/portal/OverviewPage.tsx:106` |
| `components/ui/Menu.tsx` | Menu | — | 3 | 3 | `components/shell/TopBar.tsx:37`, `features/admin/formBuilder/FieldCanvas.tsx:549`, `features/admin/ops/OpsPages.tsx:410` |
| `components/ui/BrandMark.tsx` | BrandMark | — | 2 | 2 | `components/shell/Sidebar.tsx:141`, `features/auth/AuthScreens.tsx:45` |
| `components/ui/Sheet.tsx` | Sheet | — | 1 | 1 | `features/admin/formBuilder/FormBuilderPage.tsx:1107` |
| `components/ui/SignaturePad.tsx` | SignaturePad | — | 1 | 1 | `features/portal/DynamicFormGenerator.tsx:469` |
| `components/ui/Dialog.tsx` | Dialog | — | 0 | 10 | — |

## Near-duplicate colours

- **#ffffff** (max distance 18, 14 uses): `#ffffff` x7, `#f1f5f9` x3, `#f0fdfa` x1, `#f7faf9` x1, `#f8fafc` x1, `#fef3f2` x1
- **#1e293b** (max distance 19, 6 uses): `#1e293b` x2, `#1f3036` x2, `#1f2937` x1, `#27393f` x1
- **#94a3b8** (max distance 17, 5 uses): `#94a3b8` x3, `#8ea3a8` x1, `#9aaeb2` x1
- **#0f172a** (max distance 16, 5 uses): `#0f172a` x2, `#111827` x2, `#17252a` x1
- **#0f766e** (max distance 15, 4 uses): `#0f766e` x3, `#087e78` x1
- **#475569** (max distance 13, 3 uses): `#475569` x2, `#43565d` x1
- **#042f2e** (max distance 3, 2 uses): `#042f2e` x1, `#052e2b` x1
- **#0a4f4a** (max distance 9, 2 uses): `#0a4f4a` x1, `#134e4a` x1
