# Frontend

last_verified: 2026-12-02
verified_by: npx playwright test -> 9 passed (x2, Stage A P0); npm run build -> exit 0; npm run typecheck -> exit 0; node scripts/check-copy.mjs -> missing: 0

- Location: `frontend/`. Versions are pinned in `frontend/package.json` (exact). Do not add `--legacy-peer-deps`.
- Dev port 5173 (strictPort). API and media are proxied to the backend on 8100 (`vite.config.ts`).
- Routes (react-router): `/login`, `/register` (public); `/` (own submissions), `/submissions/new`, `/submissions/:id` (behind RequireAuth, `features/portal/PortalShell.tsx`). Redirects keep `?next=` and only follow same-site paths.
- Auth: `features/auth/AuthProvider.tsx` reads `GET /api/auth/me`. Session is a server cookie. `lib/api.ts` fetches `/api/auth/csrf` once and echoes `csrftoken` in `X-CSRFToken` on writes. No token is held in JavaScript.
- Server state: TanStack Query. Keys in `lib/queryKeys.ts`. Quote is debounced by `QUOTE_DEBOUNCE_MS` in `lib/config.ts`.
- Dynamic form: `features/portal/DynamicFormGenerator.tsx`. react-hook-form with a zod resolver built from the published fields. Price is never computed here; `/api/quote` is the only source. Submit sends `schema_version_id`; a 409 shows the stale message and refetches the schema.
- Selects: Radix Select (`components/ui/SelectField.tsx`). No native `<select>`. The import is aliased `SelectPrimitive` so the gate reads it as a component, not a native select.
- Types: `src/types/api.d.ts` is generated: `npm run gen:api` (reads `openapi.json`, written by `manage.py export_openapi`). Never hand-edit.
- Tokens: one layer, `src/styles/tokens.css`, imported once in main.tsx. Phase 5 added `feedback-error`, `feedback-error-subtle`, `border-strong`. Features use token classes only.
- Copy: Albanian catalogue in `lib/messages.ts`, aligned to the mockup catalogue in Stage A P0 (`SETUP/ui-refactor/03-screen-specs.md` section 4; em dash becomes colon). `scripts/check-copy.mjs` gates it (`missing: 0`). `auth.required` is a function taking the field label.
- e2e: `npx playwright test` from `frontend/`. Starts the backend on 8100 against `backend/e2e.sqlite3` (recreated each run) and Vite on 5173. Uses the Chrome channel. Asserted literals match the catalogue.
- Open: kit render gates not run (static HTML only; the SPA is client-rendered). Contrast and states UNMEASURED. 401 on submit does not redirect to login. Breakdown labels are English from the backend.
