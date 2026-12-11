# UI Parity Diff

- **Mockup:** http://localhost:3000/?view=refactor-mockup-applications
- **App:** http://127.0.0.1:5203/submissions?seeded-applications=1
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 11 | **Extra in App:** 12 | **Deltas:** 4 (structural 1, content 2) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **table_row: "VC-3A4ECEEE Travel & Medical Shield Under review €454.25 5 D"** weight 136396 (area 68198 × factor 2): fontSize, value:hoverDiff
2. **table_header: "Reference"** weight 6560 (area 6560 × factor 1): content:count
3. **table_header: "Premium"** weight 5002 (area 5002 × factor 1): content:count
4. **table: "Reference Product Status Premium Submitted PDF VC-3A4ECEEE T"** weight 0 (area 181116 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 1 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| VC-3A4ECEEE Travel & Medical Shield Under review €454.25 5 D | font-size | 14px | 16px | text-[14px] |

## Ranked Deltas

### d1 table_row: "VC-3A4ECEEE Travel & Medical Shield Under review €454.25 5 D" (scored(0.64))
- **Weight:** 136396 (area 68198 × factor 2)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:222` → app `frontend/src/components/ui/Table.tsx:46` (used at `frontend/src/App.tsx:24`)
- **Structural:**
  - State value deltas: hoverDiff
  - `fontSize`: mockup `14px` vs app `16px`
  - `hoverDiff` mockup: background-color: transparent → #f0f5fa66
  - `hoverDiff` app: background-color: transparent → #f1f5f9

### d2 table_header: "Reference" (exact)
- **Weight:** 6560 (area 6560 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:222` → app `frontend/src/components/ui/Table.tsx:62` (used at `frontend/src/features/submissions/SubmissionsPages.tsx:31`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 3 vs app 4

### d3 table_header: "Premium" (exact)
- **Weight:** 5002 (area 5002 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:222` → app `frontend/src/components/ui/Table.tsx:62` (used at `frontend/src/features/submissions/SubmissionsPages.tsx:31`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 3 vs app 1

### d4 table: "Reference Product Status Premium Submitted PDF VC-3A4ECEEE T" (exact)
- **Weight:** 0 (area 181116 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/ClientPortalViews.tsx:222` → app `frontend/src/components/ui/Table.tsx:12` (used at `frontend/src/App.tsx:24`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)