// Render gates for the form builder: axe, hover and focus contrast, 280px reflow,
// dialog focus traps and focus not hidden under the sticky bar.
// GATE_EVIDENCE=<dir> also writes screenshots there.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";

const API = process.env.E2E_API ?? "http://127.0.0.1:8123";
const DEV_DB = process.env.APP_DEV_DB ?? "";
const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../backend");
const PYTHON_EXE = path.join(BACKEND_DIR, process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
const PASSWORD = "Vertet-Portal-E2E-2026";
const AXE_PATH = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const EVIDENCE = process.env.GATE_EVIDENCE ?? "";
const stamp = `${process.env.E2E_RUN_ID ?? Date.now()}`;
// Same account as forms-workspace.spec.ts: create_admin does nothing once an active admin exists.
const adminEmail = `admin.${stamp}@example.test`;

test.beforeAll(() => {
  if (!DEV_DB) throw new Error("APP_DEV_DB must be set by playwright.forms.config.ts");
  execFileSync(PYTHON_EXE, ["manage.py", "create_admin"], {
    cwd: BACKEND_DIR,
    env: { ...process.env, APP_DEV_DB: DEV_DB, ADMIN_EMAIL: adminEmail, ADMIN_PASSWORD: PASSWORD },
    stdio: "pipe",
  });
});

async function signIn(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Adresa e email-it").fill(adminEmail);
  await page.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await expect(page.getByRole("heading", { name: /Mirë se u kthyet/ })).toBeVisible();
}

async function csrf(page: Page): Promise<Record<string, string>> {
  await page.request.get(`${API}/api/auth/csrf`);
  const state = await page.request.storageState();
  return { "X-CSRFToken": state.cookies.find((c) => c.name === "csrftoken")?.value ?? "" };
}

async function seedForm(page: Page, key: string): Promise<void> {
  const headers = await csrf(page);
  const created = await page.request.post("/api/admin/forms", {
    headers,
    data: { title: "Sigurim udhëtimi", key, description: "Mbulim për udhëtime jashtë vendit" },
  });
  expect(created.status()).toBe(200);
  const detail = await created.json();
  const saved = await page.request.put(`/api/admin/forms/${key}/draft`, {
    headers,
    data: {
      draft_revision: detail.draft_revision,
      title: detail.title,
      description: detail.description,
      design: detail.design,
      design_tokens: detail.design_tokens,
      fields: [
        { label: "Emri", field_type: "text", required: true, row_key: "r1", col_span: 6 },
        { label: "Mbiemri", field_type: "text", required: true, row_key: "r1", col_span: 6 },
        {
          label: "Paketa",
          field_type: "select",
          required: true,
          options: [
            { value: "std", label: "Standard", price_delta: "100.00" },
            { value: "vip", label: "VIP", price_delta: "200.00" },
          ],
        },
        { label: "Shënime shtesë për agjentin tuaj të sigurimeve", field_type: "text", required: false },
      ],
    },
  });
  expect(saved.status()).toBe(200);
}

async function openBuilder(page: Page, key: string, theme: "light" | "dark" = "light"): Promise<void> {
  await page.goto(`/admin/forms/${key}`);
  await page.evaluate((value) => window.localStorage.setItem("vc_theme", value), theme);
  await page.reload();
  await expect(page.locator("[data-builder-bar]")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await settle(page);
}

// Transitions off, so no colour is measured halfway.
async function settle(page: Page): Promise<void> {
  await page.addStyleTag({ content: "*,*::before,*::after{transition:none!important;animation:none!important}" });
  if (!(await page.evaluate(() => "axe" in window))) await page.addScriptTag({ path: AXE_PATH });
}

async function axeRun(page: Page, selector: string | null, rules: string[] | null): Promise<string[]> {
  return page.evaluate(
    async ([scope, only]) => {
      const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<any> } }).axe;
      const result = await axe.run(scope ?? document, {
        runOnly: only
          ? { type: "rule", values: only }
          : { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
        resultTypes: ["violations"],
      });
      return result.violations.flatMap((violation: any) =>
        violation.nodes.map(
          (node: any) =>
            `${violation.id} [${violation.impact}] ${node.target.join(" ")} :: ${(node.any[0]?.message ?? node.failureSummary ?? "").slice(0, 200)}`,
        ),
      );
    },
    [selector, rules] as const,
  );
}

// Contrast of every enabled control while hovered and while keyboard focused, plus a visible focus indicator.
async function stateFindings(page: Page, scope: Locator, where: string): Promise<{ found: string[]; checked: number }> {
  const controls = scope.locator(
    'button:visible:enabled, a[href]:visible, input:visible:enabled, textarea:visible:enabled, [role="tab"]:visible, [role="menuitem"]:visible:not([data-disabled])',
  );
  const found: string[] = [];
  let checked = 0;
  const total = await controls.count();
  for (let index = 0; index < total; index += 1) {
    const control = controls.nth(index);
    const name = await control.evaluate((el, id) => {
      el.setAttribute("data-gate", id);
      return (el.getAttribute("aria-label") ?? el.textContent ?? el.getAttribute("id") ?? el.tagName).trim().slice(0, 40);
    }, `g${index}`);
    const selector = `[data-gate="g${index}"]`;
    const hovered = await control.hover({ timeout: 2000 }).then(
      () => true,
      () => false,
    );
    if (hovered) {
      for (const line of await axeRun(page, selector, ["color-contrast"])) found.push(`${where} hover "${name}": ${line}`);
    } else {
      found.push(`${where} hover "${name}": could not hover (covered or off screen)`);
    }
    await page.mouse.move(0, 0);
    // A key press first, so the browser treats the focus that follows as keyboard focus.
    await page.keyboard.press("Shift");
    await control.focus();
    for (const line of await axeRun(page, selector, ["color-contrast"])) found.push(`${where} focus "${name}": ${line}`);
    const indicated = await control.evaluate((el) => {
      const style = getComputedStyle(el);
      return (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== "none";
    });
    if (!indicated) found.push(`${where} focus "${name}": no outline or ring`);
    await control.evaluate((el) => el.removeAttribute("data-gate"));
    checked += 1;
  }
  return { found, checked };
}

async function shot(page: Page, name: string): Promise<void> {
  if (EVIDENCE) await page.screenshot({ path: path.join(EVIDENCE, `${name}.png`) });
}

const canvasOf = (page: Page) => page.locator('section[aria-labelledby="canvas-title"]');

type Surface = { name: string; open: (page: Page) => Promise<void>; menu?: boolean };

const SURFACES: Surface[] = [
  {
    name: "builder with inspector",
    open: async (page) => {
      await canvasOf(page).locator("[data-canvas-card] button[aria-pressed]").nth(2).click();
      await expect(page.locator("#inspector-label")).toBeVisible();
    },
  },
  {
    name: "add field dialog",
    open: async (page) => {
      await canvasOf(page).getByRole("button", { name: "Shto fushë", exact: true }).click();
    },
  },
  {
    name: "card menu",
    menu: true,
    open: async (page) => {
      await canvasOf(page).getByRole("button", { name: "Veprime për fushën" }).first().click();
    },
  },
  {
    name: "form settings",
    open: async (page) => {
      await page.getByRole("button", { name: "Cilësimet e formularit" }).click();
      await expect(page.getByTestId("form-design-preview")).toBeVisible();
    },
  },
  {
    name: "publish confirm",
    open: async (page) => {
      await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).click();
    },
  },
  {
    name: "retire confirm",
    open: async (page) => {
      await page.getByRole("button", { name: "Arkivo formularin" }).click();
    },
  },
  {
    name: "preview",
    open: async (page) => {
      await page.getByRole("tab", { name: "Parapamje" }).click();
      await expect(page.locator("[data-client-view]")).toBeVisible();
    },
  },
];

for (const theme of ["light", "dark"] as const) {
  test(`axe and state contrast on every builder surface, ${theme}`, async ({ page }) => {
    test.setTimeout(300_000);
    const key = `gate-${theme}-${stamp}`;
    await page.setViewportSize({ width: 1280, height: 900 });
    await signIn(page);
    await seedForm(page, key);

    const found: string[] = [];
    for (const surface of SURFACES) {
      await openBuilder(page, key, theme);
      await surface.open(page);
      const overlay = surface.menu ? page.getByRole("menu") : page.getByRole("dialog");
      const root = (await overlay.count()) > 0 ? overlay : page.locator("main");
      await expect(root).toBeVisible();
      await shot(page, `${theme}-${surface.name.replaceAll(" ", "-")}`);
      for (const line of await axeRun(page, null, null)) found.push(`${surface.name}: ${line}`);
      // Menu items take focus on hover, so a menu is checked by axe only.
      if (!surface.menu) {
        const states = await stateFindings(page, root, surface.name);
        console.log(`${theme} ${surface.name}: ${states.checked} controls checked in hover and focus`);
        found.push(...states.found);
      }
    }
    expect(found, found.join("\n")).toEqual([]);
  });
}

// Anything that sticks out of the viewport without a horizontal scroller to reach it.
async function reflowFindings(page: Page, where: string): Promise<string[]> {
  return page.evaluate((label) => {
    const width = window.innerWidth;
    const out: string[] = [];
    const extra = document.documentElement.scrollWidth - width;
    if (extra > 0) out.push(`${label}: page scrolls sideways by ${extra}px`);
    const dialog = document.querySelector('[role="dialog"]');
    const scope = dialog ?? document;
    for (const el of scope.querySelectorAll("button, a[href], input, textarea, [role='tab'], h2, h3, p, label")) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 1 || getComputedStyle(el).visibility === "hidden") continue;
      let node = el.parentElement;
      let scrolls = false;
      while (node && node !== document.body) {
        const overflow = getComputedStyle(node).overflowX;
        if ((overflow === "auto" || overflow === "scroll") && node.scrollWidth > node.clientWidth) scrolls = true;
        node = node.parentElement;
      }
      if (!scrolls && (rect.right > width + 0.5 || rect.left < -0.5)) {
        out.push(`${label}: ${el.tagName} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" spans ${Math.round(rect.left)} to ${Math.round(rect.right)}`);
      }
    }
    return out;
  }, where);
}

test("every builder surface reflows at 280px, and the retired view holds", async ({ page }) => {
  test.setTimeout(180_000);
  const key = `gate-narrow-${stamp}`;
  await signIn(page);
  await seedForm(page, key);
  await page.setViewportSize({ width: 280, height: 700 });

  const found: string[] = [];
  for (const surface of SURFACES) {
    await openBuilder(page, key);
    if (surface.name === "builder with inspector") {
      found.push(...(await reflowFindings(page, "builder")));
      await shot(page, "280-builder");
      await canvasOf(page).locator("[data-canvas-card] button[aria-pressed]").nth(2).click();
      await expect(page.getByRole("dialog").locator("#inspector-label")).toBeVisible();
    } else {
      await surface.open(page);
    }
    found.push(...(await reflowFindings(page, surface.name)));
    await shot(page, `280-${surface.name.replaceAll(" ", "-")}`);
    for (const line of await axeRun(page, null, null)) found.push(`280px ${surface.name}: ${line}`);
  }

  await page.setViewportSize({ width: 360, height: 800 });
  await openBuilder(page, key);
  await shot(page, "360-toolbar");

  await openBuilder(page, key);
  await page.getByRole("button", { name: "Arkivo formularin" }).click();
  await page.getByRole("dialog").getByRole("button", { name: /Konfirmo/ }).click();
  await expect(page.getByRole("button", { name: "Arkivo formularin" })).toHaveCount(0);
  for (const [width, height] of [
    [280, 700],
    [1280, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await openBuilder(page, key);
    found.push(...(await reflowFindings(page, `retired ${width}`)));
    for (const line of await axeRun(page, null, null)) found.push(`retired ${width}: ${line}`);
    await shot(page, `${width}-retired`);
  }
  expect(found, found.join("\n")).toEqual([]);
});

test("dialogs trap focus, close on Escape, return focus, and the sticky bar hides no focused control", async ({ page }) => {
  const key = `gate-focus-${stamp}`;
  await page.setViewportSize({ width: 1280, height: 600 });
  await signIn(page);
  await seedForm(page, key);
  await openBuilder(page, key);

  const found: string[] = [];
  const trap = async (name: string, trigger: Locator) => {
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let step = 0; step < 25; step += 1) {
        await page.keyboard.press(key);
        if (!(await dialog.evaluate((el) => el.contains(document.activeElement)))) {
          found.push(`${name}: ${key} left the dialog`);
          break;
        }
      }
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    const returned = await trigger.evaluate((el) => el === document.activeElement);
    if (!returned) found.push(`${name}: focus did not return to the trigger`);
  };

  const canvas = canvasOf(page);
  await trap("add field dialog", canvas.getByRole("button", { name: "Shto fushë", exact: true }));
  await trap("form settings", page.getByRole("button", { name: "Cilësimet e formularit" }));
  await trap("publish confirm", page.getByRole("button", { name: "Publiko drejtpërdrejt" }));
  await trap("retire confirm", page.getByRole("button", { name: "Arkivo formularin" }));

  // Walk backwards from the end of the page: each focused control must be the thing on top at its centre.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await canvas.locator("button:visible:enabled").last().focus();
  for (let step = 0; step < 40; step += 1) {
    await page.keyboard.press("Shift+Tab");
    const hidden = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el.closest("[data-builder-bar], header, nav, aside")) return null;
      const rect = el.getBoundingClientRect();
      const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + Math.min(rect.height / 2, 12));
      return top && (el.contains(top) || top.contains(el))
        ? null
        : `${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40)} at y=${Math.round(rect.top)}`;
    });
    if (hidden) found.push(`hidden behind another layer when focused: ${hidden}`);
  }

  await page.setViewportSize({ width: 360, height: 700 });
  await trap("field sheet", canvas.locator("[data-canvas-card] button[aria-pressed]").first());
  expect(found, found.join("\n")).toEqual([]);
});
