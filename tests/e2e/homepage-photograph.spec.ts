import { expect, test } from "@playwright/test";

const viewports = [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1024, height: 768 },
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
  { width: 3440, height: 1440 },
  { width: 3840, height: 1080 }
];

for (const locale of ["en", "ar"]) {
  for (const viewport of viewports) {
    test(`${locale} homepage photograph at ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
      await page.setViewportSize(viewport);
      await page.goto(`/${locale}`);
      await page.evaluate(() => document.fonts.ready);

      const hero = page.locator(".home-hero");
      await expect(hero).toHaveAttribute("aria-label", /King Hamad|الملك حمد/);
      const photo = await hero.evaluate(async (element) => {
        const style = getComputedStyle(element);
        const image = new Image();
        image.src = style.backgroundImage.slice(5, -2);
        await image.decode();
        const box = element.getBoundingClientRect();
        return {
          src: image.src,
          naturalWidth: image.naturalWidth,
          naturalHeight: image.naturalHeight,
          width: box.width,
          height: box.height,
          y: box.y,
          offset: parseFloat(style.backgroundPositionY),
          fit: style.backgroundSize,
          filter: style.filter,
          transform: style.transform
        };
      });

      expect(photo.src).toContain("/images/resilience-hero-king-landscape.jpg");
      expect([photo.naturalWidth, photo.naturalHeight]).toEqual([1500, 956]);
      expect(photo.width).toBe(viewport.width);
      expect(photo.fit).toBe("cover");
      expect(photo.filter).toBe("none");
      expect(photo.transform).toBe("none");

      const scale = Math.max(photo.width / photo.naturalWidth, photo.height / photo.naturalHeight);
      expect(photo.offset).toBeLessThanOrEqual(0);
      expect(photo.offset + photo.naturalHeight * scale).toBeGreaterThanOrEqual(photo.height - 1);
      // Source-image head and face bounds must remain within the visible crop.
      expect(photo.offset + 408 * scale).toBeGreaterThan(0);
      expect(photo.offset + 650 * scale).toBeLessThan(photo.height);

      const nav = await page.locator(".topbar").boundingBox();
      expect(photo.y).toBeGreaterThanOrEqual(nav!.y + nav!.height - 1);
      const categories = page.locator(".home-categories");
      const categoryBox = await categories.boundingBox();
      expect(categoryBox!.y).toBeGreaterThanOrEqual(photo.y + photo.height - 1);
      await expect(categories).toHaveCSS("direction", locale === "ar" ? "rtl" : "ltr");
      await expect(categories.locator("a")).toHaveCount(4);
      for (const [index, type] of ["INDIVIDUAL", "FAMILY", "ORGANISATION", "MINISTRY"].entries()) {
        await expect(categories.locator("a").nth(index)).toHaveAttribute("href", `/${locale}/search?type=${type}`);
      }
      await expect.poll(() => categories.locator("img").evaluateAll((images) =>
        images.every((image) => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)
      )).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
      await page.screenshot({ path: testInfo.outputPath("homepage.png"), fullPage: true });
    });
  }
}
