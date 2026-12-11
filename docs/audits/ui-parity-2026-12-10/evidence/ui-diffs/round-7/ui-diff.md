# UI Parity Diff

- **Mockup:** http://127.0.0.1:3000/?view=admin_applications
- **App:** http://127.0.0.1:5203/admin/submissions
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 12 | **Extra in App:** 17 | **Deltas:** 7 (structural 2, content 3) | **Overlay pairs:** 1
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **select_trigger: "All published forms"** weight 32256 (area 8064 × factor 4): boxShadowNorm, value:focusDiff, value:openedOverlay
2. **dropdown_menu: "Overlay for All published forms"** weight 28620 (area 28620 × factor 1): itemCount
3. **table_header: "Reference"** weight 5412 (area 5412 × factor 1): content:count
4. **table_header: "Premium"** weight 4469 (area 4469 × factor 1): content:count
5. **button: "All (10)"** weight 1764 (area 1764 × factor 1): content:count
6. **button: "Export CSV"** weight 0 (area 4824 × factor 0): 
7. **input: "Search reference or applicant..."** weight 0 (area 9216 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 2 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| All published forms | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0 | shadow-none |
| Overlay for All published forms | item-count | 3 | 2 | — |

## Ranked Deltas

### d1 select_trigger: "All published forms" (select)
- **Weight:** 32256 (area 8064 × factor 4)
- **Sources:** mockup `../Refactor insurance/src/components/ui/controls.tsx:76` → app `frontend/src/components/shell/Sidebar.tsx:85` (used at `frontend/src/components/shell/Sidebar.tsx:85`)
- **Structural:**
  - State value deltas: focusDiff, openedOverlay
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0`
  - `focusDiff` mockup: border-top-color: #cbd5e1 → #0f766e; box-shadow: none → transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 0 0 2px #0f756e66, transparent 0 0 0 0
  - `focusDiff` app: border-top-color: #cbd5e1 → #0f766e; box-shadow: transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0 → transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 0 0 2px #0f756e66, transparent 0 0 0 0; outline-color: #0f172a → #101010; outline-width: 3px → 1px

### d2 dropdown_menu: "Overlay for All published forms" (overlay-trigger)
- **Weight:** 28620 (area 28620 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/components/ui/controls.tsx:104` → app `frontend/src/components/ui/SelectField.tsx:112` (used at `frontend/src/features/admin/overview/OverviewPages.tsx:114`)
- **Structural:**
  - `itemCount`: mockup `3` vs app `2`

### d3 table_header: "Reference" (exact)
- **Weight:** 5412 (area 5412 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/ApplicationsView.tsx:22` → app `frontend/src/components/ui/Table.tsx:62` (used at `frontend/src/features/admin/submissions/AdminSubmissions.tsx:151`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 4 vs app 2

### d4 table_header: "Premium" (exact)
- **Weight:** 4469 (area 4469 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/ApplicationsView.tsx:22` → app `frontend/src/components/ui/Table.tsx:62` (used at `frontend/src/features/admin/submissions/AdminSubmissions.tsx:151`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 3 vs app 1

### d5 button: "All (10)" (exact)
- **Weight:** 1764 (area 1764 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/ApplicationsView.tsx:22` → app `frontend/src/components/ui/Tabs.tsx:30` (used at `frontend/src/App.tsx:59`)
- **Content:** count mockup 1 vs app 4

### d6 button: "Export CSV" (exact)
- **Weight:** 0 (area 4824 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/App.tsx:59`)

### d7 input: "Search reference or applicant..." (exact)
- **Weight:** 0 (area 9216 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/ApplicationsView.tsx:22` → app `frontend/src/App.tsx:59` (used at `frontend/src/App.tsx:59`)