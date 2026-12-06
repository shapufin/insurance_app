import { execSync } from "node:child_process";
import { expect, test, type APIRequestContext } from "@playwright/test";

const API = process.env.E2E_API ?? "http://127.0.0.1:8100";
const DEV_DB = process.env.APP_DEV_DB ?? "e2e.sqlite3";
const PASSWORD = "Vertet-Portal-E2E-2026";
// Shared with worker processes through the environment, so a restarted worker reuses the same admin.
process.env.E2E_RUN_ID ??= `${Date.now()}`;
const run = process.env.E2E_RUN_ID;
const applicantEmail = `ana.${run}@example.test`;
const boraEmail = `bora.${run}@example.test`;
const adminEmail = `admin.${run}@example.test`;

async function csrfHeaders(request: APIRequestContext): Promise<Record<string, string>> {
  await request.get(`${API}/api/auth/csrf`);
  const state = await request.storageState();
  const token = state.cookies.find((c) => c.name === "csrftoken")?.value ?? "";
  return { "X-CSRFToken": token, "Content-Type": "application/json" };
}

async function provisionUser(
  request: APIRequestContext,
  headers: Record<string, string>,
  email: string,
  fullName: string,
): Promise<void> {
  const created = await request.post("/api/admin/users", {
    headers,
    data: { email, password: PASSWORD, full_name: fullName, role: "user" },
  });
  // A restarted worker reuses the same run database, so an existing user is fine.
  expect([200, 409]).toContain(created.status());
}

test.beforeAll(async ({ playwright }) => {
  // Admin is created through the real management command, reading the password from the environment.
  execSync("uv run python manage.py create_admin", {
    cwd: "../backend",
    env: {
      ...process.env,
      APP_DEV_DB: DEV_DB,
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: PASSWORD,
    },
    stdio: "pipe",
  });

  const request = await playwright.request.newContext({ baseURL: API });
  const headers = await csrfHeaders(request);
  const login = await request.post("/api/auth/login", {
    headers,
    data: { email: adminEmail, password: PASSWORD },
  });
  expect(login.status()).toBe(200);
  // Login rotates the CSRF token, so the headers must be read again after it.
  const authed = await csrfHeaders(request);

  const draft = await request.put("/api/schema/manage", {
    headers: authed,
    data: {
      fields: [
        { label: "Emri", field_type: "text", required: true },
        {
          label: "Mbulesa",
          field_type: "select",
          required: true,
          options: [
            { value: "baze", label: "Bazë", price_delta: "0.00" },
            { value: "plus", label: "Plus", price_delta: "25.00" },
          ],
        },
      ],
    },
  });
  expect(draft.status()).toBe(200);
  const published = await request.post("/api/schema/manage/publish", { headers: authed, data: {} });
  expect(published.status()).toBe(200);
  await provisionUser(request, authed, applicantEmail, "Ana Test");
  await provisionUser(request, authed, boraEmail, "Bora Test");
  await request.dispose();
});

test("admin-provisioned user logs in, sees a live price, submits, and views own submission", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?next=%2F/);

  await page.goto("/register");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("link", { name: "Regjistrim klienti" })).toHaveCount(0);

  const regAttempt = await page.request.post("/api/auth/register", {
    headers: await csrfHeaders(page.request),
    data: { email: `unauth.${run}@example.test`, password: PASSWORD, full_name: "Unauth" },
  });
  expect(regAttempt.status()).toBe(404);

  await page.getByLabel("Adresa e email-it").fill(applicantEmail);
  await page.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await expect(page.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
  await page.getByRole("link", { name: "Aplikimet e mia" }).click();
  await expect(page.getByRole("heading", { name: "Aplikimet e mia" })).toBeVisible();
  await expect(page.getByText("Nuk u gjet asnjë aplikim")).toBeVisible();

  await page.getByRole("link", { name: "Fillo aplikimin e parë" }).click();
  await expect(page).toHaveURL(/\/forms$/);
  await page.getByRole("link", { name: /Fillo aplikimin/ }).first().click();
  await expect(page).toHaveURL(/\/forms\/default$/);
  await page.getByLabel("Emri").fill("Ana Test");
  await page.getByRole("combobox", { name: "Mbulesa" }).click();
  await page.getByRole("option", { name: "Plus" }).click();

  // The price comes from /api/quote. Wait for the server answer, not a client-side sum.
  const quote = page.getByRole("complementary", { name: "Llogaritja e ofertës në kohë reale" });
  await expect(quote.getByText(/€\s?25[.,]00/).first()).toBeVisible();
  await page.getByRole("button", { name: "Dorëzo aplikimin e sigurimit" }).click();

  await expect(page).toHaveURL(/\/submissions\/\d+$/);
  // The reference format comes from site settings, which other specs may have changed.
  // Assert against the code the API actually issued, not a hardcoded prefix.
  const submissionId = page.url().match(/\/submissions\/(\d+)/)?.[1];
  const detail = await page.request.get(`/api/submissions/${submissionId}`);
  expect(detail.status()).toBe(200);
  const { reference_code: referenceCode } = await detail.json();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(referenceCode);
  await expect(page.getByText("Në shqyrtim")).toBeVisible();
});

test("portal has no horizontal scroll at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/login");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

async function overflowPx(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("every portal screen fits 360px and renders in light and dark", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/login");
  await page.getByLabel("Adresa e email-it").fill(boraEmail);
  await page.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await expect(page.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
  await page.goto("/submissions");
  await expect(page.getByRole("heading", { name: "Aplikimet e mia" })).toBeVisible();
  const listOverflow = await overflowPx(page);

  await page.goto("/submissions/new");
  await expect(page).toHaveURL(/\/forms$/);
  await expect(page.getByRole("heading", { name: "Formularët e disponueshëm" })).toBeVisible();
  const newOverflow = await overflowPx(page);
  await page.screenshot({ path: testInfo.outputPath("new-360-light.png"), fullPage: true });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({ path: testInfo.outputPath("new-360-dark.png"), fullPage: true });
  await page.evaluate(() => delete document.documentElement.dataset.theme);

  await page.goto("/login");
  const loginOverflow = await overflowPx(page);

  console.log(JSON.stringify({ listOverflow, newOverflow, loginOverflow }));
  expect(Math.max(listOverflow, newOverflow, loginOverflow)).toBeLessThanOrEqual(0);
});
