import { rmSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// Runs before any web server starts: every run begins with an empty e2e database.
// The config is loaded again in each worker, so the flag stops a worker from wiping the live database.
if (!process.env.VERIDIAN_E2E_RESET) {
  rmSync("../backend/e2e.sqlite3", { force: true });
  process.env.VERIDIAN_E2E_RESET = "1";
}

// The dev backend runs on 8100 (8000 belongs to another project, 3000 to the mockup).
// Both servers are started here unless already running. The backend gets a fresh e2e database
// (backend/e2e.sqlite3) on every run, so the working dev database is never written to.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5173",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: [
    {
      command: "uv run python manage.py migrate --noinput && uv run python manage.py runserver 127.0.0.1:8100 --noreload",
      cwd: "../backend",
      env: { VERIDIAN_DEV_DB: "e2e.sqlite3" },
      url: "http://127.0.0.1:8100/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run dev -- --host 127.0.0.1",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
