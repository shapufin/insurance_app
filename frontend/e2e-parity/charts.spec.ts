import { expect, test, type Page, type Route } from "@playwright/test";

// P8 chart edge-data spec (A11, D3): the submissions feed is intercepted to return
// empty, one-row and the real seeded payload; every chart must keep role="img" with a
// non-empty aria-label and produce zero console errors.

const BASE = process.env.APP_BASE ?? "http://127.0.0.1:5174";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const ADMIN_PASS = process.env.ADMIN_PASS ?? "Vertet-Portal-E2E-2026";
const CLIENT_EMAIL = process.env.CLIENT_EMAIL ?? "arta.krasniqi@example.test";
const CLIENT_PASS = process.env.CLIENT_PASS ?? "Vertet-Portal-E2E-2026";

const CHART_SCREENS = [
  { name: "portal-overview", path: "/", role: "client" as const },
  { name: "admin-overview", path: "/admin", role: "admin" as const },
  { name: "admin-analytics", path: "/admin/analytics", role: "admin" as const },
];
const CASES = ["empty", "one", "populated"] as const;

async function login(page: Page, email: string, pass: string, destination: string) {
  await page.goto(`${BASE}${destination}`);
  await page.getByLabel("Adresa e email-it").fill(email);
  await page.getByLabel("Fjalëkalimi").fill(pass);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => url.pathname === destination, { timeout: 15000 });
}

async function interceptSubmissions(page: Page, mode: (typeof CASES)[number]) {
  await page.route("**/api/submissions**", async (route: Route) => {
    if (mode === "populated") {
      await route.continue();
      return;
    }
    if (mode === "empty") {
      await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
      return;
    }
    const response = await route.fetch();
    const rows = (await response.json()) as unknown[];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(rows.slice(0, 1)),
    });
  });
}

for (const screen of CHART_SCREENS) {
  for (const mode of CASES) {
    test(`charts ${screen.name} ${mode}`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() !== "error") return;
        // "Failed to load resource" duplicates network failures (the unauthenticated
        // /api/auth/me probe and favicon 404 are expected on every page load); real
        // JS errors arrive as pageerror or other console.error text.
        if (msg.text().startsWith("Failed to load resource")) return;
        consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => consoleErrors.push(String(err)));

      await interceptSubmissions(page, mode);
      if (screen.role === "client") await login(page, CLIENT_EMAIL, CLIENT_PASS, screen.path);
      else await login(page, ADMIN_EMAIL, ADMIN_PASS, screen.path);
      await page.waitForLoadState("networkidle");

      const charts = page.locator('[role="img"]');
      const count = await charts.count();
      if (screen.name === "admin-analytics" && mode === "empty") {
        expect(count, `${screen.name}/${mode} should replace charts with its empty state`).toBe(0);
        await expect(page.getByText("Pa t\xeb dh\xebna p\xebr t\xeb llogaritur.")).toBeVisible();
      } else {
        expect(count, `${screen.name}/${mode} chart count`).toBeGreaterThan(0);
      }
      for (let i = 0; i < count; i += 1) {
        const label = await charts.nth(i).getAttribute("aria-label");
        expect(label?.trim().length, `${screen.name}/${mode} chart ${i} aria-label`).toBeGreaterThan(0);
      }
      expect(consoleErrors, `${screen.name}/${mode} console errors`).toEqual([]);
    });
  }
}
