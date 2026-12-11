# UI Parity Diff

- **Mockup:** http://127.0.0.1:5203/?uig=admin_identity
- **App:** http://127.0.0.1:5204/admin/settings
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 17 | **Extra in App:** 23 | **Deltas:** 5 (structural 4, content 3) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **card_surface: "Identity and navigation brand Applied across the sidebar, br"** weight 869336 (area 217334 × factor 4): boxShadowNorm, paddingTop, paddingRight, content:count
2. **card_surface: "Live brand preview Instant multi-surface render Sign-in Side"** weight 603396 (area 201132 × factor 3): boxShadowNorm, paddingTop, paddingRight
3. **button: "Save site settings"** weight 18468 (area 6156 × factor 3): paddingTop, value:hoverDiff, content:count
4. **heading: "Identity and navigation brand"** weight 11860 (area 11860 × factor 1): content:count
5. **card_surface: "client@domain.eu"** weight 11296 (area 11296 × factor 1): fontSize

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 8 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Identity and navigation brand Applied across the sidebar, br → Identity and navigation brand Shown in the sidebar, the brow | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0 | shadow-none |
| Identity and navigation brand Applied across the sidebar, br → Identity and navigation brand Shown in the sidebar, the brow | padding-top | 24px | 0px | pt-[24px] |
| Identity and navigation brand Applied across the sidebar, br → Identity and navigation brand Shown in the sidebar, the brow | padding-right | 24px | 0px | pr-[24px] |
| Live brand preview Instant multi-surface render Sign-in Side → Live brand preview Instant multi-surface render Published Si | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0 | shadow-none |
| Live brand preview Instant multi-surface render Sign-in Side → Live brand preview Instant multi-surface render Published Si | padding-top | 24px | 0px | pt-[24px] |
| Live brand preview Instant multi-surface render Sign-in Side → Live brand preview Instant multi-surface render Published Si | padding-right | 24px | 0px | pr-[24px] |
| Save site settings | padding-top | 8px | 0px | pt-[8px] |
| client@domain.eu | font-size | 11px | 12px | text-[11px] |

## Ranked Deltas

### d1 card_surface: "Identity and navigation brand Applied across the sidebar, br" (scored(0.56))
- **Weight:** 869336 (area 217334 × factor 4)
- **Sources:** mockup `../Refactor insurance/src/views/SiteIdentityView.tsx:17` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:75`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`
- **Content:** count mockup 3 vs app 4

### d2 card_surface: "Live brand preview Instant multi-surface render Sign-in Side" (scored(0.54))
- **Weight:** 603396 (area 201132 × factor 3)
- **Sources:** mockup `../Refactor insurance/src/views/SiteIdentityView.tsx:17` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:75`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`

### d3 button: "Save site settings" (exact)
- **Weight:** 18468 (area 6156 × factor 3)
- **Sources:** mockup `../Refactor insurance/src/views/SiteIdentityView.tsx:17` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/App.tsx:75`)
- **Structural:**
  - State value deltas: hoverDiff
  - `paddingTop`: mockup `8px` vs app `0px`
  - `hoverDiff` mockup: background-color: #0f766e → #10766ee6
  - `hoverDiff` app: background-color: #0f766e → #0d6861
- **Content:** count mockup 1 vs app 2

### d4 heading: "Identity and navigation brand" (exact)
- **Weight:** 11860 (area 11860 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/SiteIdentityView.tsx:17` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:75`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 4 vs app 7

### d5 card_surface: "client@domain.eu" (exact)
- **Weight:** 11296 (area 11296 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/SiteIdentityView.tsx:17` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/features/admin/ops/OpsPages.tsx:714`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `fontSize`: mockup `11px` vs app `12px`