import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";
import { expect, test } from "@playwright/test";

const BASE = "http://127.0.0.1:5174";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "SETUP", "ui-refactor", "screenshots", "after");
mkdirSync(OUT, { recursive: true });

test("capture the email templates tab for the P9 checklist", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(process.env.ADMIN_EMAIL ?? "preview.admin@example.test");
  await page.getByLabel("Fjalëkalimi").fill(process.env.ADMIN_PASS ?? "Vertet-Portal-E2E-2026");
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  await page.goto(`${BASE}/admin/emails`);
  await page.getByRole("tab", { name: /Shabllonet dinamike/ }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await page.screenshot({ path: join(OUT, "app-admin-email-templates-1440.png"), fullPage: true });
});
