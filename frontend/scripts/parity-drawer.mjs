import { chromium } from "playwright";

const state = process.env.STATE;
const out = process.env.OUT;
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ storageState: state, viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

// Mockup: open the review drawer from the applications row action.
await page.goto("http://127.0.0.1:3100/?view=admin_applications", { waitUntil: "networkidle" });
await page.getByRole("button", { name: /Review/ }).first().click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}\\mockup-review-drawer.png` });
console.log("mockup drawer:", await page.getByRole("dialog").count());

// App: open the submission detail route from the list.
await page.goto("http://127.0.0.1:5173/admin/submissions", { waitUntil: "networkidle" });
await page.locator("tbody tr button").first().click();
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}\\app-submission-detail.png` });
console.log("app detail url:", page.url());
await browser.close();
