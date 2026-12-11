import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

const runId = process.env.E2E_RUN_ID ?? randomUUID();
process.env.E2E_RUN_ID = runId;
const e2eDb = path.join(os.tmpdir(), `insurance-admin-e2e-${runId}.sqlite3`);
process.env.APP_DEV_DB = e2eDb;

// Runs before any web server starts: every run begins with an empty e2e database.
// The config is loaded again in each worker, so the flag stops a worker from wiping the live database.
if (!process.env.APP_E2E_RESET) {
  const resolvedTmp = path.resolve(os.tmpdir());
  const resolvedDb = path.resolve(e2eDb);
  if (!resolvedDb.startsWith(resolvedTmp + path.sep)) {
    throw new Error(`Refusing non-temp E2E DB path: ${resolvedDb}`);
  }
  rmSync(resolvedDb, { force: true });
  process.env.APP_E2E_RESET = "1";
}

// The dev backend runs on 8100 (8000 belongs to another project, 3000 to the mockup).
// Each run gets a fresh SQLite database under the OS temp directory, separate from user data.
export default defineConfig({
  testDir: "e2e",
  testIgnore: ["**/forms-workspace.spec.ts", "**/forms-gates.spec.ts"],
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
      env: { APP_DEV_DB: e2eDb },
      url: "http://127.0.0.1:8100/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --bypass-lock",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
