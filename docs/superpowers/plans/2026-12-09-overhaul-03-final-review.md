# Final Review and Gates Plan

> **For agentic workers:** Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Prove the whole overhaul on dev and production builds, then get an Opus 5.5 review before merge.

**Files:** none created; runs existing gates across `frontend/` and `backend/`.

**Review focus:** (1) production build serves the new screens, not the old ones; (2) backend migrations apply cleanly on a fresh database; (3) the e2e suites do not share the port 8100 at the same time (run them one after another); (4) no emoji or dash characters in changed files; (5) the AI key is absent from the built frontend bundle.

**Steps:**

- [ ] **Task 1: Full frontend gate.** Run `npm run typecheck`, `npx vitest run`, `npm run build`. Expected: 0 errors, all tests pass, build succeeds.
- [ ] **Task 2: Full backend gate.** Run `pytest -q` and a fresh-database migrate. Expected: all tests pass; migrate applies.
- [ ] **Task 3: E2E on both servers.** Run the Playwright suites one at a time, dev :5173 then preview. Expected: counts recorded; no orphan listeners left.
- [ ] **Task 4: Bundle check.** Search the built `dist/` for the AI key name and for any non-ASCII dash. Expected: no matches.
- [ ] **Task 5: Opus 5.5 review.** Send the stage diffs to Opus 5.5 for review only. Fix blocking findings with SWE-2 or DeepSeek, then re-review. Expected: zero blocking findings.
- [ ] **Task 6: Report.** Write the final gate counts and any NOT RUN items to `docs/superpowers/plans/2026-12-09-overhaul-report.md`.
