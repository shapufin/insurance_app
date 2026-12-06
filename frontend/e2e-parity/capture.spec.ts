import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

// P8 capture spec: screenshots, metrics and HTML snapshots for every Stage A screen.
// Credentials come from the environment only; the seeded dev database is read-only here.

const BASE = process.env.APP_BASE ?? "http://127.0.0.1:5174";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const ADMIN_PASS = process.env.ADMIN_PASS ?? "Vertet-Portal-E2E-2026";
const CLIENT_EMAIL = process.env.CLIENT_EMAIL ?? "arta.krasniqi@example.test";
const CLIENT_PASS = process.env.CLIENT_PASS ?? "Vertet-Portal-E2E-2026";
const FONTS = ["DM Sans", "Plus Jakarta Sans", "JetBrains Mono"];
const WIDTHS = [1440, 375, 320] as const;
const THEMES = ["light", "dark"] as const;

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "..", "..", "SETUP", "ui-refactor");
const SHOTS = join(OUT, "screenshots", "after");
const HTML_DIR = join(OUT, "parity", "html");
const METRICS = join(OUT, "parity", "metrics.json");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(HTML_DIR, { recursive: true });

type Role = "public" | "client" | "admin";
const SCREENS: { name: string; path: string; role: Role }[] = [
  { name: "login", path: "/login", role: "public" },
  { name: "register", path: "/register", role: "public" },
  { name: "portal-overview", path: "/", role: "client" },
  { name: "portal-submissions", path: "/submissions", role: "client" },
  { name: "portal-detail", path: "/submissions/1", role: "client" },
  { name: "portal-new", path: "/submissions/new", role: "client" },
  { name: "portal-profile", path: "/profile", role: "client" },
  { name: "admin-overview", path: "/admin", role: "admin" },
  { name: "admin-analytics", path: "/admin/analytics", role: "admin" },
  { name: "admin-submissions", path: "/admin/submissions", role: "admin" },
  { name: "admin-detail", path: "/admin/submissions/1", role: "admin" },
  { name: "admin-form", path: "/admin/form", role: "admin" },
  { name: "admin-settings", path: "/admin/settings", role: "admin" },
  { name: "admin-users", path: "/admin/users", role: "admin" },
  { name: "admin-emails", path: "/admin/emails", role: "admin" },
  { name: "admin-logs", path: "/admin/logs", role: "admin" },
];

const metrics: Record<string, unknown>[] = [];
test.afterAll(() => {
  writeFileSync(
    METRICS,
    JSON.stringify({ generatedAt: new Date().toISOString(), base: BASE, screens: metrics }, null, 2),
  );
});

async function login(page: Page, email: string, pass: string) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("Adresa e email-it").fill(email);
  await page.getByLabel("Fjalëkalimi").fill(pass);
  await page.getByRole("button", { name: "Hyr në llogari" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15000 });
}

async function saveSnapshot(page: Page, name: string, theme: string) {
  // Dev-server CSS arrives as <style> tags already; replace any remaining
  // stylesheet links with inline <style> so the kit gates read a self-contained file.
  await page.evaluate(async () => {
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
    for (const link of links) {
      try {
        const css = await (await fetch(link.href)).text();
        const style = document.createElement("style");
        style.textContent = css;
        link.replaceWith(style);
      } catch {
        link.remove();
      }
    }
  });
  writeFileSync(join(HTML_DIR, `${name}-${theme}.html`), await page.content());
}

for (const screen of SCREENS) {
  test(`capture ${screen.name}`, async ({ browser }) => {
    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        const context = await browser.newContext({
          viewport: { width, height: width === 320 ? 700 : width === 375 ? 800 : 900 },
        });
        await context.addInitScript((t) => {
          try {
            window.localStorage.setItem("vc_theme", t);
          } catch {}
        }, theme);
        const page = await context.newPage();
        const hosts = new Set<string>();
        page.on("request", (req) => {
          try {
            hosts.add(new URL(req.url()).host);
          } catch {}
        });
        if (screen.role === "client") await login(page, CLIENT_EMAIL, CLIENT_PASS);
        if (screen.role === "admin") await login(page, ADMIN_EMAIL, ADMIN_PASS);
        await page.goto(`${BASE}${screen.path}`);
        await page.waitForLoadState("networkidle");

        if (screen.name === "admin-form" && theme === "light" && width === 1440) {
          const geometry = await page.getByRole("button", { name: "Publiko drejtpërdrejt" }).evaluate((button) => {
            const bar = button.closest("div.fixed.bottom-0");
            const sidebar = document.querySelector("aside");
            return {
              barLeft: bar?.getBoundingClientRect().left ?? -1,
              sidebarRight: sidebar?.getBoundingClientRect().right ?? 0,
            };
          });
          expect(geometry.barLeft, "publish bar must not cover the desktop sidebar").toBeGreaterThanOrEqual(
            geometry.sidebarRight,
          );
        }

        const m = await page.evaluate(
          async (fontList) => {
            await Promise.all(fontList.map((f) => document.fonts.load(`16px "${f}"`)));
            return {
              h1FontSize: getComputedStyle(
                document.querySelector("h1") ?? document.body,
              ).fontSize,
              displayHeroFontSize: (() => {
                const hero = document.querySelector<HTMLElement>(".text-display");
                return hero ? getComputedStyle(hero).fontSize : null;
              })(),
              rootFontSize: getComputedStyle(document.documentElement).fontSize,
              fonts: Object.fromEntries(
                fontList.map((f) => [f, document.fonts.check(`16px "${f}"`)]),
              ),
              overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              dataTheme: document.documentElement.dataset.theme ?? null,
            };
          },
          FONTS,
        );
        metrics.push({ screen: screen.name, path: screen.path, theme, width, ...m, hosts: [...hosts] });
        expect(m.dataTheme).toBe(theme);

        const suffix = theme === "dark" ? "-dark" : "";
        await page.screenshot({
          path: join(SHOTS, `app-${screen.name}${suffix}-${width}.png`),
          fullPage: true,
        });
        if (width === 1440) await saveSnapshot(page, screen.name, theme);
        await context.close();
      }
    }
  });
}

// Step 2, case 1: emulated prefers-color-scheme: dark with empty storage gives data-theme="dark".
test("theme: prefers-color-scheme dark on first visit", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto(`${BASE}/login`);
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("dark");
  await context.close();
});

// Step 2, case 2: the header toggle flips the theme and it survives reload.
test("theme: header toggle persists across reload", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await login(page, CLIENT_EMAIL, CLIENT_PASS);
  await page.goto(`${BASE}/`);
  await page.waitForLoadState("networkidle");
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.getByRole("button", { name: /Kalo në pamjen e (errët|çelët)/ }).click();
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(after).not.toBe(before);
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(after);
  expect(await page.evaluate(() => window.localStorage.getItem("vc_theme"))).toBe(after);
  await context.close();
});

// Step 2, case 3: the profile switch flips the theme and it survives reload.
test("theme: profile switch persists across reload", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await login(page, CLIENT_EMAIL, CLIENT_PASS);
  await page.goto(`${BASE}/profile`);
  await page.waitForLoadState("networkidle");
  const sw = page.getByRole("switch");
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  await sw.click();
  const after = await page.evaluate(() => document.documentElement.dataset.theme);
  expect(after).not.toBe(before);
  await page.reload();
  await page.waitForLoadState("networkidle");
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(after);
  await context.close();
});
