import { expect, test } from "@playwright/test";

test("museum media stays fixed during reveal and rotates only in attract mode", async ({ page, request }) => {
  await page.goto("http://localhost:3001/en/console");
  await page.locator(".console-input").fill("Family");
  const firstResult = page.locator(".console-results button").first();
  await expect(firstResult).toBeVisible();
  await firstResult.click();

  const signedMediaRequests: string[] = [];
  page.on("request", (browserRequest) => {
    if (/\/v1\/media\/[^/]+\/url(?:\?|$)/.test(browserRequest.url())) {
      signedMediaRequests.push(browserRequest.url());
    }
  });

  try {
    await page.goto("http://localhost:3001/en");
    await expect(page.locator(".screen-reveal")).toHaveCount(3);
    await expect(page.locator(".screen-title").first()).not.toBeEmpty();
    const bookReader = page.locator(".screen-photo .museum-book-reader-display");
    await expect(bookReader).toBeVisible();
    await expect(page.locator(".screen-photo .screen-identity")).toContainText("Screen 2 - Book");
    await expect(bookReader.locator(".museum-book-page-image").first()).toBeVisible();
    await expect(bookReader.locator(".museum-book-caption")).toContainText("Page 1 /");

    await page.waitForTimeout(1_000);
    signedMediaRequests.length = 0;
    const initialTitles = await page.locator(".screen-title").allTextContents();
    const initialSources = await visibleMediaSources(page);

    await page.waitForTimeout(4_500);

    expect(signedMediaRequests).toEqual([]);
    expect(await page.locator(".screen-title").allTextContents()).toEqual(initialTitles);
    expect(await visibleMediaSources(page)).toEqual(initialSources);

    await bookReader.locator(".museum-book-nav-next").click();
    await expect(bookReader.locator(".museum-book-caption")).toContainText("Page 2 /");
    await expect(bookReader).toHaveAttribute("data-turn-state", "read");
    await expect(bookReader.locator(".museum-book-nav-next")).toBeEnabled();

    const viewport = bookReader.locator(".museum-book-viewport");
    const box = await viewport.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.5, { steps: 8 });
      await page.mouse.up();
      await expect(bookReader.locator(".museum-book-caption")).toContainText("Page 3 /");
    }

    await page.goto("http://localhost:3001/en/console");
    const consoleReader = page.locator(".museum-book-reader-console");
    await expect(consoleReader).toBeVisible();
    await expect(consoleReader.locator(".museum-book-caption")).toContainText("Page 3 /");
    await expect(page.locator(".console-clear-inline")).toBeInViewport();

    const previewBounds = await consoleReader.evaluate((reader) => {
      const pageElement = reader.querySelector<HTMLElement>(".museum-book-viewport");
      const imageElement = reader.querySelector<HTMLImageElement>(".museum-book-leaf[data-scan-index='2'] .museum-book-page-image");
      if (!pageElement || !imageElement) return null;
      const pageBox = pageElement.getBoundingClientRect();
      const imageBox = imageElement.getBoundingClientRect();
      return {
        imageBottom: imageBox.bottom,
        imageTop: imageBox.top,
        pageBottom: pageBox.bottom,
        pageTop: pageBox.top
      };
    });
    expect(previewBounds).not.toBeNull();
    if (previewBounds) {
      expect(previewBounds.imageTop).toBeGreaterThanOrEqual(previewBounds.pageTop - 1);
      expect(previewBounds.imageBottom).toBeLessThanOrEqual(previewBounds.pageBottom + 1);
    }

    await page.goto("http://localhost:3001/en");
    await expect(page.locator(".screen-reveal")).toHaveCount(3);
    await request.delete("http://localhost:3001/api/museum/session");
    await expect(page.locator(".screen-attract")).toHaveCount(3);
    await expect(page.locator(".archive-slide-current")).toHaveCount(3);
    const attractTitles = await page.locator(".screen-title").allTextContents();
    expect(new Set(attractTitles.map((title) => title.trim())).size).toBe(3);

    const archiveResponse = await request.get("http://localhost:4000/v1/search?q=&type=ALL&locale=en&all=true");
    expect(archiveResponse.ok()).toBe(true);
    const archive = await archiveResponse.json() as {
      data: Array<{ displayNameAr: string; displayNameEn?: string; documentMediaId?: string }>;
    };
    const documentByName = new Map(archive.data.map((record) => [
      record.displayNameEn ?? record.displayNameAr,
      record.documentMediaId
    ]));
    const attractSources = await visibleMediaSources(page);
    attractTitles.forEach((title, index) => {
      const documentMediaId = documentByName.get(title.trim());
      expect(documentMediaId).toBeTruthy();
      expect(attractSources[index]).toContain(encodeURIComponent(documentMediaId ?? ""));
    });

    const transition = await observeAttractTransition(page);
    expect(transition.sawTransition).toBe(true);
    expect(transition.minimumReadyLayers).toBeGreaterThanOrEqual(1);
    expect(await page.locator(".screen-title").allTextContents()).not.toEqual(attractTitles);
  } finally {
    await request.delete("http://localhost:3001/api/museum/session");
  }
});

async function visibleMediaSources(page: import("@playwright/test").Page) {
  return page.locator(".screen-content img, .screen-content iframe, .screen-content video").evaluateAll((elements) =>
    elements.map((element) => element.getAttribute("src"))
  );
}

async function observeAttractTransition(page: import("@playwright/test").Page) {
  return page.evaluate(async () => {
    const deadline = performance.now() + 8_500;
    let minimumReadyLayers = Number.POSITIVE_INFINITY;
    let sawTransition = false;

    while (performance.now() < deadline) {
      const slides = Array.from(document.querySelectorAll<HTMLElement>(".archive-slide-art"));
      if (slides.length > 0) {
        for (const slide of slides) {
          const readyLayers = Array.from(slide.querySelectorAll<HTMLImageElement>(".archive-slide-layer"))
            .filter((image) => image.complete && image.naturalWidth > 0).length;
          minimumReadyLayers = Math.min(minimumReadyLayers, readyLayers);
          sawTransition ||= Boolean(slide.querySelector(".archive-slide-previous"));
        }
      }

      await new Promise((resolve) => window.setTimeout(resolve, 40));
    }

    return {
      minimumReadyLayers: Number.isFinite(minimumReadyLayers) ? minimumReadyLayers : 0,
      sawTransition
    };
  });
}
