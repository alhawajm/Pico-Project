import { NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
  if (process.env.SHOWCASE_ENABLED !== "1") return NextResponse.next();
  if (request.nextUrl.pathname === "/healthz") return new NextResponse("ok");

  const user = process.env.SHOWCASE_USER;
  const password = process.env.SHOWCASE_PASSWORD;
  if (!user || !password) return new NextResponse("Showcase access is not configured.", { status: 503 });
  const expected = `Basic ${btoa(`${user}:${password}`)}`;
  const actual = request.headers.get("authorization") ?? "";
  const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  const left = await digest(actual);
  const right = await digest(expected);
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index]! ^ right[index]!;
  if (difference !== 0) {
    return new NextResponse("Museum showcase sign-in required.", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Museum showcase", charset="UTF-8"', "Cache-Control": "no-store" }
    });
  }
  const response = NextResponse.next();
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = { matcher: "/:path*" };
