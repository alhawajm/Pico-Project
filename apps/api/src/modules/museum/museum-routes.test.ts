import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app";
import { clearMuseumSession } from "./session-store";

const originalControlToken = process.env.MUSEUM_CONTROL_TOKEN;

describe("museum control routes", () => {
  beforeEach(() => {
    process.env.MUSEUM_CONTROL_TOKEN = "museum-control-test-token";
  });

  afterEach(() => {
    if (originalControlToken === undefined) delete process.env.MUSEUM_CONTROL_TOKEN;
    else process.env.MUSEUM_CONTROL_TOKEN = originalControlToken;
  });

  it("keeps display state readable but requires a control credential to change it", async () => {
    const app = await buildApp();
    try {
      const readable = await app.inject({ method: "GET", url: "/v1/museum/session" });
      expect(readable.statusCode).toBe(200);

      const denied = await app.inject({
        method: "POST",
        url: "/v1/museum/session",
        payload: { recordId: "rec_mohamed_hawaj_001" }
      });
      expect(denied.statusCode).toBe(401);

      const selected = await app.inject({
        method: "POST",
        url: "/v1/museum/session",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" },
        payload: { recordId: "rec_mohamed_hawaj_001" }
      });
      expect(selected.statusCode).toBe(200);
      expect((selected.json() as { data: { mode: string; revision: number; bookPageIndex: number } }).data)
        .toMatchObject({ mode: "REVEAL", bookPageIndex: 0 });

      const deniedPageTurn = await app.inject({
        method: "PATCH",
        url: "/v1/museum/session",
        payload: { bookPageIndex: 1 }
      });
      expect(deniedPageTurn.statusCode).toBe(401);

      const cleared = await app.inject({
        method: "DELETE",
        url: "/v1/museum/session",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" }
      });
      expect(cleared.statusCode).toBe(200);
      expect((cleared.json() as { data: { mode: string } }).data.mode).toBe("ATTRACT");
    } finally {
      await app.close();
    }
  });

  it("controls the selected record book page through the protected session", async () => {
    const app = await buildApp();
    try {
      const selected = await app.inject({
        method: "POST",
        url: "/v1/museum/session",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" },
        payload: { recordId: "rec_mohamed_hawaj_001" }
      });
      expect(selected.statusCode).toBe(200);

      const changed = await app.inject({
        method: "PATCH",
        url: "/v1/museum/session",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" },
        payload: { bookPageIndex: 0 }
      });
      expect(changed.statusCode).toBe(200);
      expect((changed.json() as { data: { bookPageIndex: number } }).data.bookPageIndex).toBe(0);

      const invalid = await app.inject({
        method: "PATCH",
        url: "/v1/museum/session",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" },
        payload: { bookPageIndex: -1 }
      });
      expect(invalid.statusCode).toBe(400);

      const clamped = await app.inject({
        method: "PATCH",
        url: "/v1/museum/session",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" },
        payload: { bookPageIndex: 500 }
      });
      expect(clamped.statusCode).toBe(200);
      expect((clamped.json() as { data: { bookPageIndex: number } }).data.bookPageIndex).toBe(0);
    } finally {
      await clearMuseumSession();
      await app.close();
    }
  });

  it("registers protected display heartbeats and reports real display health", async () => {
    const app = await buildApp();
    try {
      const denied = await app.inject({
        method: "POST",
        url: "/v1/museum/displays/heartbeat",
        payload: { instanceId: "screen-document-test", screen: "document", locale: "en", route: "/en/display/document" }
      });
      expect(denied.statusCode).toBe(401);

      const registered = await app.inject({
        method: "POST",
        url: "/v1/museum/displays/heartbeat",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" },
        payload: { instanceId: "screen-document-test", screen: "document", locale: "en", route: "/en/display/document" }
      });
      expect(registered.statusCode).toBe(200);
      expect((registered.json() as { data: { screen: string; online: boolean } }).data).toMatchObject({
        screen: "document",
        online: true
      });

      const health = await app.inject({
        method: "GET",
        url: "/v1/museum/displays",
        headers: { "x-wathiqa-museum-token": "museum-control-test-token" }
      });
      expect(health.statusCode).toBe(200);
      expect((health.json() as { data: { displays: Array<{ screen: string; online: boolean }> } }).data.displays)
        .toEqual(expect.arrayContaining([expect.objectContaining({ screen: "document", online: true })]));
    } finally {
      await app.close();
    }
  });
});
