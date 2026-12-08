import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";

afterEach(() => vi.unstubAllEnvs());
const request = (path = "/en/console", authorization?: string) => new NextRequest(`https://museum.example${path}`, {
  headers: authorization ? { authorization } : {}
});
describe("isolated showcase access", () => {
  it("does not change ordinary museum deployments", async () => {
    vi.stubEnv("SHOWCASE_ENABLED", "0");
    expect((await middleware(request())).headers.get("x-middleware-next")).toBe("1");
  });
  it("fails closed when a showcase password is missing", async () => {
    vi.stubEnv("SHOWCASE_ENABLED", "1");
    vi.stubEnv("SHOWCASE_PASSWORD", "");
    expect((await middleware(request())).status).toBe(503);
    expect((await middleware(request("/healthz"))).status).toBe(200);
  });
  it("protects controls and static files and accepts only the correct password", async () => {
    vi.stubEnv("SHOWCASE_ENABLED", "1");
    vi.stubEnv("SHOWCASE_USER", "review");
    vi.stubEnv("SHOWCASE_PASSWORD", "test-review-password");
    for (const path of ["/en/console", "/api/museum/session", "/_next/static/test.js"]) {
      expect((await middleware(request(path))).status).toBe(401);
      expect((await middleware(request(path, `Basic ${btoa("review:wrong")}`))).status).toBe(401);
      const response = await middleware(request(path, `Basic ${btoa("review:test-review-password")}`));
      expect(response.headers.get("x-middleware-next")).toBe("1");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-robots-tag")).toContain("noindex");
    }
  });
});
