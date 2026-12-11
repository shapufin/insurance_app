# UI Parity Diff

- **Mockup:** http://127.0.0.1:5203/?uig=admin_designer
- **App:** http://127.0.0.1:5200/admin/forms/default
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 26 | **Extra in App:** 30 | **Deltas:** 4 (structural 0, content 2) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **button: "Publish now"** weight 2944 (area 2944 × factor 1): content:count
2. **tab: "Visual"** weight 1896 (area 1896 × factor 1): content:count
3. **button: "Form settings"** weight 0 (area 4000 × factor 0): 
4. **heading: "Form configuration"** weight 0 (area 5560 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 0 paired style deltas by weight. The suggested class targets the mockup value.

_No style deltas._

## Ranked Deltas

### d1 button: "Publish now" (exact)
- **Weight:** 2944 (area 2944 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/components/shell/Sidebar.tsx:85`)
- **Content:** count mockup 1 vs app 2

### d2 tab: "Visual" (exact)
- **Weight:** 1896 (area 1896 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/FormDesignerView.tsx:468` → app `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx:128` (used at `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx:128`)
- **Content:** count mockup 3 vs app 2

### d3 button: "Form settings" (exact)
- **Weight:** 0 (area 4000 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/components/shell/Sidebar.tsx:85`)

### d4 heading: "Form configuration" (exact)
- **Weight:** 0 (area 5560 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/FormDesignerView.tsx:60` → app `frontend/src/features/admin/formBuilder/FieldInspector.tsx:58` (used at `frontend/src/features/admin/formBuilder/FieldInspector.tsx:58`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)