import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";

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

async function fieldAction(page: Page, card: Locator, action: string): Promise<void> {
  await card.getByRole("button", { name: "Veprime për fushën" }).click();
  await page.getByRole("menuitem", { name: action }).click();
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
  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tekst i shkurtër/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri");
  await page.getByRole("switch", { name: "Fushë e detyrueshme" }).click();

  // Toggle active off -> canvas badge shows "Jo aktive" -> toggle back on (inside "Më shumë cilësime").
  await page.getByRole("button", { name: "Më shumë cilësime" }).click();
  await page.getByRole("switch", { name: "Fushë aktive" }).click();
  await expect(page.getByText("Jo aktive")).toBeVisible();
  await page.getByRole("switch", { name: "Fushë aktive" }).click();

  // Add Select field with option value, price delta, and multiplier.
  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Paketa shërbimi me çmim/ }).click();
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
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti u ruajt.");

  // Publish v1 so we can verify draft edits/deletions later leave v1 intact.
  await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).click();
  const pubDialog = page.getByRole("dialog");
  await expect(pubDialog.getByText(/Auto Kasko -> Versioni 1/)).toBeVisible();
  await pubDialog.getByRole("button", { name: "Publiko ndryshimet" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Formulari u publikua.");

  // Duplicate "Paketa", insert-between, then remove duplicated field.
  await fieldAction(page, page.locator("[data-canvas-card]").nth(1), "Dubliko fushën");
  await expect(page.getByTestId("builder-status")).toHaveText("Fusha u dublikua.");
  await expect(page.getByRole("button", { name: /Paketa \(kopje\)/ })).toBeVisible();

  await page.getByRole("button", { name: "Shto fushë këtu" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /^Kuti zgjedhjeje shtesë/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Shtesë e përkohshme");

  // The Advanced tab opens JSON mode and preserves the unsaved draft.
  await page.getByRole("tab", { name: /Të avancuara/ }).click();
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
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti i ruajtur u rikthye.");

  // Preview mode: verify 0 API requests while switching to Preview, interacting, and submitting locally.
  await page.getByRole("tab", { name: "Vizuale" }).click();
  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tekst i shkurtër/ }).click();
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
  // draft-quote is a read-only POST that prices the unsaved draft; nothing may mutate.
  expect(previewRequests.filter((request) => !request.includes("/draft-quote"))).toEqual([]);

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
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti u ruajt.");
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
  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tekst i shkurtër/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri");
  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tekst i shkurtër/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Mbiemri");
  await fieldAction(page, page.locator("[data-canvas-card]").nth(0), "Bashko me fushën pas");
  await expect(page.getByTestId("builder-status")).toHaveText("Fushat u bashkuan në një rresht.");

  await page.getByRole("button", { name: "Cilësimet e formularit" }).click();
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
  await page.getByRole("button", { name: "U krye" }).click();
  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti u ruajt.");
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
  await expect(userPage.getByRole("heading", { level: 1, name: "Formularët" })).toBeVisible();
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
  await expect(page.getByTestId("builder-status")).toHaveText("Formulari u arkivua.");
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

  // A profile field appears once: the Emri preset is disabled while its field is in the form (q11, q16).
  await page.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /^Emri\b/ })).toBeDisabled();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publiko ndryshimet" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Formulari u publikua.");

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
  await userPage.getByRole("button", { name: "Ruaj profilin" }).click();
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
  await expect(
    page.getByRole("tabpanel", { name: "Vizuale" }).getByRole("textbox", { name: "Titulli i formularit" }),
  ).toHaveValue(/Kopje e/);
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

test("a half-width field takes a neighbour inside its row, and each boundary shows one divider", async ({ page }) => {
  const formKey = `ws-rowfill-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Rreshti i plotë", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  await expect(page.getByRole("heading", { level: 1, name: "Dizajneri i formularit" })).toBeVisible();
  const canvas = page.locator('section[aria-labelledby="canvas-title"]');

  await canvas.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tekst i shkurtër/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Emri");
  await page.getByRole("button", { name: "Gjysma", exact: true }).click();

  // One half-width field: the row has room for one more field, offered inside the row.
  await canvas.getByRole("button", { name: "Shto fushë në këtë rresht" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /^Tekst i shkurtër/ }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Fusha u shtua dhe u zgjodh.");
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Mbiemri");
  await expect(canvas.getByRole("button", { name: "Shto fushë në këtë rresht" })).toHaveCount(0);

  // Dividers: one per boundary (before the row and after it), each with a unique id.
  const ids = await canvas.locator('[id^="insert-trigger-"]').evaluateAll((els) => els.map((el) => el.id));
  expect(ids).toHaveLength(2);
  expect(new Set(ids).size).toBe(ids.length);

  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti u ruajt.");
  const saved = await page.request.get(`/api/admin/forms/${formKey}`);
  const detail = await saved.json();
  expect(detail.fields).toHaveLength(2);
  expect(detail.fields[0].row_key).toBeTruthy();
  expect(detail.fields[0].row_key).toBe(detail.fields[1].row_key);
  expect(detail.fields.map((f: { col_span: number }) => f.col_span)).toEqual([6, 6]);
});

test("the add-field dialog searches, traps focus, and inserts at the divider it was opened from", async ({ page }) => {
  const formKey = `ws-adddialog-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Dialog Test", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  await expect(page.getByRole("heading", { level: 1, name: "Dizajneri i formularit" })).toBeVisible();
  const canvas = page.locator('section[aria-labelledby="canvas-title"]');
  const dialog = page.getByRole("dialog");

  // The empty canvas opens the same dialog; Escape closes it and returns focus to the trigger.
  const emptyTrigger = canvas.getByRole("button", { name: "Shto fushë", exact: true });
  await emptyTrigger.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: "Kërko fushat" })).toBeFocused();
  await expect(dialog.getByText("Në fund të formularit")).toBeVisible();

  // Focus stays inside the dialog while tabbing.
  for (let i = 0; i < 15; i += 1) await page.keyboard.press("Tab");
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);

  // A search with no match explains itself.
  await dialog.getByRole("textbox", { name: "Kërko fushat" }).fill("zzz");
  await expect(dialog.getByText("Asnjë fushë nuk përputhet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(emptyTrigger).toBeFocused();

  // Add two fields from the toolbar, then insert a checkbox between them from the divider.
  const addType = async (name: RegExp, label: string) => {
    await canvas.getByRole("button", { name: "Shto fushë", exact: true }).click();
    await dialog.getByRole("button", { name }).click();
    await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill(label);
  };
  await addType(/^Tekst i shkurtër/, "Fusha e parë");
  await addType(/^Tekst i shkurtër/, "Fusha e dytë");

  await canvas.locator("#insert-trigger-1").click();
  await expect(dialog.getByText("Pas fushës 1")).toBeVisible();
  await dialog.getByRole("button", { name: /^Kuti zgjedhjeje shtesë/ }).click();
  await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Në mes");

  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("Drafti u ruajt.");
  const saved = await page.request.get(`/api/admin/forms/${formKey}`);
  const detail = await saved.json();
  expect(detail.fields.map((f: { label: string }) => f.label)).toEqual(["Fusha e parë", "Në mes", "Fusha e dytë"]);
});

test("admin language switch relabels the admin area, persists, and returns the page to Albanian when leaving", async ({ page }) => {
  await signIn(page, adminEmail);
  await page.goto("/admin/forms");
  await expect(page.getByRole("heading", { level: 1, name: "Formularët e sigurimit" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "sq");

  await page.getByRole("button", { name: "Kalo në anglisht" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1, name: "Insurance forms" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create form" })).toBeVisible();
  expect(await page.evaluate(() => window.localStorage.getItem("vc_locale"))).toBe("en");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Insurance forms" })).toBeVisible();

  await page.getByRole("button", { name: "Switch to Albanian" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Formularët e sigurimit" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "sq");
});

// Real pointer drag: dnd-kit starts after 6px of movement, so a plain dragTo is not enough.
async function pointerDrag(page: Page, from: Locator, to: Locator): Promise<void> {
  await from.scrollIntoViewIfNeeded();
  const start = (await from.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 10, { steps: 3 });
  const end = (await to.boundingBox())!;
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await page.mouse.up();
}

test("fields drag into a row and out to a gap, a full row refuses, and the dialog protects the form", async ({ page }) => {
  const formKey = `ws-drag-${run}`;
  await page.setViewportSize({ width: 1440, height: 1600 });
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Zvarritje", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);
  const detail = await created.json();
  const field = (label: string, row_key: string, col_span: number) => ({
    label,
    field_type: "text",
    required: false,
    is_active: true,
    row_key,
    col_span,
    price_delta: null,
    options: [],
  });
  const seeded = await page.request.put(`/api/admin/forms/${formKey}/draft`, {
    headers,
    data: {
      draft_revision: detail.draft_revision,
      title: detail.title,
      description: detail.description,
      design: detail.design,
      design_tokens: detail.design_tokens,
      fields: [field("Alfa", "r1", 6), field("Beta", "", 12), field("Gama", "", 12)],
    },
  });
  expect(seeded.status()).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  const canvas = page.locator('section[aria-labelledby="canvas-title"]');
  const row = canvas.locator("[data-row-slot]");
  const cards = canvas.locator("[data-canvas-card]");
  const handle = (label: string) =>
    cards.filter({ hasText: label }).getByRole("button", { name: "Zvarrit për të renditur" });
  const undo = page.getByRole("button", { name: "Zhbëj", exact: true });
  await expect(row.locator("[data-canvas-card]")).toHaveCount(1);

  // A full-width field dropped on a half row takes the other half.
  await pointerDrag(page, handle("Gama"), row);
  await expect(row.locator("[data-canvas-card]")).toHaveCount(2);
  await expect(row.getByText("12/12")).toBeVisible();

  // A full row refuses and says why.
  await pointerDrag(page, handle("Beta"), row);
  await expect(page.getByText("Rreshti është i plotë (12 nga 12)", { exact: false })).toBeVisible();
  await expect(row.locator("[data-canvas-card]")).toHaveCount(2);

  // Dropping a member on a gap takes it out; the lone survivor is full width again.
  await pointerDrag(page, handle("Gama"), canvas.locator('[data-drop-gap="0"]'));
  await expect(row).toHaveCount(0);
  await expect(cards.first()).toContainText("Gama");
  await undo.click();
  await expect(row.locator("[data-canvas-card]")).toHaveCount(2);

  // Duplicating a member keeps the row together.
  await fieldAction(page, cards.filter({ hasText: "Alfa" }), "Dubliko fushën");
  await expect(row.locator("[data-canvas-card]")).toHaveCount(2);
  await expect(cards).toHaveCount(4);

  // Search ignores diacritics, the row number counts rows, and Ctrl+Z stays out of the form.
  await canvas.locator("#insert-trigger-0").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Kërko fushat" }).fill("shkurter");
  const textOption = dialog.getByRole("button", { name: /^Tekst i shkurtër/ });
  await expect(textOption).toBeVisible();
  await textOption.focus();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Escape");
  await expect(cards).toHaveCount(4);

  await page.getByRole("button", { name: "Ruaj draftin" }).click();
  await expect(page.getByText("Drafti u ruajt.")).toBeVisible();
  const saved = await (await page.request.get(`/api/admin/forms/${formKey}`)).json();
  expect(
    saved.fields.map((f: { label: string; col_span: number }) => `${f.label}/${f.col_span}`),
  ).toEqual(["Alfa/6", "Gama/6", "Alfa (kopje)/12", "Beta/12"]);
});

test("the sticky bar, card menu, form settings and the narrow field sheet work by keyboard", async ({ page }) => {
  const formKey = `ws-chrome-${run}`;
  await page.setViewportSize({ width: 1280, height: 720 });
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Pamja e re", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);

  await page.goto(`/admin/forms/${formKey}`);
  const canvas = page.locator('section[aria-labelledby="canvas-title"]');
  const cards = canvas.locator("[data-canvas-card]");
  const dialog = page.getByRole("dialog");
  const add = async (label: string) => {
    await canvas.getByRole("button", { name: "Shto fushë", exact: true }).click();
    await dialog.getByRole("button", { name: /^Tekst i shkurtër/ }).click();
    await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill(label);
  };
  for (const label of ["Një", "Dy", "Tre", "Katër", "Pesë", "Gjashtë"]) await add(label);

  // Save and Publish stay on screen after scrolling to the end, and a focused card is not under the bar.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole("button", { name: "Ruaj draftin" })).toBeInViewport();
  const firstSelect = cards.first().locator("button[aria-pressed]");
  await firstSelect.focus();
  const bar = (await page.locator("[data-builder-bar]").boundingBox())!;
  await expect.poll(async () => (await firstSelect.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);

  // The menu works from the keyboard and hands focus back to its trigger.
  const trigger = cards.first().getByRole("button", { name: "Veprime për fushën" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Lëviz lart" })).toHaveAttribute("data-disabled", "");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();

  // Deleting from the menu moves focus to the canvas heading.
  await fieldAction(page, cards.filter({ hasText: "Gjashtë" }), "Fshi fushën");
  await expect(cards).toHaveCount(5);
  await expect(page.locator("#canvas-title")).toBeFocused();

  // New widths, and the row actions in the inspector.
  await firstSelect.click();
  await page.getByRole("button", { name: "3/4", exact: true }).click();
  await expect(canvas.locator("[data-row-slot]").getByText("9/12")).toBeVisible();
  await page.getByRole("button", { name: "Nda në rresht të vetëm" }).click();
  await expect(canvas.locator("[data-row-slot]")).toHaveCount(0);

  // Form settings edit the same title the bar shows.
  await page.getByRole("button", { name: "Cilësimet e formularit" }).click();
  await dialog.getByRole("textbox", { name: "Titulli i formularit" }).fill("Titull nga cilësimet");
  await dialog.getByRole("button", { name: "U krye" }).click();
  await expect(page.getByRole("textbox", { name: "Titulli i formularit" })).toHaveValue("Titull nga cilësimet");

  // Phone width: settings open in a sheet, Escape returns focus to the card, no sideways scroll.
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true })).toHaveCount(0);
  await firstSelect.click();
  await expect(dialog.getByRole("textbox", { name: "Titulli i pyetjes", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(firstSelect).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  // Adding on a phone lands in the sheet with the label focused.
  await canvas.getByRole("button", { name: "Shto fushë", exact: true }).click();
  await dialog.getByRole("button", { name: /^Tekst i shkurtër/ }).click();
  await expect(page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true })).toBeFocused();
});

// Albanian words that must not appear in English admin chrome. User-entered content and the client
// preview are excluded by using English content and scanning outside the preview form.
const SQ_MARKERS = /\b(Shto|Ruaj|Fshi|Anulo|Zgjidh|Kërko|Emri|Mbiemri|Telefon|Shteti|Rresht|Fushë|Publiko|Arkivo|Parapamje|Cilësime|Gabim|Duke|dhj)/;

async function expectEnglishChrome(page: Page, where: string, root = "body"): Promise<void> {
  const text = await page.locator(root).evaluate((scope) => {
    const attributes = Array.from(scope.querySelectorAll("[aria-label], [title], [placeholder]")).flatMap((el) =>
      ["aria-label", "title", "placeholder"].map((name) => el.getAttribute(name) ?? ""),
    );
    return [(scope as HTMLElement).innerText, ...attributes].join("\n");
  });
  expect(text.match(SQ_MARKERS)?.[0] ?? null, where).toBeNull();
}

test("english builder chrome has no Albanian, while the client view and the portal stay Albanian", async ({ page }) => {
  const formKey = `ws-english-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Travel cover", key: formKey, description: "" },
  });
  expect(created.status()).toBe(200);

  await page.goto("/admin/forms");
  await page.getByRole("button", { name: "Kalo në anglisht" }).click();
  await page.getByRole("button", { name: "Create form" }).first().click();
  const dialog = page.getByRole("dialog");
  // Only the dialog: the catalogue behind it lists titles that people typed.
  await expectEnglishChrome(page, "create dialog", '[role="dialog"]');
  // Template content stays in the portal language, so its key does too.
  await dialog.getByRole("button", { name: /Motor insurance/ }).click();
  await expect(dialog.getByRole("textbox", { name: "Form key" })).toHaveValue("sigurimi-auto");
  await page.keyboard.press("Escape");

  await page.goto(`/admin/forms/${formKey}`);
  const canvas = page.locator('section[aria-labelledby="canvas-title"]');
  await expect(page.getByRole("button", { name: "Form settings" })).toBeVisible();
  await expectEnglishChrome(page, "empty builder");
  await canvas.getByRole("button", { name: "Add field", exact: true }).click();
  await expectEnglishChrome(page, "add dialog");
  await dialog.getByRole("button", { name: /^Short text/ }).click();
  await page.locator("#inspector-label").fill("Destination");
  await canvas.getByRole("button", { name: "Field actions" }).click();
  await expectEnglishChrome(page, "card menu");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Form settings" }).click();
  await expect(dialog.getByTestId("form-design-preview")).toBeVisible();
  await expectEnglishChrome(page, "form settings");
  await dialog.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("The draft was saved.");
  await page.getByRole("button", { name: "Publish now", exact: true }).click();
  await expectEnglishChrome(page, "publish confirm");
  await dialog.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByTestId("builder-status")).toHaveText("The form was published.");

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByText("Client view (Albanian)")).toBeVisible();
  const clientView = page.locator('[data-client-view][lang="sq"]');
  await expect(clientView.getByRole("button", { name: "Simulate submission (preview only)" })).toBeVisible();

  await page.goto("/admin/forms");
  await expect(page.getByRole("heading", { level: 1, name: "Insurance forms" })).toBeVisible();
  await expect(page.getByText(/ (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/).filter({ visible: true }).first()).toBeVisible();

  // The portal ignores the admin switch.
  await page.goto(`/forms/${formKey}`);
  await expect(page.getByRole("button", { name: "Dorëzo aplikimin e sigurimit" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "sq");
  await page.getByRole("button", { name: /^EN:/ }).click();
  await expect(page.getByRole("button", { name: "Submit insurance application" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.goto("/admin/forms");
  await expect(page.getByRole("heading", { level: 1, name: "Insurance forms" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^SQ:/ })).toBeVisible();
});

test("a package duration prefills the end date and recalculates only when its inputs change", async ({
  page,
}) => {
  const formKey = `ws-autoend-${run}`;
  await signIn(page, adminEmail);
  const headers = await csrfHeaders(page.request);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: {
      title: "Auto end date",
      key: formKey,
      fields: [
        {
          label: "Paketa",
          field_type: "select",
          required: true,
          options: [
            { value: "five", label: "Pesë ditë", duration_days: 5 },
            { value: "ten", label: "Dhjetë ditë", duration_days: 10 },
          ],
        },
        {
          label: "Datat",
          field_type: "date_range",
          required: true,
          config: { auto_end_field_key: "paketa" },
        },
      ],
    },
  });
  expect(created.status()).toBe(200);
  const detail = await created.json();
  const published = await page.request.post(`/api/admin/forms/${formKey}/publish`, {
    headers,
    data: { draft_revision: detail.draft_revision, expected_latest_version: null },
  });
  expect(published.status()).toBe(200);

  await page.goto(`/forms/${formKey}`);
  const start = page.getByLabel("Data e fillimit");
  const end = page.getByLabel("Data e mbarimit");
  await start.fill("2026-12-15");

  await page.getByRole("combobox", { name: "Paketa" }).click();
  await page.getByRole("option", { name: /Pesë ditë/ }).click();
  // A 5 day package includes the start day: 15, 16, 17, 18, 19.
  await expect(end).toHaveValue("2026-12-19");
  await expect(page.getByText(/u plotësua nga paketa: 5 ditë/)).toBeVisible();

  await page.getByRole("combobox", { name: "Paketa" }).click();
  await page.getByRole("option", { name: /Dhjetë ditë/ }).click();
  await expect(end).toHaveValue("2026-12-24");

  // A manual edit stays until the start date or package changes again.
  await end.fill("2026-12-31");
  await expect(end).toHaveValue("2026-12-31");
  await start.fill("2027-01-01");
  await expect(end).toHaveValue("2027-01-10");
});
