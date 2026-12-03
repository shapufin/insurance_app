// P6 overview+charts screenshot harness (evidence for SETUP/ui-refactor/review/P6).
// Drives the running dev app (vite on 5173, backend on 8100, seeded dev DB) with
// Playwright Chrome and captures /admin and /admin/analytics at 1440 and 375,
// light and dark, plus chart sanity assertions. Not part of the e2e suite.
//
// Usage (from insurance/frontend):
//   node scripts/shots-p6.mjs
// Env: VERIDIAN_BASE (default http://127.0.0.1:5173), E2E_EMAIL, E2E_PASS,
//      P6_SHOTS (default ../../../SETUP/ui-refactor/screenshots).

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
  process.env.P6_SHOTS ?? join(HERE, "..", "..", "..", "SETUP", "ui-refactor", "screenshots");
mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failures += 1;
};

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function newPage({ width = 1440, height = 900, theme = "light", emptySubs = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height } });
  if (emptySubs) {
    // Empty-data evidence: the submissions feed returns no rows, so the charts,
    // queue and analytics table must render their empty states without throwing.
    await context.route("**/api/submissions?scope=all*", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
    );
  }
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

const screens = [
  { name: "overview", path: "/admin" },
  { name: "analytics", path: "/admin/analytics" },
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
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      check(`${s.name} ${size} ${theme}: no horizontal overflow`, overflow === 0, `overflow=${overflow}`);
      if (s.name === "overview") {
        const charts = await page.evaluate(() => {
          const imgs = [...document.querySelectorAll('[role="img"]')];
          return {
            chartCount: imgs.length,
            labelled: imgs.every((el) => (el.getAttribute("aria-label") ?? "").length > 0),
            svgPaths: document.querySelectorAll("svg path").length,
            tables: document.querySelectorAll("div.sr-only table").length,
          };
        });
        check(
          `${s.name} ${size} ${theme}: charts have role=img + aria-label + hidden table`,
          charts.chartCount >= 2 && charts.labelled && charts.tables >= 2,
          JSON.stringify(charts),
        );
      }
      await page.screenshot({ path: join(SHOTS, `P6-${s.name}-${size}-${theme}.png`), fullPage: true });
      await context.close();
      console.log(`shot P6-${s.name}-${size}-${theme}.png`);
    }
  }
}

// Empty-data pass (plan exit): same routes with the submissions feed stubbed to [].
for (const s of screens) {
  for (const size of [1440, 375]) {
    for (const theme of ["light", "dark"]) {
      const { context, page } = await newPage({
        width: size,
        height: size === 375 ? 800 : 900,
        theme,
        emptySubs: true,
      });
      await login(page);
      await page.goto(`${BASE}${s.path}`);
      await page.waitForLoadState("networkidle");
      const h1 = await page.getByRole("heading", { level: 1 }).first().innerText();
      check(`${s.name} empty ${size} ${theme}: h1 renders`, h1.length > 0, h1.slice(0, 40));
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      check(`${s.name} empty ${size} ${theme}: no horizontal overflow`, overflow === 0, `overflow=${overflow}`);
      // Empty feeds must show the empty copy, not a chart drawn over zero data.
      const emptyText =
        s.name === "overview"
          ? "Ende nuk ka veprimtari të regjistruar."
          : "Pa të dhëna për të llogaritur.";
      const emptyCount = await page.getByText(emptyText).count();
      check(
        `${s.name} empty ${size} ${theme}: empty copy renders`,
        emptyCount >= (s.name === "overview" ? 2 : 1),
        `matches=${emptyCount}`,
      );
      if (s.name === "overview") {
        const svgCharts = await page.locator('svg[role="img"]').count();
        check(`${s.name} empty ${size} ${theme}: no svg chart drawn`, svgCharts === 0, `svgCharts=${svgCharts}`);
      }
      await page.screenshot({
        path: join(SHOTS, `P6-${s.name}-empty-${size}-${theme}.png`),
        fullPage: true,
      });
      await context.close();
      console.log(`shot P6-${s.name}-empty-${size}-${theme}.png`);
    }
  }
}

await browser.close();
console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
