import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const API = process.env.E2E_API ?? "http://127.0.0.1:8100";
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

async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Adresa e email-it").fill(email);
  await page.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  // Wait for the signed-in portal before any navigation, or a goto can race the login request.
  await expect(page.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
}

test.beforeAll(async ({ playwright }) => {
  const request = await playwright.request.newContext({ baseURL: API });
  const bootstrap = await request.get("/api/auth/bootstrap-status");
  expect(bootstrap.status()).toBe(200);
  if (!bootstrap.ok() || !(await bootstrap.json()).hasAdmin) {
    const headers = await csrfHeaders(request);
    const claimed = await request.post("/api/auth/claim-admin", {
      headers,
      data: { email: adminEmail, password: PASSWORD, full_name: "Admin E2E" },
    });
    expect(claimed.status()).toBe(200);
  } else {
    const headers = await csrfHeaders(request);
    const login = await request.post("/api/auth/login", {
      headers,
      data: { email: adminEmail, password: PASSWORD },
    });
    expect(login.status()).toBe(200);
  }
  // Start the builder from an empty draft. portal.spec.ts replaces the draft when it seeds its own schema.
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
  await expect(page.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
  await page.goto("/admin/form");
  await expect(page.getByRole("heading", { name: "Dizajneri i formularit" })).toBeVisible();
  await expect(page.getByText("Formulari nuk ka ende fusha.")).toBeVisible();

  // Keyboard only: open the add dialog, filter, and add the first result with the arrow keys.
  await page.getByRole("button", { name: "Shto fushë", exact: true }).focus();
  await page.keyboard.press("Enter");
  const addDialog = page.getByRole("dialog");
  await expect(addDialog.getByRole("textbox", { name: "Kërko fushat" })).toBeFocused();
  await page.keyboard.type("tekst i shkurtër");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("builder-status")).toHaveText("Fusha u shtua dhe u zgjodh.");
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri i plotë");
  await page.getByRole("switch", { name: "Fushë e detyrueshme" }).click();

  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await addDialog.getByRole("button", { name: /^Paketa shërbimi me çmim/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Mbulesa");
  const optionLabels = page.getByRole("textbox", { name: "Emërtimi i zgjedhjes", exact: true });
  await optionLabels.nth(0).fill("Bazë");
  await optionLabels.nth(1).fill("Plus");
  await page.getByRole("button", { name: "Më shumë cilësime" }).click();
  await page.getByRole("textbox", { name: "Çmimi", exact: true }).nth(1).fill("25.00");
  await expect(page.getByText(/25[.,]00/).first()).toBeVisible();

  // The publish bar counts the honest diff against the published version (none yet: two additions).
  await expect(page.getByText("2 ndryshime të pa publikuara")).toBeVisible();
  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti u ruajt.");

  await page.getByRole("button", { name: "Publiko drejtpërdrejt", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Fushë e re: Emri i plotë")).toBeVisible();
  await expect(dialog.getByText("Fushë e re: Mbulesa")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("publish-confirm-light.png") });
  await dialog.getByRole("button", { name: "Publiko ndryshimet" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Formulari u publikua.");
  await expect(page.getByText("Versioni", { exact: false }).first()).toBeVisible();

  // A customer in a separate browser context sees the new fields without any restart.
  const adminHeaders = await csrfHeaders(page.request);
  await provisionUser(page.request, adminHeaders, clientEmail, "Klient Test");
  const clientContext = await browser.newContext();
  const client = await clientContext.newPage();
  await signIn(client, clientEmail);
  await client.goto("/forms/default");
  await expect(client.getByText("Emri i plotë")).toBeVisible();
  await expect(client.getByText("Mbulesa")).toBeVisible();
  await clientContext.close();
});

test("admin creates an account from the users screen", async ({ page }) => {
  const createdEmail = `gui.${run}@example.test`;
  await signIn(page, adminEmail);
  await page.goto("/admin/users");

  await page.getByRole("button", { name: "Shto përdorues" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Krijo llogari të re" })).toBeVisible();
  await dialog.getByLabel("Emri", { exact: true }).fill("GUI");
  await dialog.getByLabel("Mbiemri").fill("Created User");
  await dialog.getByLabel("Adresa e email-it").fill(createdEmail);
  await dialog.getByLabel("Fjalëkalimi fillestar").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Krijo llogarinë" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(createdEmail)).toBeVisible();
  const response = await page.request.get(`${API}/api/admin/users?limit=50&offset=0`);
  expect(response.status()).toBe(200);
  const users = await response.json();
  expect(users.items).toContainEqual(expect.objectContaining({
    email: createdEmail,
    first_name: "GUI",
    last_name: "Created User",
    full_name: "GUI Created User",
  }));
});

test("admin edits client names and resets the password from the users screen", async ({ page, playwright }) => {
  const targetEmail = `manage.${run}.${Date.now()}@example.test`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  await provisionUser(page.request, headers, targetEmail, "Old Name");

  await page.goto("/admin/users");
  const row = page.getByRole("row").filter({ hasText: targetEmail });

  await row.getByRole("button", { name: /Veprimet e llogarisë/ }).click();
  await page.getByRole("menuitem", { name: "Ndrysho emrin" }).click();
  const editDialog = page.getByRole("dialog");
  await editDialog.getByLabel("Emri", { exact: true }).fill("Arta");
  await editDialog.getByLabel("Mbiemri").fill("Krasniqi");
  await editDialog.getByRole("button", { name: "Ruaj emrin" }).click();
  await expect(editDialog).toHaveCount(0);
  await expect(row).toContainText("Arta Krasniqi");

  await row.getByRole("button", { name: /Veprimet e llogarisë/ }).click();
  await page.getByRole("menuitem", { name: "Rivendos fjalëkalimin" }).click();
  const resetDialog = page.getByRole("dialog");
  await resetDialog.getByLabel("Fjalëkalimi i ri").fill("Brand-New-Client-2026!");
  await resetDialog.getByLabel("Konfirmo fjalëkalimin e ri").fill("Different-Password-2026!");
  await resetDialog.getByRole("button", { name: "Ndrysho fjalëkalimin" }).click();
  await expect(resetDialog.getByText("Fjalëkalimet nuk përputhen.")).toBeVisible();
  await resetDialog.getByLabel("Konfirmo fjalëkalimin e ri").fill("Brand-New-Client-2026!");
  await resetDialog.getByRole("button", { name: "Ndrysho fjalëkalimin" }).click();
  await expect(resetDialog).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Fjalëkalimi u ndryshua");

  const client = await playwright.request.newContext({ baseURL: API });
  const clientHeaders = await csrfHeaders(client);
  const oldPassword = await client.post("/api/auth/login", {
    headers: clientHeaders,
    data: { email: targetEmail, password: PASSWORD },
  });
  expect(oldPassword.status()).toBe(401);
  const newPassword = await client.post("/api/auth/login", {
    headers: clientHeaders,
    data: { email: targetEmail, password: "Brand-New-Client-2026!" },
  });
  expect(newPassword.status()).toBe(200);
  await client.dispose();
});

test("forgot password refuses when SMTP is unconfigured without confirming account existence", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Adresa e email-it").fill(`existing.${run}@example.test`);
  await page.getByRole("button", { name: "Dërgo kërkesën" }).click();
  const refusal = "Rivendosja e fjalëkalimit nuk është e disponueshme sepse SMTP nuk është konfiguruar.";
  await expect(page.getByRole("alert")).toHaveText(refusal);
  await page.getByLabel("Adresa e email-it").fill(`missing.${run}@example.test`);
  await page.getByRole("button", { name: "Dërgo kërkesën" }).click();
  await expect(page.getByRole("alert")).toHaveText(refusal);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("reference settings expose the complete format and save the live preview inputs", async ({ page }) => {
  await signIn(page, adminEmail);
  await page.goto("/admin/settings");

  // Site settings are shared across specs in this run; restore them when the test ends.
  const before = await (await page.request.get(`${API}/api/admin/site-settings`)).json();
  try {
  await page.getByLabel("Prefiksi i kodit të referencës").fill("INS");
  await page.getByRole("combobox", { name: "Ndarësi i kodit të referencës" }).click();
  await page.getByRole("option", { name: "Pjerrake" }).click();
  await page.getByLabel("Gjerësia e numrit të referencës").fill("5");
  await page.getByLabel("Numri i ardhshëm i referencës").fill("42");
  await expect(page.getByTestId("reference-preview")).toHaveText("INS/00042");

  await page.getByRole("button", { name: "Ruaj cilësimet e faqes" }).click();
  await expect(page.getByRole("status").last()).toContainText("u ruajtën");
  const response = await page.request.get(`${API}/api/admin/site-settings`);
  expect(response.status()).toBe(200);
  await expect(response.json()).resolves.toMatchObject({
    reference_prefix: "INS",
    reference_separator: "/",
    reference_width: 5,
    reference_next: 42,
  });
  } finally {
    const headers = await csrfHeaders(page.request);
    // reference_next can never decrease, so keep whichever counter is higher.
    const current = await (await page.request.get(`${API}/api/admin/site-settings`)).json();
    const restored = await page.request.put(`${API}/api/admin/site-settings`, {
      headers,
      data: { ...before, reference_next: Math.max(before.reference_next, current.reference_next) },
    });
    expect(restored.status()).toBe(200);
  }
});

test("SMTP configuration is discoverable beside email templates", async ({ page }) => {
  await signIn(page, adminEmail);
  await page.goto("/admin/emails");

  await expect(page.getByRole("link", { name: "Hap cilësimet SMTP" })).toBeVisible();
  await expect(page.getByLabel("Serveri SMTP")).toHaveCount(0);
  await page.goto("/admin/emails?tab=smtp");
  await expect(page).toHaveURL(/\/admin\/settings#smtp$/);
  await expect(page.locator("#smtp")).toBeInViewport();
  await expect(page.locator("#smtp")).toBeFocused();
  await expect(page.getByRole("heading", { name: "Konfigurimi i serverit SMTP" })).toBeVisible();
  await expect(page.getByLabel("Serveri SMTP")).toBeVisible();
  await expect(page.getByLabel("Porta", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Email-i i dërguesit")).toBeVisible();
  await expect(page.getByLabel("Fjalëkalimi SMTP")).toHaveValue("");
  await page.getByRole("button", { name: "Dërgo email provë" }).click();
  await expect(page.getByRole("status")).toContainText("Emaili provë u regjistrua lokalisht");
  await page.reload();
  await expect(page.getByLabel("Fjalëkalimi SMTP")).toHaveValue("");
  const smtpSecret = `smtp-secret-${run}`;
  const smtpPassword = page.locator('#smtp input[type="password"]');
  await smtpPassword.fill(smtpSecret);
  await page.locator('#smtp button[type="submit"]').click();
  await expect(page.getByRole("status").last()).toContainText(/u ruajt/);
  await expect(page.locator("#smtp").getByText(/Fjal.*ruajtur/)).toBeVisible();
  await expect(smtpPassword).toHaveValue("");
  await page.reload();
  await expect(smtpPassword).toHaveValue("");
  await expect(page.locator("#smtp").getByText(/Fjal.*ruajtur/)).toBeVisible();
  const smtp = await page.request.get(`${API}/api/admin/smtp`);
  const smtpText = await smtp.text();
  expect(smtp.status()).toBe(200);
  expect(smtpText).not.toContain(smtpSecret);
  expect(JSON.parse(smtpText)).not.toHaveProperty("password");
  await page.locator('#smtp input[type="email"]').nth(1).fill(adminEmail);
  await page.locator('#smtp button[type="submit"]').click();
  await expect(page.getByRole("status").last()).toContainText(/u ruajt/);
  await expect(page.locator("#smtp").getByText(/Fjal.*ruajtur/)).toBeVisible();

  await page.goto("/admin/logs");
  await expect(page.getByRole("heading", { name: "Regjistrat e sistemit" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Konfigurimi i serverit SMTP" })).toHaveCount(0);
});

test("a submission opens in a right sheet and supports approval email resend", async ({ page, browser }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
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
  const deepEmail = `deep.${run}@example.test`;
  await provisionUser(page.request, adminHeaders, deepEmail, "Deep Link Klient");
  const clientContext = await browser.newContext();
  const client = await clientContext.newPage();
  await signIn(client, deepEmail);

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
  const trigger = page.getByRole("button", { name: submission.reference_code });
  await expect(trigger).toBeVisible();
  await trigger.click();
  await expect(page).toHaveURL(new RegExp(`/admin/submissions\\?submission=${submission.id}$`));
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: submission.reference_code })).toBeVisible();
  await expect
    .poll(() => dialog.evaluate((node) => node.getBoundingClientRect().width))
    .toBeGreaterThan(720);
  await expect
    .poll(() => dialog.evaluate((node) => node.getBoundingClientRect().width))
    .toBeLessThanOrEqual(800);
  await expect(dialog.getByRole("heading", { name: "Të dhënat e aplikantit" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Përgjigjet dhe çmimi" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Ridërgo emailin" })).toBeDisabled();
  await expect(dialog.getByTestId("submission-persistent-actions")).toBeVisible();
  await expect.poll(() => dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("submission-detail-1440-pending-light.png") });
  await expect(dialog.getByText("Pa shënime.")).toBeVisible();
  const footerBox = await dialog.getByTestId("submission-persistent-actions").evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { top: rect.top, bottom: rect.bottom, viewportHeight: window.innerHeight };
  });
  expect(footerBox.bottom).toBeLessThanOrEqual(footerBox.viewportHeight);
  expect(footerBox.top).toBeGreaterThanOrEqual(0);
  await dialog.getByRole("button", { name: "Mirato aplikimin" }).click();
  await expect(dialog.getByRole("button", { name: "Ridërgo emailin" })).toBeEnabled();
  await dialog.getByRole("button", { name: "Ridërgo emailin" }).click();
  const resendDialog = page.getByRole("dialog").last();
  await expect(resendDialog.getByText(deepEmail)).toBeVisible();
  await resendDialog.getByRole("button", { name: "Konfirmo ridërgimin" }).click();
  await expect(dialog.getByRole("status")).toContainText("Emaili u ruajt, por nuk u dërgua");
  await page.reload();
  const reopened = page.getByRole("dialog");
  await expect(reopened.getByRole("heading", { name: submission.reference_code })).toBeVisible();
  await expect(reopened.getByRole("button", { name: "Ridërgo emailin" })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("submission-detail-1440-approved-light.png") });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({ path: testInfo.outputPath("submission-detail-1440-approved-dark.png") });
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => reopened.evaluate((node) => node.getBoundingClientRect().width)).toBeLessThanOrEqual(343);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await reopened.getByTestId("submission-scroll-region").evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await expect(reopened.getByTestId("submission-persistent-actions")).toBeVisible();
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.screenshot({ path: testInfo.outputPath("submission-detail-375-approved-light.png") });
  await page.keyboard.press("Tab");
  await expect.poll(() => reopened.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await page.screenshot({ path: testInfo.outputPath("submission-detail-375-approved-dark.png") });
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Mbyll" }).click();
  await expect(page.getByRole("heading", { name: "Aplikimet & raportet PDF" })).toBeVisible();

  // The standalone route still renders for direct links.
  await page.goto(`/admin/submissions/${submission.id}`);
  await expect(page.getByRole("heading", { name: submission.reference_code })).toBeVisible();
  await expect(page.getByText("Pa shënime.")).toBeVisible();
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
  await expect(empty.getByText("Nuk ka aplikime për të shfaqur.")).toBeVisible();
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

test("area chart labels do not repeat or overlap in the real 800px plot", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.route("**/api/submissions?scope=all*", (route) =>
    route.fulfill({
      json: [{
        id: 1,
        reference_code: "VC-CHART-1",
        status: "approved",
        created_at: new Date().toISOString(),
        calculated_price: "123456.78",
      }],
    }),
  );
  await signIn(page, adminEmail);
  await page.goto("/admin");
  const chart = page.locator('svg[role="img"]').first();
  await expect(chart).toBeVisible();
  await chart.evaluate((svg) => {
    if (svg.parentElement) svg.parentElement.style.width = "800px";
  });
  await expect.poll(() => chart.getAttribute("viewBox")).toMatch(/^0 0 800 /);
  const labels = await chart.evaluate((svg) =>
    Array.from(svg.querySelectorAll<SVGTextElement>(".chart-x-label"), (label) => {
      const box = label.getBBox();
      return { text: label.textContent, left: box.x, right: box.x + box.width };
    }),
  );
  expect(labels.length).toBeGreaterThan(2);
  expect(new Set(labels.map((label) => label.text)).size).toBe(labels.length);
  expect(labels[0].left).toBeGreaterThanOrEqual(0);
  expect(labels[labels.length - 1].right).toBeLessThanOrEqual(800);
  for (let index = 1; index < labels.length; index += 1) {
    expect(labels[index].left, `${labels[index - 1].text} and ${labels[index].text} overlap`).toBeGreaterThanOrEqual(labels[index - 1].right);
  }
});

test("area chart endpoint labels reserve space for wider formatted dates", async ({ page }) => {
  await page.addInitScript(() => {
    const nativeGetBBox = SVGTextElement.prototype.getBBox;
    Object.defineProperty(SVGTextElement.prototype, "getBBox", {
      configurable: true,
      value: function (this: SVGTextElement) {
        const box = nativeGetBBox.call(this);
        if (!this.classList.contains("chart-x-label") && !this.classList.contains("chart-x-measure")) return box;
        const width = 50;
        const delta = width - box.width;
        const anchor = this.getAttribute("text-anchor");
        const x = box.x - (anchor === "middle" ? delta / 2 : anchor === "end" ? delta : 0);
        return { ...box, x, width };
      },
    });
  });
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.route("**/api/submissions?scope=all*", (route) =>
    route.fulfill({
      json: [{
        id: 1,
        reference_code: "VC-CHART-WIDE-1",
        status: "approved",
        created_at: new Date().toISOString(),
        calculated_price: "123456.78",
      }],
    }),
  );
  await signIn(page, adminEmail);
  await page.goto("/admin");
  const chart = page.locator('svg[role="img"]').first();
  await expect(chart).toBeVisible();
  await chart.evaluate((svg) => {
    if (svg.parentElement) svg.parentElement.style.width = "800px";
  });
  await expect.poll(() => chart.getAttribute("viewBox")).toMatch(/^0 0 800 /);
  const labels = await chart.evaluate((svg) =>
    Array.from(svg.querySelectorAll<SVGTextElement>(".chart-x-label"), (label) => {
      const box = label.getBBox();
      return { text: label.textContent, left: box.x, right: box.x + box.width };
    }),
  );
  expect(labels.length).toBeGreaterThan(2);
  expect(new Set(labels.map((label) => label.text)).size).toBe(labels.length);
  expect(labels[0].left).toBeGreaterThanOrEqual(0);
  expect(labels[labels.length - 1].right).toBeLessThanOrEqual(800);
  const axisGap = await chart.evaluate((svg) => {
    const rootSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const gap = Number.parseFloat(getComputedStyle(svg).getPropertyValue("--chart-axis-gap"));
    return rootSize * gap;
  });
  const widestLabel = Math.max(...labels.map((label) => label.right - label.left));
  const secondLabelCenter = (labels[1].left + labels[1].right) / 2;
  const penultimateLabelCenter = (labels[labels.length - 2].left + labels[labels.length - 2].right) / 2;
  expect(secondLabelCenter - labels[0].left).toBeGreaterThanOrEqual(widestLabel * 1.5 + axisGap);
  expect(labels[labels.length - 1].right - penultimateLabelCenter).toBeGreaterThanOrEqual(widestLabel * 1.5 + axisGap);
  for (let index = 1; index < labels.length; index += 1) {
    expect(labels[index].left, `${labels[index - 1].text} and ${labels[index].text} overlap`).toBeGreaterThanOrEqual(labels[index - 1].right);
  }
});

test("every admin screen renders its title, fits 360px, and the settings save persists", async ({ page }) => {
  await signIn(page, adminEmail);
  const currentSettings = await (await page.request.get(`${API}/api/admin/site-settings`)).json();
  const seededSettings = await page.request.put("/api/admin/site-settings", {
    headers: await csrfHeaders(page.request),
    data: {
      ...currentSettings,
      site_tagline: "Line one\nLine two",
      footer_note: "Footer one\nFooter two",
      maintenance_banner: "Seed banner",
    },
  });
  expect(seededSettings.status()).toBe(200);
  await page.setViewportSize({ width: 360, height: 800 });
  const screens: [string, string][] = [
    ["/admin", "Analitika operative"],
    ["/admin/analytics", "Analitika operative"],
    ["/admin/users", "Lista e përdoruesve"],
    ["/admin/emails", "Verifikimi i email-eve dhe shabllonet"],
    ["/admin/logs", "Regjistrat e sistemit"],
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
  await expect(page.getByRole("textbox", { name: "Nëntitulli / Departamenti", exact: true })).toHaveJSProperty("tagName", "INPUT");
  await expect(page.getByRole("textbox", { name: "Përshkrimi i portalit", exact: true })).toHaveJSProperty("tagName", "TEXTAREA");
  await expect(page.getByRole("textbox", { name: "Nënshkrimi në fund të PDF", exact: true })).toHaveJSProperty("tagName", "INPUT");
  await expect(page.getByRole("textbox", { name: "Përshkrimi i portalit", exact: true })).toHaveAttribute("rows", "2");
  await expect(page.getByRole("textbox", { name: "Nëntitulli / Departamenti", exact: true })).toHaveValue("Line one Line two");
  await expect(page.getByRole("textbox", { name: "Nënshkrimi në fund të PDF", exact: true })).toHaveValue("Footer one Footer two");
  const headline = page.getByRole("textbox", { name: "Titulli kryesor mirëseardhës", exact: true });
  await headline.fill(`Titull ${run}`);
  const banner = page.locator('textarea[maxlength="300"]');
  const nearLimitValue = "x ".repeat(135);
  const bannerId = await banner.getAttribute("id");
  const describedBy = (await banner.getAttribute("aria-describedby"))?.split(" ") ?? [];
  expect(describedBy).toContain(`${bannerId}-count-description`);
  const visualCount = page.locator(`[id="${bannerId}-count"]`);
  await expect(visualCount).toHaveText("11/300");
  await expect(visualCount).toHaveAttribute("aria-hidden", "true");
  await expect(visualCount).not.toHaveAttribute("aria-live", "polite");
  const announcement = page.locator(`[id="${bannerId}-count-announcement"]`);
  await expect(announcement).toHaveText("");
  await banner.fill(nearLimitValue);
  await expect(announcement).toHaveText("");
  await banner.fill(`${nearLimitValue}x`);
  await expect(announcement).toContainText("271/300");
  await banner.fill(`${nearLimitValue}xx`);
  await expect(announcement).toContainText("271/300");
  await banner.fill("x ".repeat(150));
  await expect(announcement).toContainText("300/300");
  await banner.fill(`${"x ".repeat(149)}x`);
  await expect(announcement).toHaveText("");
  await banner.fill(`Njoftimi i parë ${run}\nNjoftimi i dytë`);
  await expect(page.getByRole("alert").filter({ hasText: `Njoftimi i parë ${run}` }).locator(".whitespace-pre-line")).toHaveText(`Njoftimi i parë ${run}\nNjoftimi i dytë`);
  const description = page.getByRole("textbox", { name: "Përshkrimi i portalit", exact: true });
  await description.fill(`Rreshti i parë ${run}\nRreshti i dytë`);
  await expect(page.locator("p.whitespace-pre-line").filter({ hasText: `Rreshti i parë ${run}` })).toHaveText(`Rreshti i parë ${run}\nRreshti i dytë`);
  await page.getByRole("button", { name: "Ruaj cilësimet e faqes" }).click();
  await expect(page.getByRole("status")).toHaveText("Cilësimet e faqes u ruajtën dhe u sinkronizuan në kohë reale.");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Titulli kryesor mirëseardhës", exact: true })).toHaveValue(`Titull ${run}`);
  await expect(page.getByRole("textbox", { name: "Përshkrimi i portalit", exact: true })).toHaveValue(`Rreshti i parë ${run}\nRreshti i dytë`);
  await expect(page.locator('textarea[maxlength="300"]')).toHaveValue(`Njoftimi i parë ${run}\nNjoftimi i dytë`);
  await expect(visualCount).toHaveText(`${(`Njoftimi i parë ${run}\nNjoftimi i dytë`).length}/300`);
});
