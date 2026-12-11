# Insurance_App Full Overhaul: Index

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Rebuild the production frontend (`insurance/frontend`) to the Refactor insurance mockup, on the existing backend (`insurance/backend`), plus new fields, server-side AI summary, and PDF quotes.

**Spec:** `Refactor insurance/docs/insurance-frontend-overhaul-design.md` (Q1 to Q8 locked; Q7 = B, backend schema extended)

**Baseline (2026-12-09, green before any change):** typecheck 0 errors; vitest 49/49; pytest 221 passed.

## Global constraints

- AI key stays on the server (Q3 A). AI summary endpoint is server-only (Q5 A).
- Pricing and PDF totals are server-authoritative (Q2 A, Q6 A).
- UI roles mirror backend roles; UI only hides what the server refuses (Q4 A).
- Zero emoji, no em dashes or en dashes in any file (project CLAUDE.md gate).
- Admin stage ships first; portal stage second (Q1 A).

## Stages

| Plan | Scope | Depends on |
|---|---|---|
| 01-admin-stage | Backend field types, AI summary, PDF quote; admin screens restyled to mockup | Baseline |
| 02-portal-stage | Client portal screens restyled; new submission uses new fields and PDF | 01 backend tasks |
| 03-final-review | Full gates on dev :5173 and preview; Opus 5.5 final review | 01, 02 |

## Execution routing

- Mechanical work (file moves, restyles, test scaffolding): SWE-2 Flash Medium subagent.
- Logic work (schema, endpoints, form designer): DeepSeek V4.1 Flash Free subagent.
- Subagent error: do the task in the main chat.
- Review after each stage: Opus 5.5 only, on the finished stage diff.

## Verification gates per task

- Frontend: `npm run typecheck`, `npx vitest run`, Playwright e2e for the touched screen.
- Backend: `pytest -q` for the touched app.
- Dev is open for change; keep tests green at every task boundary.
