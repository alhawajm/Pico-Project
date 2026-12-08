import { describe, expect, it } from "vitest";
import { bookKeyStep, bookLeaves, bookPageSize, bookPointer, leafForScan } from "./book-layout";

describe("museum book layout", () => {
  it("fits the manual's 16:10 spread without changing the standard profile", () => {
    expect(bookPageSize("standard")).toEqual({ width: 500, height: 700 });
    const page = bookPageSize("chariot");
    expect(page.width * 2).toBe(1280);
    expect(page.height).toBe(800);
  });

  it("supports keyboard page controllers and locale-aware arrow keys", () => {
    for (const rtl of [false, true]) {
      expect(bookKeyStep("PageDown", rtl)).toBe(1);
      expect(bookKeyStep("PageUp", rtl)).toBe(-1);
      expect(bookKeyStep(rtl ? "ArrowLeft" : "ArrowRight", rtl)).toBe(1);
      expect(bookKeyStep(rtl ? "ArrowRight" : "ArrowLeft", rtl)).toBe(-1);
      expect(bookKeyStep("Enter", rtl)).toBe(null);
    }
  });
  it("keeps front and back covers outside the scanned spreads", () => {
    const leaves = bookLeaves(6, false);
    expect(leaves).toHaveLength(10);
    expect(leaves[0]).toEqual({ mediaIndex: 0, half: "whole", hard: true });
    expect(leaves.at(-1)).toEqual({ mediaIndex: 5, half: "whole", hard: true });
    for (let index = 1; index < 5; index++) {
      expect(leaves.slice(leafForScan(index), leafForScan(index) + 2)).toEqual([
        { mediaIndex: index, half: "left", hard: false },
        { mediaIndex: index, half: "right", hard: false }
      ]);
    }
  });

  it("mirrors the leaf order for Arabic without changing scan order", () => {
    expect(bookLeaves(3, true)).toEqual([
      { mediaIndex: 0, half: "whole", hard: true },
      { mediaIndex: 1, half: "right", hard: false },
      { mediaIndex: 1, half: "left", hard: false },
      { mediaIndex: 2, half: "whole", hard: true }
    ]);
  });

  it("handles empty, single-page, and covers-only books", () => {
    expect(bookLeaves(0, false)).toEqual([]);
    expect(bookLeaves(1, false)).toEqual([{ mediaIndex: 0, half: "whole", hard: true }]);
    expect(bookLeaves(2, true)).toHaveLength(2);
  });

  it("maps touch coordinates to the mirrored engine in Arabic", () => {
    const bounds = { left: 100, top: 50, width: 800 };
    expect(bookPointer(300, 200, bounds, false)).toEqual({ x: 200, y: 150 });
    expect(bookPointer(300, 200, bounds, true)).toEqual({ x: 600, y: 150 });
  });
});
