# UI Parity Diff

- **Mockup:** http://localhost:3000/?view=refactor-mockup-profile
- **App:** http://127.0.0.1:5204/profile
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 9 | **Extra in App:** 9 | **Deltas:** 2 (structural 2, content 0) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **card_surface: "First name Last name Email address Phone number Save profile"** weight 495936 (area 165312 × factor 3): boxShadowNorm, paddingTop, paddingRight
2. **button: "Save profile"** weight 9648 (area 4824 × factor 2): paddingTop, value:hoverDiff

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 4 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| First name Last name Email address Phone number Save profile | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0 | shadow-none |
| First name Last name Email address Phone number Save profile | padding-top | 24px | 0px | pt-[24px] |
| First name Last name Email address Phone number Save profile | padding-right | 24px | 0px | pr-[24px] |
| Save profile | padding-top | 8px | 0px | pt-[8px] |

## Ranked Deltas

### d1 card_surface: "First name Last name Email address Phone number Save profile" (scored(0.57))
- **Weight:** 495936 (area 165312 × factor 3)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:317` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:37`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`

### d2 button: "Save profile" (exact)
- **Weight:** 9648 (area 4824 × factor 2)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/App.tsx:37`)
- **Structural:**
  - State value deltas: hoverDiff
  - `paddingTop`: mockup `8px` vs app `0px`
  - `hoverDiff` mockup: background-color: #0f766e → #10766ee6
  - `hoverDiff` app: background-color: #0f766e → #0d5e58