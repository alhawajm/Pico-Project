import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

afterEach(() => vi.unstubAllGlobals());

describe("museum archive proxy", () => {
  it("streams media bytes and forwards range requests without decoding the file", async () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xfe, 0, 0x80, 0xff]);
    const upstream = vi.fn().mockResolvedValue(new Response(bytes, { status: 206, headers: {
      "content-type": "image/jpeg", "content-range": "bytes 0-5/100", "accept-ranges": "bytes"
    } }));
    vi.stubGlobal("fetch", upstream);
    const response = await GET(new NextRequest("http://museum:3001/api/archive/v1/media/scan-1/download?signature=test", { headers: { range: "bytes=0-5" } }),
      { params: { path: ["v1", "media", "scan-1", "download"] } });
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(response.status).toBe(206);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("content-range")).toBe("bytes 0-5/100");
    expect(upstream.mock.calls[0]?.[1].headers.get("range")).toBe("bytes=0-5");
  });

  it("retains signature rejection from the API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "Invalid signature" }, { status: 403 })));
    const response = await GET(new NextRequest("http://museum:3001/api/archive/v1/media/scan-1/download?signature=bad"),
      { params: { path: ["v1", "media", "scan-1", "download"] } });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Invalid signature" });
  });
});
