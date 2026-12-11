import { chromium } from "playwright";

const shots = [
  ["mockup-analytics", "http://127.0.0.1:3100/?view=admin_analytics", null],
  ["app-analytics", "http://127.0.0.1:5173/admin/analytics", process.env.STATE],
  ["mockup-portal", "http://127.0.0.1:3100/?view=client_overview", null],
  ["app-portal", "http://127.0.0.1:5173/", process.env.STATE],
];

const browser = await chromium.launch({ channel: "chrome" });
for (const [name, url, state] of shots) {
  const ctx = await browser.newContext({ storageState: state || undefined, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const px = (el, prop) => (el ? getComputedStyle(el).getPropertyValue(prop) : null);
    const q = (sel) => document.querySelector(sel);
    const aside = q("aside");
    const header = q("header");
    const main = q("main");
    const h1 = q("h1");
    const card = q("main section, main div[class*='rounded']");
    const navItem = q("aside nav button, aside nav a");
    const row = q("tbody tr");
    const root = getComputedStyle(document.documentElement);
    return {
      rootFont: root.fontSize,
      bodyFont: px(document.body, "font-size"),
      asideWidth: aside ? Math.round(aside.getBoundingClientRect().width) : null,
      headerHeight: header ? Math.round(header.getBoundingClientRect().height) : null,
      mainWidth: main ? Math.round(main.getBoundingClientRect().width) : null,
      mainPadding: main ? px(main, "padding-left") : null,
      h1Size: h1 ? px(h1, "font-size") : null,
      h1Weight: h1 ? px(h1, "font-weight") : null,
      navItemHeight: navItem ? Math.round(navItem.getBoundingClientRect().height) : null,
      cardRadius: card ? px(card, "border-radius") : null,
      rowHeight: row ? Math.round(row.getBoundingClientRect().height) : null,
      docScrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  console.log(name, JSON.stringify(m));
  await ctx.close();
}
await browser.close();
