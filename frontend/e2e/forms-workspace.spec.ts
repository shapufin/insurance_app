import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const API = process.env.E2E_API ?? "http://127.0.0.1:8123";
const DEV_DB = process.env.APP_DEV_DB ?? "";
const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../backend");
const PYTHON_EXE = path.join(BACKEND_DIR, process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
const PASSWORD = "Vertet-Portal-E2E-2026";
process.env.E2E_RUN_ID ??= `${Date.now()}`;
const run = process.env.E2E_RUN_ID;
const adminEmail = `admin.${run}@example.test`;
const portalEmail = `ws.klient.${run}@example.test`;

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
  await expect(page.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
}

// Real rendered contrast for an element: walks up to the first opaque background.
// Runs inside the page, so it must stay self-contained.
function renderedContrast(el: Element): number {
  const channels = (value: string) => (value.match(/[\d.]+/g) ?? []).map(Number);
  const luminance = (rgb: number[]) => {
    const [r, g, b] = rgb.map((channel) => {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const foreground = luminance(channels(getComputedStyle(el).color));
  let node: Element | null = el;
  while (node) {
    const rgba = channels(getComputedStyle(node).backgroundColor);
    if (rgba.length >= 3 && (rgba.length < 4 || rgba[3] > 0)) {
      const background = luminance(rgba.slice(0, 3));
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    }
    node = node.parentElement;
  }
  return 0;
}

test.beforeAll(async ({ playwright }) => {
  if (!DEV_DB) {
    throw new Error("APP_DEV_DB must be set by playwright.forms.config.ts");
  }
  execFileSync(PYTHON_EXE, ["manage.py", "create_admin"], {
    cwd: BACKEND_DIR,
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
  const authed = await csrfHeaders(request);

  const userRes = await request.post("/api/admin/users", {
    headers: authed,
    data: { email: portalEmail, password: PASSWORD, full_name: "Klient Workspace", role: "user" },
  });
  expect([200, 409]).toContain(userRes.status());
  await request.dispose();
});

test("admin catalogue covers loading, error, empty, search, filter, and create validation", async ({
  page,
  context,
}) => {
  await signIn(page, adminEmail);

  const loadingPage = await context.newPage();
  await loadingPage.route("**/api/admin/forms**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await loadingPage.goto("/admin/forms");
  await expect(loadingPage.getByText("Duke ngarkuar formularët...")).toBeVisible();
  await loadingPage.close();

  const errorPage = await context.newPage();
  await errorPage.route("**/api/admin/forms**", (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "err" }) }),
  );
  await errorPage.goto("/admin/forms");
  await expect(errorPage.getByText("Formularët nuk u ngarkuan. Provo përsëri.")).toBeVisible({
    timeout: 20_000,
  });
  await errorPage.close();

  const emptyPage = await context.newPage();
  await emptyPage.route("**/api/admin/forms**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total_count: 0, has_more: false }),
    }),
  );
  await emptyPage.goto("/admin/forms");
  await expect(emptyPage.getByText("Nuk ka ende formularë")).toBeVisible();
  await emptyPage.close();

  await page.goto("/admin/forms");
  await expect(page.getByRole("heading", { level: 1, name: "Formularët e sigurimit" })).toBeVisible();

  // Create form dialog: validation, duplicate title allowed, duplicate key 409 rejected.
  await page.getByRole("button", { name: "Krijo formular" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Krijo formularin" }).click();
  await expect(dialog.getByText("Shkruani titullin e formularit.")).toBeVisible();

  const formKeyA = `ws-a-${run}`;
  await dialog.getByLabel("Titulli i formularit").fill("Sigurimi Kasko");
  await dialog.getByLabel("Çelësi i formularit").fill(formKeyA);
  await dialog.getByLabel("Përshkrimi").fill("Mbulim i plotë për automjetin");
  await dialog.getByRole("button", { name: "Krijo formularin" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/forms/${formKeyA}$`));

  await page.goto("/admin/forms");
  await page.getByRole("button", { name: "Krijo formular" }).click();
  const dialog2 = page.getByRole("dialog");
  // Same title with same key returns 409 inline.
  await dialog2.getByLabel("Titulli i formularit").fill("Sigurimi Kasko");
  await dialog2.getByLabel("Çelësi i formularit").fill(formKeyA);
  await dialog2.getByRole("button", { name: "Krijo formularin" }).click();
  await expect(dialog2.getByRole("alert")).toContainText("ekziston");

  // Duplicate display title with distinct key succeeds.
  const formKeyB = `ws-b-${run}`;
  await dialog2.getByLabel("Çelësi i formularit").fill(formKeyB);
  await dialog2.getByRole("button", { name: "Krijo formularin" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/forms/${formKeyB}$`));

  // Search and status filter on catalogue.
  await page.goto("/admin/forms");
  await page.getByLabel("Kërko formular").fill(formKeyA);
  await expect(page.locator("tbody tr:visible").getByText(formKeyA)).toBeVisible();
  await expect(page.getByText(formKeyB)).toHaveCount(0);
  await page.getByRole("tab", { name: "Publikuar" }).click();
  await expect(page.getByText("Nuk u gjet asnjë formular")).toBeVisible();
  await page.getByRole("button", { name: "Pastro filtrat" }).click();
  await expect(page.locator("tbody tr:visible").getByText(formKeyB)).toBeVisible();
});

test("catalogue offers confirmed draft deletion on mobile and archive for published forms", async ({ page }) => {
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const draftKey = `ws-delete-${run}`;
  const draft = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Draft për fshirje", key: draftKey },
  });
  expect(draft.status()).toBe(200);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/admin/forms");
  await expect(page.getByText(draftKey).first()).toBeVisible();
  const draftRow = page.getByRole("row").filter({ hasText: draftKey }).first();
  await draftRow.getByRole("button", { name: "Fshi draftin" }).click();
  const deleteDialog = page.getByRole("dialog");
  await expect(deleteDialog.getByRole("heading", { name: "Fshi draftin?" })).toBeVisible();
  await expect(deleteDialog.getByText(/do të fshihet bashkë/)).toBeVisible();
  await deleteDialog.getByRole("button", { name: "Fshi formularin" }).click();
  await expect(page.getByRole("status").last()).toContainText("u fshi");
  await expect(page.getByText(draftKey)).toHaveCount(0);

  const publishedKey = `ws-archive-${run}`;
  const publishedDraft = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Formular për arkivim", key: publishedKey },
  });
  expect(publishedDraft.status()).toBe(200);
  const withField = await page.request.put(`/api/admin/forms/${publishedKey}/draft`, {
    headers,
    data: {
      draft_revision: (await publishedDraft.json()).draft_revision,
      fields: [{ label: "Emri", field_type: "text", required: true }],
    },
  });
  expect(withField.status()).toBe(200);
  const publish = await page.request.post(`/api/admin/forms/${publishedKey}/publish`, {
    headers,
    data: { draft_revision: (await withField.json()).draft_revision, expected_latest_version: null },
  });
  expect(publish.status()).toBe(200);

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/admin/forms");
  await expect(page.getByText(publishedKey).last()).toBeVisible();
  const publishedRow = page.getByRole("row").filter({ hasText: publishedKey }).first();
  await publishedRow.getByRole("button", { name: "Arkivo formularin" }).click();
  const archiveDialog = page.getByRole("dialog");
  await expect(archiveDialog.getByRole("heading", { name: "Arkivo formularin?" })).toBeVisible();
  await archiveDialog.getByRole("button", { name: "Konfirmo arkivimin" }).click();
  await expect(page.getByRole("status").last()).toContainText("u arkivua");
  await expect(page.getByText(publishedKey).last()).toBeVisible();
  await expect(publishedRow.getByRole("button", { name: "Fshi draftin" })).toHaveCount(0);
});

test("editor supports visual actions, JSON validation/reset, zero-mutation Preview, and explicit Save before Publish", async ({
  page,
}) => {
  const formKey = `ws-editor-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Auto Kasko", key: formKey, description: "Policë kasko" },
  });
  expect(created.status()).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  await expect(page.getByRole("heading", { level: 1, name: "Dizajneri i formularit" })).toBeVisible();

  // Add Text field, verify active toggle and label.
  await page.getByRole("button", { name: /^Tekst\b/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri");
  await page.getByRole("switch", { name: "Fushë e detyrueshme" }).click();

  // Toggle active off -> canvas badge shows "Jo aktive" -> toggle back on (inside "Më shumë cilësime").
  await page.getByRole("button", { name: "Më shumë cilësime" }).click();
  await page.getByRole("switch", { name: "Fushë aktive" }).click();
  await expect(page.getByText("Jo aktive")).toBeVisible();
  await page.getByRole("switch", { name: "Fushë aktive" }).click();

  // Add Select field with option value, price delta, and multiplier.
  await page.getByRole("button", { name: /^Menu rënëse/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Paketa");
  await page.getByRole("textbox", { name: "Emërtimi i zgjedhjes", exact: true }).nth(0).fill("Bazë");
  await page.getByRole("button", { name: "Më shumë cilësime" }).click();
  await page.getByRole("textbox", { name: "Vlera e opsionit", exact: true }).nth(0).fill("base");
  await page.getByRole("textbox", { name: "Çmimi", exact: true }).nth(0).fill("100.00");
  await page.getByRole("textbox", { name: "Emërtimi i zgjedhjes", exact: true }).nth(1).fill("VIP");
  await page.getByRole("textbox", { name: "Vlera e opsionit", exact: true }).nth(1).fill("vip");
  await page.getByRole("textbox", { name: "Çmimi", exact: true }).nth(1).fill("200.00");
  await page.getByRole("textbox", { name: "Shumëzuesi", exact: true }).nth(1).fill("1.2");

  // Publish must stay disabled while there are unsaved draft edits.
  await expect(page.getByText("Ruani draftin para publikimit.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Publiko drejtpërdrejt" })).toBeDisabled();

  // Save draft, then duplicate and test insert-between + move + delete.
  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Drafti u ruajt.");

  // Publish v1 so we can verify draft edits/deletions later leave v1 intact.
  await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).click();
  const pubDialog = page.getByRole("dialog");
  await expect(pubDialog.getByText(/Auto Kasko -> Versioni 1/)).toBeVisible();
  await pubDialog.getByRole("button", { name: "Publiko ndryshimet" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Formulari u publikua.");

  // Duplicate "Paketa", insert-between, then remove duplicated field.
  await page.getByRole("button", { name: "Dubliko fushën" }).nth(1).click();
  await expect(page.getByRole("status").last()).toHaveText("Fusha u dublikua.");
  await expect(page.getByRole("button", { name: /Paketa \(kopje\)/ })).toBeVisible();

  await page.getByRole("button", { name: "Shto fushë këtu" }).first().click();
  await page.getByRole("button", { name: "Po ose jo", exact: true }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Shtesë e përkohshme");

  // Mode switching: Visual -> Të avancuara -> Skema JSON preserves unsaved draft, validates invalid JSON, resets cleanly.
  await page.getByRole("button", { name: /Të avancuara/ }).click();
  await page.getByRole("menuitem", { name: "Skema JSON" }).click();
  const jsonBox = page.getByLabel("JSON i skemës së fushave");
  await expect(jsonBox).toContainText("Shtesë e përkohshme");

  // Forbidden SQL/arbitrary keys or textarea type fail local validation and block Save.
  await jsonBox.fill(JSON.stringify({ fields: [{ label: "Bad", field_type: "textarea" }], sql: "SELECT 1" }));
  await expect(page.getByText("Gabime në skemën JSON")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ruaj draftin" })).toBeDisabled();

  // Invalid syntax fails local validation.
  await jsonBox.fill("{ broken");
  await expect(page.getByRole("alert").getByText("JSON nuk është sintaksorisht i vlefshëm.")).toBeVisible();

  // Reset to saved draft restores clean saved fields.
  await page.getByRole("button", { name: "Rikthe draftin e ruajtur" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Drafti i ruajtur u rikthye.");

  // Preview mode: verify 0 API requests while switching to Preview, interacting, and submitting locally.
  await page.getByRole("tab", { name: "Vizuale" }).click();
  await page.getByRole("button", { name: /^Tekst\b/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Fushë parapamje");

  const previewRequests: string[] = [];
  const onReq = (req: import("@playwright/test").Request) => {
    if (req.url().includes("/api/")) previewRequests.push(`${req.method()} ${req.url()}`);
  };
  page.on("request", onReq);

  await page.getByRole("tab", { name: "Parapamje" }).click();
  await expect(page.getByText(/Parapamje lokale e draftit/)).toBeVisible();
  await page.getByLabel("Emri").fill("Test Preview");
  await page.getByRole("button", { name: "Simulo dorëzimin (vetëm parapamje)" }).click();
  await expect(page.getByText("Parapamje: forma kaloi validimin lokal, por nuk u dorëzua dhe nuk u ruajt.")).toBeVisible();

  page.off("request", onReq);
  expect(previewRequests).toEqual([]);

  // Switching back to Visual preserves the unsaved field, and published v1 in portal does NOT include it.
  await page.getByRole("tab", { name: "Vizuale" }).click();
  await expect(page.getByRole("button", { name: /Fushë parapamje/ })).toBeVisible();

  const portalPublished = await (await page.request.get(`/api/forms/${formKey}`)).json();
  expect(portalPublished.fields.map((f: { label: string }) => f.label)).toEqual(["Emri", "Paketa"]);
});

test("stale draft save returns 409 conflict while preserving local edits", async ({ page }) => {
  const formKey = `ws-conflict-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  expect(
    (
      await page.request.post("/api/admin/forms", {
        headers,
        data: { title: "Konflikt Test", key: formKey },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.put(`/api/admin/forms/${formKey}/draft`, {
        headers,
        data: {
          draft_revision: 1,
          fields: [{ label: "Fusha Bazë", field_type: "text", required: false }],
        },
      })
    ).status(),
  ).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  await page.getByRole("button", { name: /Fusha Bazë/ }).click();
  const labelInput = page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true });
  await labelInput.fill("Ndryshim Lokal");

  // Simulate another admin saving revision 2 -> 3 behind the scenes.
  const otherSave = await page.request.put(`/api/admin/forms/${formKey}/draft`, {
    headers,
    data: {
      draft_revision: 2,
      fields: [{ label: "Ndryshim Tjetër", field_type: "text", required: false }],
    },
  });
  expect(otherSave.status()).toBe(200);

  // Clicking Save triggers 409 conflict, shows conflict banner, and retains "Ndryshim Lokal".
  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByText("Konflikt i ruajtjes së draftit")).toBeVisible();
  await expect(labelInput).toHaveValue("Ndryshim Lokal");

  // Overwrite with local edits succeeds.
  await page.getByRole("button", { name: "Mbishkruaj me versionin tim" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Drafti u ruajt.");
  await expect(page.getByText("Konflikt i ruajtjes së draftit")).toHaveCount(0);
});

test("form design and field rows can be configured and saved from the editor", async ({ page }, testInfo) => {
  const formKey = `ws-layout-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Formulari me rreshta", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  await expect(page.getByRole("heading", { level: 1, name: "Dizajneri i formularit" })).toBeVisible();
  await page.getByRole("button", { name: /^Tekst\b/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri");
  await page.getByRole("button", { name: /^Tekst\b/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Mbiemri");
  await page.getByRole("button", { name: "Bashko me fushën pas" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Fushat u bashkuan në një rresht.");

  await page.getByRole("button", { name: "Variant i ri" }).click();
  await page.getByRole("textbox", { name: "Çelësi i variantit" }).fill("warm");
  await page.getByRole("textbox", { name: "Titulli i variantit" }).fill("I ngrohtë");
  await page.getByRole("combobox", { name: "Sfondi" }).click();
  await page.getByRole("option", { name: "Natë" }).click();
  await page.getByRole("combobox", { name: "Ngjyra theksuese" }).click();
  await page.getByRole("option", { name: "Qelibar" }).click();
  await page.getByRole("button", { name: "Ruaj variantin" }).click();
  await expect(page.getByText("Varianti u ruajt.", { exact: true })).toBeVisible();
  const swatch = page.getByTestId("form-design-preview");
  await expect(swatch).toHaveAttribute("data-form-surface", "night");
  await expect(swatch).toHaveAttribute("data-form-accent", "amber");
  // The swatch must actually paint the chosen tokens, not just carry attributes.
  await expect
    .poll(() => swatch.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe("rgb(23, 37, 42)");
  await expect
    .poll(() =>
      swatch
        .locator(".form-design-swatch-accent")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    )
    .toBe("rgb(164, 91, 20)");
  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Drafti u ruajt.");
  await page.getByRole("tab", { name: "Parapamje" }).click();
  await expect(page.locator('form[data-form-surface="night"]')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("custom-form-design-preview.png"), fullPage: true });

  const saved = await page.request.get(`/api/admin/forms/${formKey}`);
  expect(saved.status()).toBe(200);
  const detail = await saved.json();
  expect(detail.design).toBe("warm");
  expect(detail.fields).toHaveLength(2);
  expect(detail.fields[0].row_key).toBeTruthy();
  expect(detail.fields[0].row_key).toBe(detail.fields[1].row_key);
  expect(detail.fields.map((field: { col_span: number }) => field.col_span)).toEqual([6, 6]);

  const publishResponse = await page.request.post(`/api/admin/forms/${formKey}/publish`, {
    headers: await csrfHeaders(page.request),
    data: { draft_revision: detail.draft_revision, expected_latest_version: null },
  });
  expect(publishResponse.status()).toBe(200);
  const published = await page.request.get(`/api/forms/${formKey}`);
  expect((await published.json()).design_tokens).toEqual({
    surface: "night",
    accent: "amber",
    density: "comfortable",
    corners: "soft",
  });
});

test("night form surface keeps typed and error text readable", async ({ page }) => {
  const formKey = `ws-night-${run}`;
  await signIn(page, adminEmail);
  const created = await page.request.post("/api/admin/forms", {
    headers: await csrfHeaders(page.request),
    data: { title: "Formulari i natës", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);

  const detail = await (await page.request.get(`/api/admin/forms/${formKey}`)).json();
  const saved = await page.request.put(`/api/admin/forms/${formKey}/draft`, {
    headers: await csrfHeaders(page.request),
    data: {
      draft_revision: detail.draft_revision,
      design_tokens: { surface: "night", accent: "amber", density: "comfortable", corners: "soft" },
      fields: [{ label: "Emri", field_type: "text", required: true }],
    },
  });
  expect(saved.status()).toBe(200);
  const draft = await saved.json();
  const published = await page.request.post(`/api/admin/forms/${formKey}/publish`, {
    headers: await csrfHeaders(page.request),
    data: { draft_revision: draft.draft_revision, expected_latest_version: null },
  });
  expect(published.status()).toBe(200);

  await page.goto(`/forms/${formKey}`);
  const form = page.locator('form[data-form-surface="night"]');
  await expect(form).toBeVisible();

  // An empty required submit renders the field error without leaving the page.
  await form.getByRole("button", { name: /Dorëzo aplikimin/ }).click();
  const error = form.getByText(/Emri.*fushë e detyrueshme/);
  await expect(error).toBeVisible();
  expect(await error.evaluate(renderedContrast)).toBeGreaterThanOrEqual(4.5);

  const input = form.getByRole("textbox", { name: "Emri" });
  await input.fill("Anëtar");
  // The input must paint the dark surface, not white under night text.
  await expect
    .poll(() => input.evaluate((el) => getComputedStyle(el).backgroundColor))
    .toBe("rgb(31, 48, 54)");
  expect(await input.evaluate(renderedContrast)).toBeGreaterThanOrEqual(4.5);
});

test("portal shows only published forms, scopes quote/submit, and enforces immediate retirement", async ({
  page,
  browser,
}) => {
  const liveKey = `ws-live-${run}`;
  const draftKey = `ws-draft-${run}`;
  await signIn(page, adminEmail);
  const adminHeaders = await csrfHeaders(page.request);

  expect(
    (
      await page.request.post("/api/admin/forms", {
        headers: adminHeaders,
        data: { title: "Sigurimi Udhëtimi", key: liveKey, description: "Për udhëtime jashtë vendit" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.put(`/api/admin/forms/${liveKey}/draft`, {
        headers: adminHeaders,
        data: {
          draft_revision: 1,
          fields: [
            { label: "Destinacioni", field_type: "text", required: true },
            {
              label: "Paketa",
              field_type: "select",
              required: true,
              options: [
                { value: "std", label: "Standard", price_delta: "100.00" },
                { value: "vip", label: "VIP", price_delta: "200.00", price_multiplier: "1.2" },
              ],
            },
          ],
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.post(`/api/admin/forms/${liveKey}/publish`, {
        headers: adminHeaders,
        data: { draft_revision: 2, expected_latest_version: null },
      })
    ).status(),
  ).toBe(200);

  // Create an unpublished draft form; user must never see it.
  expect(
    (
      await page.request.post("/api/admin/forms", {
        headers: adminHeaders,
        data: { title: "Draft Sekret", key: draftKey },
      })
    ).status(),
  ).toBe(200);

  // Regular user session: confirm public signup remains absent before sign-in.
  const userCtx = await browser.newContext();
  const userPage = await userCtx.newPage();
  await userPage.goto("/register");
  await expect(userPage).toHaveURL(/\/login$/);
  const regResp = await userPage.request.post("/api/auth/register", {
    headers: await csrfHeaders(userPage.request),
    data: { email: `unauth.${run}@example.test`, password: PASSWORD, full_name: "Unauth" },
  });
  expect(regResp.status()).toBe(404);

  await signIn(userPage, portalEmail);

  // Non-admin is blocked from admin form endpoints (403).
  expect((await userPage.request.get("/api/admin/forms")).status()).toBe(403);
  expect((await userPage.request.get(`/api/forms/${draftKey}`)).status()).toBe(404);

  await userPage.goto("/forms");
  await expect(userPage.getByRole("heading", { level: 1, name: "Formularët e disponueshëm" })).toBeVisible();
  await expect(userPage.getByText("Sigurimi Udhëtimi")).toBeVisible();
  await expect(userPage.getByText("Draft Sekret")).toHaveCount(0);

  // Start form and submit.
  await userPage.goto(`/forms/${liveKey}`);
  await expect(userPage.getByRole("heading", { level: 1, name: "Sigurimi Udhëtimi" })).toBeVisible();
  await userPage.getByLabel("Destinacioni").fill("Roma");
  await userPage.getByRole("combobox", { name: "Paketa" }).click();
  await userPage.getByRole("option", { name: "VIP" }).click();

  const quoteCard = userPage.getByRole("complementary", { name: "Llogaritja e ofertës në kohë reale" });
  await expect(quoteCard.getByText(/240[.,]00/).first()).toBeVisible();
  await userPage.getByRole("button", { name: "Dorëzo aplikimin e sigurimit" }).click();
  await expect(userPage).toHaveURL(/\/submissions\/\d+$/);
  const subUrl = userPage.url();
  await expect(userPage.getByText(/Sigurimi Udhëtimi/)).toBeVisible();
  await expect(userPage.getByText(/Versioni 1/)).toBeVisible();

  // Open a stale tab on /forms/:key BEFORE admin retires the form.
  const staleTab = await userCtx.newPage();
  await staleTab.goto(`/forms/${liveKey}`);
  await expect(staleTab.getByLabel("Destinacioni")).toBeVisible();

  // Admin retires the form through the UI.
  await page.goto(`/admin/forms/${liveKey}`);
  await page.getByRole("button", { name: "Arkivo formularin" }).click();
  const retireDialog = page.getByRole("dialog");
  await expect(retireDialog.getByText("Arkivo formularin?")).toBeVisible();
  await retireDialog.getByRole("button", { name: "Konfirmo arkivimin" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Formulari u arkivua.");
  await expect(page.getByText(/Ky formular është arkivuar/)).toBeVisible();

  // Portal catalogue removes retired form immediately.
  await userPage.goto("/forms");
  await expect(userPage.getByText("Sigurimi Udhëtimi")).toHaveCount(0);

  // Stale open tab cannot quote or submit after retirement (409).
  await staleTab.getByLabel("Destinacioni").fill("Milano");
  await staleTab.getByRole("combobox", { name: "Paketa" }).click();
  await staleTab.getByRole("option", { name: "Standard" }).click();
  await staleTab.getByRole("button", { name: "Dorëzo aplikimin e sigurimit" }).click();
  await expect(staleTab.getByRole("alert")).toContainText("arkivuar");
  await expect(staleTab).toHaveURL(new RegExp(`/forms/${liveKey}$`));

  // Historical submission remains readable.
  await userPage.goto(subUrl);
  await expect(userPage.getByText(/Sigurimi Udhëtimi/)).toBeVisible();
  await expect(userPage.getByRole("heading", { level: 1 })).toContainText("APP");

  await staleTab.close();
  await userCtx.close();
});

test("template gallery seeds standard fields, profile updates prefill, and editing clears Nga profili hint", async ({
  page,
  browser,
}) => {
  await signIn(page, adminEmail);
  await page.goto("/admin/forms");

  const tplKey = `ws-tpl-${run}`;
  await page.getByRole("button", { name: "Krijo formular" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Sigurimi Auto/ }).click();
  await expect(dialog.getByRole("textbox", { name: "Titulli i formularit" })).toHaveValue("Sigurimi Auto");
  await dialog.getByRole("textbox", { name: "Çelësi i formularit" }).fill(tplKey);
  await dialog.getByRole("button", { name: "Krijo formularin" }).click();

  await expect(page).toHaveURL(new RegExp(`/admin/forms/${tplKey}$`));
  await expect(page.getByRole("button", { name: /01 Emri/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /02 Mbiemri/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /03 Email/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /04 Shteti/ })).toBeVisible();

  // Adding the Emri preset a second time creates a suffixed key instead of duplicate_key error.
  await page.getByRole("button", { name: /^Emri\b/ }).click();
  await expect(page.getByText(/Dy fusha gjenerojnë të njëjtin çelës/)).toHaveCount(0);
  await page.getByRole("button", { name: "Fshi fushën" }).last().click();

  await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publiko ndryshimet" }).click();
  await expect(page.getByRole("status").last()).toHaveText("Formulari u publikua.");

  // Provision a regular user, update their profile, and verify prefill on the published form.
  const userEmail = `ws.prefill.${run}@example.test`;
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/users", {
    headers,
    data: { email: userEmail, password: PASSWORD, full_name: "Klient Prefill", role: "user" },
  });
  expect(created.status()).toBe(200);

  const userCtx = await browser.newContext();
  const userPage = await userCtx.newPage();
  await signIn(userPage, userEmail);
  await userPage.goto("/profile");

  await userPage.getByRole("textbox", { name: "Emri", exact: true }).fill("Arben");
  await userPage.getByRole("textbox", { name: "Mbiemri", exact: true }).fill("Kola");
  await userPage.getByRole("textbox", { name: "Numri i telefonit" }).fill("+355 69 123 4567");
  await userPage.getByRole("combobox", { name: "Shteti" }).click();
  await userPage.getByRole("option", { name: "Shqipëri" }).click();
  await userPage.getByRole("button", { name: "Ruaj ndryshimet e profilit" }).click();
  await expect(userPage.getByRole("status")).toHaveText("Profili u përditësua.");

  await userPage.goto(`/forms/${tplKey}`);
  await expect(userPage.getByRole("textbox", { name: "Emri", exact: true })).toHaveValue("Arben");
  await expect(userPage.getByRole("textbox", { name: "Mbiemri", exact: true })).toHaveValue("Kola");
  await expect(userPage.getByRole("textbox", { name: "Email", exact: true })).toHaveValue(userEmail);
  await expect(userPage.getByRole("combobox", { name: "Shteti" })).toContainText("Shqipëri");
  await expect(userPage.getByText("Nga profili")).toHaveCount(4);

  // Editing a prefilled field removes its "Nga profili" hint.
  await userPage.getByRole("textbox", { name: "Emri", exact: true }).fill("Blerim");
  await expect(userPage.getByText("Nga profili")).toHaveCount(3);

  await userPage.getByRole("textbox", { name: "Targa e automjetit" }).fill("AA 123 BB");
  await userPage.getByRole("combobox", { name: "Kategoria e mbulimit" }).click();
  await userPage.getByRole("option", { name: "Kasko Plus" }).click();
  await expect(userPage.getByText(/260[.,]00/).first()).toBeVisible();

  await userPage.getByRole("button", { name: "Dorëzo aplikimin e sigurimit" }).click();
  await expect(userPage).toHaveURL(/\/submissions\/\d+$/);
  await userCtx.close();
});

test("admin clones an existing form from the catalog", async ({ page }) => {
  await signIn(page, adminEmail);
  await page.goto("/admin/forms");

  const defaultRow = page.locator("tr.sm\\:table-row", { hasText: "default" }).first();
  await expect(defaultRow).toBeVisible();
  await defaultRow.getByRole("button", { name: "Dubliko" }).click();

  await expect(page).toHaveURL(/\/admin\/forms\/default-kopje/);
  await expect(page.getByRole("textbox", { name: "Titulli i formularit" })).toHaveValue(/Kopje e/);
});

test("admin exports and restores site backup and toggles dynamic portal controls", async ({
  page,
}, testInfo) => {
  await signIn(page, adminEmail);
  await page.goto("/admin/settings");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Eksporto kopjen rezervë/ }).click();
  const download = await downloadPromise;
  const backupPath = testInfo.outputPath(download.suggestedFilename());
  await download.saveAs(backupPath);
  await expect(page.getByText("Kopja rezervë u shkarkua.")).toBeVisible();

  await page.getByRole("textbox", { name: "Shiriti i njoftimit në portal" }).fill("Njoftim test");
  await page.getByRole("button", { name: "Ruaj cilësimet e faqes" }).click();
  await expect(page.getByText(/Cilësimet e faqes u ruajtën/)).toBeVisible();

  await page.goto("/forms");
  await expect(page.getByText("Njoftim test")).toBeVisible();

  // Restore original backup via preview + confirm to reset maintenance banner cleanly.
  await page.goto("/admin/settings");
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles(backupPath);
  await expect(page.getByText("Parapamja e rikthimit")).toBeVisible();
  await page.getByRole("button", { name: "Konfirmo rikthimin" }).click();
  await expect(page.getByText("Kopja rezervë u rikthye me sukses.")).toBeVisible();
});
