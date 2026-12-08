import { expect, test, type Page } from "@playwright/test";

const baseUrl = process.env.PUBLIC_TEST_URL ?? "http://localhost:3000";
const names = [
  ["Juma Saud Al Enezi", "جمعة سعود العنزي"],
  ["Fatima Mohammed Ali Al Bandari", "فاطمة محمد علي البندري"],
  ["Mohammad Nawaz Haji Mohammad Hussain Badar", "محمد نواز حاجي محمد حسين بدر"],
  ["Kamal Obaid Al Awn", "كمال عبيد العون"],
  ["The Late Abdo Nasser Hamran Family", "عائلة المرحوم عبده ناصر حمران"],
  ["The Discovery Real Estate Development Company", "شركة ديسكفري للتطوير العقاري"],
  ["Ministry of Information", "وزارة الإعلام"],
  ["Al-Ahmad Family", "عائلة الأحمد"],
  ["Saleh Mohammed Hussain Nasser (Abu Sami)", "صالح محمد حسين ناصر أبو سامي"]
];

async function expectAligned(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  const measurements = await page.locator(".archive-list-card").evaluateAll((cards) => cards.map((card) => {
    const bounds = card.getBoundingClientRect();
    const meta = card.querySelector(".archive-card-meta")!;
    const panel = meta.getBoundingClientRect();
    const name = meta.querySelector("strong")!;
    const range = document.createRange();
    range.selectNodeContents(name);
    const text = range.getBoundingClientRect();
    return {
      cardHeight: bounds.height, panelHeight: panel.height, imageHeight: panel.top - bounds.top,
      textFits: text.left >= panel.left && text.right <= panel.right && text.top >= panel.top && text.bottom <= panel.bottom,
      noOverflow: meta.scrollHeight <= meta.clientHeight + 1 && meta.scrollWidth <= meta.clientWidth + 1
    };
  }));
  expect(measurements.length).toBeGreaterThan(2);
  for (const property of ["cardHeight", "panelHeight", "imageHeight"] as const) {
    const values = measurements.map((item) => item[property]);
    expect(Math.max(...values) - Math.min(...values), property).toBeLessThanOrEqual(1);
  }
  expect(measurements.every((item) => item.textFits && item.noOverflow)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

for (const locale of ["en", "ar"]) {
  for (const width of [390, 900, 1440, 1920]) {
    for (const logos of [false, true]) {
      test(`${locale} ${width}px: ${logos ? "logos" : "mixed categories"} have aligned panels and complete names`, async ({ page }) => {
        await page.setViewportSize({ width, height: 1000 });
        const records = names.map(([displayNameEn, displayNameAr], index) => ({
          recordId: `alignment-${index}`, displayNameEn, displayNameAr,
          entityType: logos ? "ORGANISATION" : ["INDIVIDUAL", "INDIVIDUAL", "INDIVIDUAL", "INDIVIDUAL", "FAMILY", "ORGANISATION", "MINISTRY", "FAMILY", "INDIVIDUAL"][index],
          media: { document: true, photo: true, video: false },
          ...(index % 3 !== 0 ? { coverMediaId: `cover-${index}` } : {})
        }));
        await page.route("**/v1/search?**", (route) => route.fulfill({ json: { data: records, meta: { suggestions: [] } } }));
        await page.route("**/v1/media/*/url", (route) => route.fulfill({ json: { data: { url: `${baseUrl}/images/category-family.png` } } }));
        await page.goto(`${baseUrl}/${locale}/search?view=all`);
        await expect(page.locator(".archive-list-card")).toHaveCount(records.length);
        await expectAligned(page);
        if (width === 1440 || width === 390) {
          await page.screenshot({ path: `artifacts/archive-alignment-${locale}-${width}-${logos ? "logos" : "mixed"}.png`, fullPage: true });
        }
      });
    }
  }
}

test("live archive categories have consistent card and panel sizes", async ({ page }) => {
  test.skip(!process.env.ARCHIVE_ALIGNMENT_LIVE, "Requires the running archive API");
  test.setTimeout(180_000);
  for (const locale of ["en", "ar"]) {
    for (const type of ["INDIVIDUAL", "FAMILY", "ORGANISATION", "ALL"]) {
      await page.setViewportSize({ width: 1728, height: 1080 });
      await page.goto(`${baseUrl}/${locale}/search?type=${type}&view=all`);
      await expect.poll(() => page.locator(".archive-list-card").count(), { timeout: 20_000 }).toBeGreaterThan(2);
      await expectAligned(page);
      await expect.poll(() => page.locator(".archive-cover-image").count(), { timeout: 20_000 }).toBeGreaterThan(0);
      await expect.poll(() => page.locator(".archive-cover-image").evaluateAll((images) => images.filter((image) => !(image as HTMLImageElement).complete || (image as HTMLImageElement).naturalWidth === 0).length), { timeout: 20_000 }).toBe(0);
      await page.screenshot({ path: `artifacts/archive-alignment-live-${locale}-${type}.png`, fullPage: true });
    }
  }
});
