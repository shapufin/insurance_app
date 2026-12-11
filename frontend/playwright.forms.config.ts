import os from "node:os";
import path from "node:path";
import { rmSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { fileURLToPath } from "node:url";

const runId = process.env.E2E_RUN_ID ?? `${Date.now()}`;
process.env.E2E_RUN_ID = runId;
const frontendDir = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(frontendDir, "..", "backend");
const pythonExe = path.join(
  backendDir,
  process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python",
);
const viteScript = path.join(frontendDir, "node_modules/vite/bin/vite.js");

const tempDb =
  process.env.APP_DEV_DB ??
  path.join(os.tmpdir(), `insurance-forms-e2e-${runId}.sqlite3`);

const resolvedTmp = path.resolve(os.tmpdir());
const resolvedDb = path.resolve(tempDb);
if (!resolvedDb.startsWith(resolvedTmp + path.sep)) {
  throw new Error(`Refusing non-temp E2E DB path: ${resolvedDb}`);
}

process.env.APP_DEV_DB = resolvedDb;
process.env.E2E_API = "http://127.0.0.1:8123";

if (!process.env.APP_FORMS_E2E_INIT) {
  rmSync(resolvedDb, { force: true });
  process.env.APP_FORMS_E2E_INIT = "1";
}

export default defineConfig({
  testDir: "e2e",
  testMatch: ["**/forms-workspace.spec.ts", "**/forms-gates.spec.ts"],
  globalTeardown: "./e2e/forms-global-teardown.mjs",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5183",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chrome", use: { ...devices["Desktop Chrome"], channel: "chrome" } }],
  webServer: [
    {
      command:
        `"${pythonExe}" manage.py migrate --noinput && "${pythonExe}" manage.py runserver 127.0.0.1:8123 --noreload`,
      cwd: backendDir,
      env: { APP_DEV_DB: resolvedDb },
      url: "http://127.0.0.1:8123/api/health",
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `node "${viteScript}" --host 127.0.0.1 --port 5183 --bypass-lock`,
      env: {
        VITE_API_TARGET: "http://127.0.0.1:8123",
        APP_PARITY_ORIGIN: "http://127.0.0.1:5173",
      },
      url: "http://127.0.0.1:5183",
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      timeout: 120_000,
    },
  ],
});
