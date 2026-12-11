# Design

last_verified: 2026-12-10 (typecheck, vitest 104, pytest 257, check-copy 0, and round-17 visual parity sweep across 12 routes at 1440px/1280px/280px light & dark)
verified_by: UI parity rounds 5-17 (`docs/audits/ui-parity-2026-12-10/round-3.md` and `evidence/screens/round-17-audit/`). Production Docker/PostgreSQL/WeasyPrint checks remain deferred.

- Source of values: `frontend/src/styles/tokens.css`, summarized in `insurance/Design System.md`.
- Token by intent: destructive actions use `Button variant="destructive"` (token `feedback-destructive`, light `#B91C1C`, dark `#DC2626`) everywhere, including confirm dialogs.
- Eight states on every interactive element: default, hover, focus, active, disabled, loading, error, selected.
- Fonts: self-hosted `Public Sans` (body), `Plus Jakarta Sans` (display), and `JetBrains Mono` (figures/codes) in `frontend/public/fonts/` via `src/styles/fonts.css`.
- Mobile first: base styles target narrow viewports (280px verified zero overflow); `lg:` layers desktop sidebar (`256px`).
- No native `<select>` (Radix `SelectField` everywhere). No one-sided coloured borders.
- Zero emoji, zero em or en dashes in product copy (`node scripts/check-copy.mjs` -> `missing: 0`). Icons: Lucide SVG.
- Anti-slop list: equal card grids, pure `#000` on `#FFFFFF`, shadow on every box, uncalibrated colours, em dashes, filler words.
- Accent & feedback: default `#0F766E` (`#14B8A6` dark), overridable via `SiteSettings.brand_accent` swatches (`#0F766E`, `#047857`, `#1E3A5F`, `#3730A3`); status indicators use `StatusChip` (`feedback-success`, `feedback-warning`, `feedback-error`) + icon + text.
- Page title: `PageHeader` uses `text-2xl` (`24px` / `--type-display`) with optional action buttons; no oversized `3x` operational titles.
- Radius: `rounded-md`/`rounded-lg` for controls/overlays, `rounded-xl` (`0.875rem` / `14px`) for primary cards and `KpiStrip`.
- Motion: `--motion-micro` (`100ms`), `--motion-fast` (`150ms`), `--motion-page` (`160ms`), respecting `motion-reduce:transition-none`.
- Overview & tables: admin Analytics pairs a 4-cell `KpiStrip` (written premium sparkline, under review, approval rate, registered users), dual-series `AreaChart`, `DonutChart`, review queue, and recent email deliveries. Tables use `Table` inside bordered cards with right-aligned numeric columns and empty states.
- Review drawer: right `Dialog`/`Sheet` (`sm:max-w-3xl`) with `Submission & decision` and `Live PDF quote preview` tabs plus `Print / Save PDF`.
- Settings & Form builder: `SettingsPage` pairs identity/branding/currency/SMTP/backup cards with a sticky 3-tab live preview card; `FormBuilderPage` hides the left desktop sidebar in favor of a focused `40px` bar and 3-pane workspace (palette, canvas, inspector). Theme toggles write `document.documentElement.dataset.theme` (`vc_theme`).

