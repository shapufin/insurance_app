# Frontend

last_verified: 2026-12-02
verified_by: npx playwright test -> 9 passed (x2, Stage A P1); npm run build -> exit 0; npm run typecheck -> exit 0; node scripts/check-copy.mjs -> missing: 0; validate_theme_refs.py -> OK (109 tokens)

- Location: `frontend/`. Versions are pinned in `frontend/package.json` (exact). Do not add `--legacy-peer-deps`.
- Dev port 5173 (strictPort). API and media are proxied to the backend on 8100 (`vite.config.ts`).
- Routes (react-router): `/login`, `/register` (public); `/` (own submissions), `/submissions/new`, `/submissions/:id` (behind RequireAuth, `features/portal/PortalShell.tsx`). Redirects keep `?next=` and only follow same-site paths.
- Auth: `features/auth/AuthProvider.tsx` reads `GET /api/auth/me`. Session is a server cookie. `lib/api.ts` fetches `/api/auth/csrf` once and echoes `csrftoken` in `X-CSRFToken` on writes. No token is held in JavaScript.
- Server state: TanStack Query. Keys in `lib/queryKeys.ts`. Quote is debounced by `QUOTE_DEBOUNCE_MS` in `lib/config.ts`.
- Dynamic form: `features/portal/DynamicFormGenerator.tsx`. react-hook-form with a zod resolver built from the published fields. Price is never computed here; `/api/quote` is the only source. Submit sends `schema_version_id`; a 409 shows the stale message and refetches the schema.
- Selects: Radix Select (`components/ui/SelectField.tsx`). No native `<select>`. The import is aliased `SelectPrimitive` so the gate reads it as a component, not a native select.
- Types: `src/types/api.d.ts` is generated: `npm run gen:api` (reads `openapi.json`, written by `manage.py export_openapi`). Never hand-edit.
- Tokens: one layer, `src/styles/tokens.css`, imported once in main.tsx after `src/styles/fonts.css`. Phase 5 added `feedback-error`, `feedback-error-subtle`, `border-strong`; Stage A P1 added the `01-design-system.md` "(add)" set (surface-inset, text-muted, border-hover, control-track, action-primary-tint, focus-ring-halo, feedback-error-border/success/warning, surface-scrim, radius-sm/pill, btn/tab shadows, motion-micro/page/ease-out, control-height-md/sm, `--chart-*` aliases), all mapped into `@theme inline`. `h1`-`h4` use the display stack with -0.025em tracking and balanced wrap. Root stays 16px on purpose (mockup 15px = 6.25% larger rem). Features use token classes only; no `dark:` utilities.
- Fonts: self-hosted in `public/fonts/` (DM Sans, Plus Jakarta Sans, JetBrains Mono; latin range covers ë/ç; italic DM Sans not shipped). `@font-face` blocks live in `src/styles/fonts.css`.
- Theme: `src/lib/theme.ts` (`getInitialTheme`/`applyTheme`/`useTheme`), localStorage `vc_theme`, `data-theme` on `<html>`, applied before `createRoot`. Toggle UI lands in P3. Dark contrast caveat: `--text-muted` and light-theme `--feedback-success`/`--feedback-warning` are below AA normal 4.5:1, restricted to non-text/large text (see `NOTES.md` P1).
- Copy: Albanian catalogue in `lib/messages.ts`, aligned to the mockup catalogue in Stage A P0 (`SETUP/ui-refactor/03-screen-specs.md` section 4; em dash becomes colon). `scripts/check-copy.mjs` gates it (`missing: 0`). `auth.required` is a function taking the field label.
- e2e: `npx playwright test` from `frontend/`. Starts the backend on 8100 against `backend/e2e.sqlite3` (recreated each run) and Vite on 5173. Uses the Chrome channel. Asserted literals match the catalogue.
- Open: kit render gates not run (static HTML only; the SPA is client-rendered). Contrast and states UNMEASURED. 401 on submit does not redirect to login. Breakdown labels are English from the backend.
