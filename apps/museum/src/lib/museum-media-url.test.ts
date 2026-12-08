import { describe, expect, it } from "vitest";
import { museumMediaUrl } from "./museum-media-url";

describe("museum media on separate display PCs", () => {
  const query = "?mediaId=scan-1&expires=123&signature=unchanged";
  it("keeps signed API downloads on the museum origin, preserving the token", () => {
    expect(museumMediaUrl(`http://localhost:4000/v1/media/scan-1/download${query}`, "scan-1", "http://localhost:4000"))
      .toBe(`/api/archive/v1/media/scan-1/download${query}`);
    expect(museumMediaUrl(`http://api:4000/archive/v1/media/scan-1/download${query}`, "scan-1", "http://api:4000/archive/"))
      .toBe(`/api/archive/v1/media/scan-1/download${query}`);
  });

  it("does not proxy a CDN, unrelated origin, admin route or different media ID", () => {
    for (const url of ["https://cdn.example.org/book.jpg", `https://outside.example/v1/media/scan-1/download${query}`,
      `http://localhost:4000/v1/admin/media/scan-1/download${query}`, `http://localhost:4000/v1/media/scan-2/download${query}`, "not-a-url"]) {
      expect(museumMediaUrl(url, "scan-1", "http://localhost:4000")).toBe(url);
    }
  });
});
