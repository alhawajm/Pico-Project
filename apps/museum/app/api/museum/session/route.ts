import { NextResponse, type NextRequest } from "next/server";

const apiBaseUrl = (process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");

export async function POST(request: NextRequest) {
  const body = await request.json();
  return forwardControl("POST", body);
}

export async function DELETE() {
  return forwardControl("DELETE");
}

export async function PATCH(request: NextRequest) {
  const body = await request.json();
  return forwardControl("PATCH", body);
}

async function forwardControl(method: "POST" | "PATCH" | "DELETE", body?: unknown) {
  const token = process.env.MUSEUM_CONTROL_TOKEN;
  if (!token && process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: { code: "MUSEUM_CONTROL_NOT_CONFIGURED" } }, { status: 503 });
  }

  try {
    const response = await fetch(`${apiBaseUrl}/v1/museum/session`, {
      method,
      headers: {
        accept: "application/json",
        ...(body ? { "content-type": "application/json" } : {}),
        ...(token ? { "x-wathiqa-museum-token": token } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store"
    });
    return new NextResponse(await response.text(), {
      status: response.status,
      headers: { "content-type": response.headers.get("content-type") ?? "application/json" }
    });
  } catch {
    return NextResponse.json({ error: { code: "MUSEUM_CONTROL_UNAVAILABLE" } }, { status: 502 });
  }
}
