# UI Parity Diff

- **Mockup:** http://127.0.0.1:5203/?uig=admin_users
- **App:** http://127.0.0.1:5200/admin/users
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 18 | **Extra in App:** 19 | **Deltas:** 4 (structural 3, content 0) | **Overlay pairs:** 1
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **select_trigger: "All roles"** weight 27648 (area 6912 × factor 4): value:focusDiff, value:openedOverlay
2. **dropdown_menu: "Overlay for All roles"** weight 22610 (area 22610 × factor 1): itemCount
3. **button: "Add user"** weight 4140 (area 4140 × factor 1): paddingTop
4. **table: "Account Role Status Last active Actions Enri Demnushi · You "** weight 0 (area 553410 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 2 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Overlay for All roles | item-count | 5 | 3 | — |
| Add user | padding-top | 8px | 0px | pt-[8px] |

## Ranked Deltas

### d1 select_trigger: "All roles" (select)
- **Weight:** 27648 (area 6912 × factor 4)
- **Sources:** mockup `../Refactor insurance/src/components/ui/controls.tsx:76` → app `frontend/src/components/charts/DonutChart.tsx:90` (used at `frontend/src/components/charts/DonutChart.tsx:90`)
- **Structural:**
  - State value deltas: focusDiff, openedOverlay
  - `focusDiff` mockup: border-top-color: #cbd5e1 → #0f766e; box-shadow: none → transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 0 0 2px #0f756e66, transparent 0 0 0 0
  - `focusDiff` app: border-top-color: #cbd5e1 → #0f766e; box-shadow: none → transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, color(srgb 0.0588235 0.462745 0.431373 / 0.4) 0 0 0 2px, transparent 0 0 0 0; outline-color: #0f172a → #101010; outline-width: 3px → 1px

### d2 dropdown_menu: "Overlay for All roles" (overlay-trigger)
- **Weight:** 22610 (area 22610 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/components/ui/controls.tsx:104` → app `frontend/src/components/ui/SelectField.tsx:114` (used at `frontend/src/features/admin/overview/OverviewPages.tsx:114`)
- **Structural:**
  - `itemCount`: mockup `5` vs app `3`

### d3 button: "Add user" (exact)
- **Weight:** 4140 (area 4140 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/App.tsx:69`)
- **Structural:**
  - `paddingTop`: mockup `8px` vs app `0px`

### d4 table: "Account Role Status Last active Actions Enri Demnushi · You " (scored(0.75))
- **Weight:** 0 (area 553410 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/components/ui/controls.tsx:61` → app `frontend/src/components/ui/Table.tsx:12` (used at `frontend/src/App.tsx:69`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)