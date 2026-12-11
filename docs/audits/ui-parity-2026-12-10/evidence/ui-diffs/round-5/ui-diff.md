# UI Parity Diff

- **Mockup:** http://127.0.0.1:3000/
- **App:** http://127.0.0.1:5201/admin/forms/travel-medical-shield
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 24 | **Extra in App:** 30 | **Deltas:** 6 (structural 1, content 2) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **card_surface: "Travel & Medical Shield 14 fields · Base fee €12.00 Form set"** weight 1278552 (area 1278552 × factor 1): gap
2. **button: "Publish now"** weight 2944 (area 2944 × factor 1): content:count
3. **tab: "Visual"** weight 1896 (area 1896 × factor 1): content:count
4. **heading: "Travel & Medical Shield"** weight 0 (area 4656 × factor 0): 
5. **button: "Form settings"** weight 0 (area 4000 × factor 0): 
6. **heading: "Form configuration"** weight 0 (area 5560 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 1 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Travel & Medical Shield 14 fields · Base fee €12.00 Form set → Travel & Medical Shield | gap | normal | 16px | — |

## Ranked Deltas

### d1 card_surface: "Travel & Medical Shield 14 fields · Base fee €12.00 Form set" (scored(0.69))
- **Weight:** 1278552 (area 1278552 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/FormDesignerView.tsx:60` → app `frontend/src/features/admin/formBuilder/FieldCanvas.tsx:102` (used at `frontend/src/features/admin/formBuilder/FieldCanvas.tsx:102`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `gap`: mockup `normal` vs app `16px`

### d2 button: "Publish now" (exact)
- **Weight:** 2944 (area 2944 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/components/shell/Sidebar.tsx:85`)
- **Content:** count mockup 1 vs app 2

### d3 tab: "Visual" (exact)
- **Weight:** 1896 (area 1896 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/FormDesignerView.tsx:468` → app `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx:128` (used at `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx:128`)
- **Content:** count mockup 3 vs app 2

### d4 heading: "Travel & Medical Shield" (exact)
- **Weight:** 0 (area 4656 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/FormDesignerView.tsx:60` → app `frontend/src/features/admin/formBuilder/FieldCanvas.tsx:102` (used at `frontend/src/features/admin/formBuilder/FieldCanvas.tsx:102`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)

### d5 button: "Form settings" (exact)
- **Weight:** 0 (area 4000 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/components/shell/Sidebar.tsx:85`)

### d6 heading: "Form configuration" (exact)
- **Weight:** 0 (area 5560 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/FormDesignerView.tsx:60` → app `frontend/src/features/admin/formBuilder/FieldInspector.tsx:58` (used at `frontend/src/features/admin/formBuilder/FieldInspector.tsx:58`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)