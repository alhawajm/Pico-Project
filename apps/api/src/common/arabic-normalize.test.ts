import { describe, expect, it } from "vitest";
import { compactNameKey, normalizeArabicName } from "./arabic-normalize";

describe("Arabic name normalization", () => {
  it("removes diacritics, tatweel, and normalizes alef forms", () => {
    expect(normalizeArabicName("أَحْمــد آل خليفة")).toBe("احمد ال خليفه");
  });

  it("creates comparable compact keys with and without definite article", () => {
    expect(compactNameKey("الهاشمي")).toBe(compactNameKey("هاشمي"));
  });
});
