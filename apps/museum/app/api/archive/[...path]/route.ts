import { NextResponse, type NextRequest } from "next/server";
import { museumMediaUrl } from "../../../../src/lib/museum-media-url";

const apiBaseUrl = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");

interface RouteContext {
  params: { path: string[] };
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const path = params.path.map(encodeURIComponent).join("/");

  try {
    const headers = new Headers({ accept: request.headers.get("accept") ?? "*/*" });
    for (const name of ["range", "if-range"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const response = await fetch(`${apiBaseUrl}/${path}${request.nextUrl.search}`, {
      headers, signal: request.signal, cache: "no-store"
    });

    if (response.ok && params.path.length === 4 && params.path[0] === "v1" && params.path[1] === "media" && params.path[3] === "url") {
      const payload = await response.json();
      if (typeof payload?.data?.url === "string" && payload.data.mediaId === params.path[2]) {
        payload.data.url = museumMediaUrl(payload.data.url, params.path[2]!, apiBaseUrl);
      }
      return NextResponse.json(payload, { status: response.status, headers: { "cache-control": "no-store" } });
    }
    const outgoing = new Headers({ "cache-control": "no-store" });
    for (const name of ["content-type", "content-disposition", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const value = response.headers.get(name);
      if (value) outgoing.set(name, value);
    }
    // Scans, PDFs and videos must pass through as bytes, never decoded as text.
    return new NextResponse(response.body, { status: response.status, headers: outgoing });
  } catch {
    return NextResponse.json({ error: { code: "ARCHIVE_UNAVAILABLE" } }, { status: 502 });
  }
}
