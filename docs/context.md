# App: context router

Read this first. Then open only the one topic file that matches your task.

| Open when | File |
|---|---|
| Any backend work | context/10-backend.md |
| Pricing or schema work | context/10-backend.md, then HANDOVER §9 |
| Any frontend work | context/20-frontend.md |
| Touching any UI | context/30-design.md (anti-slop list is mandatory) |
| Dev server, env, deploy | context/40-devops.md |
| Something broke oddly | context/50-gotchas.md |
| Why a decision was made | context/00-decisions.md |
| What is happening right now | NOTES.md (ephemeral) |

Code facts are not stored here.

## Index & search routing (read this before searching)
- **Mockup reference (`../veridian-cover/`)**: Indexed by Graphify at `../graphify-out/` (`.graphify_root` points to `veridian-cover`). From `Insurance_App/`, run `graphify query "<topic>" --budget 2000` or `graphify explain "<Symbol>"`. Never query Graphify expecting `insurance/` app symbols.
- **App source (`insurance/`)**: Not indexed by Graphify. Use `trace-mcp` (`get_symbol` / caller impact) or targeted `rg` + bounded `read_file` calls, starting with `context/10-backend.md` or `context/20-frontend.md`.

last_verified: 2026-12-05
verified_by: backend pytest -> 171 passed, 12 warnings; ruff/mypy/migration drift clean; frontend tsc/build clean; forms-workspace harness -> 76/76 checks; Playwright forms-workspace -> 13 passed (clean exit); default Playwright -> 9/9 passed. Docker/PostgreSQL/TLS/Linux PDF NOT RUN.
