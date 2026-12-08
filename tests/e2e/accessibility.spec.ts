import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test("public Arabic and English archive pages have no serious accessibility violations", async ({ page }) => {
  for (const locale of ["ar", "en"]) {
    await page.goto(`http://localhost:3000/${locale}`);
    await expect(page.locator("main")).toBeVisible();
    await expectAccessible(page);
  }
});

test("museum console and display are accessible at tablet and wall-screen sizes", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("http://localhost:3001/ar/console");
  await expect(page.locator("main")).toBeVisible();
  await expectAccessible(page);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("http://localhost:3001/ar/display/1");
  await expect(page.locator("main")).toBeVisible();
  await expectAccessible(page);
});

test("admin login, queue, and record dialog have no serious accessibility violations", async ({ page }) => {
  await page.goto("http://localhost:3002/en/records");
  await expectAccessible(page);
  await page.locator('input[type="password"]').fill("WathiqaAdmin#2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Record queue" })).toBeVisible();
  await expectAccessible(page);

  await page.locator(".record-queue-item").first().click();
  await expect(page.locator(".record-review[role=dialog]")).toBeVisible();
  await expectAccessible(page, ".record-review");
});

async function expectAccessible(page: Page, include?: string) {
  const builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  if (include) builder.include(include);
  const results = await builder.analyze();
  const blocking = results.violations.filter((violation) => violation.impact === "critical" || violation.impact === "serious");
  expect(blocking, blocking.map((violation) => `${violation.id}: ${violation.help}`).join("\n")).toEqual([]);
}
