import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";

const directory = new URL("../var/railway-showcase/", import.meta.url);
const settings = JSON.parse(await readFile(new URL("private-settings.json", directory), "utf8"));
assert.equal(settings.project, "9444e790-e4d0-4bb8-be4b-cea3536159d3");
const { web, museum, admin } = settings.urls;
const evidence = new URL("evidence/", directory);
await mkdir(evidence, { recursive: true });
const checks = [];
function passed(message) { checks.push(message); console.log(`PASS ${message}`); }
async function json(url, init = {}) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(120_000) });
  assert.ok(response.ok, `${new URL(url).pathname}: HTTP ${response.status}`);
  return response.json();
}
const basic = `Basic ${Buffer.from(`${settings.museumUser}:${settings.museumPassword}`).toString("base64")}`;
const session = (method, body) => json(`${museum}/api/museum/session`, {
  method, headers: { Authorization: basic, "Content-Type": "application/json" },
  ...(body ? { body: JSON.stringify(body) } : {})
});

assert.equal((await fetch(`${museum}/en/console`)).status, 401);
assert.equal((await fetch(`${admin}/v1/admin/records`)).status, 401);
passed("Museum review gate and admin authentication are enforced");
const login = await json(`${admin}/v1/admin/auth/login`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: settings.adminEmail, password: settings.adminPassword })
});
assert.ok(login.data.token);
const auth = { Authorization: `Bearer ${login.data.token}` };
const records = (await json(`${admin}/v1/admin/records`, { headers: auth })).data;
assert.ok(records.length >= 35);
passed(`${records.length} archive records available through the admin`);
const search = await json(`${web}/v1/search?q=Al-Ahmad&type=ALL&locale=en&all=true`);
const record = search.data.find((item) => /Ahmad/i.test(item.displayNameEn ?? "")) ?? search.data[0];
assert.ok(record?.recordId);
const detail = (await json(`${web}/v1/records/${record.recordId}`)).data;
assert.ok(detail.mediaItems.length >= 2);
passed("Public name search and record detail return the hosted archive");
const media = detail.mediaItems[0];
const signed = (await json(`${web}/v1/media/${media.id}/url`)).data;
assert.equal(new URL(signed.url).origin, web);
const image = await fetch(signed.url);
assert.ok(image.ok);
assert.ok((await image.arrayBuffer()).byteLength > 1000);
assert.equal((await fetch(`${web}/v1/media/${media.id}/download?expires=1&signature=invalid`)).status, 403);
passed("Media downloads use the public HTTPS host and reject invalid signatures");
await json(`${admin}/v1/admin/monitoring`, { headers: auth });
passed("Admin monitoring responds");

if (process.argv.includes("--browser")) {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge" });
  const errors = [];
  const watch = (page) => {
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("requestfailed", (request) => console.log(`NETWORK ${new URL(request.url()).pathname}: ${request.failure()?.errorText}`));
    page.on("request", (request) => {
      if (/localhost|127\.0\.0\.1|railway\.internal/.test(new URL(request.url()).hostname)) errors.push("Browser requested a private host");
    });
  };
  async function screenshot(page, name) {
    await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, evidence)), fullPage: true });
  }
  try {
    const publicContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await publicContext.newPage(); watch(page);
    await page.goto(`${web}/showcase`);
    await expect(page.getByRole("heading", { name: "Documenting National Resilience", exact: true })).toBeVisible();
    await screenshot(page, "hub-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    await screenshot(page, "hub-mobile");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    for (const locale of ["en", "ar"]) {
      await page.goto(`${web}/${locale}`);
      await expect(page.locator(".app-shell")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await expect.poll(() => page.locator("img").evaluateAll((images) => images.filter((img) => !img.complete || img.naturalWidth === 0).length)).toBe(0);
      await page.goto(`${web}/${locale}/search?q=Al-Ahmad&type=ALL&all=true`);
      await expect(page.locator(`a[href*="/record/${record.recordId}"]`).first()).toBeVisible();
      await page.locator(`a[href*="/record/${record.recordId}"]`).first().click();
      await expect(page.locator("h1")).toBeVisible();
      await screenshot(page, `record-${locale}-mobile`);
    }
    passed("Main website, search and record pages work in English and Arabic; hub fits desktop/mobile");

    const reviewContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      httpCredentials: { username: settings.museumUser, password: settings.museumPassword, origin: museum }
    });
    const consolePage = await reviewContext.newPage(); watch(consolePage);
    await consolePage.goto(`${museum}/en/console`);
    await expect(consolePage.locator(".museum-header-status")).toHaveText("Museum preview");
    await consolePage.locator(".console-input").fill("Al-Ahmad");
    await consolePage.locator(".console-results button").first().click();
    const display = await reviewContext.newPage(); watch(display);
    await display.goto(`${museum}/en/display/photo?profile=chariot`);
    const reader = display.locator(".museum-book-reader-display");
    await expect(reader).toBeVisible();
    await expect(reader).toHaveAttribute("data-page-index", "0");
    try {
      await display.locator(".museum-book-nav-next").click();
    } catch (error) {
      await screenshot(display, "museum-book-failure");
      throw error;
    }
    await expect(reader).toHaveAttribute("data-page-index", "1", { timeout: 20_000 });
    await screenshot(display, "museum-book-landscape");
    await display.locator(".museum-book-nav-previous").click();
    await expect(reader).toHaveAttribute("data-page-index", "0", { timeout: 20_000 });
    await display.goto(`${museum}/ar/display/photo?profile=chariot`);
    await expect(display.locator(".museum-book-reader-display")).toBeVisible();
    await expect(display.locator(".museum-book-engine")).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => display.locator('.museum-book-leaf[data-scan-index="0"] img').evaluateAll((images) => images.some((image) => image.complete && image.naturalWidth > 0))).toBe(true);
    await screenshot(display, "museum-book-ar");
    const overview = await reviewContext.newPage(); watch(overview);
    await overview.setViewportSize({ width: 1920, height: 1080 });
    await overview.goto(`${museum}/en`);
    await screenshot(overview, "museum-preview");
    await session("DELETE");
    passed("Museum console selection, landscape book forward/backward turns, Arabic and reset work remotely");

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${admin}/en/ingest`);
    await page.locator('input[type="email"]').fill(settings.adminEmail);
    await page.locator('input[type="password"]').fill(settings.adminPassword);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator(".archive-intake")).toBeVisible();
    await page.getByRole("button", { name: /Add several archives/ }).click();
    await expect(page.getByLabel("Choose Excel file", { exact: true })).toBeAttached();
    await screenshot(page, "admin-bulk");
    await page.goto(`${admin}/en/monitoring`);
    await expect(page.locator("main")).toBeVisible();
    await screenshot(page, "admin-monitoring");
    passed("Demo admin login, bulk-add interface and monitoring load in the browser");
    assert.deepEqual(errors, []);
    passed("No uncaught browser errors or browser requests to local/private servers");
  } finally {
    await session("DELETE").catch(() => {});
    await browser.close();
  }
}
await writeFile(new URL("checks.json", evidence), JSON.stringify({ checkedAt: new Date().toISOString(), checks }, null, 2));
