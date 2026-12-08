import { NextResponse, type NextRequest } from "next/server";

const apiBaseUrl = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");

export async function POST(request: NextRequest) {
  const token = process.env.MUSEUM_CONTROL_TOKEN;
  if (!token && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: { code: "MUSEUM_CONTROL_NOT_CONFIGURED" } }, { status: 503 });
  }

  try {
    const response = await fetch(`${apiBaseUrl}/v1/museum/displays/heartbeat`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        ...(token ? { "x-wathiqa-museum-token": token } : {})
      },
      body: await request.text(),
      cache: "no-store"
    });
    return new NextResponse(await response.text(), {
      status: response.status,
      headers: {
        "cache-control": "no-store",
        "content-type": response.headers.get("content-type") ?? "application/json"
      }
    });
  } catch {
    return NextResponse.json({ error: { code: "MUSEUM_DISPLAY_HEARTBEAT_UNAVAILABLE" } }, { status: 502 });
  }
}
