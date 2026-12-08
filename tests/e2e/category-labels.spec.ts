import { expect, test } from "@playwright/test";

const baseUrl = process.env.PUBLIC_TEST_URL ?? "http://localhost:3000";
const categories = {
  en: ["Individuals", "Families", "Organizations", "Ministries"],
  ar: ["الأفراد", "العائلات", "المؤسسات", "الوزارات"]
};

for (const locale of ["en", "ar"] as const) {
  for (const width of [390, 900, 1920]) {
    test(`${locale} category plurals fit and remain consistent at ${width}px`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 1080 });
      await page.goto(`${baseUrl}/${locale}`);
      await page.evaluate(() => document.fonts.ready);
      await expect(page.locator(".home-category-label")).toHaveText(categories[locale]);
      const fits = await page.locator(".home-category-card").evaluateAll((cards) => cards.every((card) => {
        const parent = card.getBoundingClientRect();
        const label = card.querySelector(".home-category-label")!;
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        return text.left >= parent.left && text.right <= parent.right && text.top >= parent.top && text.bottom <= parent.bottom;
      }));
      expect(fits).toBe(true);
      await page.screenshot({ path: `artifacts/category-plurals-${locale}-${width}.png` });
      await page.locator(".home-category-card").nth(2).click();
      await expect(page).toHaveURL(/type=ORGANISATION/, { timeout: 20_000 });
      await expect(page.locator(".breadcrumb")).toContainText(categories[locale][2]);
      await expect(page.locator(".listing-type-filter option").filter({ hasNotText: locale === "ar" ? "كل الفئات" : "All categories" })).toHaveText(categories[locale]);
      await page.goto(`${baseUrl}/${locale}/about`);
      for (const label of categories[locale]) await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
      expect(await page.locator(".about-collection-row").evaluateAll((rows) => rows.every((row) => {
        const title = row.querySelector("h3")!;
        const range = document.createRange();
        range.selectNodeContents(title);
        const a = range.getBoundingClientRect();
        const b = row.querySelector("p")!.getBoundingClientRect();
        return a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right;
      }))).toBe(true);
    });
  }
}
