#!/usr/bin/env node
// Captures full-page screenshots for parity review.
// Usage: node scripts/parity-shots.mjs --base http://127.0.0.1:3100 --out <dir> --pages "name=/path,name=/path" [--state <file>] [--width 1440]
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, "")] = process.argv[i + 1];
const base = args.base;
const out = args.out;
const pages = (args.pages ?? "").split(",").filter(Boolean).map((entry) => {
  const idx = entry.indexOf("=");
  return { name: entry.slice(0, idx), url: base + entry.slice(idx + 1) };
});
const width = Number(args.width ?? 1440);
if (!base || !out || pages.length === 0) {
  console.error("usage: --base <url> --out <dir> --pages name=path,... [--state file] [--width 1440]");
  process.exit(1);
}
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({
  storageState: args.state || undefined,
  viewport: { width, height: 900 },
});
const page = await ctx.newPage();
for (const p of pages) {
  await page.goto(p.url, { waitUntil: "load" });
  await page.waitForTimeout(1200);
  const file = path.join(out, `${p.name}-${width}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log(file, "->", page.url());
}
await browser.close();
