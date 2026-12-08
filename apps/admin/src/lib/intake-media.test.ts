import { describe, expect, it } from "vitest";
import {
  attachMediaGroups, collectMediaGroups, compareBookFiles, emptyIntakeMedia,
  fileProblem, groupIsReady, mediaKind, rematchMediaGroups, uploadChunks
} from "./intake-media";

const archives = [
  { clientId: "ahmad", externalKey: "DNR-100", displayNameAr: "عائلة أحمد", displayNameEn: "Al Ahmad Family", media: emptyIntakeMedia() },
  { clientId: "yusuf", externalKey: "DNR-101", displayNameAr: "عائلة يوسف", displayNameEn: "Yusuf Family", media: emptyIntakeMedia() }
];
function file(path: string, size = 12): File {
  return { name: path.split("/").pop()!, webkitRelativePath: path, size, lastModified: 123 } as File;
}

describe("nontechnical bulk media intake", () => {
  const numbered = archives.map((archive, index) => ({ ...archive, serialNumber: String(index + 1).padStart(3, "0") }));

  it("matches upload numbers in owner folders and descriptive filenames, including Arabic digits", () => {
    const { groups } = collectMediaGroups([
      file("Batch/001/Documents/1.jpg"), file("Batch/٠٠٢/الكتب/001.jpg"),
      file("001-pledge.jpg"), file("Batch/002-photo.jpg"), file("serial-001-document.jpg")
    ], numbered);
    expect(groups.map((group) => [group.archiveId, group.collection, group.matchReason])).toEqual([
      ["ahmad", "DOCUMENT", "NUMBER"], ["yusuf", "BOOK", "NUMBER"], ["ahmad", "DOCUMENT", "NUMBER"],
      ["yusuf", "PHOTO", "NUMBER"]
    ]);
    expect(groups.flatMap((group) => group.files)).toHaveLength(5);
  });

  it("does not mistake numbered pages or filenames below media folders for upload numbers", () => {
    const { groups } = collectMediaGroups([
      file("001.jpg"), file("Batch/Books/002/page-1.jpg"), file("Batch/Books/001-front-cover.jpg"), file("001-front-cover.jpg"), file("٠٠١-صفحة-٢.jpg"),
      file("Yusuf Family/Books/001-front-cover.jpg"), file("Yusuf Family/001-front-cover.jpg")
    ], numbered);
    expect(groups.map((group) => group.archiveId)).toEqual(["", "", "", "", "", "yusuf", "yusuf"]);
  });

  it("matches full names in filenames and recognises their media category", () => {
    const { groups } = collectMediaGroups([
      file("عَائِلة_احمد_وثيقة.jpg"), file("Al-Ahmad-Family-front-cover.jpg"), file("Yusuf Family video.mp4"),
      file("Batch/Al Ahmad Family document.jpg"), file("Batch/Yusuf Family document.jpg")
    ], numbered);
    expect(groups.map((group) => [group.archiveId, group.collection])).toEqual([
      ["ahmad", "DOCUMENT"], ["ahmad", "BOOK"], ["yusuf", "VIDEO"], ["ahmad", "DOCUMENT"], ["yusuf", "DOCUMENT"]
    ]);
  });

  it("flags conflicting number, name and reference evidence without merging unrelated files", () => {
    const { groups } = collectMediaGroups([
      file("Batch/001-Yusuf Family/Documents/pledge.jpg"), file("001-Yusuf Family-document.jpg"),
      file("DNR-100/Yusuf Family/Books/page-2.jpg"), file("Batch/Mystery One.jpg"), file("Batch/Mystery Two.jpg")
    ], numbered);
    expect(groups).toHaveLength(5);
    expect(groups.every((group) => !group.archiveId)).toBe(true);
    expect(groups.slice(0, 3).every((group) => group.matchReason === "AMBIGUOUS")).toBe(true);
  });

  it("uses numbers to distinguish duplicate full names, but not to override different names", () => {
    const duplicates = [...numbered, { ...numbered[0]!, clientId: "other", externalKey: "DNR-102", serialNumber: "003" }];
    expect(collectMediaGroups([file("003 Al Ahmad Family/Books/page.jpg")], duplicates).groups[0]?.archiveId).toBe("other");
    expect(collectMediaGroups([file("Al Ahmad Family/Books/page.jpg")], duplicates).groups[0]?.matchReason).toBe("AMBIGUOUS");
    expect(collectMediaGroups([file("DNR-100/Al Ahmad Family/Yusuf Family/page.jpg")], duplicates).groups[0]?.archiveId).toBe("");
  });

  it("does not treat a shorter embedded name as a second owner or a name as a media category", () => {
    const names = [...numbered, { ...numbered[1]!, clientId: "book-house", displayNameAr: "دار الكتاب", displayNameEn: "Book House" },
      { ...numbered[0]!, clientId: "short-name", displayNameEn: "Ahmad Family", displayNameAr: "" }];
    expect(collectMediaGroups([file("Al Ahmad Family document.jpg")], names).groups[0]?.archiveId).toBe("ahmad");
    expect(collectMediaGroups([file("Book House.jpg")], names).groups[0]?.collection).toBe("");
  });

  it("rechecks automatic suggestions after names change while keeping manual choices", () => {
    const { groups } = collectMediaGroups([file("Al Ahmad Family/1.jpg"), file("Mystery/2.jpg")], numbered);
    groups[0]!.collection = "DOCUMENT"; groups[0]!.collectionChosen = true;
    groups[1]!.archiveId = "yusuf"; groups[1]!.matchReason = "MANUAL"; groups[1]!.collection = "PHOTO";
    const rematched = rematchMediaGroups(groups, [numbered[1]!]);
    expect(rematched.map((group) => [group.archiveId, group.collection])).toEqual([["", "DOCUMENT"], ["yusuf", "PHOTO"]]);
    expect(rematchMediaGroups(groups, numbered).map((group) => group.id)).toEqual(groups.map((group) => group.id));
  });

  it("keeps identically named pages from different folders and reassignment does not mutate drafts", () => {
    const { groups } = collectMediaGroups([file("001/Books/part-one/page.jpg"), file("001/Books/part-two/page.jpg")], numbered);
    const firstReview = attachMediaGroups(numbered, groups);
    const secondReview = attachMediaGroups(numbered, groups.map((group) => ({ ...group, archiveId: "yusuf" })));
    expect(firstReview[0]?.media.BOOK).toHaveLength(2);
    expect(secondReview[0]?.media.BOOK).toHaveLength(0);
    expect(secondReview[1]?.media.BOOK).toHaveLength(2);
    expect(numbered[0]?.media.BOOK).toHaveLength(0);
  });

  it("matches full names in either language or an existing reference", () => {
    const { groups } = collectMediaGroups([
      file("Showcase/Al_Ahmad_Family/Documents/pledge.jpg"),
      file("Showcase/عَائِلَة أحمد/الكتب/001.jpg"),
      file("Showcase/DNR-101/Videos/ceremony.mp4")
    ], archives);
    expect(groups.map((group) => [group.archiveId, group.collection])).toEqual([
      ["ahmad", "DOCUMENT"], ["ahmad", "BOOK"], ["yusuf", "VIDEO"]
    ]);
    expect(groups.every((group) => groupIsReady(group, archives))).toBe(true);
  });

  it("does not guess between similar, duplicate, or conflicting names", () => {
    const duplicateNames = [...archives, { ...archives[0]!, clientId: "other", externalKey: "DNR-102" }];
    expect(collectMediaGroups([file("Al Ahmad Family/Books/1.jpg")], duplicateNames).groups[0]?.archiveId).toBe("");
    expect(collectMediaGroups([file("Ahmad/Books/1.jpg")], archives).groups[0]?.archiveId).toBe("");
    expect(collectMediaGroups([file("Al Ahmad Family/Yusuf Family/Books/1.jpg")], archives).groups[0]?.archiveId).toBe("");
    expect(collectMediaGroups([file("DNR-100/Books/1.jpg")], duplicateNames).groups[0]?.archiveId).toBe("ahmad");
  });

  it("requires an explicit category for loose images, with simple choices for PDF and video", () => {
    const { groups } = collectMediaGroups([file("unknown/1.jpg"), file("unknown/doc.pdf"), file("unknown/film.mp4")], archives);
    expect(groups.map((group) => group.collection)).toEqual(["", "DOCUMENT", "VIDEO"]);
    expect(groups.some((group) => groupIsReady(group, archives))).toBe(false);
    expect(() => attachMediaGroups(archives, groups)).toThrow("Unassigned media");
  });

  it("excludes raw, original, sidecar, empty and oversized files and reports why", () => {
    const { groups, skipped } = collectMediaGroups([
      file("Al Ahmad Family/RAW/1.jpg"), file("Al Ahmad Family/originals/2.jpg"),
      file("Al Ahmad Family/Books/3.NEF"), file("Al Ahmad Family/Books/4.psd"),
      file("Al Ahmad Family/.DS_Store"), file("Al Ahmad Family/Books/empty.jpg", 0),
      file("Al Ahmad Family/Videos/huge.mp4", 251 * 1024 * 1024), file("Al Ahmad Family/Books/edited.jpg")
    ], archives);
    expect(groups.flatMap((group) => group.files).map((item) => item.name)).toEqual(["edited.jpg"]);
    expect(skipped.map((item) => item.reason)).toEqual(["RAW", "RAW", "RAW", "RAW", "UNSUPPORTED", "EMPTY", "TOO_LARGE"]);
    expect(fileProblem(file("video.webm", 250 * 1024 * 1024))).toBeUndefined();
  });

  it("keeps front cover first, numbered pages in order and back cover last", () => {
    const pages = ["002-back-cover.jpg", "page-10.jpg", "page-2.jpg", "001-front-cover.jpg"].map((name) => file(name));
    expect(pages.sort(compareBookFiles).map((page) => page.name)).toEqual(["001-front-cover.jpg", "page-2.jpg", "page-10.jpg", "002-back-cover.jpg"]);
    const arabic = ["الغلاف الخلفي.jpg", "صفحة 2.jpg", "الغلاف الأمامي.jpg"].map((name) => file(name));
    expect(arabic.sort(compareBookFiles).map((page) => page.name)).toEqual(["الغلاف الأمامي.jpg", "صفحة 2.jpg", "الغلاف الخلفي.jpg"]);
  });

  it("never attaches the same selection twice or to an unselected archive", () => {
    const { groups } = collectMediaGroups([file("Al Ahmad Family/Books/page-2.jpg"), file("Al Ahmad Family/Books/front-cover.jpg")], archives);
    const attached = attachMediaGroups(archives, groups);
    expect(attached[0]?.media.BOOK.map((page) => page.name)).toEqual(["front-cover.jpg", "page-2.jpg"]);
    expect(attached[1]?.media.BOOK).toEqual([]);
    expect(attachMediaGroups(attached, groups)[0]?.media.BOOK).toHaveLength(2);
    expect(archives[0]?.media.BOOK).toEqual([]);
    expect(collectMediaGroups([file("Al Ahmad Family/Books/page-2.jpg")], archives, groups).skipped[0]?.reason).toBe("DUPLICATE");
    expect(mediaKind("BOOK")).toBe("PHOTO");
  });

  it("lets staff leave files out and re-checks removed names", () => {
    const { groups } = collectMediaGroups([file("Al Ahmad Family/Books/1.jpg")], archives);
    expect(groupIsReady(groups[0]!, [archives[1]!])).toBe(false);
    groups[0]!.excluded = true;
    expect(attachMediaGroups(archives, groups)[0]?.media.BOOK).toEqual([]);
  });

  it("splits hundreds of uploads by file count and byte size without changing page order", () => {
    const files = Array.from({ length: 82 }, (_, index) => ({ file: file(`${index}.jpg`) }));
    const chunks = uploadChunks(files);
    expect(chunks.map((chunk) => chunk.length)).toEqual([25, 25, 25, 7]);
    expect(chunks.flat()).toEqual(files);
    expect(uploadChunks([80, 80, 200, 1].map((mb) => ({ file: file("video.mp4", mb * 1024 * 1024) }))).map((chunk) => chunk.length)).toEqual([1, 1, 1, 1]);
    expect(uploadChunks([])).toEqual([]);
  });
});
