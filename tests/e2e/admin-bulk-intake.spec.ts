import { expect, test, type Page } from "@playwright/test";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const baseUrl = process.env.ADMIN_TEST_URL ?? "http://localhost:3002";
const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");

async function signIn(page: Page, locale = "en") {
  await page.goto(`${baseUrl}/${locale}/ingest`);
  await page.locator('input[type="password"]').fill("WathiqaAdmin#2026");
  await page.getByRole("button", { name: locale === "ar" ? "تسجيل الدخول" : "Sign in", exact: true }).click();
  await expect(page.locator(".archive-intake")).toBeVisible();
}

test("bulk intake matches folders, excludes raw files and sends ordered books only after confirmation", async ({ page }) => {
  test.setTimeout(90_000);
  const root = await mkdtemp(path.join(tmpdir(), "dnr-intake-"));
  const folder = path.join(root, "Showcase");
  const files = ["Al Ahmad Family/Documents/pledge.png", "Al Ahmad Family/Books/back-cover.png", "Al Ahmad Family/Books/10.png", "Al Ahmad Family/Books/2.png", "Al Ahmad Family/Books/front-cover.png", "Unlabelled/portrait.png", "Al Ahmad Family/raw/original.png"];
  let committed = 0;
  const uploaded: Array<{ fileName: string; kind: string; collection: string; recordId: string }> = [];
  try {
    for (const file of files) { await mkdir(path.dirname(path.join(folder, file)), { recursive: true }); await writeFile(path.join(folder, file), image); }
    await page.route("**/v1/admin/ingest/**", async (route) => {
      if (route.request().method() === "GET") { await route.fulfill({ json: { data: [] } }); return; }
      const input = route.request().postDataJSON();
      expect(input.records.every((record: { externalKey: string }) => record.externalKey.startsWith("DNR-") && !["001", "002"].includes(record.externalKey))).toBe(true);
      const commit = route.request().url().endsWith("/batches");
      if (commit) committed++;
      await route.fulfill({ json: { data: { source: input.source, batchId: "ui-intake-test", mode: commit ? "COMMIT" : "DRY_RUN", receivedAt: new Date().toISOString(),
        totals: { records: input.records.length, created: input.records.length, updated: 0, failed: 0, warnings: 0 },
        rows: input.records.map((record: { externalKey: string }, index: number) => ({ externalKey: record.externalKey, recordId: `test-${index}`, status: "CREATED", warnings: [], errors: [] })) } } });
    });
    await page.route("**/v1/admin/media/bulk-upload", async (route) => {
      const form = await new Response(new Uint8Array(route.request().postDataBuffer()!), { headers: { "content-type": route.request().headers()["content-type"]! } }).formData();
      const manifest = JSON.parse(String(form.get("manifest")));
      uploaded.push(...manifest.items);
      await route.fulfill({ json: { data: { batchId: "ui-media-test", receivedAt: new Date().toISOString(), source: manifest.source,
        totals: { files: manifest.items.length, uploaded: manifest.items.length, failed: 0, warnings: 0 }, rows: manifest.items.map((item: object) => ({ ...item, status: "UPLOADED", warnings: [], errors: [] })) } } });
    });
    await signIn(page);
    await page.getByRole("button", { name: /Add several archives/ }).click();
    await page.getByLabel("Choose Excel file", { exact: true }).setInputFiles({ name: "names.csv", mimeType: "text/csv", buffer: Buffer.from("Serial number,Arabic Name,English Name,Type\n001,عائلة أحمد,Al Ahmad Family,Family\n002,عائلة يوسف,Yusuf Family,Family") });
    await expect(page.locator(".bulk-draft-row")).toHaveCount(2);
    await page.getByRole("button", { name: "Continue to media", exact: true }).click();
    await page.getByLabel("Choose media folder", { exact: true }).setInputFiles(folder);
    await expect(page.locator(".bulk-media-group")).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Review this batch", exact: true })).toBeDisabled();
    await expect(page.getByText("1 files not added", { exact: true })).toBeVisible();
    const unknown = page.locator(".bulk-media-group").filter({ hasText: "Unlabelled" });
    await unknown.locator("select").nth(0).selectOption({ label: "001 - Al Ahmad Family" });
    await unknown.locator("select").nth(1).selectOption("PHOTO");
    await page.screenshot({ path: "artifacts/admin-bulk-media-desktop.png", fullPage: true });
    expect(committed).toBe(0);
    expect(uploaded).toHaveLength(0);
    await page.getByRole("button", { name: "Review this batch", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Final review", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Check and add to review", exact: true })).toBeDisabled();
    await page.getByRole("checkbox", { name: "I have checked the names, files and their assignments." }).check();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.locator(".bulk-media-group")).toHaveCount(3);
    await expect(page.getByText("1 files not added", { exact: true })).toBeVisible();
    await unknown.locator("select").nth(0).selectOption({ label: "002 - Yusuf Family" });
    await page.getByRole("button", { name: "Review this batch", exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "I have checked the names, files and their assignments." })).not.toBeChecked();
    await page.getByRole("checkbox", { name: "I have checked the names, files and their assignments." }).check();
    await page.getByRole("button", { name: "Review files", exact: true }).first().click();
    const review = page.getByRole("dialog", { name: "Al Ahmad Family", exact: true });
    await expect(review.locator(".bulk-review-files li")).toHaveCount(5);
    await expect(review.locator(".bulk-review-collection").filter({ hasText: "Book pages" }).locator(".bulk-review-files li").first()).toContainText("front-cover.png");
    await review.getByRole("button", { name: "Move page earlier: 10.png", exact: true }).click();
    await review.getByRole("button", { name: "Preview file: front-cover.png", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "front-cover.png", exact: true }).locator("img")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(review).toBeVisible();
    await review.getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("checkbox", { name: "I have checked the names, files and their assignments." })).not.toBeChecked();
    await page.getByRole("checkbox", { name: "I have checked the names, files and their assignments." }).check();
    await page.screenshot({ path: "artifacts/admin-bulk-review-desktop.png", fullPage: true });
    await page.getByRole("button", { name: "Check and add to review", exact: true }).click();
    await expect(page.getByText("Added successfully", { exact: true })).toBeVisible();
    expect(committed).toBe(1);
    expect(uploaded).toHaveLength(6);
    expect(uploaded.filter((item) => item.collection === "BOOK").map((item) => item.fileName.split(/-book-\d+-/)[1])).toEqual(["front-cover.png", "10.png", "2.png", "back-cover.png"]);
    expect(uploaded.filter((item) => item.collection === "BOOK").every((item) => item.kind === "PHOTO" && item.recordId === "test-0")).toBe(true);
    expect(uploaded.find((item) => item.collection === "PHOTO")?.recordId).toBe("test-1");
    await expect(page.getByRole("button", { name: "Check and add to review", exact: true })).toHaveCount(0);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("Arabic bulk intake is readable and operable on a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "ar");
  await page.getByRole("button", { name: /إضافة عدة أرشيفات/ }).click();
  await page.getByLabel("اختيار ملف Excel", { exact: true }).setInputFiles({ name: "names.csv", mimeType: "text/csv", buffer: Buffer.from("Arabic Name,English Name,Type\nعائلة أحمد,Al Ahmad Family,Family") });
  await page.getByRole("button", { name: "متابعة إلى الملفات", exact: true }).click();
  await page.getByLabel("اختيار ملفات منفردة", { exact: true }).setInputFiles({ name: "book-page.png", mimeType: "image/png", buffer: image });
  await page.getByLabel("اسم المجموعة 1", { exact: true }).selectOption({ label: "001 - عائلة أحمد" });
  await page.getByLabel("نوع المجموعة 1", { exact: true }).selectOption("BOOK");
  await expect(page.getByRole("button", { name: "مراجعة الإضافة", exact: true })).toBeEnabled();
  expect(await page.locator("html").evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await expect(page.locator(".archive-intake")).toHaveCSS("direction", "rtl");
  await page.screenshot({ path: "artifacts/admin-bulk-media-ar-mobile.png", fullPage: true });
  await page.getByRole("button", { name: "مراجعة الإضافة", exact: true }).click();
  await expect(page.locator(".bulk-media-counts")).toContainText("صفحات الكتب");
  await expect(page.locator(".bulk-media-counts")).toBeVisible();
  expect(await page.locator("html").evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "artifacts/admin-bulk-review-ar-mobile.png", fullPage: true });
});

test("upload numbers and filenames are suggested conservatively and rechecked after editing names", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  let writes = 0;
  await page.route("**/v1/admin/ingest/**", async (route) => {
    if (route.request().method() !== "GET") writes++;
    await route.fulfill({ json: { data: [] } });
  });
  await signIn(page);
  await page.getByRole("button", { name: /Add several archives/ }).click();
  await page.getByLabel("Choose Excel file", { exact: true }).setInputFiles({ name: "names.csv", mimeType: "text/csv", buffer: Buffer.from("Upload number,Arabic Name,English Name,Type\n011,عائلة أحمد,Al Ahmad Family,Family\n012,عائلة يوسف,Yusuf Family,Family") });
  await expect(page.locator(".bulk-draft-index")).toHaveText(["011", "012"]);
  await page.getByRole("button", { name: "Continue to media", exact: true }).click();
  await page.getByLabel("Choose individual files", { exact: true }).setInputFiles([
    "011-document.png", "عائلة يوسف front-cover.png", "012-Al Ahmad Family-photo.png", "unknown.png", "raw-image.png"
  ].map((name) => ({ name, mimeType: "image/png", buffer: image })));
  await expect(page.locator(".bulk-media-group")).toHaveCount(4);
  await expect(page.getByText("Matched by number", { exact: true })).toBeVisible();
  await expect(page.getByText("Matched by name", { exact: true })).toBeVisible();
  await expect(page.getByText("Conflicting or duplicate names", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Needs attention/ }).click();
  await expect(page.locator(".bulk-media-group")).toHaveCount(2);
  const conflict = page.locator(".bulk-media-group").filter({ hasText: "012-Al Ahmad Family-photo.png" });
  await expect(conflict.locator("select").first()).toHaveValue("");
  await conflict.locator("select").first().selectOption({ label: "012 - Yusuf Family" });
  await page.locator(".bulk-media-group").filter({ hasText: "unknown.png" }).getByRole("checkbox", { name: "Leave out" }).click();
  await expect(page.getByText("All files have an assignment.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Review this batch", exact: true }).click();
  await expect(page.getByText("2 archives and 3 files", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("1 files left out by you · 1 files skipped", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Check and add to review", exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Open and edit", exact: true }).first().click();
  await page.getByLabel("Upload number (this batch)", { exact: true }).fill("013");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Continue to media", exact: true }).click();
  await expect(page.locator(".bulk-media-group").filter({ hasText: "011-document.png" }).locator("select").first()).toHaveValue("");
  await expect(conflict.locator("select").first().locator("option:checked")).toHaveText("012 - Yusuf Family");
  await expect(page.getByRole("button", { name: "Review this batch", exact: true })).toBeDisabled();
  expect(writes).toBe(0);
  await page.screenshot({ path: "artifacts/admin-smart-media-matching.png", fullPage: true });
});

test("automatic numbers remain stable and duplicate spreadsheet numbers require correction", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: /Add several archives/ }).click();
  await page.getByLabel("Choose Excel file", { exact: true }).setInputFiles({ name: "names.csv", mimeType: "text/csv", buffer: Buffer.from("Upload number,Arabic Name,English Name,Type\n001,عائلة أحمد,Al Ahmad Family,Family\n٠٠١,عائلة يوسف,Yusuf Family,Family") });
  await page.getByRole("button", { name: "Continue to media", exact: true }).click();
  await expect(page.getByText("This upload number belongs to another name in this batch.", { exact: true })).toBeVisible();
  await page.getByLabel("Upload number (this batch)", { exact: true }).fill("002");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Add a name", exact: true }).click();
  await expect(page.getByLabel("Upload number (this batch)", { exact: true })).toHaveValue("003");
  await page.getByLabel("Arabic name", { exact: true }).fill("عائلة علي");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.locator(".bulk-draft-row").nth(1).getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".bulk-draft-index")).toHaveText(["001", "003"]);
  await page.getByRole("button", { name: "Add a name", exact: true }).click();
  await expect(page.getByLabel("Upload number (this batch)", { exact: true })).toHaveValue("004");
  await page.getByLabel("Arabic name", { exact: true }).fill("عائلة حسن");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Continue to media", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Archive media", exact: true })).toBeVisible();
});

test("real image previews stay complete and usable on desktop and mobile", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  await page.getByRole("button", { name: /Add several archives/ }).click();
  await page.getByLabel("Choose Excel file", { exact: true }).setInputFiles({ name: "names.csv", mimeType: "text/csv", buffer: Buffer.from("Arabic Name,English Name,Type\nعائلة أحمد,Al Ahmad Family,Family") });
  await page.getByRole("button", { name: "Continue to media", exact: true }).click();
  await page.getByLabel("Choose individual files", { exact: true }).setInputFiles({
    name: "001-document.png", mimeType: "image/png", buffer: await readFile("apps/web/public/images/category-family.png")
  });
  await page.getByRole("button", { name: "Preview file: 001-document.png", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "001-document.png", exact: true });
  const image = preview.locator("img");
  await expect(image).toBeVisible();
  await expect(image).toHaveCSS("object-fit", "contain");
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(100);
  expect(await image.evaluate((element: HTMLImageElement) => {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d")!; context.drawImage(element, 0, 0, 64, 64);
    const pixels = context.getImageData(0, 0, 64, 64).data;
    const colors = new Set<string>();
    for (let index = 0; index < pixels.length; index += 4) if (pixels[index + 3]! > 0) colors.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]}`);
    return colors.size;
  })).toBeGreaterThan(100);
  await page.screenshot({ path: "artifacts/admin-media-preview-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(preview.getByRole("button", { name: "Close", exact: true })).toBeInViewport();
  expect(await preview.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "artifacts/admin-media-preview-mobile.png" });
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect(preview).toHaveCount(0);
});
