# UI Parity Diff

- **Mockup:** http://localhost:3000/?view=refactor-mockup-applications
- **App:** http://127.0.0.1:5203/submissions
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 16 | **Extra in App:** 12 | **Deltas:** 1 (structural 0, content 0) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **heading: "My applications"** weight 0 (area 17760 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 0 paired style deltas by weight. The suggested class targets the mockup value.

_No style deltas._

## Ranked Deltas

### d1 heading: "My applications" (exact)
- **Weight:** 0 (area 17760 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:222` → app `frontend/src/components/ui/PageHeader.tsx:14` (used at `frontend/src/App.tsx:24`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)