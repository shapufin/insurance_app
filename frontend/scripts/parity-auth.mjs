#!/usr/bin/env node
// Saves a Playwright storage state for the dev database, so ui-style-graph can
// dissect authenticated app pages. Login mirrors e2e/admin.spec.ts (CSRF first).
import { chromium, request } from "playwright";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const API = process.env.API_URL ?? "http://127.0.0.1:8100";
const FRONTEND = process.env.FRONTEND_URL ?? "http://127.0.0.1:5173";
const EMAIL = process.env.ADMIN_EMAIL ?? "preview.admin@example.test";
const PASSWORD = process.env.ADMIN_PASSWORD ?? "Vertet-Portal-E2E-2026";
const OUT = process.argv[2] ?? path.join(os.tmpdir(), "insurance-ui-graph-auth.json");

const ctx = await request.newContext({ baseURL: API });
const csrf = await ctx.get("/api/auth/csrf");
if (!csrf.ok()) throw new Error(`csrf ${csrf.status()}`);
const state = await ctx.storageState();
const token = state.cookies.find((c) => c.name === "csrftoken")?.value ?? "";
const login = await ctx.post("/api/auth/login", {
  headers: { "X-CSRFToken": token, "Content-Type": "application/json" },
  data: { email: EMAIL, password: PASSWORD },
});
if (!login.ok()) throw new Error(`login ${login.status()} ${await login.text()}`);
const saved = await ctx.storageState();
await ctx.dispose();

// Verify the cookie authenticates a page load before trusting the state file.
const browser = await chromium.launch({ channel: "chrome" });
const pageCtx = await browser.newContext({ storageState: saved });
const page = await pageCtx.newPage();
await page.goto(`${FRONTEND}/admin`, { waitUntil: "networkidle" });
const signedIn = (await page.locator("aside").count()) > 0;
await browser.close();
if (!signedIn) throw new Error("storage state did not reach the admin shell");

fs.writeFileSync(OUT, JSON.stringify(saved, null, 2));
console.log(`wrote ${OUT}`);
