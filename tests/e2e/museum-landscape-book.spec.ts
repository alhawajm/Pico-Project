import { expect, test, type Page } from "@playwright/test";

const base = "http://localhost:3001";

test.beforeEach(async ({ request }) => {
  const response = await request.get(`${base}/api/archive/v1/search?q=Al-Ahmad&type=ALL&locale=en&all=true`);
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  expect(data.length).toBeGreaterThan(0);
  expect((await request.post(`${base}/api/museum/session`, { data: { recordId: data[0].recordId } })).ok()).toBe(true);
});

test.afterEach(async ({ request }) => {
  await request.delete(`${base}/api/museum/session`);
});

test("landscape book opens, folds under touch, and synchronizes with the tablet", async ({ page, context }, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${base}/en/display/photo`);
  const reader = page.locator(".museum-book-reader-display");
  const next = reader.locator(".museum-book-nav-next");
  await expect(page.locator("main")).toHaveAttribute("data-orientation", "landscape");
  await expect(next).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("book-cover-1080.png") });
  await next.click();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  await expect(next).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("book-spread-1080.png") });

  const viewport = reader.locator(".museum-book-viewport");
  const box = (await viewport.boundingBox())!;
  const client = await context.newCDPSession(page);
  const touch = async (type: "touchStart" | "touchMove" | "touchEnd", x: number) => {
    await client.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: box.y + box.height * 0.65, id: 1 }] });
  };
  await touch("touchStart", box.x + box.width * 0.77);
  await touch("touchMove", box.x + box.width * 0.7);
  await touch("touchMove", box.x + box.width * 0.53);
  await expect(reader).toHaveAttribute("data-turn-state", "user_fold");
  await page.screenshot({ path: testInfo.outputPath("book-touch-fold.png") });
  await touch("touchMove", box.x + box.width * 0.23);
  await touch("touchEnd", 0);
  await expect(reader).toHaveAttribute("data-page-index", "2");
  await expect(next).toBeEnabled();

  const tablet = await context.newPage();
  await tablet.setViewportSize({ width: 1366, height: 768 });
  await tablet.goto(`${base}/en/console`);
  await expect(tablet.locator(".museum-book-reader-console")).toHaveAttribute("data-page-index", "2");
  await expect(tablet.locator(".console-clear-inline")).toBeInViewport();
  await tablet.screenshot({ path: testInfo.outputPath("tablet-book-preview.png") });
  await tablet.locator(".museum-book-nav-previous").click();
  await expect(reader).toHaveAttribute("data-page-index", "1", { timeout: 10_000 });

  await page.setViewportSize({ width: 3840, height: 2160 });
  await expect(next).toBeEnabled();
  await page.waitForTimeout(300);
  await page.screenshot({ path: testInfo.outputPath("book-spread-4k.png") });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  await tablet.locator(".console-clear-inline").click();
  await expect(page.locator(".screen-attract")).toBeVisible({ timeout: 10_000 });
  await expect(reader).toHaveCount(0);
  expect(errors).toEqual([]);
  await tablet.close();
});

test("Arabic pages turn rightwards, with normal image orientation and a last back cover", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${base}/ar/display/photo`);
  const reader = page.locator(".museum-book-reader-display");
  const next = reader.locator(".museum-book-nav-next");
  await expect(next).toBeEnabled();
  await next.click();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  await expect(next).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath("arabic-spread.png") });
  await dragPage(page, true);
  await expect(reader).toHaveAttribute("data-page-index", "2");
  await expect(next).toBeEnabled();
  await page.locator(".museum-book-viewport").focus();
  await page.keyboard.press("ArrowRight");
  await expect(reader).toHaveAttribute("data-page-index", "1");
  await expect(next).toBeEnabled();
  await page.waitForTimeout(250);
  await expect(reader).toHaveAttribute("data-page-index", "1");
  for (let index = 2; index <= 5; index++) {
    await next.click();
    await expect(reader).toHaveAttribute("data-page-index", String(index));
    await expect(reader).toHaveAttribute("data-turn-state", "read");
  }
  await expect(next).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("arabic-back-cover.png") });
  await reader.locator(".museum-book-nav-previous").click();
  await expect(reader).toHaveAttribute("data-page-index", "4");
});

async function dragPage(page: Page, rtl: boolean) {
  const box = (await page.locator(".museum-book-viewport").boundingBox())!;
  await page.mouse.move(box.x + box.width * (rtl ? 0.25 : 0.75), box.y + box.height * 0.65);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * (rtl ? 0.75 : 0.25), box.y + box.height * 0.65, { steps: 12 });
  await page.mouse.up();
}

test("cancelled touches and failed page changes recover without losing the current page", async ({ page, context }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${base}/en/display/photo`);
  const reader = page.locator(".museum-book-reader-display");
  const next = reader.locator(".museum-book-nav-next");
  await expect(next).toBeEnabled();
  await next.click();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  await expect(next).toBeEnabled();
  const box = (await reader.locator(".museum-book-viewport").boundingBox())!;
  const client = await context.newCDPSession(page);
  let writes = 0;
  page.on("request", (req) => { if (req.method() === "PATCH") writes++; });
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + box.width * 0.75, y: box.y + box.height * 0.65, id: 1 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box.x + box.width * 0.65, y: box.y + box.height * 0.65, id: 1 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: box.x + box.width * 0.3, y: box.y + box.height * 0.65, id: 1 }] });
  await expect(reader).toHaveAttribute("data-turn-state", "user_fold");
  await client.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await expect(next).toBeEnabled();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  expect(writes).toBe(0);

  let fail = true;
  await page.route("**/api/museum/session", async (route) => {
    if (route.request().method() === "PATCH" && fail) return route.fulfill({ status: 503, json: { error: "Test disconnection" } });
    return route.continue();
  });
  await next.click();
  await expect(reader.getByRole("alert")).toBeVisible();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  fail = false;
  await reader.getByRole("button", { name: "Try again" }).click();
  await expect(reader).toHaveAttribute("data-page-index", "2");
  await expect(reader.getByRole("alert")).toHaveCount(0);
  await expect(next).toBeEnabled();
});

test("reduced motion, narrow screens, and reader cleanup survive repeated searches", async ({ page, request }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.addInitScript(() => {
    const active = new Set<number>();
    const request = window.requestAnimationFrame.bind(window);
    const cancel = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      const id = request((time) => { active.delete(id); callback(time); });
      active.add(id);
      return id;
    };
    window.cancelAnimationFrame = (id) => { active.delete(id); cancel(id); };
    Object.assign(window, { activeBookFrames: () => active.size });
  });
  const { data: selected } = await (await request.get(`${base}/api/archive/v1/museum/session`)).json();
  await page.goto(`${base}/en/display/photo`);
  const reader = page.locator(".museum-book-reader-display");
  const next = reader.locator(".museum-book-nav-next");
  await expect(next).toBeEnabled();
  await next.click();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  await expect(reader).toHaveAttribute("data-turn-state", "read");
  await page.screenshot({ path: testInfo.outputPath("book-small-landscape.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: testInfo.outputPath("book-mobile.png") });
  await expect(next).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (let i = 0; i < 3; i++) {
    await request.delete(`${base}/api/museum/session`);
    await expect(reader).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as unknown as { activeBookFrames: () => number }).activeBookFrames())).toBe(0);
    await request.post(`${base}/api/museum/session`, { data: { recordId: selected.record.id } });
    await expect(next).toBeEnabled();
    await expect(reader).toHaveAttribute("data-page-index", "0");
    await expect.poll(() => page.evaluate(() => (window as unknown as { activeBookFrames: () => number }).activeBookFrames())).toBe(1);
  }
});

test("side displays retain their portrait layout", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1080, height: 1920 });
  for (const role of ["document", "video"]) {
    await page.goto(`${base}/en/display/${role}`);
    await expect(page.locator("main")).toHaveAttribute("data-orientation", "portrait");
    await expect(page.locator(".screen-reveal")).toBeVisible();
    await expect(page.locator(".museum-book-reader")).toHaveCount(0);
    await expect(page.locator(".screen-title")).toContainText("Al-Ahmad");
    await page.waitForTimeout(300);
    await page.screenshot({ path: testInfo.outputPath(`${role}-portrait.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  }
});

test("unavailable scans can be retried without blanking the current spread", async ({ page, request }) => {
  const { data } = await (await request.get(`${base}/api/archive/v1/museum/session`)).json();
  const book = data.record.mediaItems.filter((item: { collection: string }) => item.collection === "BOOK")
    .sort((a: { sortOrder: number }, b: { sortOrder: number }) => a.sortOrder - b.sortOrder);
  let fail = true;
  await page.route(`**/api/archive/v1/media/${encodeURIComponent(book[1].id)}/url`, async (route) => {
    if (fail) return route.fulfill({ status: 503, json: { error: "Test missing scan" } });
    return route.continue();
  });
  await page.goto(`${base}/en/display/photo`);
  const reader = page.locator(".museum-book-reader-display");
  await expect(reader.locator(".museum-book-nav-next")).toBeEnabled();
  await reader.locator(".museum-book-nav-next").click();
  await expect(reader.getByRole("alert")).toBeVisible();
  await expect(reader).toHaveAttribute("data-page-index", "0");
  expect(await reader.locator(".museum-book-page-image").first().evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  fail = false;
  await reader.getByRole("button", { name: "Try again" }).click();
  await expect(reader).toHaveAttribute("data-page-index", "1");
  await expect(reader.getByRole("alert")).toHaveCount(0);
});

test("single-page and empty books have clear, usable states", async ({ page, request }) => {
  const { data } = await (await request.get(`${base}/api/archive/v1/museum/session`)).json();
  const first = data.record.mediaItems.find((item: { collection: string }) => item.collection === "BOOK");
  const record = { ...data.record, mediaItems: [first] };
  await page.route("**/api/archive/v1/museum/session", (route) => route.fulfill({ json: { data: { ...data, record } } }));
  await page.goto(`${base}/en/display/photo`);
  await expect(page.locator(".single-scan .museum-book-page-image")).toBeVisible();
  await expect(page.locator(".museum-book-caption")).toContainText("Page 1 / 1");
  await expect(page.locator(".museum-book-nav-next")).toBeDisabled();
  await expect(page.locator(".museum-book-nav-previous")).toBeDisabled();
  record.mediaItems = [];
  await page.reload();
  await expect(page.locator(".museum-book-empty")).toContainText("No book pages are available");
  await expect(page.locator(".museum-book-reader")).toHaveCount(0);
});
