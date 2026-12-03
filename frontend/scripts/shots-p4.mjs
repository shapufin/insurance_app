// P4 table-screens screenshot harness (evidence for SETUP/ui-refactor/review/P4).
// Drives the running dev app (vite on 5173, backend on 8100, seeded dev DB) with
// Playwright Chrome and captures the five P4 screens at 1440 and 375, light and
// dark, populated. Empty-state evidence comes from the e2e run's own screenshots
// (fresh e2e.sqlite3). Not part of the e2e suite (e2e count stays 9).
//
// Usage (from insurance/frontend):
//   node scripts/shots-p4.mjs
// Env: VERIDIAN_BASE (default http://127.0.0.1:5173), E2E_EMAIL, E2E_PASS,
//      P4_SHOTS (default ../../../SETUP/ui-refactor/screenshots).

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const BASE = process.env.VERIDIAN_BASE ?? "http://127.0.0.1:5173";
const EMAIL = process.env.E2E_EMAIL;
const PASS = process.env.E2E_PASS;
if (!EMAIL || !PASS) {
  console.error("Set E2E_EMAIL and E2E_PASS (dev admin credentials) before running.");
  process.exit(2);
}
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS =
  process.env.P4_SHOTS ?? join(HERE, "..", "..", "..", "SETUP", "ui-refactor", "screenshots");
mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failures += 1;
};

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function newPage({ width = 1440, height = 900, theme = "light" } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.addInitScript((t) => {
    try {
      window.localStorage.setItem("vc_theme", t);
    } catch {}
  }, theme);
  return { context, page: await context.newPage() };
}

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(EMAIL);
  await page.getByLabel("Fjalëkalimi").fill(PASS);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 });
}

// Resolve the first submission detail URL from the populated admin table.
let detailPath = null;
{
  const { context, page } = await newPage({ theme: "light" });
  await login(page);
  await page.goto(`${BASE}/admin/submissions`);
  await page.waitForLoadState("networkidle");
  const href = await page.locator('a[href^="/admin/submissions/"]').first().getAttribute("href");
  detailPath = href;
  check("populated submissions table has a detail link", !!detailPath, detailPath ?? "none");
  await context.close();
}
if (!detailPath) {
  console.error("No submission in the dev DB; cannot shoot the detail screen.");
  await browser.close();
  process.exit(1);
}

const screens = [
  { name: "submissions", path: "/admin/submissions", table: true },
  { name: "submission-detail", path: detailPath, table: false },
  { name: "users", path: "/admin/users", table: true },
  { name: "logs", path: "/admin/logs", table: true },
  { name: "emails", path: "/admin/emails", table: true },
];

for (const s of screens) {
  for (const size of [1440, 375]) {
    for (const theme of ["light", "dark"]) {
      const { context, page } = await newPage({
        width: size,
        height: size === 375 ? 800 : 900,
        theme,
      });
      await login(page);
      await page.goto(`${BASE}${s.path}`);
      await page.waitForLoadState("networkidle");
      const h1 = await page.getByRole("heading", { level: 1 }).first().innerText();
      check(`${s.name} ${size} ${theme}: h1 renders`, h1.length > 0, h1.slice(0, 40));
      if (s.table) {
        const rows = await page.locator("tbody tr").count();
        check(`${s.name} ${size} ${theme}: table has rows`, rows > 0, `rows=${rows}`);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      check(`${s.name} ${size} ${theme}: no horizontal overflow`, overflow === 0, `overflow=${overflow}`);
      await page.screenshot({ path: join(SHOTS, `P4-${s.name}-${size}-${theme}.png`), fullPage: true });
      await context.close();
      console.log(`shot P4-${s.name}-${size}-${theme}.png`);
    }
  }
}

await browser.close();
console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
