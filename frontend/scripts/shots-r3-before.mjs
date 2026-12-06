// Round 3 pre-fix evidence capture. Admin screens at desktop and phone widths.
// Usage: node scripts/shots-r3-before.mjs
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.APP_BASE ?? "http://127.0.0.1:5173";
const OUT = process.env.R3_SHOTS ?? join(HERE, "..", "..", "docs", "audits", "insurance-platform-2026-12-04", "evidence", "r3-before");
const EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const PASS = process.env.ADMIN_PASS ?? "Vertet-Portal-E2E-2026";

mkdirSync(OUT, { recursive: true });
const results = [];
const browser = await chromium.launch({ channel: "chrome", headless: true });

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(EMAIL);
  await page.getByLabel("Fjalëkalimi").fill(PASS);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20000 });
}

const paths = [
  ["dashboard", "/admin"],
  ["users", "/admin/users"],
  ["logs", "/admin/logs"],
  ["emails", "/admin/emails"],
  ["submissions", "/admin/submissions"],
  ["analytics", "/admin/analytics"],
  ["forms", "/admin/forms"],
  ["settings", "/admin/settings"],
];

for (const [name, path] of paths) {
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 } });
    const page = await context.newPage();
    try {
      await login(page);
      await page.goto(`${BASE}${path}`);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      const h1 = await page.getByRole("heading", { level: 1 }).first().innerText().catch(() => "");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      const file = `${name}-${width}.png`;
      await page.screenshot({ path: join(OUT, file), fullPage: true });
      results.push({ name, path, width, h1, overflow, file });
    } catch (error) {
      results.push({ name, path, width, error: String(error).slice(0, 300) });
    } finally {
      await context.close();
    }
  }
}

// Builder: open the first form in the catalogue when one exists.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  try {
    await login(page);
    await page.goto(`${BASE}/admin/forms`);
    await page.waitForLoadState("networkidle");
    const href = await page.locator('a[href^="/admin/forms/"]').first().getAttribute("href").catch(() => null);
    if (href) {
      await page.goto(`${BASE}${href}`);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(OUT, "builder-1440.png"), fullPage: true });
      results.push({ name: "builder", path: href, width: 1440, file: "builder-1440.png" });
      await page.getByRole("button", { name: /Pamja|Parapamje|Preview/i }).first().click().catch(() => {});
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(OUT, "builder-preview-1440.png"), fullPage: true });
    } else {
      results.push({ name: "builder", note: "no form link found" });
    }
  } catch (error) {
    results.push({ name: "builder", error: String(error).slice(0, 300) });
  } finally {
    await context.close();
  }
}

// Submission detail: open the first row when one exists.
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  try {
    await login(page);
    await page.goto(`${BASE}/admin/submissions`);
    await page.waitForLoadState("networkidle");
    const href = await page.locator('a[href^="/admin/submissions/"]').first().getAttribute("href").catch(() => null);
    if (href) {
      await page.goto(`${BASE}${href}`);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(OUT, "submission-detail-1440.png"), fullPage: true });
      results.push({ name: "submission-detail", path: href, width: 1440, file: "submission-detail-1440.png" });
    } else {
      results.push({ name: "submission-detail", note: "no submission row found" });
    }
  } catch (error) {
    results.push({ name: "submission-detail", error: String(error).slice(0, 300) });
  } finally {
    await context.close();
  }
}

await browser.close();
writeFileSync(join(OUT, "summary.json"), JSON.stringify(results, null, 2));
for (const row of results) {
  console.log(JSON.stringify(row));
}
