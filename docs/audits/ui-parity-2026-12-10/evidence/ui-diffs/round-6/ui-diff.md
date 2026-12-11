# UI Parity Diff

- **Mockup:** http://127.0.0.1:3000/?uig_nav=admin_analytics
- **App:** http://127.0.0.1:5202/admin/analytics
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 15 | **Extra in App:** 14 | **Deltas:** 8 (structural 5, content 2) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **card_surface: "Portfolio quote volume Submitted quote value versus approved"** weight 1121802 (area 373934 × factor 3): boxShadowNorm, paddingTop, paddingRight
2. **card_surface: "Underwriting mix Hover a segment to inspect share 83% Approv"** weight 541926 (area 180642 × factor 3): boxShadowNorm, paddingTop, paddingRight
3. **card_surface: "Queue awaiting review Click any item to open the underwritin"** weight 213172 (area 213172 × factor 1): boxShadowNorm
4. **card_surface: "Written premium €4,341.75 €2,611.75 bound Under review 4 Awa"** weight 136640 (area 136640 × factor 1): borderRadiusNorm
5. **badge_pill: "uig_8de337a9"** weight 5526 (area 1842 × factor 3): transitionDuration, transitionTimingFunction, content:count
6. **badge_pill: "uig_acbb54e9"** weight 1842 (area 1842 × factor 1): content:count
7. **heading: "Portfolio quote volume"** weight 0 (area 9520 × factor 0): 
8. **small_surface: "14D 30D All"** weight 0 (area 4736 × factor 0): 

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

### transition (1 element)
- "uig_8de337a9" (badge_pill): mockup `300ms cubic-bezier(0.4, 0, 0.2, 1)` vs app `0ms` at `../Refactor insurance/src/views/AnalyticsView.tsx:127`

## Apply list
Top 10 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Portfolio quote volume Submitted quote value versus approved | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005 | shadow-none |
| Portfolio quote volume Submitted quote value versus approved | padding-top | 24px | 0px | pt-[24px] |
| Portfolio quote volume Submitted quote value versus approved | padding-right | 24px | 0px | pr-[24px] |
| Underwriting mix Hover a segment to inspect share 83% Approv → Underwriting mix Hover a segment to inspect share 63% Approv | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005 | shadow-none |
| Underwriting mix Hover a segment to inspect share 83% Approv → Underwriting mix Hover a segment to inspect share 63% Approv | padding-top | 24px | 0px | pt-[24px] |
| Underwriting mix Hover a segment to inspect share 83% Approv → Underwriting mix Hover a segment to inspect share 63% Approv | padding-right | 24px | 0px | pr-[24px] |
| Queue awaiting review Click any item to open the underwritin | box-shadow | none | transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005 | shadow-none |
| Written premium €4,341.75 €2,611.75 bound Under review 4 Awa → Written premium €6,181.00 €2,611.75 bound Under review 4 Awa | border-radius | 14px | 10px | rounded-[14px] |
| uig_8de337a9 → uig_03d01804 | transition-duration | 300ms | 0ms | — |
| uig_8de337a9 → uig_03d01804 | transition-timing-function | cubic-bezier(0.4, 0, 0.2, 1) | ease | — |

## Ranked Deltas

### d1 card_surface: "Portfolio quote volume Submitted quote value versus approved" (scored(0.65))
- **Weight:** 1121802 (area 373934 × factor 3)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`

### d2 card_surface: "Underwriting mix Hover a segment to inspect share 83% Approv" (scored(0.65))
- **Weight:** 541926 (area 180642 × factor 3)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005`
  - `paddingTop`: mockup `24px` vs app `0px`
  - `paddingRight`: mockup `24px` vs app `0px`

### d3 card_surface: "Queue awaiting review Click any item to open the underwritin" (scored(0.72))
- **Weight:** 213172 (area 213172 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/App.tsx:46` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `boxShadowNorm`: mockup `none` vs app `transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, transparent 0 0 0 0, 0 1px 2px #20202008, 0 1px 1px #00000005`

### d4 card_surface: "Written premium €4,341.75 €2,611.75 bound Under review 4 Awa" (scored(0.62))
- **Weight:** 136640 (area 136640 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/KpiStrip.tsx:40` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `borderRadiusNorm`: mockup `14px` vs app `10px`

### d5 badge_pill: "uig_8de337a9" (exact)
- **Weight:** 5526 (area 1842 × factor 3)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Structural:**
  - `transitionDuration`: mockup `300ms` vs app `0ms`
  - `transitionTimingFunction`: mockup `cubic-bezier(0.4, 0, 0.2, 1)` vs app `ease`
- **Content:** count mockup 2 vs app 1

### d6 badge_pill: "uig_acbb54e9" (exact)
- **Weight:** 1842 (area 1842 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)
- **Content:** count mockup 2 vs app 1

### d7 heading: "Portfolio quote volume" (exact)
- **Weight:** 0 (area 9520 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/Card.tsx:16` (used at `frontend/src/App.tsx:46`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)

### d8 small_surface: "14D 30D All" (scored(0.75))
- **Weight:** 0 (area 4736 × factor 0)
- **Sources:** mockup `../Refactor insurance/src/views/AnalyticsView.tsx:127` → app `frontend/src/components/ui/Tabs.tsx:10` (used at `frontend/src/features/admin/formBuilder/FormBuilderPage.tsx:912`)
- **States:** not compared (one side was not probed: hover, focus and expanded are unknown)