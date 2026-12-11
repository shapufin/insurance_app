# UI Parity Diff

- **Mockup:** http://127.0.0.1:5203/?uig=admin_emails
- **App:** http://127.0.0.1:5200/admin/emails
- **Missing Keyframes:** `swipe-out-left`, `swipe-out-right`, `swipe-out-up`, `swipe-out-down`, `sonner-fade-in`, `sonner-fade-out`, `sonner-spin`
- **Missing in App:** 21 | **Extra in App:** 24 | **Deltas:** 1 (structural 1, content 0) | **Overlay pairs:** 0
- **Weight:** max(visible mockup area, visible app area) × min(differing props, 4); a missing state counts as 4. Hover, focus and expanded states are compared as values.

## Top 25 Visible Deltas
1. **button: "Save template"** weight 5400 (area 5400 × factor 1): paddingTop

## Modern touches (mockup has, app lacks)
Matched elements only. Ranked by elements affected. Values are the mockup's and the app's on the same element.

_None: no matched element has a visual touch the app lacks._

## Apply list
Top 1 paired style deltas by weight. The suggested class targets the mockup value.

| element | property | mockup | app | suggested Tailwind class |
|---|---|---|---|---|
| Save template | padding-top | 8px | 0px | pt-[8px] |

## Ranked Deltas

### d1 button: "Save template" (exact)
- **Weight:** 5400 (area 5400 × factor 1)
- **Sources:** mockup `../Refactor insurance/src/components/ui/button.tsx:39` → app `frontend/src/components/ui/Button.tsx:38` (used at `frontend/src/components/shell/Sidebar.tsx:85`)
- **Structural:**
  - `paddingTop`: mockup `8px` vs app `0px`