import { execSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const API = "http://127.0.0.1:8100";
const PASSWORD = "Vertet-Portal-E2E-2026";
// Shared with portal.spec.ts through the environment, so both specs use the same admin account.
process.env.E2E_RUN_ID ??= `${Date.now()}`;
const run = process.env.E2E_RUN_ID;
const adminEmail = `admin.${run}@example.test`;
const clientEmail = `klient.${run}@example.test`;

async function csrfHeaders(request: APIRequestContext): Promise<Record<string, string>> {
  await request.get(`${API}/api/auth/csrf`);
  const state = await request.storageState();
  const token = state.cookies.find((c) => c.name === "csrftoken")?.value ?? "";
  return { "X-CSRFToken": token, "Content-Type": "application/json" };
}

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Adresa e email-it").fill(email);
  await page.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  // Wait for the signed-in portal before any navigation, or a goto can race the login request.
  await expect(page.getByRole("heading", { name: "Aplikimet e mia" })).toBeVisible();
}

test.beforeAll(async ({ playwright }) => {
  // Same management command as portal.spec.ts. It skips when an admin already exists, which is fine:
  // both specs then sign in with the same account.
  execSync("uv run python manage.py create_admin", {
    cwd: "../backend",
    env: {
      ...process.env,
      VERIDIAN_DEV_DB: "e2e.sqlite3",
      ADMIN_EMAIL: adminEmail,
      ADMIN_PASSWORD: PASSWORD,
    },
    stdio: "pipe",
  });
  // Start the builder from an empty draft. portal.spec.ts replaces the draft when it seeds its own schema.
  const request = await playwright.request.newContext({ baseURL: API });
  const headers = await csrfHeaders(request);
  const login = await request.post("/api/auth/login", { headers, data: { email: adminEmail, password: PASSWORD } });
  expect(login.status()).toBe(200);
  const authed = await csrfHeaders(request);
  const cleared = await request.put("/api/schema/manage", { headers: authed, data: { fields: [] } });
  expect(cleared.status()).toBe(200);
  await request.dispose();
});

test("admin adds two fields by keyboard, publishes them, and the portal shows them with no restart", async ({
  page,
  browser,
}, testInfo) => {
  await signIn(page, adminEmail);
  await expect(page.getByRole("heading", { name: "Aplikimet e mia" })).toBeVisible();
  await page.goto("/admin/form");
  await expect(page.getByRole("heading", { name: "Dizajneri i formularit" })).toBeVisible();
  await expect(page.getByText("Formulari nuk ka ende fusha.")).toBeVisible();

  // Keyboard only: focus the palette entry, press Enter.
  await page.getByRole("button", { name: /^Tekst\b/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Fusha u shtua dhe u zgjodh.");
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri i plotë");
  await page.getByRole("switch", { name: "Fushë e detyrueshme" }).click();

  await page.getByRole("button", { name: /^Menu rënëse/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Mbulesa");
  const optionLabels = page.getByRole("textbox", { name: "Emërtimi i zgjedhjes", exact: true });
  await optionLabels.nth(0).fill("Bazë");
  await optionLabels.nth(1).fill("Plus");
  await page.getByRole("textbox", { name: "Çmimi", exact: true }).nth(1).fill("25.00");
  await expect(page.getByText(/25[.,]00/).first()).toBeVisible();

  // The publish bar counts the honest diff against the published version (none yet: two additions).
  await expect(page.getByText("2 ndryshime të pa publikuara")).toBeVisible();
  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByRole("status")).toHaveText("Draftit u ruajt.");

  await page.getByRole("button", { name: "Publiko drejtpërdrejt", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Fushë e re: Emri i plotë")).toBeVisible();
  await expect(dialog.getByText("Fushë e re: Mbulesa")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("publish-confirm-light.png") });
  await dialog.getByRole("button", { name: "Publiko ndryshimet" }).click();
  await expect(page.getByRole("status")).toHaveText("Formulari u publikua.");
  await expect(page.getByText("Versioni", { exact: false }).first()).toBeVisible();

  // A customer in a separate browser context sees the new fields without any restart.
  const clientContext = await browser.newContext();
  const client = await clientContext.newPage();
  await client.goto("/register");
  await client.getByLabel("Emri i plotë").fill("Klient Test");
  await client.getByLabel("Adresa e email-it").fill(clientEmail);
  await client.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await client.getByRole("button", { name: "Krijo llogarinë e të siguruarit" }).click();
  await expect(client.getByRole("heading", { name: "Aplikimet e mia" })).toBeVisible();
  await client.goto("/submissions/new");
  await expect(client.getByText("Emri i plotë")).toBeVisible();
  await expect(client.getByText("Mbulesa")).toBeVisible();
  await clientContext.close();
});

test("a submission opens from the admin table at a deep link that survives reload", async ({ page, browser }) => {
  // Publish a known schema through the admin API, so this test does not depend on the test above.
  await signIn(page, adminEmail);
  const adminHeaders = await csrfHeaders(page.request);
  const seeded = await page.request.put("/api/schema/manage", {
    headers: adminHeaders,
    data: {
      fields: [
        { label: "Emri i plotë", field_type: "text", required: true },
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
  expect(seeded.status()).toBe(200);
  const published = await page.request.post("/api/schema/manage/publish", { headers: adminHeaders, data: {} });
  expect(published.status()).toBe(200);

  // A customer submits through the API, in their own browser context.
  const clientContext = await browser.newContext();
  const client = await clientContext.newPage();
  await client.goto("/register");
  await client.getByLabel("Emri i plotë").fill("Deep Link Klient");
  await client.getByLabel("Adresa e email-it").fill(`deep.${run}@example.test`);
  await client.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await client.getByRole("button", { name: "Krijo llogarinë e të siguruarit" }).click();
  await expect(client.getByRole("heading", { name: "Aplikimet e mia" })).toBeVisible();

  const schema = await (await client.request.get("/api/schema")).json();
  const headers = await csrfHeaders(client.request);
  const created = await client.request.post("/api/submissions", {
    headers,
    data: {
      schema_version_id: schema.schema_version_id,
      values: {
        [schema.fields[0].field_key]: "Deep Link Klient",
        [schema.fields[1].field_key]: schema.fields[1].options[1].value,
      },
    },
  });
  expect(created.status()).toBe(200);
  const submission = await created.json();
  await clientContext.close();

  await page.goto("/admin/submissions");
  const link = page.getByRole("link", { name: submission.reference_code });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/admin/submissions/${submission.id}$`));
  await page.reload();
  await expect(page.getByRole("heading", { name: submission.reference_code })).toBeVisible();
  await expect(page.getByText("Pa shënime.")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Aplikimet dhe raportet" })).toBeVisible();
});

// The populated part needs at least one submission. The deep link test above creates one, so run this file whole.
test("the submissions table shows loading, error, empty and populated states", async ({ page, context }, testInfo) => {
  await signIn(page, adminEmail);

  // Each state gets its own tab, so one state's route handler cannot interfere with another.
  const loading = await context.newPage();
  await loading.route("**/api/submissions?scope=all**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });
  await loading.goto("/admin/submissions");
  await expect(loading.getByText("Duke ngarkuar kërkesat...")).toBeVisible();
  await loading.close();

  const failing = await context.newPage();
  await failing.route("**/api/submissions?scope=all**", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "x" }) }),
  );
  await failing.goto("/admin/submissions");
  await expect(failing.getByText("Kërkesat nuk u ngarkuan. Provo përsëri.")).toBeVisible({ timeout: 20_000 });
  await failing.screenshot({ path: testInfo.outputPath("table-error-light.png") });
  await failing.close();

  const empty = await context.newPage();
  await empty.route("**/api/submissions?scope=all**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
  await empty.goto("/admin/submissions");
  await expect(empty.getByText("Asnjë aplikim nuk përputhet me filtrin aktual.")).toBeVisible();
  await empty.screenshot({ path: testInfo.outputPath("table-empty-light.png") });
  await empty.close();

  await page.goto("/admin/submissions");
  await expect(page.getByRole("table")).toBeVisible();
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await expect(page.getByRole("table")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("table-populated-dark.png"), fullPage: true });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await expect(page.getByRole("table")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("table-populated-light.png"), fullPage: true });
});

test("admin screens have no horizontal overflow at 360px", async ({ page }) => {
  await signIn(page, adminEmail);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of ["/admin/form", "/admin/submissions"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test("the form builder renders its populated state in light and dark", async ({ page }, testInfo) => {
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const seeded = await page.request.put("/api/schema/manage", {
    headers,
    data: {
      fields: [
        { label: "Emri i plotë", field_type: "text", required: true },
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
  expect(seeded.status()).toBe(200);
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto("/admin/form");
  await expect(page.getByRole("button", { name: "Emri i plotë" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("builder-populated-light.png") });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await expect(page.getByRole("button", { name: "Emri i plotë" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("builder-populated-dark.png") });
});

test("every admin screen renders its title, fits 360px, and the settings save persists", async ({ page }) => {
  await signIn(page, adminEmail);
  await page.setViewportSize({ width: 360, height: 800 });
  const screens: [string, string][] = [
    ["/admin", "Analitika e operacioneve"],
    ["/admin/analytics", "Analitika"],
    ["/admin/users", "Lista e përdoruesve"],
    ["/admin/emails", "Verifikimi i email-eve dhe shabllonet"],
    ["/admin/logs", "SMTP dhe regjistrat e sistemit"],
    ["/admin/settings", "Faqja dhe identiteti"],
  ];
  for (const [path, title] of screens) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }

  await page.goto("/admin/settings");
  const headline = page.getByRole("textbox", { name: "Titulli kryesor mirëseardhës", exact: true });
  await headline.fill(`Titull ${run}`);
  await page.getByRole("button", { name: "Ruaj cilësimet e faqes" }).click();
  await expect(page.getByRole("status")).toHaveText("Cilësimet e faqes u ruajtën dhe u sinkronizuan në kohë reale.");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Titulli kryesor mirëseardhës", exact: true })).toHaveValue(`Titull ${run}`);
});
