// P7 refreshed-evidence screenshot harness.
// Recaptures every P7 screen state that predates the final source fixes, plus the
// P3/P4 admin screens whose shared components changed under P7 (owner decision:
// accepted under P7, recapture affected phases). P6 admin charts are recaptured
// separately by shots-p6.mjs.
//
// Usage (from insurance/frontend, dev servers already running):
//   node scripts/shots-p7.mjs
// Env: APP_BASE (default http://127.0.0.1:5173), ADMIN_EMAIL, ADMIN_PASS,
//      CLIENT_EMAIL, CLIENT_PASS, P7_SHOTS (default ../../../SETUP/ui-refactor/screenshots).

import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const BASE = process.env.APP_BASE ?? "http://127.0.0.1:5173";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const ADMIN_PASS = process.env.ADMIN_PASS ?? "Vertet-Portal-E2E-2026";
const CLIENT_EMAIL = process.env.CLIENT_EMAIL ?? "arta.krasniqi@example.test";
const CLIENT_PASS = process.env.CLIENT_PASS ?? "Vertet-Portal-E2E-2026";
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS =
  process.env.P7_SHOTS ?? join(HERE, "..", "..", "..", "SETUP", "ui-refactor", "screenshots");
const P7 = join(SHOTS, "P7");
mkdirSync(P7, { recursive: true });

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

async function login(page, email, pass) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(email);
  await page.getByLabel("Fjalëkalimi").fill(pass);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 });
}

async function shot(page, file, { fullPage = true } = {}) {
  await page.screenshot({ path: join(P7, file), fullPage });
}

async function shotRoot(page, file, { fullPage = true } = {}) {
  await page.screenshot({ path: join(SHOTS, file), fullPage });
}

async function captureSet({ prefix, dir = P7, root = false, screens, account, widths = [1440, 375] }) {
  for (const s of screens) {
    for (const size of widths) {
      for (const theme of ["light", "dark"]) {
        const { context, page } = await newPage({
          width: size,
          height: size === 375 ? 800 : 900,
          theme,
        });
        await login(page, account.email, account.pass);
        await page.goto(`${BASE}${s.path}`);
        await page.waitForLoadState("networkidle");
        const h1 = await page.getByRole("heading", { level: 1 }).first().innerText();
        check(`${prefix} ${s.name} ${size} ${theme}: h1 renders`, h1.length > 0, h1.slice(0, 40));
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        check(`${prefix} ${s.name} ${size} ${theme}: no horizontal overflow`, overflow === 0, `overflow=${overflow}`);
        const file = `${prefix}${s.name ? `-${s.name}` : ""}-${size}-${theme}.png`;
        if (root) await shotRoot(page, file); else await shot(page, file);
        await context.close();
      }
    }
  }
}

const client = { email: CLIENT_EMAIL, pass: CLIENT_PASS };
const admin = { email: ADMIN_EMAIL, pass: ADMIN_PASS };

const portalScreens = [
  { name: "overview", path: "/" },
  { name: "submissions", path: "/submissions" },
  { name: "submission-detail", path: "/submissions/1" },
  { name: "new-application", path: "/submissions/new" },
  { name: "profile", path: "/profile" },
];
const adminScreens = [
  { name: "submissions", path: "/admin/submissions" },
  { name: "submission-detail", path: "/admin/submissions/1" },
];

await captureSet({ prefix: "client", screens: portalScreens, account: client });
await captureSet({ prefix: "admin", screens: adminScreens, account: admin });

// P4 admin screens affected by the shared status chip and detail changes.
await captureSet({
  prefix: "P4-submissions",
  root: true,
  screens: [{ name: "", path: "/admin/submissions" }],
  account: admin,
});
await captureSet({
  prefix: "P4-submission-detail",
  root: true,
  screens: [{ name: "", path: "/admin/submissions/1" }],
  account: admin,
});
await captureSet({
  prefix: "P4-users",
  root: true,
  screens: [{ name: "", path: "/admin/users" }],
  account: admin,
});

// P3 public screens: auth panel copy changed under P7.
for (const s of [
  { name: "login", path: "/login" },
  { name: "register", path: "/register" },
]) {
  for (const size of [1440, 375]) {
    for (const theme of ["light", "dark"]) {
      const { context, page } = await newPage({ width: size, height: size === 375 ? 800 : 900, theme });
      await page.goto(`${BASE}${s.path}`);
      await page.waitForLoadState("networkidle");
      await shotRoot(page, `P3-${s.name}-${size}-${theme}.png`);
      await context.close();
    }
  }
}
{
  const { context, page } = await newPage({ width: 1440, height: 900, theme: "light" });
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill("nobody@example.test");
  await page.getByLabel("Fjalëkalimi").fill("wrong-password-1");
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForSelector("[role='alert'], .text-feedback-error", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  await shotRoot(page, "P3-login-error-1440-light.png");
  await context.close();
}

// Populated quote on /submissions/new (real /api/quote response).
{
  const { context, page } = await newPage({ width: 1440, height: 900, theme: "light" });
  await login(page, client.email, client.pass);
  await page.goto(`${BASE}/submissions/new`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Emri i plotë").first().fill("Arta Krasniqi");
  await page.getByLabel("Numri i telefonit").fill("+355 69 241 8301");
  await page.getByRole("combobox", { name: "Qyteti" }).click();
  await page.getByRole("option", { name: "Tiranë" }).click();
  await page.getByRole("combobox", { name: "Paketa e sigurimit" }).click();
  await page.getByRole("option", { name: "Sigurimi i banesës familjare" }).click();
  await page.getByRole("combobox", { name: "Franshiza" }).click();
  await page.getByRole("option", { name: "Franshizë standarde (1000 EUR)" }).click();
  await page.getByLabel("Shuma e mbuluar (EUR)").fill("150000");
  await page.getByLabel("Data e fillimit").fill("2027-01-15");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  const quoteText = await page.locator("text=/EUR|€/").last().innerText().catch(() => "");
  check("new-application populated quote shows an amount", /\d/.test(quoteText), quoteText.slice(0, 60));
  await shot(page, "client-new-application-quote-1440-light.png");

  // Submitting state: delay the POST so the loading label is captured.
  await context.route("**/api/submissions", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((r) => setTimeout(r, 4000));
    }
    await route.continue();
  });
  await page.getByRole("button", { name: /Dorëzo|Dërgo/ }).first().click();
  await page.waitForTimeout(800);
  const submittingVisible = await page.getByText("Duke dorëzuar...").isVisible().catch(() => false);
  check("new-application submitting state visible", submittingVisible);
  await shot(page, "client-new-application-submitting-1440-light.png");
  await context.close();
}

// Password-action loading state on /profile.
{
  const { context, page } = await newPage({ width: 1440, height: 900, theme: "light" });
  await context.route("**/api/auth/password", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((r) => setTimeout(r, 3500));
    }
    await route.continue();
  });
  await login(page, client.email, client.pass);
  await page.goto(`${BASE}/profile`);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Fjalëkalimi aktual").fill(CLIENT_PASS);
  await page.getByLabel("Fjalëkalimi i ri").fill("Ujise-fjalekalimi-2026");
  await page.getByRole("button", { name: "Ndrysho fjalëkalimin" }).click();
  await page.waitForTimeout(800);
  const loadingVisible = await page
    .getByRole("button", { name: /Duke përpunuar|Ndrysho fjalëkalimin/ })
    .first()
    .isVisible()
    .catch(() => false);
  check("profile password loading state visible", loadingVisible);
  await shot(page, "client-profile-password-loading-1440-light.png");
  await context.close();
}

// Overview skeleton loading state (delayed submissions fetch).
{
  const { context, page } = await newPage({ width: 1440, height: 900, theme: "light" });
  await context.route("**/api/submissions**", async (route) => {
    await new Promise((r) => setTimeout(r, 3000));
    await route.continue();
  });
  await login(page, client.email, client.pass);
  await page.goto(`${BASE}/`);
  await page.waitForSelector(".animate-pulse, [class*='skeleton']", { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(600);
  await shot(page, "client-overview-loading-1440-light.png");
  await context.close();
}

// Profile save status line, reload persistence (name actually changes, then restores).
{
  const { context, page } = await newPage({ width: 1440, height: 900, theme: "light" });
  await login(page, client.email, client.pass);
  await page.goto(`${BASE}/profile`);
  await page.waitForLoadState("networkidle");
  const nameField = page.getByLabel("Emri i plotë");
  const originalName = (await nameField.inputValue()).replace(/ \(test\)$/, "");
  const changedName = `${originalName.trim()} (test)`;
  await nameField.fill(changedName);
  await page.getByRole("button", { name: "Ruaj ndryshimet e profilit" }).click();
  const statusLine = page.getByText("Profili u përditësua.");
  await statusLine.waitFor({ timeout: 15000 });
  check("profile save status line visible", await statusLine.isVisible());
  await shot(page, "client-profile-saved-status-1440-light.png");
  await page.reload();
  await page.waitForLoadState("networkidle");
  const persistedName = await nameField.inputValue();
  check("profile name persists after reload", persistedName === changedName, persistedName);
  await shot(page, "client-profile-saved-reload-1440-light.png");
  await nameField.fill(originalName);
  await page.getByRole("button", { name: "Ruaj ndryshimet e profilit" }).click();
  await statusLine.waitFor({ timeout: 15000 });
  await context.close();
}

await browser.close();
console.log(failures === 0 ? "ALL CHECKS PASSED" : `${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
