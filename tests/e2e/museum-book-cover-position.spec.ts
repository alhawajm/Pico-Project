import { expect, test } from "@playwright/test";
import type { MuseumSessionState, PublicRecord } from "@wathiqa/shared-types";

const base = "http://localhost:3001";

for (const locale of ["en", "ar"]) {
  for (const surface of ["preview", "display"]) {
    test(`${locale} ${surface}: cover turns keep their hinge and shadows anchored`, async ({ page, request }, testInfo) => {
      await page.setViewportSize({ width: 1920, height: 1080 });
      const results = await (await request.get(`${base}/api/archive/v1/search?q=Al-Ahmad&type=ALL&locale=en&all=true`)).json();
      const { data: record } = await (await request.get(`${base}/api/archive/v1/records/${results.data[0].recordId}`)).json() as { data: PublicRecord };
      let session: MuseumSessionState = { mode: "REVEAL", record, bookPageIndex: 0, revision: 1 };
      // Isolate navigation from the live museum while keeping real archive scans.
      await page.route("**/api/archive/v1/museum/session", (route) => route.fulfill({ json: { data: session } }));
      await page.route("**/api/museum/session", (route) => {
        session = { ...session, bookPageIndex: route.request().postDataJSON().bookPageIndex, revision: session.revision! + 1 };
        return route.fulfill({ json: { data: session } });
      });
      await page.route("**/api/museum/displays/heartbeat", (route) => route.fulfill({ json: { data: {} } }));
      await page.goto(`${base}/${locale}${surface === "display" ? "/display/photo" : ""}`);
      await page.evaluate(() => document.fonts.ready);
      const reader = page.locator(".screen-photo .museum-book-reader-display");
      const next = reader.locator(".museum-book-nav-next");
      const previous = reader.locator(".museum-book-nav-previous");
      await expect(next).toBeEnabled();
      const last = record.mediaItems.filter((media) => media.collection === "BOOK" && media.status === "READY").length - 1;

      for (const [from, to] of [[0, 1], [1, 0], [last - 1, last], [last, last - 1]]) {
        while (session.bookPageIndex !== from) {
          const index = session.bookPageIndex! + (session.bookPageIndex! < from ? 1 : -1);
          await (index > session.bookPageIndex! ? next : previous).click();
          await expect(reader).toHaveAttribute("data-page-index", String(index));
          await expect(reader).toHaveAttribute("aria-busy", "false");
        }
        const command = to! > from! ? next : previous;
        await expect(command).toBeEnabled();
        await expect.poll(() => reader.locator(`.museum-book-leaf[data-scan-index="${to}"] img`).first()
          .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);

        const before = await reader.evaluate((element) => {
          const block = element.querySelector<HTMLElement>(".stf__block")!;
          const leaf = [...element.querySelectorAll<HTMLElement>(".museum-book-leaf.--simple")]
            .find((item) => item.style.display !== "none")!;
          const width = parseFloat(leaf.style.width);
          return {
            block: block.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number },
            left: parseFloat(leaf.style.left) - (leaf.classList.contains("--right") ? width : 0),
            top: parseFloat(leaf.style.top), width, height: parseFloat(leaf.style.height)
          };
        });
        // Narrow panels letterbox vertically; full-width displays letterbox horizontally.
        expect(surface === "preview" ? before.top : before.left).toBeGreaterThan(10);
        const forward = to! > from!;
        const startOnRight = forward !== (locale === "ar");
        const spine = before.block.x + before.block.width / 2;
        const startX = spine + before.width * (startOnRight ? 0.94 : -0.94);
        const y = before.block.y + before.top + before.height * 0.65;
        await page.mouse.move(startX, y);
        await page.mouse.down();
        for (const progress of [0.08, 0.45, 0.85, 1.65]) {
          await page.mouse.move(startX + before.width * progress * (startOnRight ? -1 : 1), y, { steps: 4 });
          await expect(reader).toHaveAttribute("data-turn-state", "user_fold");
          await page.waitForTimeout(40);
          const drawing = await reader.evaluate((element) => {
            const leaves = [...element.querySelectorAll<HTMLElement>(".museum-book-leaf")]
              .filter((leaf) => leaf.style.display === "block" && leaf.style.transform.includes("rotateY"));
            return {
              hinges: leaves.map((leaf) => {
                const style = getComputedStyle(leaf);
                const transform = new DOMMatrixReadOnly(style.transform);
                return { x: parseFloat(style.left) + transform.m41 + parseFloat(style.transformOrigin), y: parseFloat(style.top) + transform.m42 };
              }),
              shadows: [...element.querySelectorAll<HTMLElement>(".stf__hardShadow, .stf__hardInnerShadow")]
                .filter((shadow) => shadow.style.display === "block")
                .map((shadow) => parseFloat(getComputedStyle(shadow).top))
            };
          });
          if (progress === 0.45) await page.screenshot({ path: testInfo.outputPath(`cover-${from}-${to}-turn.png`) });
          expect(drawing.hinges.length).toBeGreaterThan(0);
          for (const hinge of drawing.hinges) {
            expect(hinge.x).toBeCloseTo(before.left + before.width, 1);
            expect(hinge.y).toBeCloseTo(before.top, 1);
          }
          for (const top of drawing.shadows) expect(top).toBeCloseTo(before.top, 1);
        }
        await page.mouse.up();
        await expect(reader).toHaveAttribute("data-page-index", String(to));
        await expect(reader).toHaveAttribute("data-turn-state", "read");
        const restingTop = await reader.locator(`.museum-book-leaf[data-scan-index="${to}"].--simple`).first()
          .evaluate((leaf: HTMLElement) => parseFloat(leaf.style.top));
        expect(restingTop).toBeCloseTo(before.top, 1);
      }
    });
  }
}
