import { describe, expect, it } from "vitest";
import { findPublishedMedia, findPublishedRecord, listPublishedRecords } from "./sample-records";

describe("public privacy gate", () => {
  it("does not list unpublished records", async () => {
    const records = await listPublishedRecords("ALL");
    expect(records.some((record) => record.id === "rec_unpublished_guard")).toBe(false);
  });

  it("returns not found semantics for direct unpublished record access", async () => {
    await expect(findPublishedRecord("rec_unpublished_guard")).resolves.toBeUndefined();
  });

  it("does not expose media for unpublished records", async () => {
    await expect(findPublishedMedia("rec_unpublished_guard_document")).resolves.toBeUndefined();
  });
});
