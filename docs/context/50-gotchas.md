# Gotchas (append-only; symptom first)

last_verified: 2026-12-02
verified_by: SETUP/phase-0.md step 11 review; entries are dated

- 2026-12-02 npm install fails with a gyp error on the mockup copy: better-sqlite3 needs Visual Studio C++ tools. Fix: npm install --legacy-peer-deps --ignore-scripts in the scratch copy only.
- 2026-12-02 npx playwright cannot launch the bundled Chromium here. The installed Chrome channel works (dissect script patched in the scratch copy to channel chrome).
- 2026-12-02 The default py on this machine can be 3.11. Always use uv run in backend/.
- 2026-12-02 Read-tool deny rules in .claude/settings.json also block writes to matching paths (for example *.sqlite, .env).
- 2026-12-02 The mockup server binds 0.0.0.0 at server.ts:1486. Patch the scratch copy only; never patch the mockup.
- 2026-12-02 check --deploy run without DJANGO_SETTINGS_MODULE uses dev settings and reports W018. Always set the prod module.
- 2026-12-02 Tailwind @theme cannot reference a variable with its own name (a self-reference loops). Use separate root names.
- 2026-12-02 Port 8000 is taken by another project on this machine; a health check there returns 404, not our app.
