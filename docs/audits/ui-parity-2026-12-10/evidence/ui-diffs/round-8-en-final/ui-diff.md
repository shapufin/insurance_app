# UI Parity Diff

- **Mockup:** http://localhost:3000/?view=refactor-mockup
- **App:** http://127.0.0.1:5203/
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 13 | **Extra in App:** 14 | **Deltas:** 2 (structural 1, content 1) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **card_surface: "Veritas Cover · Client portal Fast, transparent policy under"** weight 663040 (area 165760 × factor 4): boxShadowNorm, paddingTop, paddingRight, gap, content:count
2. **card_surface: "My applications 2 Approved policies 0 Available forms 2"** weight 0 (area 107520 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 4 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Veritas Cover · Client portal Fast, transparent policy under → Veritas Cover · Client / Overview Welcome back, Preview Your | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005 | shadow-none |
| Veritas Cover · Client portal Fast, transparent policy under → Veritas Cover · Client / Overview Welcome back, Preview Your | padding-top | 24px | 0px | pt-[24px] |
| Veritas Cover · Client portal Fast, transparent policy under → Veritas Cover · Client / Overview Welcome back, Preview Your | padding-right | 24px | 0px | pr-[24px] |
| Veritas Cover · Client portal Fast, transparent policy under → Veritas Cover · Client / Overview Welcome back, Preview Your | gap | 16px | normal | gap-[16px] |

## Ranked Deltas

### d1 card_surface: "Veritas Cover · Client portal Fast, transparent policy under" (scored(0.60))
- **Weight:** 663040 (area 165760 × factor 4)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:12` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/features/portal/OverviewPage.tsx:26`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`
  - `gap`: mockup `16px` vs app `normal`
- **Content:** count mockup 1 vs app 2

### d2 card_surface: "My applications 2 Approved policies 0 Available forms 2" (exact)
- **Weight:** 0 (area 107520 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:12` → app `frontend/src/components/ui/KpiStrip.tsx:40` (used at `frontend/src/App.tsx:18`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)