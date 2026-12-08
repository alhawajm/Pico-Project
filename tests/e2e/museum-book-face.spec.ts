import { expect, test } from "@playwright/test";
import type { MuseumSessionState, PublicRecord } from "@wathiqa/shared-types";
import sharp from "sharp";

const base = "http://localhost:3001";

for (const locale of ["en", "ar"]) {
  for (const profile of ["standard", "chariot"]) {
  test(`${locale} ${profile}: a held cover shows its outer face until it crosses the spine`, async ({ page, request }, testInfo) => {
    await page.setViewportSize(profile === "chariot" ? { width: 1280, height: 800 } : { width: 1920, height: 1080 });
    const results = await (await request.get(`${base}/api/archive/v1/search?q=Al-Ahmad&type=ALL&locale=en&all=true`)).json();
    const { data: record } = await (await request.get(`${base}/api/archive/v1/records/${results.data[0].recordId}`)).json() as { data: PublicRecord };
    let session: MuseumSessionState = { mode: "REVEAL", record, bookPageIndex: 0, revision: 1 };
    let writes = 0;
    await page.route("**/api/archive/v1/museum/session", (route) => route.fulfill({ json: { data: session } }));
    await page.route("**/api/museum/session", (route) => {
      writes++;
      session = { ...session, bookPageIndex: route.request().postDataJSON().bookPageIndex, revision: session.revision! + 1 };
      return route.fulfill({ json: { data: session } });
    });
    await page.route("**/api/museum/displays/heartbeat", (route) => route.fulfill({ json: { data: {} } }));
    const last = record.mediaItems.filter((media) => media.collection === "BOOK" && media.status === "READY").length - 1;

    for (const [from, to] of [[0, 1], [last, last - 1]]) {
      session = { ...session, bookPageIndex: from, revision: session.revision! + 1 };
      writes = 0;
      await page.goto(`${base}/${locale}/display/photo?profile=${profile}`);
      await page.evaluate(() => document.fonts.ready);
      const reader = page.locator(".museum-book-reader-display");
      const command = reader.locator(to! > from! ? ".museum-book-nav-next" : ".museum-book-nav-previous");
      await expect(command).toBeEnabled();
      await expect.poll(() => reader.locator(`.museum-book-leaf[data-scan-index="${to}"] img`).first()
        .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
      const cover = reader.locator(`.museum-book-leaf[data-scan-index="${from}"]`).first();
      const box = (await cover.boundingBox())!;
      const startsRight = (to! > from!) !== (locale === "ar");
      const startX = box.x + box.width * (startsRight ? 0.94 : 0.06);
      const y = box.y + box.height * 0.65;
      await page.mouse.move(startX, y);
      await page.mouse.down();
      await page.waitForTimeout(120);
      await expect(reader).toHaveAttribute("data-page-index", String(from));
      await page.mouse.move(startX + box.width * 0.18 * (startsRight ? -1 : 1), y, { steps: 8 });
      await expect(reader).toHaveAttribute("data-turn-state", "user_fold");
      await page.waitForTimeout(150);
      await page.screenshot({ path: testInfo.outputPath(`cover-${from}-held.png`) });
      const visibleFace = () => cover.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const painted = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2)
          .map((item) => item.closest<HTMLElement>(".museum-book-leaf"))
          .find(Boolean);
        return painted?.dataset.scanIndex;
      });
      expect(await visibleFace()).toBe(String(from));
      // Hit testing alone misses the RTL compositor painting a hidden face over the cover.
      // Both covers in this real archive fixture are red; its inside faces are gold.
      expect(await redCoverage(await cover.screenshot())).toBeGreaterThan(0.5);
      await page.waitForTimeout(2200);
      await expect(reader).toHaveAttribute("data-page-index", String(from));
      expect(writes).toBe(0);
      expect(await redCoverage(await cover.screenshot())).toBeGreaterThan(0.5);

      // Let go before completing the turn: the same cover must settle back unchanged.
      await page.mouse.move(startX + box.width * 0.04 * (startsRight ? -1 : 1), y, { steps: 8 });
      await page.mouse.up();
      await expect(command).toBeEnabled();
      await expect(reader).toHaveAttribute("data-page-index", String(from));
      expect(writes).toBe(0);
      expect(await redCoverage(await cover.screenshot())).toBeGreaterThan(0.5);

      await page.mouse.move(startX, y);
      await page.mouse.down();
      await page.mouse.move(startX + box.width * 1.65 * (startsRight ? -1 : 1), y, { steps: 12 });
      await page.waitForTimeout(120);
      await page.screenshot({ path: testInfo.outputPath(`cover-${from}-past-spine.png`) });
      expect(await visibleFace()).toBe(String(to));
      await page.mouse.up();
      await expect(reader).toHaveAttribute("data-page-index", String(to));
      await expect(reader).toHaveAttribute("aria-busy", "false");
      expect(writes).toBe(1);
    }
  });
  }
}

async function redCoverage(screenshot: Buffer) {
  const { data, info } = await sharp(screenshot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let red = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i]! > 80 && data[i]! > data[i + 1]! * 1.4 && data[i]! > data[i + 2]! * 1.4) red++;
  }
  return red / (info.width * info.height);
}
