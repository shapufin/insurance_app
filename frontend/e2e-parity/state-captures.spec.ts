import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const BASE = process.env.APP_BASE ?? "http://127.0.0.1:5174";
const CLIENT_EMAIL = process.env.CLIENT_EMAIL ?? "arta.krasniqi@example.test";
const CLIENT_PASS = process.env.CLIENT_PASS ?? "Vertet-Portal-E2E-2026";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const ADMIN_PASS = process.env.ADMIN_PASS ?? "Vertet-Portal-E2E-2026";
const SHOTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "SETUP", "ui-refactor", "screenshots", "after");
mkdirSync(SHOTS, { recursive: true });

async function login(page: Page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(CLIENT_EMAIL);
  await page.getByLabel("Fjalëkalimi").fill(CLIENT_PASS);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });
}

async function loginAdmin(page: Page) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(ADMIN_EMAIL);
  await page.getByLabel("Fjalëkalimi").fill(ADMIN_PASS);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });
}

test("capture portal overview empty and loading states", async ({ browser }) => {
  const emptyContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const emptyPage = await emptyContext.newPage();
  await login(emptyPage);
  await emptyPage.route("**/api/submissions?scope=own", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await emptyPage.goto(`${BASE}/`);
  await expect(emptyPage.getByRole("heading", { name: "Ende nuk keni dërguar asnjë aplikim sigurimi" })).toBeVisible();
  await emptyPage.screenshot({ path: join(SHOTS, "app-portal-overview-empty-1440.png"), fullPage: true });
  await emptyContext.close();

  const loadingContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const loadingPage = await loadingContext.newPage();
  await login(loadingPage);
  let continueRequest!: () => void;
  const held = new Promise<void>((resolve) => { continueRequest = resolve; });
  await loadingPage.route("**/api/submissions?scope=own", async (route) => {
    await held;
    await route.continue();
  });
  await loadingPage.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await expect(loadingPage.locator(".animate-pulse").first()).toBeVisible();
  await loadingPage.screenshot({ path: join(SHOTS, "app-portal-overview-loading-1440.png"), fullPage: true });
  continueRequest();
  await expect(loadingPage.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
  await loadingContext.close();
});

test("capture populated quote and submitting state", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await login(page);
  await page.goto(`${BASE}/submissions/new`);
  await page.getByLabel("Emri i plotë").fill("Paritet");
  await page.getByLabel("Numri i telefonit").fill("+355691234567");
  await page.getByLabel("Qyteti").click();
  await page.getByRole("option", { name: "Tiranë" }).click();
  await page.route("**/api/quote", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const body = route.request().postDataJSON() as { schema_version_id: number };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        schema_version_id: body.schema_version_id,
        total: "220.00",
        breakdown: [
          { kind: "base", amount: "200.00", selection: "Standard" },
          { kind: "addon", amount: "20.00", selection: "Mbrojtje shtesë" },
        ],
      }),
    });
  });
  await page.getByLabel("Paketa e sigurimit").click();
  await page.getByRole("option", { name: /Sigurimi i banesës familjare/ }).click();
  await page.getByLabel("Franshiza").click();
  await page.getByRole("option", { name: /Franshizë standarde/ }).click();
  await page.getByLabel("Shuma e mbuluar (EUR)").fill("100000");
  await page.getByLabel("Data e fillimit").fill("2026-12-15");
  const quote = page.getByRole("complementary", { name: "Llogaritja e ofertës në kohë reale" });
  await expect(quote.getByText(/€\s?220[.,]00/).first()).toBeVisible();
  await expect(quote.getByText("Mbrojtje shtesë")).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "app-portal-new-quote-1440.png"), fullPage: true });

  let releasePost!: () => void;
  let markReady!: () => void;
  const posted = new Promise<void>((resolve) => { markReady = resolve; });
  const release = new Promise<void>((resolve) => { releasePost = resolve; });
  await page.route("**/api/submissions", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    markReady();
    await release;
    await route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "capture complete" }) });
  });
  await page.getByRole("button", { name: "Dorëzo aplikimin e sigurimit" }).click();
  await posted;
  const submit = page.getByRole("button", { name: "Duke dorëzuar" });
  await expect(submit).toHaveAttribute("aria-busy", "true");
  await page.screenshot({ path: join(SHOTS, "app-portal-new-submitting-1440.png"), fullPage: true });
  releasePost();
  await context.close();
});

test("capture profile loading and saved states", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await login(page);
  await page.goto(`${BASE}/profile`);
  const currentUser = await page.evaluate(async () => (await fetch("/api/auth/me")).json());
  let releasePatch!: () => void;
  let markReady!: () => void;
  const patched = new Promise<void>((resolve) => { markReady = resolve; });
  const release = new Promise<void>((resolve) => { releasePatch = resolve; });
  await page.route("**/api/profile", async (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    markReady();
    await release;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(currentUser) });
  });
  const save = page.getByRole("button", { name: "Ruaj ndryshimet e profilit" });
  await save.click();
  await patched;
  await expect(save).toHaveAttribute("aria-busy", "true");
  await page.screenshot({ path: join(SHOTS, "app-portal-profile-saving-1440.png"), fullPage: true });
  releasePatch();
  await expect(page.getByRole("status").getByText("Profili u përditësua.")).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "app-portal-profile-saved-1440.png"), fullPage: true });

  await page.getByLabel("Fjalëkalimi aktual").fill("OldPassword-2026");
  await page.getByLabel("Fjalëkalimi i ri").fill("NewPassword-2026");
  let releasePassword!: () => void;
  let markPasswordReady!: () => void;
  const passwordPosted = new Promise<void>((resolve) => { markPasswordReady = resolve; });
  const releasePasswordPost = new Promise<void>((resolve) => { releasePassword = resolve; });
  await page.route("**/api/auth/password", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    markPasswordReady();
    await releasePasswordPost;
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
  const passwordSave = page.getByRole("button", { name: "Ndrysho fjalëkalimin" });
  await passwordSave.click();
  await passwordPosted;
  await expect(passwordSave).toHaveAttribute("aria-busy", "true");
  await page.screenshot({ path: join(SHOTS, "app-portal-profile-password-saving-1440.png"), fullPage: true });
  releasePassword();
  await context.close();
});

test("capture selected form field and publish confirmation", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await loginAdmin(page);
  await page.goto(`${BASE}/admin/form`);

  const firstField = page.locator('button[aria-pressed="false"]').first();
  await expect(firstField).toBeVisible();
  await firstField.click();
  const selectedField = page.locator('button[aria-pressed="true"]').first();
  await expect(selectedField).toBeVisible();
  await expect(page.getByRole("switch")).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "app-admin-form-selected-1440.png"), fullPage: true });

  const label = page.getByLabel("Titulli i pyetjes");
  await label.fill("Emri i aplikantit (capture)");
  await page.getByRole("button", { name: "Publiko drejtpërdrejt", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Publiko ndryshimet?" })).toBeVisible();
  await page.screenshot({ path: join(SHOTS, "app-admin-form-publish-confirm-1440.png"), fullPage: true });
  await context.close();
});
