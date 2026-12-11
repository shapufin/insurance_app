# App: Design System

Source: `frontend/src/styles/tokens.css` (and self-hosted fonts in `frontend/src/styles/fonts.css`), aligned with the Veritas Cover mockup. Change token values in `tokens.css` only.

## Colour (semantic)

| Token | Light | Dark | Use |
|---|---|---|---|
| surface-page | #F8FAFC | #0B1117 | Page background |
| surface | #FFFFFF | #111827 | Cards, panels |
| surface-subtle | #F1F5F9 | #1E293B | Quiet fills |
| text-primary | #0F172A | #F1F5F9 | Body and headings |
| text-secondary | #475569 | #94A3B8 | Supporting text |
| border | #E2E8F0 | #1F2937 | Hairlines |
| action-primary | #0F766E | #14B8A6 | Primary accent (default; configurable in SiteSettings) |
| action-primary-hover | #0D5E58 | #2DD4BF | Hover of primary accent |
| action-primary-text | #FFFFFF | #042F2E | Text on primary accent |
| focus-ring | #0F766E | #14B8A6 | Focus outline |

Rules: neutrals carry the weight; `SiteSettings.brand_accent` supports four curated light-mode swatches (`#0F766E`, `#047857`, `#1E3A5F`, `#3730A3`); status uses a Lucide icon plus text (`feedback-success`, `feedback-warning`, `feedback-error`), never colour alone. Destructive actions use `feedback-destructive`.

## Typography

- Body: `Public Sans`. Display: `Plus Jakarta Sans`. Numerals and references: `JetBrains Mono` (self-hosted in `frontend/public/fonts/`).
- Operational page titles (`PageHeader`) use `1.5rem` (`24px`, `--type-display`); body copy is `0.875rem`/`1rem`.

## Radius

- sm `0.375rem`, md `0.5rem`, lg `0.625rem`, xl `0.875rem` (14px cards and KPI strip), pill `9999px`.

## Motion and spacing

- Spacing base `0.25rem` (`4px`) from Tailwind. Standard transitions use `150ms` (`cubic-bezier(0.4, 0, 0.2, 1)`), micro `100ms`, and page transitions `160ms`. Respect `prefers-reduced-motion`.
- Table body cells use `--table-cell-padding-y` (`13px`) and headers use `12px` vertical padding.

## Anti-patterns (review rejects these)

- Hardcoded hex, px or ms in a feature file.
- A native select (`<select>`).
- A coloured border on one side only.
- Em or en dashes or emoji in product copy (`node scripts/check-copy.mjs`).
- `#000` on `#FFFFFF`.

## Open items

- Night theme form-builder checkbox fill under blue/violet form-design overrides remains below 3:1 and Radix select popovers use default surface tokens (tracked in audit backlog).
- Docker/PostgreSQL production checks and WeasyPrint Linux PDF rendering are deferred until production deployment.
