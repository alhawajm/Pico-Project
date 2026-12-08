import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

const baseUrl = (option("--base-url") ?? process.env.MUSEUM_BASE_URL ?? "http://localhost:3001").replace(/\/$/, "");
const locale = option("--locale") === "ar" ? "ar" : "en";
const searchTerm = option("--search") ?? "Al";
const headed = args.includes("--headed");
const screenRoutes = ["document", "photo", "video"];
let browser;

try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? "chrome", headless: !headed });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const consolePage = await context.newPage();
  const displayPages = await Promise.all(screenRoutes.map(() => context.newPage()));
  for (let index = 0; index < displayPages.length; index++) {
    await displayPages[index].setViewportSize(index === 1 ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 });
  }
  const browserErrors = [];

  for (const page of [consolePage, ...displayPages]) {
    page.on("pageerror", (error) => browserErrors.push(error.message));
  }

  await Promise.all([
    consolePage.goto(`${baseUrl}/${locale}/console`, { waitUntil: "domcontentloaded" }),
    ...displayPages.map((page, index) => page.goto(`${baseUrl}/${locale}/display/${screenRoutes[index]}`, { waitUntil: "domcontentloaded" }))
  ]);

  await consolePage.waitForFunction(async () => {
    const response = await fetch("/api/museum/displays", { cache: "no-store" });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload?.data?.displays?.filter((display) => display.online).length === 3;
  }, undefined, { timeout: 15_000 });
  console.log("PASS all three physical display roles registered online");

  await consolePage.locator(".console-input").fill(searchTerm);
  const firstResult = consolePage.locator(".console-results button").first();
  await firstResult.waitFor({ state: "visible", timeout: 10_000 });
  const selectedName = (await firstResult.locator("strong").innerText()).trim();
  await firstResult.click();

  for (let index = 0; index < displayPages.length; index++) {
    const page = displayPages[index];
    await page.locator(".screen-reveal").waitFor({ state: "visible", timeout: 10_000 });
    const titleSelector = index === 1 ? ".museum-book-caption strong, .museum-book-empty strong" : ".screen-title";
    const title = (await page.locator(titleSelector).innerText()).trim();
    if (!title || title !== selectedName) {
      throw new Error(`${screenRoutes[index]} display showed '${title}' instead of '${selectedName}'.`);
    }
    console.log(`PASS ${screenRoutes[index]} display revealed ${title}`);
  }

  const bookNext = displayPages[1].locator(".museum-book-nav-next");
  if (await bookNext.isEnabled()) {
    await bookNext.click();
    await consolePage.locator('.museum-book-reader-console[data-page-index="1"]').waitFor({ state: "visible", timeout: 10_000 });
    console.log("PASS landscape book page synchronized back to the tablet");
  }

  const reset = await consolePage.request.delete(`${baseUrl}/api/museum/session`);
  if (!reset.ok()) throw new Error(`Session reset failed with HTTP ${reset.status()}.`);

  await Promise.all(displayPages.map((page) => page.locator(".screen-attract").waitFor({ state: "visible", timeout: 10_000 })));
  console.log("PASS all displays returned to attract mode");

  if (browserErrors.length > 0) {
    throw new Error(`Browser errors: ${browserErrors.join(" | ")}`);
  }

  console.log("Museum tablet and three-screen rehearsal passed.");
} catch (error) {
  console.error(`Museum rehearsal failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
