# Veridian Cover Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Replace the plain stacked-form look of the app with a composed, calm, product-grade layout that matches the mockup's palette, type pairing and density, without changing API, routes or data.

**Architecture:** One token layer (`src/styles/tokens.css`) feeds shared primitives in `src/components/ui/`. Shells and auth screens compose those primitives. No feature file hardcodes colour, px or ms.

**Tech Stack:** React 19, Tailwind v4 (`@theme inline`), lucide-react, react-hook-form + zod, Vite 8.

**Spec:** `insurance/Design System.md` (mockup tokens, light and dark) and `insurance/CLAUDE.md` (gates).

## Global Constraints

- Presentation only: no changes to API calls, routes, form schemas or data shapes.
- No emoji, no em or en dashes in any file or copy.
- No native `<select>`; no one-sided coloured borders.
- Colour, radius and shadow come from tokens only (`lint_hardcodes` clean).
- Mobile first: no horizontal scroll at 375 px; tables scroll in their own region.
- All copy stays Albanian (sq), taken from `lib/messages.ts`.

## Review Focus

1. Destructive action shows `destructive` token, never the accent (Design System open item).
2. Dark mode: every new surface reads from CSS variables, not `dark:` classes.
3. Keyboard: focus ring visible on every nav link, button and field.
4. Long email in header wraps without pushing the page wider than 375 px.
5. Loading button keeps full strength and swaps label for spinner (not disabled dimming).

## Tasks

### Task 1: Tokens
**Files:** Modify `frontend/src/styles/tokens.css`
- Add `--feedback-destructive` (+ `-hover`, `-active`), `--action-primary-active`, `--action-destructive-text`, `--surface-raised`, `--elev-card`, `--elev-pop`, `--control-height` (44 px), `--focus-ring-width` (2 px).
- Light values in `:root`, dark values in `[data-theme="dark"]`. `surface-raised` = a step above `surface` (dark only).
- Expose in `@theme inline` under distinct names (`--shadow-card: var(--elev-card)`), never a self-reference.
- `validate_contrast` on destructive text and primary text, light and dark.

### Task 1b: Nav selection without a one-sided border
- Active nav item: `bg-surface-subtle` plus a full hairline `border border-border`. No underline bar.

### Task 2: Primitives
**Files:** Modify `components/ui/Button.tsx`, `components/ui/TextField.tsx`; Create `components/ui/PageHeader.tsx`, `components/ui/Card.tsx`, `components/ui/EmptyState.tsx`
- Button variants: `primary`, `secondary`, `ghost`, `destructive`. Eight states each (hover, focus-visible, active, disabled, loading with spinner and `aria-busy`).
- TextField: label above, 44 px field, hint and error as text with icon; error sets `aria-invalid`.
- PageHeader: `title`, `description?`, `actions?`. One display-size heading (at least 2.5x body).
- Card: surface, hairline border, `shadow-card`, optional `footer` slot.
- EmptyState: icon, title, one sentence, primary action. Owns its box, centred.
- Test: `npm run typecheck` after each file.

### Task 3: Shells
**Files:** Modify `features/admin/AdminShell.tsx`, `features/portal/PortalShell.tsx`
- Sticky header with a brand mark (lucide icon in an accent square plus app name).
- Nav: active item shows a 2 px accent underline, not a background fill.
- User chip shows the email with `break-all` and a logout ghost button.
- Main column uses the same gutter as PageHeader.

### Task 4: Auth screens
**Files:** Modify `features/auth/AuthScreens.tsx`
- Two-column at 1024 px and up: brand panel (name, one line of value copy) and a Card with the form.
- Below 1024 px: single Card, brand mark above it.
- Login and register share one layout component.
- Keep the 401 path and the `next` redirect unchanged.

### Task 5: Verify
- [ ] `npm run typecheck` in `insurance/frontend`: paste last 50 lines.
- [ ] `npm run build`: paste last 50 lines.
- [ ] Browser at 1440 and 375 px: login, register, portal list, admin dashboard. Screenshot each, light and dark.
- [ ] Console: zero errors on each page.
- [ ] Overflow: `document.documentElement.scrollWidth` equals `innerWidth` at 375 px.
- [ ] Gates: `lint_hardcodes`, `check_no_emoji`, `lint_native_select`, `validate_contrast`, `slop_tells` (where Node and Chrome run). Any gate not run: `NOT RUN: <gate> - <reason>`.
- [ ] Dark mode: `[data-theme="dark"]` set by the existing theme toggle; verify both.
- [ ] Fonts: confirm DM Sans, Plus Jakarta Sans load (network 200) or record fallback.

## Out of scope

- Mockup repair (its AuthScreen crashes on a missing `site_tagline` key; mockup is read-only).
- Phase 6 review items and admin data screens beyond their shell.
