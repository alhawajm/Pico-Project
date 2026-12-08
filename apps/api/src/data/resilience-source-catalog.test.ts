import { describe, expect, it } from "vitest";
import { quarantinedSourceMedia, sourceArchiveRecords } from "./resilience-source-catalog";

describe("resilience source catalog", () => {
  it("catalogues every reviewed record and media item", () => {
    const mediaItems = sourceArchiveRecords.flatMap((record) => record.mediaItems);

    expect(sourceArchiveRecords).toHaveLength(36);
    expect(sourceArchiveRecords.filter((record) => record.entityType === "INDIVIDUAL")).toHaveLength(6);
    expect(sourceArchiveRecords.filter((record) => record.entityType === "FAMILY")).toHaveLength(16);
    expect(sourceArchiveRecords.filter((record) => record.entityType === "ORGANISATION")).toHaveLength(14);
    expect(mediaItems).toHaveLength(307);
    expect(new Set(mediaItems.map((item) => item.id)).size).toBe(mediaItems.length);

    const organisations = sourceArchiveRecords.filter((record) => record.entityType === "ORGANISATION");
    expect(
      organisations.every((record) => {
        const logo = record.mediaItems.find((item) => item.collection === "LOGO");
        return logo?.id === record.coverMediaId && logo.sourceGroup === "logos";
      })
    ).toBe(true);
  });

  it("contains only reviewed deliverables from the new intake", () => {
    const reviewedMedia = sourceArchiveRecords
      .filter((record) => record.sourceGroup !== "legacy")
      .flatMap((record) => record.mediaItems);

    expect(reviewedMedia).toHaveLength(224);
    expect(
      reviewedMedia.every((item) => {
        const sourcePath = item.sourcePath.join("/");
        const sourceFile = item.sourcePath.at(-1) ?? "";
        return !/(^|\/)Raw(?: Photo)?\//i.test(sourcePath) && !/\.arw$/i.test(sourceFile) && !sourceFile.startsWith("._");
      })
    ).toBe(true);
    expect(reviewedMedia.some((item) => item.sourcePath.join("/").includes("/Board/Board/"))).toBe(false);
    expect(sourceArchiveRecords.some((record) => record.externalKey === "source-1710")).toBe(false);
  });

  it("places each book back cover after its interior pages", () => {
    const record = sourceArchiveRecords.find((candidate) => candidate.externalKey === "source-1601");
    const book = record?.mediaItems.filter((item) => item.collection === "BOOK") ?? [];

    expect(book.map((item) => item.id)).toEqual([
      "rec_source_1601_book_001",
      "rec_source_1601_book_003",
      "rec_source_1601_book_004",
      "rec_source_1601_book_005",
      "rec_source_1601_book_006",
      "rec_source_1601_book_002"
    ]);
    expect(book.map((item) => item.sortOrder)).toEqual([101, 102, 103, 104, 105, 106]);
  });

  it("quarantines the disputed 1962 board while retaining its ordered book", () => {
    const record = sourceArchiveRecords.find((candidate) => candidate.externalKey === "source-1962");

    expect(record?.mediaItems).toHaveLength(4);
    expect(record?.mediaItems.every((item) => item.collection === "BOOK")).toBe(true);
    expect(record?.mediaItems.map((item) => item.sortOrder)).toEqual([101, 102, 103, 104]);
    expect(quarantinedSourceMedia).toHaveLength(1);
    expect(quarantinedSourceMedia[0]?.externalKey).toBe("source-1962");
  });

  it("assigns Derasat its official listing logo, edited board and complete ordered book", () => {
    const record = sourceArchiveRecords.find((item) => item.externalKey === "source-2264")!;
    expect(record.entityType).toBe("ORGANISATION");
    expect(record.displayNameEn).toBe("Derasat");
    expect(record.displayNameAr).toBe("دراسات");
    expect(record.coverMediaId).toBe("rec_source_2264_logo");
    const documents = record.mediaItems.filter((item) => item.collection === "DOCUMENT");
    expect(documents).toHaveLength(1);
    expect(documents[0]?.sourcePath).toEqual(["Edit", "1SBN5604.jpg"]);
    const book = record.mediaItems.filter((item) => item.collection === "BOOK");
    expect(book.map((item) => item.sourcePath.at(-1))).toEqual(
      [1, 3, 4, 5, 6, 7, 2].map((page) => `2264-${page}.jpg`)
    );
    expect(book.map((item) => item.sortOrder)).toEqual([101, 102, 103, 104, 105, 106, 107]);
  });
});
