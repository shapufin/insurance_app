# Veridian Cover: context router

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

Code facts are not stored here. Use `graphify query`, `graphify explain` (mockup) or trace `get_symbol` (this repo).

last_verified: 2026-12-02
verified_by: manage.py check --deploy (prod, dummy env) -> System check identified no issues; pytest -> 2 passed
