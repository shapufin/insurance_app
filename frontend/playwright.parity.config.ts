import { defineConfig, devices } from "@playwright/test";

// P8 parity harness. Same channel and server pattern as playwright.config.ts, with two
// deliberate differences:
// - the backend runs against the seeded dev database (db.sqlite3), not a fresh e2e.sqlite3,
//   so captures show real data; e2e-parity specs never mutate data;
// - this file does not wipe e2e.sqlite3 and does not import playwright.config.ts, so the
//   default `npx playwright test --list` stays at 9 tests in e2e/.
export default defineConfig({
  testDir: "e2e-parity",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  use: {
    baseURL: "http://127.0.0.1:5174",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: [
    {
      command: "uv run python manage.py migrate --noinput && uv run python manage.py runserver 127.0.0.1:8100 --noreload",
      cwd: "../backend",
      env: { APP_DEV_DB: "db.sqlite3" },
      url: "http://127.0.0.1:8100/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // Port 5174: 5173 is contested by other projects on this machine. Django only
      // trusts http://127.0.0.1:5173 in CSRF_TRUSTED_ORIGINS (backend is frozen),
      // so vite.config rewrites the proxied Origin header when
      // APP_PARITY_ORIGIN is set. The session cookie is host-scoped, so auth works.
      command: "npm run dev -- --host 127.0.0.1 --port 5174 --strictPort",
      env: { APP_PARITY_ORIGIN: "http://127.0.0.1:5173" },
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
