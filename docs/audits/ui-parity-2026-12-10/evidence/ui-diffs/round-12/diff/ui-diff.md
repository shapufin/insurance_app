# UI Parity Diff

- **Mockup:** http://127.0.0.1:5203/?uig=client_apply
- **App:** http://127.0.0.1:5204/forms/default
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 22 | **Extra in App:** 17 | **Deltas:** 2 (structural 1, content 1) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **card_surface: "Real-time quote calculation €48.00 10 coverage days active P"** weight 374850 (area 124950 × factor 3): boxShadowNorm, paddingTop, paddingRight
2. **select_trigger: "Select country"** weight 21240 (area 21240 × factor 1): content:count

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 3 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Real-time quote calculation €48.00 10 coverage days active P → Real-time quote calculation Select priced options to see the | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0 | shadow-none |
| Real-time quote calculation €48.00 10 coverage days active P → Real-time quote calculation Select priced options to see the | padding-top | 24px | 0px | pt-[24px] |
| Real-time quote calculation €48.00 10 coverage days active P → Real-time quote calculation Select priced options to see the | padding-right | 24px | 0px | pr-[24px] |

## Ranked Deltas

### d1 card_surface: "Real-time quote calculation €48.00 10 coverage days active P" (scored(0.46))
- **Weight:** 374850 (area 124950 × factor 3)
- **Sources:** mockup `?` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:34`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`

### d2 select_trigger: "Select country" (select-slot)
- **Weight:** 21240 (area 21240 × factor 1)
- **Sources:** mockup `?` → app `frontend/src/components/shell/Sidebar.tsx:85` (used at `frontend/src/components/shell/Sidebar.tsx:85`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 2 vs app 3