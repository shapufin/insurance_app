# Frontend

last_verified: 2026-12-02
verified_by: npx playwright test -> 3 passed (23.6s); npm run build -> exit 0; npx tsc --noEmit -> exit 0; gen:api hash unchanged (see SETUP/phase-5.md Results)

- Location: `frontend/`. Versions are pinned in `frontend/package.json` (exact). Do not add `--legacy-peer-deps`.
- Dev port 5173 (strictPort). API and media are proxied to the backend on 8100 (`vite.config.ts`).
- Routes (react-router): `/login`, `/register` (public); `/` (own submissions), `/submissions/new`, `/submissions/:id` (behind RequireAuth, `features/portal/PortalShell.tsx`). Redirects keep `?next=` and only follow same-site paths.
- Auth: `features/auth/AuthProvider.tsx` reads `GET /api/auth/me`. Session is a server cookie. `lib/api.ts` fetches `/api/auth/csrf` once and echoes `csrftoken` in `X-CSRFToken` on writes. No token is held in JavaScript.
- Server state: TanStack Query. Keys in `lib/queryKeys.ts`. Quote is debounced by `QUOTE_DEBOUNCE_MS` in `lib/config.ts`.
- Dynamic form: `features/portal/DynamicFormGenerator.tsx`. react-hook-form with a zod resolver built from the published fields. Price is never computed here; `/api/quote` is the only source. Submit sends `schema_version_id`; a 409 shows the stale message and refetches the schema.
- Selects: Radix Select (`components/ui/SelectField.tsx`). No native `<select>`. The import is aliased `SelectPrimitive` so the gate reads it as a component, not a native select.
- Types: `src/types/api.d.ts` is generated: `npm run gen:api` (reads `openapi.json`, written by `manage.py export_openapi`). Never hand-edit.
- Tokens: one layer, `src/styles/tokens.css`, imported once in main.tsx. Phase 5 added `feedback-error`, `feedback-error-subtle`, `border-strong`. Features use token classes only.
- Copy: Albanian catalogue in `lib/messages.ts`. FLAG: written for Phase 5, not extracted from the mockup (read denied). Reconcile with `veridian-cover/src/lib/i18n.tsx` once allowed (review O17).
- e2e: `npx playwright test` from `frontend/`. Starts the backend on 8100 against `backend/e2e.sqlite3` (recreated each run) and Vite on 5173. Uses the Chrome channel.
- Open: kit render gates not run (static HTML only; the SPA is client-rendered). Contrast and states UNMEASURED. 401 on submit does not redirect to login. Breakdown labels are English from the backend.
