import { expect, test } from "@playwright/test";

test("public archive and museum console render without viewport overflow", async ({ page }) => {
  await page.goto("http://localhost:3000/ar");
  await expect(page.locator("main")).toBeVisible();
  await expectNoHorizontalOverflow(page.locator("html"));

  await page.goto("http://localhost:3001/ar");
  await expect(page.locator("main")).toBeVisible();
  await expectNoHorizontalOverflow(page.locator("html"));
});

test("admin record media exposes the focused listing-image workflow", async ({ page }) => {
  await page.goto("http://localhost:3002/en/records");
  await page.locator('input[type="password"]').fill("WathiqaAdmin#2026");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { name: "Record queue" })).toBeVisible();
  await page.locator(".record-queue-item").first().click();
  await expect(page.locator(".record-review[role=dialog]")).toBeVisible();
  await page.getByRole("tab", { name: /Media/ }).click();

  await expect(page.getByRole("heading", { name: "Listing image" })).toBeVisible();
  await expect(page.getByText("Current listing image")).toBeVisible();
  await expect(page.getByRole("button", { name: "Use automatic" })).toBeVisible();
  await expectNoHorizontalOverflow(page.locator(".record-review"));
});

test("admin listing-image controls remain usable at tablet width", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("http://localhost:3002/en/records");
  await page.locator('input[type="password"]').fill("WathiqaAdmin#2026");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.locator(".record-queue-item").first().click();
  await page.getByRole("tab", { name: /Media/ }).click();

  await expect(page.getByRole("heading", { name: "Listing image" })).toBeVisible();
  await expect(page.locator(".listing-image-upload input[type=file]")).toBeVisible();
  await expectNoHorizontalOverflow(page.locator(".record-review"));
});

async function expectNoHorizontalOverflow(target: import("@playwright/test").Locator) {
  const overflow = await target.evaluate((element) => {
    return element.scrollWidth - element.clientWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}
