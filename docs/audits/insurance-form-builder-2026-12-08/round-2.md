# Form designer v2: round 2 evidence

Date: 2026-12-09. Scope: batches 1 to 5 of `docs/form-builder-v2-plan.md`. Nothing is committed.
Evidence screenshots: `evidence/round2/`. The gates are in `frontend/e2e/forms-gates.spec.ts` and run with the forms suite (`npx playwright test -c playwright.forms.config.ts`); set `GATE_EVIDENCE=<dir>` to also write the screenshots.

## Result on the final code

| Check | Result |
|---|---|
| Unit tests (vitest) | 49/49, 5 files |
| `tsc --noEmit` | clean |
| Build | ok |
| Forms browser suite, including 4 render gates | 20/20 |
| Default browser suite | 16/16 |

Two intermediate forms runs failed because the Vite dev server on 5183 exited mid-run (no error logged, free memory was about 2 GB at the time). The next run, and the final run, passed in full. The cause is not established; treat it as a flaky environment until it recurs.

## What the render gates measured

All on a seeded form with a two-field row, a select with options and a long label. Light and dark themes, 1280px unless stated.

| Gate | Method | Result |
|---|---|---|
| axe, WCAG 2.0 A/AA, 2.1 A/AA, 2.2 AA tags (includes target size 24px) | axe-core on 7 surfaces: builder with inspector, add-field dialog, card menu, form settings, publish confirm, retire confirm, preview | 0 violations after the fixes below |
| Contrast in hover and keyboard focus | axe `color-contrast` on each enabled control while hovered, then while focused: 93 controls per theme (51 builder, 11 add dialog, 12 settings, 2 publish, 2 retire, 15 preview) | 0 violations, light and dark |
| Focus indicator present | outline or ring computed on every focused control above | 0 missing |
| Reflow at 280px | no sideways page scroll, no control outside the viewport unless inside its own scroller, same 7 surfaces plus the archived form view; archived view also at 1280px | 0 findings; axe also clean at 280px |
| Dialog focus trap, Escape, focus return | 25 Tab and 25 Shift+Tab presses inside add dialog, form settings, publish confirm, retire confirm and the phone field sheet | stays inside, Escape closes, focus returns to the trigger |
| Focus not obscured (2.4.11) | Shift+Tab backwards from the end of the page, 40 stops; each focused control must be on top at its centre | 0 hidden |

## Findings fixed in batch 5

1. Modal dropdown menus set `aria-hidden` over a page that still holds focusable controls (axe `aria-hidden-focus`, serious). `components/ui/Menu.tsx` is now non-modal.
2. The language button showed "EN" or "SQ" but was named "Kalo në anglisht" (axe `label-content-name-mismatch`, WCAG 2.5.3). Its name now starts with the visible code. `components/shell/TopBar.tsx`.
3. At 280px the top bar left only a stray "/" where the breadcrumb was. The breadcrumb is now hidden below 22rem. Same file. Found by looking at the screenshot, not by a gate.

## Not measured

- Contrast of hover and focus states inside the card menu (axe scans it at rest only).
- Focus ring contrast ratio against its background (presence only).
- Screen reader behaviour, 400% zoom, text spacing, forced colors, reduced motion, RTL.
- Visual regression and the adversarial design critic (`/critique`).
- Keyboard drag (the Add, Join, Split and Move buttons are the keyboard path, by decision).
- Other admin pages in English (the Albanian marker scan covers the builder surfaces only).

## Screenshots viewed

Phone toolbar at 360px, builder at 280px (final run, the stray "/" is gone), archived form at 1280px, dark preview with the "Client view (Albanian)" label. The other screenshots were produced and pass the gates but were not looked at.

## Open items

- Archived form banner uses the red alert style for an informational state. Not changed.
- Axe ran on the builder only, not on the catalogue, portal or other admin pages.
