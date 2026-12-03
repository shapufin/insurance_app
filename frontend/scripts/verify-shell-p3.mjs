// P3 shell/auth verification harness (evidence for SETUP/ui-refactor/review/P3).
// Drives the running dev app (vite on 5173, backend on 8100) with Playwright Chrome.
// Checks: sidebar/drawer geometry, breadcrumb, theme persistence, drawer focus trap,
// Escape/focus-return, close-on-nav, and captures the P3 screenshot set plus the
// login error state. Not part of the e2e suite (e2e count stays 9).
//
// Usage (from insurance/frontend):
//   node scripts/verify-shell-p3.mjs
// Env: VERIDIAN_BASE (default http://127.0.0.1:5173), E2E_EMAIL, E2E_PASS,
//      P3_SHOTS (default ../../../SETUP/ui-refactor/screenshots relative to repo).

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const BASE = process.env.VERIDIAN_BASE ?? "http://127.0.0.1:5173";
const EMAIL = process.env.E2E_EMAIL;
const PASS = process.env.E2E_PASS;
if (!EMAIL || !PASS) {
  console.error("Set E2E_EMAIL and E2E_PASS (dev/e2e admin credentials) before running.");
  process.exit(2);
}
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS =
  process.env.P3_SHOTS ?? join(HERE, "..", "..", "..", "SETUP", "ui-refactor", "screenshots");
mkdirSync(SHOTS, { recursive: true });

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
  if (!ok) failures += 1;
};

const browser = await chromium.launch({ channel: "chrome", headless: true });

async function newPage({ width = 1440, height = 900, theme = "light" } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    storageState: undefined,
  });
  await context.addInitScript((t) => {
    try {
      window.localStorage.setItem("vc_theme", t);
    } catch {}
  }, theme);
  const page = await context.newPage();
  return { context, page };
}

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(EMAIL);
  await page.getByLabel("Fjalëkalimi").fill(PASS);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 });
}

// ---------- desktop shell ----------
{
  const { context, page } = await newPage({ theme: "light" });
  await login(page);
  await page.goto(`${BASE}/admin`);
  await page.waitForLoadState("networkidle");

  const aside = page.locator("aside").first();
  const box = await aside.boundingBox();
  check("desktop sidebar visible", !!box, box ? `width=${box.width}px` : "no box");
  check("sidebar width is 248px token", box ? Math.abs(box.width - 248) < 1 : false, box ? `${box.width}` : "");

  const crumb = await page.locator("header").first().innerText();
  check("breadcrumb has site and crumb", crumb.includes("Veridian Cover") && crumb.includes("Analitika"), crumb.replace(/\n/g, " / "));

  const navText = await page.locator("nav").first().innerText();
  check("admin nav group label", navText.includes("Administrimi"));
  check("portal nav group label", navText.includes("Portali i të siguruarit"));
  const adminHrefs = await page
    .locator('nav a[href^="/admin"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
  check(
    "admin nav has 7 items, analytics excluded",
    adminHrefs.length === 7 && !adminHrefs.includes("/admin/analytics"),
    adminHrefs.join(", "),
  );

  const themeBtn = page.getByRole("button", { name: /Kalo në pamjen e/ }).first();
  const themeName = await themeBtn.getAttribute("aria-label");
  await themeBtn.click();
  await page.waitForTimeout(150);
  const dark = await page.evaluate(() => ({
    attr: document.documentElement.dataset.theme,
    stored: window.localStorage.getItem("vc_theme"),
  }));
  check("theme toggle switches to dark", dark.attr === "dark" && dark.stored === "dark", JSON.stringify(dark));
  await themeBtn.click();
  await page.waitForTimeout(150);
  const light = await page.evaluate(() => ({
    attr: document.documentElement.dataset.theme,
    stored: window.localStorage.getItem("vc_theme"),
  }));
  check("theme toggle persists light", light.attr === "light" && light.stored === "light", JSON.stringify(light));
  console.log(`info theme aria-label was: ${themeName}`);

  // ---------- mobile drawer ----------
  await page.setViewportSize({ width: 375, height: 800 });
  await page.waitForTimeout(200);
  const asideMobile = await aside.boundingBox();
  const asideDisplay = await aside.evaluate((el) => getComputedStyle(el).display);
  check("sidebar hidden below lg", asideDisplay === "none" || !asideMobile, `display=${asideDisplay}`);

  const menuBtn = page.getByRole("button", { name: "Hap menynë" });
  await menuBtn.click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ state: "visible", timeout: 5000 });
  const dbox = await dialog.boundingBox();
  check("drawer opens as dialog", !!dbox, dbox ? `width=${dbox.width}px` : "");
  check("drawer width ~264px token", dbox ? Math.abs(dbox.width - 264) < 2 : false, dbox ? `${dbox.width}` : "");

  // Focus trap: Tab forward and Shift+Tab backward must stay inside the dialog.
  const focusInside = async () =>
    page.evaluate(() => {
      const d = document.querySelector('[role="dialog"]');
      return !!d && d.contains(document.activeElement);
    });
  let trapOk = true;
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.press("Tab");
    if (!(await focusInside())) trapOk = false;
  }
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.down("Shift");
    await page.keyboard.press("Tab");
    await page.keyboard.up("Shift");
    if (!(await focusInside())) trapOk = false;
  }
  check("focus trapped inside drawer (Tab and Shift+Tab)", trapOk);

  // Escape closes and focus returns to the menu button.
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden", timeout: 5000 });
  await page.waitForTimeout(200);
  const backOnMenu = await page.evaluate(
    () => document.activeElement?.getAttribute("aria-label") === "Hap menynë",
  );
  const dialogCountAfterEscape = await page.getByRole("dialog").count();
  check("Escape closes drawer", dialogCountAfterEscape === 0, `dialogs=${dialogCountAfterEscape}`);
  check("focus returns to menu button", backOnMenu);

  // Reopen and navigate: drawer closes on nav click.
  await menuBtn.click();
  await dialog.waitFor({ state: "visible", timeout: 5000 });
  await dialog.getByRole("link", { name: "Aplikimet e mia" }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 5000 });
  await page.waitForTimeout(300);
  const dialogGone = (await page.getByRole("dialog").count()) === 0;
  check("drawer closes on navigation", dialogGone);

  await context.close();
}
// Drawer open at 375 dark: its own context so the init script pins vc_theme=dark.
{
  const { context, page } = await newPage({ width: 375, height: 800, theme: "dark" });
  await login(page);
  await page.goto(`${BASE}/admin`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Hap menynë" }).click();
  await page.getByRole("dialog").waitFor({ state: "visible", timeout: 5000 });
  await page.screenshot({ path: join(SHOTS, "P3-admin-drawer-375-dark.png") });
  await context.close();
  console.log("shot P3-admin-drawer-375-dark.png");
}

// ---------- screenshots: login / register / admin, 1440+375, light+dark ----------
const shotTargets = [
  { name: "login", path: "/login", auth: false },
  { name: "register", path: "/register", auth: false },
  { name: "admin", path: "/admin", auth: true },
];
for (const t of shotTargets) {
  for (const size of [1440, 375]) {
    for (const theme of ["light", "dark"]) {
      const { context, page } = await newPage({ width: size, height: size === 375 ? 800 : 900, theme });
      if (t.auth) await login(page);
      await page.goto(`${BASE}${t.path}`);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: join(SHOTS, `P3-${t.name}-${size}-${theme}.png`) });
      await context.close();
      console.log(`shot P3-${t.name}-${size}-${theme}.png`);
    }
  }
}
// Drawer open at 375 light.
{
  const { context, page } = await newPage({ width: 375, height: 800, theme: "light" });
  await login(page);
  await page.goto(`${BASE}/admin`);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Hap menynë" }).click();
  await page.getByRole("dialog").waitFor({ state: "visible", timeout: 5000 });
  await page.screenshot({ path: join(SHOTS, "P3-admin-drawer-375-light.png") });
  await context.close();
  console.log("shot P3-admin-drawer-375-light.png");
}

// ---------- auth error state (Alert visible) ----------
{
  const { context, page } = await newPage({ width: 1440, height: 900, theme: "light" });
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill("nobody@example.test");
  await page.getByLabel("Fjalëkalimi").fill("wrong-password-1");
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.getByRole("alert").waitFor({ state: "visible", timeout: 10000 });
  await page.screenshot({ path: join(SHOTS, "P3-login-error-1440-light.png") });
  console.log("shot P3-login-error-1440-light.png (Alert visible)");
  await context.close();
}

await browser.close();
console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
