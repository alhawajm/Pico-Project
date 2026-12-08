import { describe, expect, it } from "vitest";
import {
  compactNameKey,
  compareArchiveNames,
  normalizeArabicName,
  normalizeArabicSortKey,
  recordsIndexMapping,
  searchRecords
} from ".";
import type { SearchableRecord } from ".";

const records: SearchableRecord[] = [
  {
    id: "one",
    externalKey: "one",
    entityType: "INDIVIDUAL",
    displayNameAr: "محمد الحواج",
    displayNameEn: "Mohamed Al Hawaj",
    regionAr: "المنامة",
    media: { document: true, photo: true, video: true }
  },
  {
    id: "two",
    externalKey: "two",
    entityType: "FAMILY",
    displayNameAr: "عائلة الحواج",
    displayNameEn: "Al Hawaj Family",
    media: { document: true, photo: false, video: false }
  }
];

describe("Wathiqa search core", () => {
  it("normalizes Arabic spelling variants", () => {
    expect(normalizeArabicName("أَحْمــد آل خليفة")).toBe("احمد ال خليفه");
    expect(compactNameKey("الهاشمي")).toBe(compactNameKey("هاشمي"));
    expect(normalizeArabicSortKey("إبراهيم")[0]).toBe("ا");
    expect(normalizeArabicSortKey("آمنة")[0]).toBe("ا");
    expect(normalizeArabicSortKey("أحمد")[0]).toBe("ا");
    expect(normalizeArabicSortKey("على")).toBe(normalizeArabicSortKey("علي"));
  });

  it("sorts archive names using the requested Arabic or English alphabet", () => {
    const names = [
      { displayNameAr: "بدر", displayNameEn: "Bader" },
      { displayNameAr: "إبراهيم", displayNameEn: "Ibrahim" },
      { displayNameAr: "أحمد", displayNameEn: "Ahmed" },
      { displayNameAr: "آمنة", displayNameEn: "Amna" }
    ];

    const arabic = [...names].sort((left, right) => compareArchiveNames(left, right, "ar"));
    const english = [...names].sort((left, right) => compareArchiveNames(left, right, "en"));

    expect(arabic.slice(0, 3).every((name) => normalizeArabicSortKey(name.displayNameAr).startsWith("ا"))).toBe(true);
    expect(arabic[3]?.displayNameAr).toBe("بدر");
    expect(english.map((name) => name.displayNameEn)).toEqual(["Ahmed", "Amna", "Bader", "Ibrahim"]);
  });

  it("finds records by English and Arabic partial names", () => {
    expect(searchRecords({ records, query: "hawaj" })[0]?.recordId).toBe("two");
    expect(searchRecords({ records, query: "محمد" })[0]?.recordId).toBe("one");
  });

  it("matches partial English names across punctuation and spacing", () => {
    const punctuatedRecord: SearchableRecord = {
      id: "three",
      externalKey: "three",
      entityType: "FAMILY",
      displayNameAr: "عائلة الفهيد",
      displayNameEn: "Al-Fahid Family",
      media: { document: true, photo: false, video: false }
    };

    expect(searchRecords({ records: [punctuatedRecord], query: "Al f", locale: "en" })[0]?.recordId).toBe("three");
  });

  it("filters by entity type", () => {
    const result = searchRecords({ records, query: "hawaj", type: "INDIVIDUAL" });
    expect(result).toHaveLength(1);
    expect(result[0]?.entityType).toBe("INDIVIDUAL");
  });

  it("exports an OpenSearch mapping for the records index", () => {
    expect(recordsIndexMapping.mappings.properties.nameKey.type).toBe("keyword");
  });
});
