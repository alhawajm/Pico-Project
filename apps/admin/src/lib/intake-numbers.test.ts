import { describe, expect, it } from "vitest";
import { numberDrafts, uploadNumberKey, validUploadNumber } from "./intake-numbers";

describe("upload numbers", () => {
  it("numbers new names without changing existing numbers or permanent archive references", () => {
    const current = [{ serialNumber: "005", externalKey: "existing-reference" }];
    const added = [{ serialNumber: "", externalKey: "DNR-A" }, { serialNumber: "001", externalKey: "DNR-B" }, { serialNumber: "", externalKey: "DNR-C" }];
    expect(numberDrafts(current, added)).toEqual([
      current[0], { ...added[0], serialNumber: "002" }, added[1], { ...added[2], serialNumber: "003" }
    ]);
    expect(added[0]?.serialNumber).toBe("");
  });

  it("recognises Excel numeric cells and Arabic digits as the same upload number", () => {
    expect(["001", "1", "٠٠١", "۰۰۱"].map(uploadNumberKey)).toEqual(["1", "1", "1", "1"]);
    expect(numberDrafts([{ serialNumber: "٠٠١" }], [{ serialNumber: "" }])[1]?.serialNumber).toBe("002");
    expect(validUploadNumber("001")).toBe(true);
    expect(validUploadNumber("٠٠١")).toBe(true);
    expect(validUploadNumber("../001")).toBe(false);
    expect(validUploadNumber("")).toBe(false);
  });

  it("does not silently renumber conflicting supplied numbers", () => {
    expect(numberDrafts([{ serialNumber: "001" }], [{ serialNumber: "1" }])).toEqual([{ serialNumber: "001" }, { serialNumber: "1" }]);
  });

  it("never automatically reuses a number removed earlier in the same batch", () => {
    expect(numberDrafts([{ serialNumber: "001" }], [{ serialNumber: "" }], ["001", "002", "003"])[1]?.serialNumber).toBe("004");
  });
});
