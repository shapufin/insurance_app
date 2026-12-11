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
- **Production app (`insurance/`)**: Indexed by Graphify at `insurance/graphify-out/` (also check `Refactor insurance/graphify-out/` for the mockup reference). Run `graphify query "<topic>" --budget 2000` or `graphify explain "<Symbol>"` before broad grep/read; never open raw `graph.json` or `GRAPH_REPORT.md`.

last_verified: 2026-12-10
verified_by: backend pytest -> 257 passed (after inline PDF regression test); ruff changed files clean (1 pre-existing I001 in unchanged tests/test_reference_codes.py:1); mypy apps config -> 68 source files clean; makemigrations --check --dry-run -> clean; frontend typecheck/build/vitest (104 passed)/check-copy (missing: 0) -> clean; round-17 visual parity audit (1440px/1280px/280px light & dark). Docker/PostgreSQL/ClamAV/WeasyPrint Linux PDF NOT RUN.
