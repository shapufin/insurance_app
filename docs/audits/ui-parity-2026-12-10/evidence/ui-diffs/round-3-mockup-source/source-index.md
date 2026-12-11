# Source Index (App Mode)

- **Source:** `C:\Users\EDEMNUSHIW\Desktop\Insurance_App\Refactor insurance\src` (29 files scanned, tests/stories excluded)
- **Unique raw colours:** 26 (65 literals in 7 .css/.tsx files)
- **Near-duplicate colour clusters:** 3 (RGB distance <= 20)

## Shared UI primitives (components/ui)

| File | Exports | cva variants | Call sites | Importing files | Top call sites |
| --- | --- | --- | ---: | ---: | --- |
| `components/ui/controls.tsx` | Switch, Tabs, TabsList, TabsTrigger, TabsContent, Select, SelectValue, SelectTrigger, SelectContent, SelectItem | — | 129 | 8 | `components/applications/ApplicationReviewDrawer.tsx:154`, `components/applications/ApplicationReviewDrawer.tsx:155`, `components/applications/ApplicationReviewDrawer.tsx:156`, `components/applications/ApplicationReviewDrawer.tsx:160`, `components/designer/FieldInspector.tsx:53` |
| `components/ui/input.tsx` | Input, Textarea, Label | — | 97 | 9 | `components/applications/ApplicationReviewDrawer.tsx:231`, `components/applications/ApplicationReviewDrawer.tsx:232`, `components/applications/ApplicationReviewDrawer.tsx:240`, `components/applications/ApplicationReviewDrawer.tsx:241`, `components/designer/FieldInspector.tsx:61` |
| `components/ui/button.tsx` | Button | variant, size | 52 | 12 | `App.tsx:270`, `App.tsx:293`, `App.tsx:303`, `App.tsx:313`, `components/applications/ApplicationReviewDrawer.tsx:167` |
| `components/ui/dialog.tsx` | Dialog, DialogTrigger, DialogPortal, DialogClose, DialogOverlay, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription | — | 18 | 2 | `views/FormDesignerView.tsx:626`, `views/FormDesignerView.tsx:627`, `views/FormDesignerView.tsx:628`, `views/FormDesignerView.tsx:629`, `views/FormDesignerView.tsx:630` |
| `components/ui/dropdown-menu.tsx` | DropdownMenu, DropdownMenuTrigger, DropdownMenuGroup, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel | — | 8 | 1 | `views/UsersAccessView.tsx:259`, `views/UsersAccessView.tsx:260`, `views/UsersAccessView.tsx:266`, `views/UsersAccessView.tsx:267`, `views/UsersAccessView.tsx:268` |
| `components/ui/sheet.tsx` | Sheet, SheetTrigger, SheetClose, SheetPortal, SheetOverlay, SheetContent, SheetHeader, SheetTitle, SheetDescription | — | 7 | 2 | `App.tsx:259`, `App.tsx:260`, `components/applications/ApplicationReviewDrawer.tsx:130`, `components/applications/ApplicationReviewDrawer.tsx:131`, `components/applications/ApplicationReviewDrawer.tsx:134` |

## Near-duplicate colours

- **#f1f5f9** (max distance 18, 14 uses): `#f1f5f9` x6, `#ffffff` x6, `#f0fdfa` x1, `#f8fafc` x1
- **#0f172a** (max distance 4, 8 uses): `#0f172a` x6, `#111827` x2
- **#1e293b** (max distance 4, 3 uses): `#1e293b` x2, `#1f2937` x1
