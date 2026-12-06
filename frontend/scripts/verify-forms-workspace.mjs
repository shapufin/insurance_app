import { createHash } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIR = path.resolve(HERE, "..");
const INSURANCE_DIR = path.resolve(FRONTEND_DIR, "..");
const BACKEND_DIR = path.resolve(INSURANCE_DIR, "backend");
const OUT_DIR = path.resolve(
  INSURANCE_DIR,
  "..",
  "SETUP",
  "ui-refactor",
  "review",
  "forms-workspace",
);
const AXE_CDN_URL = "https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js";
const AXE_LOCAL_CANDIDATES = [
  path.resolve(INSURANCE_DIR, "node_modules", "axe-core", "axe.min.js"),
  path.resolve(FRONTEND_DIR, "node_modules", "axe-core", "axe.min.js"),
];

const BACKEND_PORT = 8124;
const FRONTEND_PORT = 5184;
const API_URL = `http://127.0.0.1:${BACKEND_PORT}`;
const APP_URL = `http://127.0.0.1:${FRONTEND_PORT}`;
const PASSWORD = "Vertet-Portal-E2E-2026";
const ADMIN_EMAIL = "verify.admin@example.test";
const USER_EMAIL = "verify.user@example.test";

const runId = Date.now();
const tempDb = path.resolve(os.tmpdir(), `insurance-verify-forms-${runId}.sqlite3`);
const resolvedTmp = path.resolve(os.tmpdir());
if (!tempDb.startsWith(resolvedTmp + path.sep)) {
  throw new Error(`Refusing non-temp DB path: ${tempDb}`);
}

function dbFingerprint(filePath) {
  if (!existsSync(filePath)) return null;
  const stat = statSync(filePath);
  const hash = createHash("sha256").update(readFileSync(filePath)).digest("hex");
  return { mtimeMs: stat.mtimeMs, size: stat.size, sha256: hash };
}

const liveDbPath = path.join(BACKEND_DIR, "db.sqlite3");
const e2eDbPath = path.join(BACKEND_DIR, "e2e.sqlite3");
const liveBefore = dbFingerprint(liveDbPath);
const e2eBefore = dbFingerprint(e2eDbPath);

mkdirSync(OUT_DIR, { recursive: true });
const localAxePath = AXE_LOCAL_CANDIDATES.find((p) => existsSync(p));
const axeSource = localAxePath ? readFileSync(localAxePath, "utf8") : null;

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
  if (child.exitCode === null) {
    child.kill("SIGKILL");
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 2000))]);
  }
}

const noKeepAliveAgent = new http.Agent({ keepAlive: false });

function attachDrain(proc) {
  const tail = [];
  const push = (chunk) => {
    tail.push(chunk.toString("utf8"));
    if (tail.length > 40) tail.shift();
  };
  proc.stdout?.on("data", push);
  proc.stderr?.on("data", push);
  return () => tail.join("");
}

function httpRequest(urlString, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlString);
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        agent: noKeepAliveAgent,
        headers: {
          ...headers,
          Connection: "close",
          ...(body !== undefined ? { "Content-Length": String(Buffer.byteLength(body, "utf8")) } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          const setCookies = Array.isArray(res.headers["set-cookie"])
            ? res.headers["set-cookie"]
            : res.headers["set-cookie"]
              ? [res.headers["set-cookie"]]
              : [];
          const status = res.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            text,
            setCookies,
          });
        });
      },
    );
    req.on("error", reject);
    if (body !== undefined) req.write(body);
    req.end();
  });
}

async function waitForUrl(url, timeoutMs = 60_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await httpRequest(url);
      if (res.ok) return;
    } catch {
      // Retry until ready.
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function apiCookieClient(email) {
  const jar = new Map();
  async function rawFetch(pathPart, init = {}) {
    const cookieHeader = [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    const headers = {};
    if (init.headers) {
      for (const [k, v] of Object.entries(init.headers)) headers[k] = v;
    }
    if (cookieHeader) headers.Cookie = cookieHeader;
    if (init.body !== undefined && !("Content-Type" in headers)) {
      headers["Content-Type"] = "application/json";
    }
    if ((init.method ?? "GET").toUpperCase() !== "GET" && jar.has("csrftoken")) {
      headers["X-CSRFToken"] = jar.get("csrftoken");
    }
    const res = await httpRequest(`${API_URL}${pathPart}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body,
    });
    for (const sc of res.setCookies) {
      const pair = sc.split(";")[0];
      const eq = pair.indexOf("=");
      if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
    }
    const text = res.text;
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // ignore non-json
    }
    return { status: res.status, ok: res.ok, text, json };
  }

  await rawFetch("/api/auth/csrf");
  const loginRes = await rawFetch("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (!loginRes.ok) throw new Error(`Login failed for ${email}: ${loginRes.status} ${loginRes.text}`);
  return rawFetch;
}

async function signInBrowser(page, email, theme = "light") {
  await page.addInitScript((t) => {
    try {
      window.localStorage.setItem("vc_theme", t);
    } catch {
      // ignore
    }
  }, theme);
  await page.goto(`${APP_URL}/login`);
  await page.getByLabel("Adresa e email-it").fill(email);
  await page.getByLabel("Fjalëkalimi").fill(PASSWORD);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 20_000 });
}

async function runAxe(page, label) {
  await page.addStyleTag({ content: "*{transition:none!important;animation:none!important}" });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (axeSource) {
    await page.evaluate(axeSource);
  } else {
    await page.addScriptTag({ url: AXE_CDN_URL });
  }
  const result = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    return await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
  });
  const violations = result.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
  }));
  return { label, violationCount: violations.length, violations };
}

async function overflowPx(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

const report = {
  tempDb,
  ports: { backend: BACKEND_PORT, frontend: FRONTEND_PORT },
  checks: [],
  layoutBoxes: {},
  axe: [],
  performance: { forms: [], fields: [] },
  screenshots: [],
};

function recordCheck(name, ok, detail = "") {
  report.checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` (${detail})` : ""}`);
}

let backendProc = null;
let frontendProc = null;
let browser = null;
const pythonExe = path.join(
  BACKEND_DIR,
  process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python",
);

try {
  execFileSync(pythonExe, ["manage.py", "migrate", "--noinput"], {
    cwd: BACKEND_DIR,
    env: { ...process.env, APP_DEV_DB: tempDb },
    stdio: "pipe",
  });
  execFileSync(pythonExe, ["manage.py", "create_admin"], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      APP_DEV_DB: tempDb,
      ADMIN_EMAIL: ADMIN_EMAIL,
      ADMIN_PASSWORD: PASSWORD,
    },
    stdio: "pipe",
  });

  backendProc = spawn(
    pythonExe,
    ["manage.py", "runserver", `127.0.0.1:${BACKEND_PORT}`, "--noreload"],
    {
      cwd: BACKEND_DIR,
      env: { ...process.env, APP_DEV_DB: tempDb },
      stdio: "pipe",
      windowsHide: true,
    },
  );
  attachDrain(backendProc);
  await waitForUrl(`${API_URL}/api/health`);

  frontendProc = spawn(
    process.execPath,
    [
      path.join(FRONTEND_DIR, "node_modules/vite/bin/vite.js"),
      "--host",
      "127.0.0.1",
      "--port",
      String(FRONTEND_PORT),
      "--bypass-lock",
    ],
    {
      cwd: FRONTEND_DIR,
      env: {
        ...process.env,
        VITE_API_TARGET: API_URL,
        APP_PARITY_ORIGIN: "http://127.0.0.1:5173",
      },
      stdio: "pipe",
      windowsHide: true,
    },
  );
  attachDrain(frontendProc);
  await waitForUrl(APP_URL);

  const adminApi = await apiCookieClient(ADMIN_EMAIL);
  await adminApi("/api/admin/users", {
    method: "POST",
    body: JSON.stringify({
      email: USER_EMAIL,
      password: PASSWORD,
      full_name: "Arben Klient",
      role: "user",
    }),
  });

  // Seed default form + auto-kasko (published) + draft-test (draft) + retired-demo (retired with submission).
  await adminApi("/api/admin/forms/default/draft", {
    method: "PUT",
    body: JSON.stringify({
      draft_revision: 1,
      title: "Formulari Kryesor i Aplikimit",
      description: "Formulari standard i sigurimit.",
      fields: [
        { label: "Emri i plotë", field_type: "text", required: true },
        {
          label: "Paketa bazë",
          field_type: "select",
          required: true,
          options: [
            { value: "standard", label: "Standard", price_delta: "80.00" },
            { value: "plus", label: "Plus", price_delta: "140.00" },
          ],
        },
      ],
    }),
  });
  await adminApi("/api/admin/forms/default/publish", {
    method: "POST",
    body: JSON.stringify({ draft_revision: 2, expected_latest_version: null }),
  });

  await adminApi("/api/admin/forms", {
    method: "POST",
    body: JSON.stringify({
      title: "Sigurimi Auto Kasko",
      key: "auto-kasko",
      description: "Mbulim i plotë për automjetet e pasagjerëve dhe asistencë rrugore.",
    }),
  });
  await adminApi("/api/admin/forms/auto-kasko/draft", {
    method: "PUT",
    body: JSON.stringify({
      draft_revision: 1,
      fields: [
        { label: "Targa e automjetit", field_type: "text", required: true, is_active: true },
        {
          label: "Kategoria e mbulimit",
          field_type: "price_tier",
          required: true,
          is_active: true,
          options: [
            { value: "baze", label: "Bazë", price_delta: "180.00" },
            { value: "kasko", label: "Kasko Plus", price_delta: "320.00", price_multiplier: "1.15" },
          ],
        },
        {
          label: "Asistencë rrugore 24h",
          field_type: "checkbox",
          required: false,
          is_active: true,
          price_delta: "35.00",
        },
        {
          label: "Fushë e çaktivizuar",
          field_type: "text",
          required: false,
          is_active: false,
        },
      ],
    }),
  });
  await adminApi("/api/admin/forms/auto-kasko/publish", {
    method: "POST",
    body: JSON.stringify({ draft_revision: 2, expected_latest_version: null }),
  });

  await adminApi("/api/admin/forms", {
    method: "POST",
    body: JSON.stringify({
      title: "Sigurimi i Shëndetit",
      key: "draft-test",
      description: "Draft në përgatitje për mbulim shëndetësor.",
    }),
  });

  await adminApi("/api/admin/forms", {
    method: "POST",
    body: JSON.stringify({
      title: "Produkti i Arkivuar",
      key: "retired-demo",
      description: "Version historik i arkivuar.",
    }),
  });
  await adminApi("/api/admin/forms/retired-demo/draft", {
    method: "PUT",
    body: JSON.stringify({
      draft_revision: 1,
      fields: [{ label: "Numri i kontratës", field_type: "text", required: true }],
    }),
  });
  const pubRet = await adminApi("/api/admin/forms/retired-demo/publish", {
    method: "POST",
    body: JSON.stringify({ draft_revision: 2, expected_latest_version: null }),
  });

  const userApi = await apiCookieClient(USER_EMAIL);
  await userApi("/api/submissions", {
    method: "POST",
    body: JSON.stringify({
      form_key: "retired-demo",
      schema_version_id: pubRet.json.schema_version_id,
      values: { numri_i_kontrates: "K-100" },
    }),
  });
  await adminApi("/api/admin/forms/retired-demo/retire", {
    method: "POST",
    body: JSON.stringify({ draft_revision: 2 }),
  });

  browser = await chromium.launch({ channel: "chrome", headless: true });

  // 1. Desktop & Mobile screenshots across light and dark + layout geometry + axe audits.
  const desktopWidths = [
    { w: 1440, h: 900 },
    { w: 1280, h: 800 },
  ];
  const mobileWidths = [
    { w: 390, h: 844 },
    { w: 375, h: 800 },
    { w: 320, h: 800 },
    { w: 280, h: 800 },
  ];

  async function shot(page, fileName, fullPage = true) {
    const target = path.join(OUT_DIR, fileName);
    await page.screenshot({ path: target, fullPage });
    report.screenshots.push(fileName);
  }

  for (const theme of ["light", "dark"]) {
    // Admin screens across desktop widths (1440, 1280) and mobile widths (390, 320, 280; plus 375 overflow/pane check).
    for (const vp of [...desktopWidths, { w: 390, h: 844 }, { w: 320, h: 800 }, { w: 280, h: 800 }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
      const page = await ctx.newPage();
      await signInBrowser(page, ADMIN_EMAIL, theme);

      await page.goto(`${APP_URL}/admin/forms`);
      await page.getByRole("heading", { level: 1, name: "Formularët e sigurimit" }).waitFor();
      await page.waitForLoadState("networkidle");
      const catOverflow = await overflowPx(page);
      recordCheck(`admin-catalog ${vp.w} ${theme} overflow=0`, catOverflow <= 0, `overflow=${catOverflow}`);
      await shot(page, `catalog-${vp.w}-${theme}.png`);
      if (vp.w === 1280) {
        const ax = await runAxe(page, `admin-catalog-${theme}`);
        report.axe.push(ax);
        recordCheck(`axe admin-catalog ${theme}`, ax.violationCount === 0, JSON.stringify(ax.violations));
      }

      // Editor Visual mode
      await page.goto(`${APP_URL}/admin/forms/auto-kasko`);
      await page.getByRole("button", { name: /Kategoria e mbulimit/ }).waitFor();
      if (vp.w >= 1280) {
        await page.getByRole("button", { name: /Kategoria e mbulimit/ }).click();
        const boxes = await page.evaluate(() => {
          const rect = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
          };
          const saveBtn = [...document.querySelectorAll("button")].find((b) =>
            b.textContent?.includes("Ruaj draftin"),
          );
          const pubBtn = [...document.querySelectorAll("button")].find((b) =>
            b.textContent?.includes("Publiko drejtpërdrejt"),
          );
          return {
            palette: rect('section[aria-labelledby="palette-title"]'),
            canvas: rect('section[aria-labelledby="canvas-title"]'),
            inspector: rect('aside[aria-labelledby="inspector-title"]'),
            publishBar: saveBtn ? saveBtn.closest("div.fixed")?.getBoundingClientRect() : null,
            saveBox: saveBtn ? saveBtn.getBoundingClientRect() : null,
            pubBox: pubBtn ? pubBtn.getBoundingClientRect() : null,
            viewportH: window.innerHeight,
          };
        });
        report.layoutBoxes[`${vp.w}-${theme}`] = boxes;
        const okBoxes =
          boxes.palette &&
          boxes.canvas &&
          boxes.inspector &&
          boxes.palette.right <= boxes.canvas.left + 2 &&
          boxes.canvas.right <= boxes.inspector.left + 2 &&
          boxes.canvas.width >= 300 &&
          boxes.saveBox &&
          boxes.saveBox.bottom <= boxes.viewportH + 1;
        recordCheck(`editor-boxes ${vp.w} ${theme}`, Boolean(okBoxes), JSON.stringify(boxes.canvas));
      }
      const visOverflow = await overflowPx(page);
      recordCheck(`editor-visual ${vp.w} ${theme} overflow=0`, visOverflow <= 0, `overflow=${visOverflow}`);
      await shot(page, `editor-visual-${vp.w}-${theme}.png`);
      if (vp.w === 1280) {
        const ax = await runAxe(page, `editor-visual-${theme}`);
        report.axe.push(ax);
        recordCheck(`axe editor-visual ${theme}`, ax.violationCount === 0, JSON.stringify(ax.violations));
      }

      if (vp.w === 1440 || vp.w === 390) {
        await page.getByRole("button", { name: /Të avancuara/ }).click();
        await page.getByRole("menuitem", { name: "Skema JSON" }).click();
        await page.getByLabel("JSON i skemës së fushave").waitFor();
        const jsonOverflow = await overflowPx(page);
        recordCheck(`editor-json ${vp.w} ${theme} overflow=0`, jsonOverflow <= 0, `overflow=${jsonOverflow}`);
        await shot(page, `editor-json-${vp.w}-${theme}.png`);
        if (vp.w === 1440) {
          const ax = await runAxe(page, `editor-json-${theme}`);
          report.axe.push(ax);
          recordCheck(`axe editor-json ${theme}`, ax.violationCount === 0, JSON.stringify(ax.violations));
        }

        await page.getByRole("tab", { name: "Parapamje" }).click();
        await page.getByText(/Parapamje lokale e draftit/).waitFor();
        const prevOverflow = await overflowPx(page);
        recordCheck(`editor-preview ${vp.w} ${theme} overflow=0`, prevOverflow <= 0, `overflow=${prevOverflow}`);
        await shot(page, `editor-preview-${vp.w}-${theme}.png`);
        if (vp.w === 1440) {
          const ax = await runAxe(page, `editor-preview-${theme}`);
          report.axe.push(ax);
          recordCheck(`axe editor-preview ${theme}`, ax.violationCount === 0, JSON.stringify(ax.violations));
        }
      }

      await ctx.close();
    }

    // Portal screens (/forms and /forms/:key) across 1440, 1280, 390, 320, 280.
    for (const vp of [...desktopWidths, { w: 390, h: 844 }, { w: 320, h: 800 }, { w: 280, h: 800 }]) {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h } });
      const page = await ctx.newPage();
      await signInBrowser(page, USER_EMAIL, theme);

      await page.goto(`${APP_URL}/forms`);
      await page.getByRole("heading", { level: 1, name: "Formularët e disponueshëm" }).waitFor();
      await page.waitForLoadState("networkidle");
      const pfOverflow = await overflowPx(page);
      recordCheck(`portal-forms ${vp.w} ${theme} overflow=0`, pfOverflow <= 0, `overflow=${pfOverflow}`);
      await shot(page, `portal-forms-${vp.w}-${theme}.png`);
      if (vp.w === 1280) {
        const ax = await runAxe(page, `portal-forms-${theme}`);
        report.axe.push(ax);
        recordCheck(`axe portal-forms ${theme}`, ax.violationCount === 0, JSON.stringify(ax.violations));
      }

      await page.goto(`${APP_URL}/forms/auto-kasko`);
      await page.getByRole("heading", { level: 1, name: "Sigurimi Auto Kasko" }).waitFor();
      const psOverflow = await overflowPx(page);
      recordCheck(`portal-start ${vp.w} ${theme} overflow=0`, psOverflow <= 0, `overflow=${psOverflow}`);
      await shot(page, `portal-start-${vp.w}-${theme}.png`);
      if (vp.w === 1280) {
        const ax = await runAxe(page, `portal-start-${theme}`);
        report.axe.push(ax);
        recordCheck(`axe portal-start ${theme}`, ax.violationCount === 0, JSON.stringify(ax.violations));
      }

      await ctx.close();
    }
  }

  // 2. Focused state captures (dialogs, errors, conflicts, retired, empty) + narrow 375/280 pane & keyboard tests.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await signInBrowser(page, ADMIN_EMAIL, "light");

    // Filtered empty & create dialog
    await page.goto(`${APP_URL}/admin/forms`);
    await page.getByLabel("Kërko formular").fill("pa-rezultat-999");
    await page.getByText("Nuk u gjet asnjë formular").waitFor();
    await shot(page, "catalog-filtered-empty-1280-light.png");
    await page.getByRole("button", { name: "Pastro filtrat" }).click();
    await page.getByRole("button", { name: "Krijo formular" }).click();
    await page.getByRole("dialog").waitFor();
    await shot(page, "catalog-create-dialog-1280-light.png", false);
    await page.keyboard.press("Escape");
    const returnedFocus = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
    recordCheck("dialog Escape returns focus", returnedFocus.includes("Krijo formular"), returnedFocus);

    // Editor insert-between, dirty draft, invalid JSON, conflict, save error, publish confirm, retired
    await page.goto(`${APP_URL}/admin/forms/auto-kasko`);
    await page.getByRole("button", { name: "Shto fushë këtu" }).first().click();
    await shot(page, "editor-insert-between-1280-light.png");
    await page.keyboard.press("Escape");

    // Dirty draft + publish confirm state (first save a small change, then publish confirm)
    await page.getByRole("button", { name: /Targa e automjetit/ }).click();
    await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Targa");
    await shot(page, "editor-dirty-draft-1280-light.png");

    // Invalid JSON screenshot
    await page.getByRole("button", { name: /Të avancuara/ }).click();
    await page.getByRole("menuitem", { name: "Skema JSON" }).click();
    await page.getByLabel("JSON i skemës së fushave").fill('{"fields":[{"label":"X","field_type":"textarea"}],"sql":"select 1"}');
    await page.getByText("Gabime në skemën JSON").waitFor();
    await shot(page, "editor-json-invalid-1280-light.png");
    await page.getByRole("button", { name: "Rikthe draftin e ruajtur" }).click();
    await page.getByRole("tab", { name: "Vizuale" }).click();

    // Save error 500 capture
    await page.getByRole("button", { name: /Targa e automjetit/ }).click();
    await page.getByRole("textbox", { name: "Titulli i pyetjes", exact: true }).fill("Targa e re");
    await page.route("**/api/admin/forms/auto-kasko/draft", (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ detail: "Gabim i simuluar gjatë ruajtjes." }) }),
    );
    await page.getByRole("button", { name: "Ruaj draftin" }).click();
    await page.getByText("Gabim i simuluar gjatë ruajtjes.").waitFor();
    await shot(page, "editor-save-error-1280-light.png");
    await page.unroute("**/api/admin/forms/auto-kasko/draft");

    // Stale 409 conflict capture
    await adminApi("/api/admin/forms/auto-kasko/draft", {
      method: "PUT",
      body: JSON.stringify({
        draft_revision: 2,
        fields: [{ label: "Targa nga admin tjetër", field_type: "text", required: true }],
      }),
    });
    await page.getByRole("button", { name: "Ruaj draftin" }).click();
    await page.getByText("Konflikt i ruajtjes së draftit").waitFor();
    await shot(page, "editor-conflict-1280-light.png");
    await page.getByRole("button", { name: "Rifresko nga serveri" }).click();
    await page.getByRole("button", { name: /Targa nga admin tjetër/ }).waitFor();

    // Publish confirm dialog capture
    await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).click();
    await page.getByRole("dialog").waitFor();
    await shot(page, "editor-publish-confirm-1280-light.png", false);
    await page.keyboard.press("Escape");

    // Retired read-only capture
    await page.goto(`${APP_URL}/admin/forms/retired-demo`);
    await page.getByText(/Ky formular është arkivuar/).waitFor();
    await shot(page, "editor-retired-1280-light.png");

    // Portal no-forms state capture
    await page.route("**/api/forms**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [], total_count: 0, has_more: false }),
      }),
    );
    await page.goto(`${APP_URL}/forms`);
    await page.getByText("Nuk ka formularë të disponueshëm").waitFor();
    await shot(page, "portal-forms-empty-1280-light.png");
    await page.unroute("**/api/forms**");
    await ctx.close();
  }

  // Narrow 375 & 280 pane switching + focus visibility (never covered by PublishBar) + keyboard reorder/duplicate
  for (const w of [375, 280]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 } });
    const page = await ctx.newPage();
    await signInBrowser(page, ADMIN_EMAIL, "light");
    await page.goto(`${APP_URL}/admin/forms/auto-kasko`);
    await page.getByRole("tab", { name: "Paleta" }).click();
    await page.getByRole("button", { name: /^Tekst\b/ }).click();
    const focusInfo = await page.evaluate(() => {
      const active = document.activeElement;
      const saveBtn = [...document.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Ruaj draftin"),
      );
      const bar = saveBtn?.closest("div.fixed")?.getBoundingClientRect();
      const box = active?.getBoundingClientRect();
      return {
        id: active?.id ?? null,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        focusBottom: box?.bottom ?? 0,
        barTop: bar?.top ?? 9999,
      };
    });
    recordCheck(
      `narrow-${w} pane switch & focus clear of publish bar`,
      focusInfo.id === "inspector-label" && focusInfo.overflow <= 0 && focusInfo.focusBottom <= focusInfo.barTop + 2,
      JSON.stringify(focusInfo),
    );
    await page.getByRole("tab", { name: /^Fushat/ }).click();
    await page.getByRole("button", { name: "Dubliko fushën" }).first().click();
    const statusText = await page.getByRole("status").last().innerText();
    recordCheck(`narrow-${w} duplicate live announcement`, statusText === "Fusha u dublikua.", statusText);
    await ctx.close();
  }

  // 3. Performance measurements: 10 / 50 / 200 forms in catalogue, and 20 / 100 / 500 fields in editor.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await signInBrowser(page, ADMIN_EMAIL, "light");

    let seededCount = 4; // default, auto-kasko, draft-test, retired-demo
    for (const targetForms of [10, 50, 200]) {
      while (seededCount < targetForms) {
        const idx = seededCount + 1;
        await adminApi("/api/admin/forms", {
          method: "POST",
          body: JSON.stringify({ title: `Form Perf ${idx}`, key: `perf-f-${idx}` }),
        });
        seededCount += 1;
      }
      const listRes = await adminApi("/api/admin/forms?limit=20&offset=0");
      const hasFieldsLeak = listRes.json.items.some((i) => "fields" in i || "snapshot" in i);
      const t0 = performance.now();
      await page.goto(`${APP_URL}/admin/forms`);
      await page.getByRole("table").waitFor();
      const loadMs = Math.round(performance.now() - t0);
      report.performance.forms.push({
        totalForms: listRes.json.total_count,
        pageSize: listRes.json.items.length,
        payloadBytes: Buffer.byteLength(listRes.text, "utf8"),
        hasFieldsLeak,
        uiLoadMs: loadMs,
      });
      recordCheck(`perf ${targetForms} forms no-fields-in-list`, !hasFieldsLeak, `${loadMs}ms`);
    }

    await adminApi("/api/admin/forms", {
      method: "POST",
      body: JSON.stringify({ title: "Perf Fields", key: "perf-fields" }),
    });
    let rev = 1;
    for (const fieldCount of [20, 100, 500]) {
      const payloadFields = Array.from({ length: fieldCount }, (_, i) => ({
        label: `Pyetja ${i + 1}`,
        field_type: "text",
        required: i % 5 === 0,
      }));
      const saved = await adminApi("/api/admin/forms/perf-fields/draft", {
        method: "PUT",
        body: JSON.stringify({ draft_revision: rev, fields: payloadFields }),
      });
      rev = saved.json.draft_revision;

      const t0 = performance.now();
      await page.goto(`${APP_URL}/admin/forms/perf-fields`);
      await page.getByRole("button", { name: /Pyetja 1\b/ }).first().waitFor();
      const loadMs = Math.round(performance.now() - t0);

      const interactMs = await page.evaluate(async () => {
        const longTasks = [];
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration > 50) longTasks.push(Math.round(entry.duration));
          }
        });
        observer.observe({ entryTypes: ["longtask"] });
        const start = performance.now();
        const buttons = [...document.querySelectorAll('section[aria-labelledby="canvas-title"] li button[aria-pressed]')];
        const targetBtn = buttons[Math.min(10, buttons.length - 1)];
        targetBtn?.click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const elapsed = Math.round(performance.now() - start);
        observer.disconnect();
        return { elapsed, longTasks };
      });
      report.performance.fields.push({
        fieldCount,
        uiLoadMs: loadMs,
        selectInteractMs: interactMs.elapsed,
        longTasksOver50ms: interactMs.longTasks,
      });
      recordCheck(`perf ${fieldCount} fields responsive`, interactMs.elapsed < 1000, `load=${loadMs}ms select=${interactMs.elapsed}ms`);
    }

    await ctx.close();
  }
} finally {
  if (browser) await browser.close();
  await stopServer(frontendProc);
  await stopServer(backendProc);
  rmSync(tempDb, { force: true });
}

const liveAfter = dbFingerprint(liveDbPath);
const e2eAfter = dbFingerprint(e2eDbPath);
const dbsUnchanged =
  JSON.stringify(liveBefore) === JSON.stringify(liveAfter) &&
  JSON.stringify(e2eBefore) === JSON.stringify(e2eAfter);
recordCheck("live and e2e DBs untouched", dbsUnchanged);

writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2));

const failed = report.checks.filter((c) => !c.ok);
console.log(`\nSummary: ${report.checks.length - failed.length}/${report.checks.length} checks passed`);
if (failed.length > 0) {
  for (const f of failed) console.error(`FAILED: ${f.name} (${f.detail})`);
  process.exit(1);
}
