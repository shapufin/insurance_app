import { chromium } from "playwright";

const state = process.env.STATE;
const urls = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ storageState: state, viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
for (const url of urls) {
  await page.goto(url, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  const h1 = await page.locator("h1").first().textContent().catch(() => null);
  const hasPassword = await page.locator('input[type="password"]').count();
  console.log(url, "=>", page.url(), "| h1:", (h1 || "").trim().slice(0, 70), "| pw:", hasPassword);
}
await browser.close();
