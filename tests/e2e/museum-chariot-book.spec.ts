import { expect, test, type APIRequestContext, type BrowserContext } from "@playwright/test";
import type { MuseumSessionState, PublicRecord } from "@wathiqa/shared-types";

const base = "http://localhost:3001";

async function bookSession(context: BrowserContext, request: APIRequestContext) {
  const results = await (await request.get(`${base}/api/archive/v1/search?q=Al-Ahmad&type=ALL&locale=en&all=true`)).json();
  const { data: record } = await (await request.get(`${base}/api/archive/v1/records/${results.data[0].recordId}`)).json() as { data: PublicRecord };
  let session: MuseumSessionState = { mode: "REVEAL", record, bookPageIndex: 0, revision: 1 };
  await context.route("**/api/archive/v1/museum/session", (route) => route.fulfill({ json: { data: session } }));
  await context.route("**/api/museum/session", (route) => {
    session = { ...session, bookPageIndex: route.request().postDataJSON().bookPageIndex, revision: session.revision! + 1 };
    return route.fulfill({ json: { data: session } });
  });
  await context.route("**/api/museum/displays/heartbeat", (route) => route.fulfill({ json: { data: {} } }));
  // A separate display PC cannot use the laptop's localhost API address.
  await context.route("http://localhost:4000/**", (route) => route.abort());
  await context.route("http://127.0.0.1:4000/**", (route) => route.abort());
  return record;
}

for (const locale of ["en", "ar"]) {
  test(`${locale}: Chariot artwork fits 1280x800 and retains touch, keyboard and tablet control`, async ({ page, context, request }, testInfo) => {
    test.setTimeout(60_000);
    await bookSession(context, request);
    await page.setViewportSize({ width: 1280, height: 800 });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${base}/${locale}/display/photo?profile=chariot`);
    const reader = page.locator(".museum-book-reader-display");
    const next = reader.locator(".museum-book-nav-next");
    await expect(reader).toHaveAttribute("data-book-profile", "chariot");
    await expect(next).toBeEnabled();
    await expect(page.locator(".screen-label")).toBeHidden();
    await expect(page.locator(".display-watermark")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("chariot-cover-1280x800.png") });
    await next.click();
    await expect(reader).toHaveAttribute("data-page-index", "1");
    await expect(next).toBeEnabled();
    await expect.poll(() => reader.locator('.museum-book-leaf[data-scan-index="2"] img').first().evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    const leaf = reader.locator('.museum-book-leaf[data-scan-index="1"]').first();
    const size = (await leaf.boundingBox())!;
    expect(size.width / size.height).toBeCloseTo(0.8, 2);
    await page.screenshot({ path: testInfo.outputPath("chariot-spread-1280x800.png") });

    const box = (await reader.locator(".museum-book-viewport").boundingBox())!;
    const client = await context.newCDPSession(page);
    const rtl = locale === "ar";
    const touch = async (type: "touchStart" | "touchMove" | "touchEnd", progress: number) => client.send("Input.dispatchTouchEvent", {
      type, touchPoints: type === "touchEnd" ? [] : [{ x: box.x + box.width * (rtl ? 1 - progress : progress), y: box.y + box.height * 0.65, id: 1 }]
    });
    await touch("touchStart", 0.76);
    await touch("touchMove", 0.66);
    await touch("touchMove", 0.54);
    await expect(reader).toHaveAttribute("data-turn-state", "user_fold");
    await page.screenshot({ path: testInfo.outputPath("chariot-touch-fold.png") });
    await touch("touchMove", 0.22);
    await touch("touchEnd", 0);
    await expect(reader).toHaveAttribute("data-page-index", "2");
    await expect(next).toBeEnabled();
    await next.focus();
    await page.keyboard.press("PageUp");
    await expect(reader).toHaveAttribute("data-page-index", "1");
    await expect(next).toBeEnabled();
    await page.keyboard.press("PageDown");
    await expect(reader).toHaveAttribute("data-page-index", "2");
    await expect(next).toBeEnabled();

    const tablet = await context.newPage();
    await tablet.goto(`${base}/${locale}/console`);
    await expect(tablet.locator(".museum-book-reader-console")).toHaveAttribute("data-page-index", "2");
    await expect(tablet.locator(".museum-book-reader-console")).toHaveAttribute("data-book-profile", "standard");
    await tablet.locator(".museum-book-nav-previous").click();
    await expect(reader).toHaveAttribute("data-page-index", "1");
    await tablet.close();

    for (const viewport of [{ width: 1920, height: 1080 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(200);
      const frame = (await page.locator(".screen-photo").boundingBox())!;
      expect(frame.width / frame.height).toBeCloseTo(1.6, 2);
      expect(frame.width).toBeLessThanOrEqual(viewport.width);
      expect(frame.height).toBeLessThanOrEqual(viewport.height);
      await expect(next).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`chariot-${viewport.width}x${viewport.height}.png`) });
    }
    expect(errors).toEqual([]);
  });
}

test("device check measures browser input without claiming sensor compatibility", async ({ page, context }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${base}/en/display/photo?profile=chariot&check=1`);
  await expect(page.getByRole("heading", { name: "Book display check" })).toBeVisible();
  const area = page.getByRole("group", { name: "Input test surface" });
  await area.click({ position: { x: 140, y: 100 } });
  await expect(page.locator('[data-input-count="mouse"]')).toHaveText("1");
  await expect(page.locator('[data-input-count="touch"]')).toHaveText("0");
  await page.keyboard.press("PageDown");
  await expect(page.locator('[data-input-count="keyboard"]')).toContainText("1");
  const box = (await area.boundingBox())!;
  const client = await context.newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x + 250, y: box.y + 150, id: 1 }] });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator('[data-input-count="touch"]')).toHaveText("1");
  await page.screenshot({ path: "artifacts/chariot-input-check.png" });
  await page.getByRole("button", { name: "Reset check" }).click();
  await expect(page.locator('[data-input-count="mouse"]')).toHaveText("0");
  await expect(page.locator('[data-input-count="touch"]')).toHaveText("0");
  await expect(page.getByRole("link", { name: "Open book" })).toHaveAttribute("href", "/en/display/photo?profile=chariot");
});

test("same-origin media downloads preserve the real JPEG and reject bad signatures", async ({ request }) => {
  const results = await (await request.get(`${base}/api/archive/v1/search?q=Al-Ahmad&type=ALL&locale=en&all=true`)).json();
  const { data: record } = await (await request.get(`${base}/api/archive/v1/records/${results.data[0].recordId}`)).json() as { data: PublicRecord };
  const media = record.mediaItems.find((item) => item.collection === "BOOK")!;
  const { data: signed } = await (await request.get(`${base}/api/archive/v1/media/${encodeURIComponent(media.id)}/url`)).json();
  expect(signed.url).toMatch(/^\/api\/archive\/v1\/media\//);
  const response = await request.get(new URL(signed.url, base).href);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("image/jpeg");
  const bytes = await response.body();
  expect(bytes[0]).toBe(0xff);
  expect(bytes[1]).toBe(0xd8);
  expect(bytes.length).toBeGreaterThan(1000);
  const invalid = new URL(signed.url, base);
  invalid.searchParams.set("signature", "00");
  expect((await request.get(invalid.href)).status()).toBe(403);
});

test("Chariot profile does not alter the two portrait wall screens", async ({ page, context, request }) => {
  await bookSession(context, request);
  await page.setViewportSize({ width: 1080, height: 1920 });
  for (const screen of ["document", "video"]) {
    await page.goto(`${base}/en/display/${screen}?profile=chariot`);
    await expect(page.locator("main")).toHaveAttribute("data-book-profile", "standard");
    await expect(page.locator("main")).toHaveAttribute("data-orientation", "portrait");
    await expect(page.locator(".screen-label")).toBeVisible();
    await expect(page.locator(".screen-reveal")).toBeVisible();
  }
});
