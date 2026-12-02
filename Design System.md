# Veridian Cover: Design System

Source: the mockup's computed styles, extracted with ui-style-graph (light and dark runs, 2026-12-02). Values live in `frontend/src/styles/tokens.css`. This file explains them. Change values in tokens.css only.

## Colour (semantic)

| Token | Light | Dark | Use |
|---|---|---|---|
| surface-page | #FAFAFA | #0C0C0E | Page background |
| surface | #FFFFFF | #141417 | Cards, panels |
| surface-subtle | #F4F4F5 | #1C1C21 | Quiet fills |
| text-primary | #111113 | #F4F4F5 | Body and headings |
| text-secondary | #52525B | #A1A1AA | Supporting text |
| border | #E4E4E7 | #27272A | Hairlines |
| action-primary | #0F766E | #10B981 | The one accent |
| action-primary-hover | #0D5E58 | #059669 | Hover of the accent |
| action-primary-text | #FFFFFF | #052E16 | Text on the accent |
| focus-ring | #0F766E | #10B981 | Focus outline |

Rules: one accent only; neutrals carry the weight; status uses an icon plus text, never colour alone. Destructive colour (`feedback-destructive`) is a product token derived from feedback-error, not a mockup value; the mockup dissect has no destructive state. Contrast NOT MEASURED.

## Typography

- Display: Plus Jakarta Sans. Body: DM Sans. Numerals and references: JetBrains Mono.
- Heading sizes come from Tailwind's default scale: display at least 2.5x body.

## Radius

- md 0.375rem, lg 0.5rem.

## Motion and spacing

- Spacing base 0.25rem (4px) from Tailwind. Transitions 150ms, cubic-bezier(0.4, 0, 0.2, 1) from the mockup. Respect prefers-reduced-motion.

## Anti-patterns (review rejects these)

- Hardcoded hex, px or ms in a feature file.
- A native select.
- A coloured border on one side only.
- Em or en dashes or emoji in product copy.
- `#000` on `#FFFFFF`.

## Open items

- Destructive token: NOT RUN (not extracted).
- Gate results for states, responsive, contrast: NOT RUN until the kit gates run in a browser (see NOTES.md).
