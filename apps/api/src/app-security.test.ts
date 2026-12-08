import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "./app";

const originalOrigins = process.env.CORS_ALLOWED_ORIGINS;

describe("application security baseline", () => {
  afterEach(() => restoreEnv("CORS_ALLOWED_ORIGINS", originalOrigins));

  it("adds security headers and only reflects an approved browser origin", async () => {
    process.env.CORS_ALLOWED_ORIGINS = "https://archive.gov.bh,https://museum.gov.bh";
    const app = await buildApp();

    try {
      const approved = await app.inject({
        method: "GET",
        url: "/v1/health",
        headers: { origin: "https://archive.gov.bh" }
      });
      const denied = await app.inject({
        method: "GET",
        url: "/v1/health",
        headers: { origin: "https://untrusted.example" }
      });

      expect(approved.headers["access-control-allow-origin"]).toBe("https://archive.gov.bh");
      expect(approved.headers["x-content-type-options"]).toBe("nosniff");
      expect(approved.headers["referrer-policy"]).toBe("no-referrer");
      expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it("throttles repeated admin login attempts", async () => {
    const app = await buildApp();

    try {
      const responses = [];
      for (let attempt = 0; attempt < 11; attempt += 1) {
        responses.push(await app.inject({
          method: "POST",
          url: "/v1/admin/auth/login",
          payload: { email: "unknown@example.test", password: "incorrect" }
        }));
      }

      expect(responses.slice(0, 10).every((response) => response.statusCode === 401)).toBe(true);
      expect(responses[10]?.statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });
});

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}
