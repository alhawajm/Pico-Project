import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

const directory = new URL("../var/railway-showcase/", import.meta.url);
const settings = JSON.parse(await readFile(new URL("private-settings.json", directory), "utf8"));
assert.equal(settings.project, "9444e790-e4d0-4bb8-be4b-cea3536159d3");
const evidence = new URL("evidence/", directory);
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.goto(`${settings.urls.admin}/en/records`);
  await page.locator('input[type="email"]').fill(settings.adminEmail);
  await page.locator('input[type="password"]').fill(settings.adminPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator(".records-search input").fill("Derasat");
  await expect(page.locator(".record-queue-item")).toHaveCount(1);
  await page.locator(".record-queue-item").click();
  await expect(page.locator("#record-dialog-title")).toHaveText("Derasat");
  await page.locator('[role="tab"]').nth(1).click();
  await expect(page.locator(".media-asset")).toHaveCount(9);
  await expect.poll(() => page.locator(".listing-image-preview img").evaluate(
    (image) => image.complete && image.naturalWidth > 0
  )).toBe(true);
  await page.screenshot({ path: fileURLToPath(new URL("derasat-admin-draft.png", evidence)) });
  console.log("PASS Hosted admin: Derasat, official listing logo and nine linked files.");
  const titles = await page.locator(".media-asset strong").allTextContents();
  assert.equal(titles.length, 9);
  assert.match(titles[8], /page 7/);
  console.log("PASS Ordered media list ends with book page 7 (back cover).");
} finally {
  await browser.close();
}
