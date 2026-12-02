# Design

last_verified: 2026-12-02 (tsc --noEmit clean; check_no_emoji, lint_hardcodes, lint_native_select OK on frontend/src; browser checks at 1280 px on login, portal list, admin dashboard, analytics, users, settings; 375 px checked on login only; admin 375 px NOT RUN)
verified_by: Phase 6 partial. `npx playwright test` 8 passed (admin builder, table states, deep link, 360 px overflow 0, light and dark screenshots of builder and table). lint_hardcodes, lint_native_select, check_no_emoji exit OK; typecheck and build exit 0. Kit render gates: NOT RUN for the SPA (see SETUP/phase-6.md). ui-style-graph dissect of 7 mockup admin screens and 8 app admin routes done; label diff paired 0 elements (copy differs), role-based style table compared; no app values changed.

- Source of values: `frontend/src/styles/tokens.css`, explained in `insurance/Design System.md`. Values were extracted from the mockup, not guessed.
- Token by intent: destructive actions use `Button variant="destructive"` (token `feedback-destructive`, light #B42318, dark #F97066) everywhere, including the confirm dialog. The value is a product token derived from feedback-error, NOT extracted from the mockup (the mockup dissect has no destructive state). Contrast: NOT MEASURED.
- Eight states on every interactive element: default, hover, focus, active, disabled, loading, error, selected.
- One thing leads; display type at least 2.5x body.
- Mobile first: base styles are the phone layout; min-width layers up.
- No native select (use the Listbox or Combobox pattern). No one-sided coloured borders.
- Zero emoji, zero em or en dashes in product copy. Icons: lucide, inline SVG, currentColor.
- Anti-slop list (mandatory before any markup): equal card grids, all-centred layouts, pure black on white, a shadow on every box, more than one accent, em dashes, filler words.
- One accent only (taken from the mockup). Neutrals carry the weight.
- Before UI is called done, run the kit gates with DS_REQUIRE_BROWSER=1: verify_states, verify_responsive, verify_mobile_first, accuracy_report.
- Phase 5 tokens added: feedback-error, feedback-error-subtle, border-strong (light and dark). Contrast of these pairs is NOT MEASURED yet.
- Portal screens: one lead heading per screen, one primary action, quote card as the second region. Empty state has a CTA.
- Shared primitives (2026-12-02 redesign): `components/ui/` has Button (4 variants, 8 states, loading spinner), TextField, PageHeader (display title, optional id), Card (hairline + shadow-card, footer at bottom), EmptyState (icon, title, body, one action), BrandMark, Alert. Shells: sticky header, selected nav item = surface-subtle fill + full hairline, never an underline bar.
- Page title: PageHeader, text-4xl on mobile and text-5xl from sm (3x body). Use it on every new screen; do not re-type the h1 class.
- Admin tables: sticky header, row hover on a token, row dividers only (no zebra, no gridlines), inside a bordered card that scrolls within itself.
- Money totals are summed in integer cents, never as floats.
- Radius: only `rounded-md` (controls) and `rounded-lg` (cards, tables, panels). No `rounded-xl`: it is not a token.
- Motion: `duration-fast` (150 ms) and `ease-standard` (cubic-bezier 0.4, 0, 0.2, 1) from tokens.css. Never `duration-150`/`ease-out` by name. Every transition sets `motion-reduce:transition-none`.
- Lead number: each admin screen has one large figure (`font-display text-6xl tabular-nums leading-none`) in a Card spanning two columns, with a `text-3xl` sibling. The lead figure is the first thing read.
- Status chip: `h-6` with a full hairline, a lucide icon and a word. Errors use `feedback-error` tokens. There is no success colour.
- Settings: grouped into three Cards (identity, portal copy, contact and reference), two-column fields from sm.
- Ops screens (Users, Logs, Settings) and Analytics restyled 2026-12-02 (lead number, PageHeader, Card, EmptyState). Emails and submission detail: see NOTES.md for the status of that change.
- Form builder is three panes plus a fixed publish bar; the publish bar opens a confirmation that names each change. Theme switch in tests is `document.documentElement.dataset.theme`, not prefers-color-scheme.

